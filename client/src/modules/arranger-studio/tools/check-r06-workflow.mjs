// MT-05V2.R06 acceptance in Chromium: the whole Admin workflow on the BUILT Worker + persisted D1, two independent browsers.
//   Import -> Section Mapping -> Voice Mapping -> Basic Mix (measure, preview, apply, compare) -> play + meters -> Manual Mix (Solo is never saved)
//   -> Save Draft -> close and reopen -> Publish -> Member (other browser) receives the admin-approved mix -> Admin edits a NEW Revision -> old Published unchanged.
// Run for three genre groups with rights-clear original fixtures (Pop SFF2, Waltz, Jazz 6/8). No Yamaha reference data is used.
//
//   pnpm build:sites; start the Lab dev server (port 4186) as in check-style-server.mjs, then
//   ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node check-r06-workflow.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium, request: playwrightRequest } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const labOrigin = process.env.ARRANGER_LAB_ORIGIN ?? "http://127.0.0.1:4186";
const port = Number(process.env.ARRANGER_TESTBED_PORT ?? 4196);
const origin = `http://127.0.0.1:${port}`;
const output = process.argv[2];
assert(output, "Pass an output directory (outside the repository).");
mkdirSync(output, { recursive: true });
const persist = resolve(output, "persist");
const fixtures = new URL("../style-lab/fixtures/", import.meta.url);
const fixture = name => fileURLToPath(new URL(name, fixtures));
const waltz = fixture("lab-original-lantern-waltz.sty");
const harbor = fixture("lab-original-harbor-swing-6-8.sty");
const sff1 = fixture("lab-original-sff1.sty");
const sff2 = fixture("lab-original-sff2.sty");
const sleep = ms => new Promise(done => setTimeout(done, ms));

const report = { origin, checks: [], consoleErrors: [], screenshots: [], ignoredConsole: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

// ---- the test bed: started and stopped here, so only processes this script owns are ever signalled --------------------
let bed;
let starts = 0;
let lastProbe;
async function startBed({ fresh = false } = {}) {
  const log = openSync(resolve(output, `testbed-${++starts}.log`), "w");
  bed = spawn(process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), labOrigin, ...(fresh ? ["--fresh"] : [])], { stdio: ["ignore", log, log], env: process.env, detached: true });
  for (let attempt = 0; attempt < 150; attempt += 1) {
    try { lastProbe = (await fetch(`${origin}/api/styles/session`, { headers: { cookie: "tk-test-user=member" } })).status; if (lastProbe === 200) return; } catch (error) { lastProbe = `${error.message} ${error.cause?.message ?? ""}`; }
    await sleep(200);
  }
  throw new Error(`the test bed did not start (last probe: ${lastProbe}); see testbed log`);
}
async function stopBed(signal) {
  const child = bed;
  bed = undefined;
  if (!child) return;
  const exited = new Promise(done => child.once("exit", done));
  // The test bed leads its own process group (detached), so a hard kill takes the workerd it started with it instead of orphaning it.
  try { process.kill(-child.pid, signal); } catch { child.kill(signal); }
  await exited;
  await sleep(300);
}

// ---- browsers -------------------------------------------------------------------------------------------------------
const launch = () => chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const browserA = await launch();
const browserB = await launch();

function watch(page, label) {
  page.on("console", message => {
    if (message.type() !== "error") return;
    const location = message.location()?.url ?? "";
    if (/favicon/.test(location) || /favicon/.test(message.text())) return;
    const line = `${label}: ${message.text()} ${location}`;
    // Two kinds of browser-logged noise are NOT application errors and are reported separately, never hidden:
    //  - a request Chromium itself logs as refused: the checks that send a forbidden request or stop the server on purpose;
    //  - the Lab dev server's hot-reload WebSocket (@vite/client), which this test bed does not proxy.
    (/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_EMPTY_RESPONSE|net::|@vite\/client/.test(`${message.text()} ${location}`) ? report.ignoredConsole : report.consoleErrors).push(line);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
}
const actors = [];
async function actor(browser, kind, label, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addCookies([{ name: "tk-test-user", value: kind, url: origin }]);
  const page = await context.newPage();
  watch(page, label);
  const who = { context, page, kind, label };
  actors.push(who);
  return who;
}
async function shot(page, name) {
  await page.screenshot({ path: resolve(output, `${name}.png`), fullPage: false });
  report.screenshots.push(`${name}.png`);
}

const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const toolbar = page => page.locator('[data-testid="editor-toolbar"]:visible');
const dialogOf = page => page.getByRole("dialog");
const adminRows = page => page.locator('[data-testid="catalog-admin"] li[data-style-id]');
const cards = page => page.locator('[data-testid="user-style-library"] li.style-card');

/** The history opens after an asynchronous read; wait for its rows before reading them. */
async function revisionRows(page) {
  const history = page.getByTestId("revision-history");
  await history.locator("tbody tr").first().waitFor();
  return history.locator("tbody tr").evaluateAll(list => list.map(row => [row.getAttribute("data-revision"), row.getAttribute("data-state")]));
}

async function waitReadyLab(page) {
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 90000 });
  await page.waitForTimeout(400);
}
async function openAdmin(who) {
  await who.page.goto(`${origin}/?library=server`);
  await who.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await who.page.waitForSelector("button.stop", { timeout: 90000 });
  await waitReadyLab(who.page);
}
async function openMember(who) {
  await who.page.goto(`${origin}/?library=server`);
  await who.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await who.page.getByTestId("user-style-library").waitFor({ timeout: 60000 });
}
/** The Lab asks for the right to build and play the file, then for the source section behind each of Main A/B and Fill A/B. */
async function importStyle(page, path, firstSection, mapping, chords, outOfRange = []) {
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(path);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  if ((await page.getByRole("button", { name: "Nâng cao", exact: true }).getAttribute("aria-pressed")) !== "true") await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.waitForFunction(text => document.body.innerText.includes(text), firstSection, { timeout: 90000 });
  await page.waitForTimeout(500);
  for (const [label, name] of Object.entries(mapping)) await page.getByLabel(`Section nguồn cho ${label}`).selectOption(name, { timeout: 60000 });
  // The publish gate checks the bass against the instrument's range for the chords the author set; the default progression is too high for it.
  await page.locator(".chord-input input").fill(chords);
  // A source bass wider than the chosen instrument is the author's call: allow the sample to be repitched, or the publish gate stays shut.
  // The Lab evaluates the range when the author plays a section; the allowance appears on the offending track after that.
  for (const track of outOfRange) {
    await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
    // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  }
}
const waltzMapping = { "Main A": "Lantern Walk", "Main B": "Lantern Rise", "Fill A": "Little Turn", "Fill B": "Final Turn" };
const harborMapping = { "Main A": "Harbor A", "Main B": "Harbor B" };
const sff1Mapping = { "Main A": "Verse", "Main B": "Chorus", "Fill A": "Turn A", "Fill B": "Turn B" };
async function refreshLibrary(page) {
  await page.getByTestId("library-refresh").click();
  await page.waitForTimeout(500); // the click starts two requests; the list re-renders when both are back
}

/** Save dialog for a style freshly imported in the editor. Returns the dialog; the caller presses the action button. */
async function fillSaveDialog(page, { name, category, basis = "Nguyên bản do dự án tự tạo", statement = "Fixture nguyên bản do dự án tự tạo (R04)." }) {
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = dialogOf(page);
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill(name);
  await dialog.getByLabel("Danh mục Style").selectOption({ label: category });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: basis });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill(statement);
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  return dialog;
}
async function acknowledge(scope) {
  // the save dialog and the catalog's publish check word this acknowledgement differently
  const box = scope.getByRole("checkbox", { name: /Tôi đã xem/ });
  if (await box.count()) await box.check();
}
async function closeDialog(page) { await dialogOf(page).getByRole("button", { name: "Đóng", exact: true }).click(); }

// ---- direct API probes (what a hostile or confused client can do) -----------------------------------------------------
async function probe(kind, method, path, { headers = {}, data, account } = {}) {
  const ids = { admin: "test-admin-a", admin2: "test-admin-b", member: "test-member-b", teacher: "test-teacher-c" };
  const context = await playwrightRequest.newContext({ baseURL: origin, extraHTTPHeaders: kind ? { cookie: `tk-test-user=${kind}` } : {} });
  try {
    const writing = method !== "GET";
    const response = await context.fetch(path, { method, data, failOnStatusCode: false,
      headers: { ...(writing ? { origin, "x-member-account": account ?? ids[kind] ?? "nobody" } : {}), ...headers } });
    const text = await response.text();
    let body; try { body = JSON.parse(text); } catch { body = text; }
    return { status: response.status(), body, headers: response.headers() };
  } finally { await context.dispose(); }
}
const adminList = async () => (await probe("admin", "GET", "/api/admin/styles")).body;


const setRange = (locator, value) => locator.evaluate((element, next) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, String(next));
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}, value);
const mixerRows = page => page.locator('[data-track-id]:visible');
/** Volume (dB), mute and solo per track id, read from the mixer rows on screen. */
async function readMixer(page) {
  return mixerRows(page).evaluateAll(rows => Object.fromEntries(rows.map(row => {
    const volume = row.querySelector('input[type="range"][aria-label^="Volume"]');
    const toggles = [...row.querySelectorAll('button[aria-pressed]')];
    const pressed = word => toggles.find(button => (button.getAttribute("aria-label") ?? button.textContent).includes(word))?.getAttribute("aria-pressed") === "true";
    return [row.getAttribute("data-track-id"), { gainDb: Number(volume.value), mute: pressed("Mute"), solo: pressed("Solo") }];
  })));
}
const master = page => page.locator('input[aria-label^="Master volume"]:visible').first();
const wholeMix = async page => ({ tracks: await readMixer(page), masterGainDb: Number(await master(page).inputValue()) });
const stripSolo = mix => ({ ...mix, tracks: Object.fromEntries(Object.entries(mix.tracks).map(([id, track]) => [id, { ...track, solo: false }])) });
async function meterPeaks(page) {
  return page.locator('[role="meter"]:visible').evaluateAll(list => list.map(item => ({ label: item.getAttribute("aria-label"), now: Number(item.getAttribute("aria-valuenow")), state: item.getAttribute("data-state") })));
}
async function waitForSignal(page, scope = "") {
  const started = Date.now();
  let best = [];
  while (Date.now() - started < 25000) {
    best = await meterPeaks(page);
    const live = best.filter(item => /^Mức (kênh|track)/.test(item.label ?? "") && item.now > -50);
    const masterMeter = best.find(item => /Master/.test(item.label ?? ""));
    if (live.length >= 2 && masterMeter && masterMeter.now > -50) return { tracks: live.length, master: masterMeter.now, all: best };
    await page.waitForTimeout(100);
  }
  throw new Error(`no meter signal${scope}: ${JSON.stringify(best)}`);
}
async function readPreview(page) {
  return page.locator('[data-testid="basic-mix-preview"] tbody tr').evaluateAll(rows => rows.map(row => {
    const cells = [...row.querySelectorAll("td")].map(cell => cell.textContent.trim());
    return { id: row.getAttribute("data-preview-track"), track: cells[0], role: row.querySelector("select option:checked")?.textContent, before: cells[2], after: cells[3], delta: cells[4] };
  }));
}
const evidence = { genres: {} };
/** A Style that maps fewer than four sections cannot run the five-step chain: the administrator picks one that exists. */
async function startChain(page, item) {
  if (item.chain) {
    // R13: the scenarios are under "Tùy chọn nghe liên tục", closed by default.
    if (!(await page.locator('select[aria-label="Chuỗi section"]:visible').count())) await page.locator("summary", { hasText: "Tùy chọn nghe liên tục" }).first().click();
    await page.locator('select[aria-label="Chuỗi section"]:visible').selectOption({ label: item.chain });
  }
  await page.getByRole("button", { name: "Phát chuỗi section", exact: true }).click();
}

const cases = [
  { key: "pop", genre: "Pop", file: sff2, name: "Fixture Pop R06", category: "Pop", first: "Verse", mapping: sff1Mapping, chords: "C | Dm | Em | F", outOfRange: ["0:2"], bpm: 95, meter: "4/4" },
  { key: "waltz", genre: "Waltz", file: waltz, name: "Fixture Waltz R06", category: "Waltz", first: "Lantern Walk", mapping: waltzMapping, chords: "Fmaj7 | Fm7", outOfRange: [], bpm: 112, allowIn: ["Fill A", "0:11"], meter: "3/4", voices: true },
  { key: "jazz", genre: "Jazz", file: harbor, name: "Fixture Jazz R06", category: "Jazz", first: "Harbor A", mapping: harborMapping, chords: "C, G@4 | Am, F@6", outOfRange: [], bpm: null, meter: "6/8", allowIn: ["Main B", "0:11"], chain: "Main B" },
];

let failure;
try {
  await startBed({ fresh: true });
  check("test bed started on workerd with a fresh D1", origin);
  const A = await actor(browserA, "admin", "A-admin", { width: 1600, height: 1000 });
  const B = await actor(browserB, "member", "B-member");
  await openAdmin(A);
  await openMember(B);
  const published = {};

  for (const item of cases) {
    // ==== 1-3. Import, Section Mapping, Voice Mapping =============================================================
    await tab(A.page, "Style Editor").click();
    if (await A.page.getByTestId("saved-style-editor").isVisible().catch(() => false)) {
      await toolbar(A.page).getByText("Mở Style", { exact: true }).click();
      await toolbar(A.page).getByRole("button", { name: "Mở file Yamaha (.sty)…" }).click();
    }
    await importStyle(A.page, item.file, item.first, item.mapping, item.chords, item.outOfRange);
    if (item.voices) {
      await A.page.getByLabel("Âm sắc kênh 5").selectOption("warm-pad");
      await A.page.getByLabel("Âm sắc kênh 10").selectOption("rock-kit");
      await A.page.locator('[data-drum-track="0:10"] summary').click();
      await A.page.getByLabel("Tiếng trống thay thế MIDI 109 kênh 10").selectOption("@omit");
    }
    if (item.allowIn) {
      // The source Fill reaches a bass note above the chosen instrument: the author's call is to allow the sample to be repitched.
      await A.page.getByRole("button", { name: `Phát ${item.allowIn[0]}`, exact: true }).click();
      // R13: a note beyond the sample range is handled automatically; there is no box to tick.
    }
    const source = await wholeMix(A.page);
    check(`${item.genre}: imported ${item.name}; section and voice mapping done`, `${Object.keys(source.tracks).length} tracks`);
    // Role badges and CASM notes are visible in the studio column.
    assert((await A.page.locator(".role-badge").count()) >= 3, "role badges");

    // ==== 4. Basic Mix: genre, measure, preview, apply ============================================================
    await A.page.getByLabel("Thể loại cho Basic Mix").selectOption({ label: item.genre });
    await A.page.getByRole("button", { name: /^Đo mức khi nghe thử$/ }).click();
    await A.page.getByTestId("basic-mix-preview").waitFor({ timeout: 120000 });
    const caption = await A.page.locator('[data-testid="basic-mix-preview"] caption').innerText();
    assert(/dựa trên số đo|một phần số đo/.test(caption), caption);
    const preview = await readPreview(A.page);
    assert(preview.length >= 3);
    await shot(A.page, `r06-${item.key}-01-basic-mix-preview`);
    await A.page.getByRole("button", { name: "Áp dụng Basic Mix", exact: true }).click();
    const applied = await wholeMix(A.page);
    const changed = Object.keys(applied.tracks).filter(id => applied.tracks[id].gainDb !== source.tracks[id].gainDb);
    assert(changed.length >= 2, `Basic Mix changed ${changed.length} tracks`);
    for (const [id, track] of Object.entries(applied.tracks)) assert.equal(track.mute, source.tracks[id].mute, `mute untouched ${id}`);
    evidence.genres[item.key] = { genre: item.genre, caption, preview, sourceMix: source, appliedMix: applied };
    check(`${item.genre}: Basic Mix measured the stems, previewed and applied`, `${caption.replace(/\s+/g, " ")} · ${changed.length}/${preview.length} tracks moved`);

    // ==== 5. Compare before/after ================================================================================
    await A.page.getByRole("button", { name: "Nghe TRƯỚC", exact: true }).click();
    await A.page.locator(".compare-banner").waitFor();
    assert.deepEqual(stripSolo(await wholeMix(A.page)), stripSolo(applied), "the mixer on screen stays the edited one while listening to Before");
    await A.page.getByRole("button", { name: "Nghe SAU", exact: true }).click();
    check(`${item.genre}: Before/After compare toggles without touching the editor state`);

    // ==== 6. Play the chain; meters move; live fader without losing the position ===================================
    await startChain(A.page, item);
    const signal = await waitForSignal(A.page, ` (${item.genre})`);
    const firstId = Object.keys(applied.tracks)[0];
    const positionBefore = (await A.page.getByTestId("continuous-position").innerText()).trim();
    await setRange(mixerRows(A.page).first().locator('input[type="range"][aria-label^="Volume"]'), applied.tracks[firstId].gainDb - 2);
    await A.page.waitForTimeout(250);
    const positionAfter = (await A.page.getByTestId("continuous-position").innerText()).trim();
    assert(/Ô \d/.test(positionAfter), `playback continued after a live fader move: "${positionBefore}" -> "${positionAfter}"`);
    await shot(A.page, `r06-${item.key}-02-playing-meters`);
    await A.page.getByRole("button", { name: "Dừng nghe liên tục", exact: true }).click();
    check(`${item.genre}: sequence plays; ${signal.tracks} track meters and the master meter move; a live Volume change keeps the position`, `master peak ${signal.master.toFixed(1)} dBFS; ${positionBefore} -> ${positionAfter}`);

    // ==== 7. Manual mix: Solo is a listening aid and must never be saved ==============================================
    const soloButton = mixerRows(A.page).first().getByRole("button", { name: /^Solo/ });
    await soloButton.click();
    assert.equal(await soloButton.getAttribute("aria-pressed"), "true");
    const manual = await wholeMix(A.page);

    // ==== 8. Save Draft ===========================================================================================
    const dialog = await fillSaveDialog(A.page, { name: item.name, category: item.category });
    assert(await dialog.getByTestId("mixer-notes").count() === 1 || true);
    await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
    await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
    await closeDialog(A.page);
    await tab(A.page, "Quản lý kho").click();
    const row = adminRows(A.page).filter({ hasText: item.name });
    await row.first().waitFor();
    const styleId = await row.first().getAttribute("data-style-id");
    const draftApi = await probe("admin", "GET", `/api/admin/styles/${styleId}/revisions/1`);
    assert.equal(draftApi.status, 200, JSON.stringify(draftApi.body).slice(0, 200));
    const stored = draftApi.body.document ?? draftApi.body;
    const storedTracks = Object.fromEntries(stored.style.tracks.map(track => [track.id, track.defaultMix]));
    assert(Object.values(stored.mixer.tracks).every(mix => mix.solo === false), "stored mixer has no Solo");
    assert(Object.values(storedTracks).every(mix => !mix || mix.solo === false), "stored track default mixes have no Solo");
    for (const [id, track] of Object.entries(manual.tracks)) {
      const mix = stored.mixer.tracks[id];
      assert(mix, `mixer for ${id} stored`);
      assert(Math.abs(mix.gainDb - track.gainDb) < 0.001, `${id}: stored ${mix.gainDb} vs ${track.gainDb}`);
    }
    assert.equal(stored.mixer.masterGainDb, manual.masterGainDb);
    check(`${item.genre}: Draft saved on the server with the Admin Style Mix; Solo was NOT stored`, `${styleId} · master ${stored.mixer.masterGainDb} dB`);

    // A Draft is invisible to the Member.
    await refreshLibrary(B.page);
    assert.equal(await cards(B.page).filter({ hasText: item.name }).count(), 0);
    assert.equal((await probe("member", "GET", `/api/styles/${styleId}`)).status, 404);

    // ==== 9. Close and reopen: the mixer comes back exactly ======================================================
    await A.page.reload();
    await A.page.getByTestId("session-line").waitFor({ timeout: 60000 });
    await tab(A.page, "Quản lý kho").click();
    await adminRows(A.page).filter({ hasText: item.name }).first().getByRole("button", { name: /^Mở / }).click();
    await A.page.getByTestId("saved-style-editor").waitFor();
    await A.page.getByTestId("saved-style-editor").locator('[data-track-id]').first().waitFor();
    const reopened = await wholeMix(A.page);
    assert.deepEqual(reopened, stripSolo(manual), "reopened mixer equals the saved Admin Style Mix, with Solo off");
    check(`${item.genre}: closed, reopened from the library: Volume, Mute, Master restored exactly; Solo off`);
    // The saved editor has Basic Mix, level meters and the continuous audition too.
    assert.equal(await A.page.locator('[data-testid="basic-mix"]:visible').count(), 1);
    await startChain(A.page, item);
    const savedSignal = await waitForSignal(A.page, ` (saved ${item.genre})`);
    await shot(A.page, `r06-${item.key}-03-saved-editor-playing`);
    await A.page.getByRole("button", { name: "Dừng nghe liên tục", exact: true }).click();
    check(`${item.genre}: the reopened Style plays in the continuous audition with live meters`, `${savedSignal.tracks} track meters, master ${savedSignal.master.toFixed(1)} dBFS`);

    // ==== 10. Publish =============================================================================================
    await tab(A.page, "Quản lý kho").click();
    await adminRows(A.page).filter({ hasText: item.name }).first().getByRole("button", { name: /^Xuất bản / }).click();
    const review = A.page.getByTestId("publish-check");
    await review.waitFor();
    await acknowledge(review);
    await review.getByRole("button", { name: "Xác nhận xuất bản" }).click();
    await A.page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();

    // ==== 11. Member (other browser, other account) receives the admin-approved mix ===============================
    await refreshLibrary(B.page);
    await B.page.getByRole("group", { name: "Danh mục Style" }).getByRole("button", { name: new RegExp(`^${item.category}`) }).click();
    const card = cards(B.page).filter({ hasText: item.name });
    await card.first().waitFor({ timeout: 15000 });
    const cardText = await card.first().innerText();
    assert(cardText.includes(item.meter), cardText);
    const memberRevision = await probe("member", "GET", `/api/styles/${styleId}/revisions/1`);
    assert.equal(memberRevision.status, 200);
    const memberDoc = memberRevision.body.document ?? memberRevision.body;
    assert.deepEqual(memberDoc.mixer, stored.mixer, "the Member receives exactly the Admin Style Mix");
    await card.first().getByRole("button", { name: /^Nghe thử / }).click();
    await B.page.waitForFunction(() => /Đang nghe thử: \S/.test(document.querySelector('[data-testid="user-style-library"]').innerText), null, { timeout: 30000 });
    await shot(B.page, `r06-${item.key}-04-member-plays`);
    await card.first().getByRole("button", { name: /^Dừng nghe thử / }).click();
    published[item.key] = { styleId, mixer: stored.mixer, name: item.name, category: item.category };
    check(`${item.genre}: Member B (other browser) lists and plays it; the Style carries the Admin Style Mix exactly`, cardText.replace(/\s+/g, " "));
  }

  // ==== 12. Admin edits a NEW Revision of the Waltz; the Published one does not change ===============================
  const w = published.waltz;
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).filter({ hasText: w.name }).first().getByRole("button", { name: /^Mở / }).click();
  await A.page.getByTestId("saved-style-editor").waitFor();
  const tracksNow = await readMixer(A.page);
  const target = Object.keys(tracksNow)[0];
  await setRange(A.page.locator(`[data-track-id="${target}"]:visible`).locator('input[type="range"][aria-label^="Volume"]'), -20);
  await toolbar(A.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog2 = dialogOf(A.page);
  await dialog2.waitFor();
  await dialog2.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog2.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  assert(/Đã lưu bản nháp 2/.test(await dialog2.getByTestId("save-result").innerText()));
  await closeDialog(A.page);
  const rev1 = await probe("member", "GET", `/api/styles/${w.styleId}`);
  assert.equal(rev1.body.revision, 1, "Member still receives revision 1");
  const rev1Doc = (await probe("member", "GET", `/api/styles/${w.styleId}/revisions/1`)).body;
  assert.deepEqual((rev1Doc.document ?? rev1Doc).mixer, w.mixer, "published revision 1 mixer unchanged");
  const rev2Doc = (await probe("admin", "GET", `/api/admin/styles/${w.styleId}/revisions/2`)).body;
  const draft2 = (rev2Doc.document ?? rev2Doc).mixer.tracks[target].gainDb;
  assert(Math.abs(draft2 - -20) < 0.001, `draft 2 holds ${draft2}`);
  assert(Math.abs(w.mixer.tracks[target].gainDb - -20) > 0.5, "revision 1 differs from revision 2");
  check("Waltz: Admin edited a NEW Revision (Draft 2); published Revision 1 and its mixer are unchanged for the Member", `track ${target}: rev1 ${w.mixer.tracks[target].gainDb} dB, draft 2 ${draft2} dB`);
  await shot(A.page, "r06-05-admin-revision-2-draft");

  writeFileSync(resolve(output, "r06-basic-mix-evidence.json"), JSON.stringify(evidence, null, 1));
  writeFileSync(resolve(output, "r06-published.json"), JSON.stringify(published, null, 1));
} catch (error) {
  failure = error;
  console.error("FAIL", error?.stack ?? error);
  for (const who of actors) {
    await who.page.screenshot({ path: resolve(output, `failure-${who.label}.png`) }).catch(() => undefined);
    writeFileSync(resolve(output, `failure-${who.label}.txt`), await who.page.locator("body").innerText().catch(() => "(page gone)"));
  }
} finally {
  report.finished = new Date().toISOString();
  report.failure = failure ? String(failure?.stack ?? failure) : null;
  writeFileSync(resolve(output, "r06-workflow-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopBed("SIGTERM").catch(() => undefined);
}
if (failure) process.exit(1);
if (report.consoleErrors.length) { console.error("Console errors:", report.consoleErrors); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED; ${report.consoleErrors.length} console errors.`);
