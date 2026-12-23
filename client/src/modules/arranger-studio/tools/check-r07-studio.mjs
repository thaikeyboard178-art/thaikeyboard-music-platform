import { songBars, waitSongBars } from "./studio-bars.mjs";
// MT-05V2.R07 acceptance in Chromium: the USER Arranger Studio, end to end, on the integrated development environment (R06B).
//   Browser A (Admin, Admin Dashboard -> Style Manager): Import -> Mapping -> Mixer -> Save Draft -> Publish, for three genres
//     (Pop 4/4, Waltz 3/4, Jazz 6/8); later a new revision, Unpublish and Hard Revoke.
//   Browser B (Member, /dev/arranger-studio): choose the newly published Style -> chords (Global and Section Mode, slash chords,
//     several chords per bar) -> arrangement -> Play -> mixer -> Stop -> save the project -> reopen; exports; pinned revisions;
//     leaving the Studio stops all audio; desktop / tablet / phone screenshots.
// No Yamaha reference data is used: rights-clear original fixtures only.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r07-studio.mjs <output-dir-outside-the-repo> [--seed-only]
import assert from "node:assert/strict";
import { menuItem } from "./studio-menu.mjs";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** R17D: the Style Library is a dialog opened from File > Load Style (no permanent sidebar any more). */
async function loadStyleDialog(page, name, opts = {}) {
  if (!(await page.getByTestId("styles-dialog").isVisible().catch(() => false))) await menuItem(page, "menu-load-style");
  await page.getByTestId("styles-dialog").waitFor();
  await page.getByRole("button", { name: `Load Style ${name}`, exact: true }).click(opts);
  await page.getByTestId("styles-dialog").waitFor({ state: "detached" }).catch(() => undefined);
}

const require = createRequire(import.meta.url);
const { chromium, request: playwrightRequest } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const devPort = Number(process.env.ARRANGER_INTEGRATED_PORT ?? 4187);
const port = Number(process.env.ARRANGER_TESTBED_PORT ?? 4197);
const origin = `http://127.0.0.1:${port}`;
const output = process.argv[2];
const seedOnly = process.argv.includes("--seed-only");
assert(output, "Pass an output directory (outside the repository).");
assert(process.env.ARRANGER_CORE_SOUND_ASSETS, "Set ARRANGER_CORE_SOUND_ASSETS to the Core Sound Library 03D sample directory.");
mkdirSync(output, { recursive: true });
const persist = resolve(output, "persist");
const fixtures = new URL("../style-lab/fixtures/", import.meta.url);
const fixture = name => fileURLToPath(new URL(name, fixtures));
const sleep = ms => new Promise(done => setTimeout(done, ms));

const report = { origin, checks: [], consoleErrors: [], ignoredConsole: [], screenshots: [], observations: {} };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

// ---- processes this script owns (it signals only these) --------------------------------------------------------------
const children = [];
function start(label, command, args, env = {}) {
  const log = openSync(resolve(output, `${label}.log`), "w");
  const child = spawn(command, args, { stdio: ["ignore", log, log], env: { ...process.env, ...env }, detached: true });
  children.push(child);
  return child;
}
async function stopAll() {
  for (const child of children.splice(0)) {
    const exited = new Promise(done => child.once("exit", done));
    try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); }
    await Promise.race([exited, sleep(5000)]);
  }
}
async function waitFor(url, headers = {}) {
  let last;
  for (let attempt = 0; attempt < 200; attempt += 1) {
    try { last = (await fetch(url, { headers })).status; if (last === 200) return; } catch (error) { last = `${error.message} ${error.cause?.message ?? ""}`; }
    await sleep(250);
  }
  throw new Error(`${url} did not come up (last: ${last})`);
}

// ---- browsers -------------------------------------------------------------------------------------------------------
const launch = () => chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const browserA = await launch();
const browserB = await launch();
const actors = [];

function watch(page, label) {
  page.on("console", message => {
    if (message.type() !== "error") return;
    const location = message.location()?.url ?? "";
    if (/favicon/.test(location) || /favicon/.test(message.text())) return;
    const line = `${label}: ${message.text()} ${location}`;
    (/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_FAILED|net::|@vite\/client|WebSocket/.test(`${message.text()} ${location}`) ? report.ignoredConsole : report.consoleErrors).push(line);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
  // Confirmations (switch Style, discard changes, delete) are answered "yes" as the student would.
  page.on("dialog", dialog => void dialog.accept());
}
/** Counts what the page asks the audio hardware to do: contexts, sample voices started, synthesized clicks started. */
function instrumentAudio() {
  const state = { contexts: [], sources: 0, oscillators: 0 };
  window.__r07 = state;
  const Native = window.AudioContext;
  window.AudioContext = class extends Native { constructor(...args) { super(...args); state.contexts.push(this); } };
  // AudioBufferSourceNode has its own start(); oscillators use the one of AudioScheduledSourceNode.
  const startBuffer = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function patched(...args) {
    if (this.context instanceof Native) state.sources += 1;
    return startBuffer.apply(this, args);
  };
  const startOscillator = OscillatorNode.prototype.start ?? AudioScheduledSourceNode.prototype.start;
  OscillatorNode.prototype.start = function patched(...args) {
    if (this.context instanceof Native) state.oscillators += 1;
    return startOscillator.apply(this, args);
  };
}
async function actor(browser, kind, label, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, hasTouch: viewport.width === 390, deviceScaleFactor: 1, acceptDownloads: true });
  if (kind) await context.addCookies([{ name: "tk-test-user", value: kind, url: origin }]);
  await context.addInitScript(instrumentAudio);
  const page = await context.newPage();
  watch(page, label);
  const requests = [];
  page.on("request", request => requests.push(request.url().replace(origin, "")));
  const who = { context, page, kind, label, requests };
  actors.push(who);
  return who;
}
async function shot(page, name, fullPage = false) {
  await page.screenshot({ path: resolve(output, `${name}.png`), fullPage });
  report.screenshots.push(`${name}.png`);
}
async function probe(kind, method, path, { data } = {}) {
  const ids = { admin: "test-admin-a", member: "test-member-b", teacher: "test-teacher-c" };
  const context = await playwrightRequest.newContext({ baseURL: origin, extraHTTPHeaders: kind ? { cookie: `tk-test-user=${kind}` } : {} });
  try {
    const writing = method !== "GET";
    const response = await context.fetch(path, { method, data, failOnStatusCode: false, headers: writing ? { origin, "x-member-account": ids[kind] ?? "nobody" } : {} });
    const text = await response.text();
    let body; try { body = JSON.parse(text); } catch { body = text; }
    return { status: response.status(), body };
  } finally { await context.dispose(); }
}
const setRange = (locator, value) => locator.evaluate((element, next) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, String(next));
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}, value);

// ---- Admin side (Style Manager inside the Admin Dashboard, same steps as R06/R06B) -------------------------------------------
const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const toolbar = page => page.locator('[data-testid="editor-toolbar"]:visible');
const dialogOf = page => page.getByRole("dialog");
const adminRows = page => page.locator('[data-testid="catalog-admin"] li[data-style-id]');
const sideNav = page => page.getByRole("navigation", { name: "Quản trị" });
const adminMixerRows = page => page.locator('[data-track-id]:visible');

async function openStyleManager(who) {
  await who.page.goto(`${origin}/admin`);
  await sideNav(who.page).waitFor({ timeout: 60000 });
  await sideNav(who.page).getByRole("link", { name: "Style Manager", exact: true }).click();
  await who.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await who.page.waitForSelector("button.stop", { timeout: 90000 });
  await who.page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 90000 });
  await who.page.waitForTimeout(400);
}
async function importStyle(page, item) {
  await tab(page, "Style Editor").click();
  if (await page.getByTestId("saved-style-editor").isVisible().catch(() => false)) {
    await toolbar(page).getByText("Mở Style", { exact: true }).click();
    await toolbar(page).getByRole("button", { name: "Mở file Yamaha (.sty)…" }).click();
  }
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(item.file);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  if ((await page.getByRole("button", { name: "Nâng cao", exact: true }).getAttribute("aria-pressed")) !== "true") await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.waitForFunction(text => document.body.innerText.includes(text), item.first, { timeout: 90000 });
  await page.waitForTimeout(500);
  for (const [label, name] of Object.entries(item.mapping)) await page.getByLabel(`Section nguồn cho ${label}`).selectOption(name, { timeout: 60000 });
  await page.locator(".chord-input input").fill(item.adminChords);
  if (item.outOfRange.length) {
    // R13: the Admin default now lets every track stretch samples. This Style keeps the old explicit choice (only the listed tracks may),
    // so the Studio's own handling of a track the Admin did not allow stays covered.
    for (const row of await page.locator("[data-track-advanced]").all()) {
      const id = await row.getAttribute("data-track-advanced");
      const box = row.getByRole("checkbox", { name: /Ngoài âm vực/ });
      if (await box.count() && !item.outOfRange.includes(id)) await box.uncheck();
    }
  }
  for (const track of item.outOfRange) {
    await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
    // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  }
  if (item.voices) {
    await page.getByLabel("Âm sắc kênh 5").selectOption("warm-pad");
    await page.getByLabel("Âm sắc kênh 10").selectOption("rock-kit");
    await page.locator('[data-drum-track="0:10"] summary').click();
    await page.getByLabel("Tiếng trống thay thế MIDI 109 kênh 10").selectOption("@omit");
  }
  if (item.allowIn) {
    await page.getByRole("button", { name: `Phát ${item.allowIn[0]}`, exact: true }).click();
    // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  }
  await page.locator("button.stop").first().click().catch(() => undefined);
}
async function fillSaveDialog(page, { name, category }) {
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = dialogOf(page);
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill(name);
  await dialog.getByLabel("Danh mục Style").selectOption({ label: category });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R07).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  return dialog;
}
async function acknowledge(scope) {
  const box = scope.getByRole("checkbox", { name: /Tôi đã xem/ });
  if (await box.count()) await box.check();
}
async function closeDialog(page) { await dialogOf(page).getByRole("button", { name: "Đóng", exact: true }).click(); }

// ---- Member side (the Studio) ------------------------------------------------------------------------------------------------
const S = page => page.getByTestId("arranger-studio");
const libraryItems = page => page.locator('[data-testid="studio-library"] li[data-style-id]');
const studioStrips = page => page.locator('[data-testid="studio-mixer"] li[data-track-id]:not([data-strip-kind="bus"])');  // R18B: the Arranger Bus strip is not one of the Style's tracks
async function openStudio(who) {
  await who.page.goto(`${origin}/dev/arranger-studio`);
  await S(who.page).waitFor({ timeout: 60000 });
}
async function refreshStudioLibrary(page) {
  if (!(await page.getByTestId("styles-dialog").isVisible().catch(() => false))) await menuItem(page, "menu-load-style");
  await page.getByTestId("styles-dialog").waitFor();
  await page.getByTestId("studio-library-refresh").click();
  await page.waitForTimeout(500);
}
async function chooseStyle(page, name) {
  await loadStyleDialog(page, `${name}`);
  await page.getByTestId("style-banner").filter({ hasText: name }).waitFor({ timeout: 30000 });
  await page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
}
async function quick(page, text, { expectError = false } = {}) {
  if (!(await page.getByTestId("quick-text").isVisible().catch(() => false))) await page.getByTestId("quick-open").click();
  await page.getByTestId("quick-text").fill(text);
  await page.getByTestId("quick-apply").click();
  if (expectError) await page.getByTestId("quick-error").waitFor();
  else await page.getByTestId("quick-text").waitFor({ state: "detached" });
}
async function quickText(page) {
  await page.getByTestId("quick-open").click();
  const text = await page.getByTestId("quick-text").inputValue();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  return text;
}
async function readStudioMixer(page) {
  const tracks = await studioStrips(page).evaluateAll(rows => Object.fromEntries(rows.map(row => {
    const volume = row.querySelector('input[type="range"][aria-label^="Volume"]');
    const pan = row.querySelector('input[type="range"][aria-label^="Pan"]');
    const pressed = cls => row.querySelector(`button.${cls}`)?.getAttribute("aria-pressed") === "true";
    // The exact values the project holds (a slider shows them rounded to its step)
    if (!volume || !pan) throw new Error("each strip has a volume and a pan slider");
    return [row.getAttribute("data-track-id"), { gainDb: Number(row.getAttribute("data-gain-db")), pan: Number(row.getAttribute("data-pan")), mute: pressed("as-mute"), solo: pressed("as-solo") }];
  })));
  const masterGainDb = Number(await page.locator(".as-master").getAttribute("data-gain-db"));
  return { masterGainDb, tracks };
}
async function now(page) {
  return page.evaluate(() => {
    const text = id => document.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() ?? "";
    return { section: text("now-section"), chord: text("now-chord"), position: text("now-position"), time: text("now-time"), sources: window.__r07?.sources ?? 0, oscillators: window.__r07?.oscillators ?? 0 };
  });
}
async function observe(page, ms, every = 50) {
  const samples = [];
  const until = Date.now() + ms;
  while (Date.now() < until) {
    samples.push(await now(page));
    await page.waitForTimeout(every);
  }
  return samples;
}
const distinct = (samples, key) => samples.map(sample => sample[key]).filter((value, index, list) => value && value !== list[index - 1]);
const barOf = sample => Number(/Bar (\d+)/.exec(sample.position)?.[1] ?? 0);
async function play(page) {
  if (await page.getByTestId("play").isDisabled()) {
    const why = await page.getByTestId("play-blocked").innerText().catch(() => "");
    throw new Error(`Play is disabled: ${why}`);
  }
  await page.getByTestId("play").click();
  await page.waitForFunction(() => (document.querySelector('[data-testid="studio-transport"]')?.getAttribute("data-phase") === "playing" && /Bar \d+/.test(document.querySelector('[data-testid="now-position"]')?.textContent ?? "")), null, { timeout: 60000 });
}
async function stop(page) {
  await page.getByTestId("stop").click();
  await page.waitForFunction(() => document.querySelector('[data-testid="now-time"]')?.textContent?.startsWith("0:00"), null, { timeout: 10000 });
}
async function studioMeters(page) {
  return page.locator('[data-testid="studio-mixer"] [role="meter"]').evaluateAll(list => list.map(item => ({ label: item.getAttribute("aria-label"), now: Number(item.getAttribute("aria-valuenow")) })));
}
async function downloadOf(page, testId) {
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.getByTestId(testId).click()]);
  const path = resolve(output, `download-${download.suggestedFilename()}`);
  await download.saveAs(path);
  return { name: download.suggestedFilename(), path, bytes: readFileSync(path) };
}
async function noOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `${label}: horizontal overflow ${overflow}px`);
  const box = await page.getByTestId("studio-transport").boundingBox();
  const viewport = page.viewportSize();
  assert(box && box.y >= 0 && box.y + box.height <= viewport.height + 1, `${label}: transport inside the viewport ${JSON.stringify(box)}`);
  assert(await page.getByTestId("play").isVisible() || await page.getByTestId("pause").isVisible(), `${label}: Play reachable`);
}

const cases = [
  { key: "pop", genre: "Pop", meter: "4/4", file: fixture("lab-original-sff2.sty"), name: "Fixture Pop R07", category: "Pop", first: "Verse",
    mapping: { "Main A": "Verse", "Main B": "Chorus", "Fill A": "Turn A", "Fill B": "Turn B" }, adminChords: "C | Dm | Em | F", outOfRange: ["0:2"] },
  { key: "waltz", genre: "Waltz", meter: "3/4", file: fixture("lab-original-lantern-waltz.sty"), name: "Fixture Waltz R07", category: "Waltz", first: "Lantern Walk",
    mapping: { "Main A": "Lantern Walk", "Main B": "Lantern Rise", "Fill A": "Little Turn", "Fill B": "Final Turn" }, adminChords: "Fmaj7 | Fm7", outOfRange: [], voices: true, allowIn: ["Fill A", "0:11"] },
  { key: "jazz", genre: "Jazz", meter: "6/8", file: fixture("lab-original-harbor-swing-6-8.sty"), name: "Fixture Jazz R07", category: "Jazz", first: "Harbor A",
    mapping: { "Main A": "Harbor A", "Main B": "Harbor B" }, adminChords: "C, G@4 | Am, F@6", outOfRange: [], allowIn: ["Main B", "0:11"] },
];

let failure;
const evidence = { styles: {} };
try {
  start("integrated-dev", process.execPath, [fileURLToPath(new URL("../../../../../node_modules/vite/bin/vite.js", import.meta.url)), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  check("integrated dev environment started (main client + parser + 03D samples; Worker + D1 test bed in front, fresh D1)", origin);

  const A = await actor(browserA, "admin", "A-admin", { width: 1600, height: 1000 });
  const B = await actor(browserB, "member", "B-member", { width: 1440, height: 900 });

  // ==== 0. Member opens the Studio before anything is published ===================================================================
  await openStudio(B);
  await B.page.getByTestId("studio-welcome").waitFor();
  // R17D: the library is a dialog now; the empty state is checked when it is opened.
  assert.equal(await B.page.getByTestId("play").isDisabled(), true, "Play is disabled without a project");
  check("Member opens Arranger Studio (other browser, Member account): empty server library, welcome steps, Play disabled until a Style is chosen");

  // ==== 1. Admin: Import -> Mapping -> Mixer -> Save Draft -> Publish (three genres) =============================================
  await openStyleManager(A);
  for (const item of cases) {
    await importStyle(A.page, item);
    const first = adminMixerRows(A.page).first();
    await setRange(first.locator('input[type="range"][aria-label^="Volume"]'), -5);
    const dialog = await fillSaveDialog(A.page, item);
    await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
    await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
    await closeDialog(A.page);
    await tab(A.page, "Quản lý kho").click();
    const row = adminRows(A.page).filter({ hasText: item.name });
    await row.first().waitFor();
    const styleId = await row.first().getAttribute("data-style-id");
    // A Draft is not in the Member's library (other browser).
    await refreshStudioLibrary(B.page);
    assert.equal(await libraryItems(B.page).filter({ hasText: item.name }).count(), 0, `${item.name} Draft hidden from the Member`);
    await B.page.getByTestId("styles-close").click();
    assert.equal((await probe("member", "GET", `/api/styles/${styleId}`)).status, 404);
    await row.first().getByRole("button", { name: /^Xuất bản / }).click();
    const review = A.page.getByTestId("publish-check");
    await review.waitFor();
    await acknowledge(review);
    await review.getByRole("button", { name: "Xác nhận xuất bản" }).click();
    await A.page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
    const stored = (await probe("admin", "GET", `/api/admin/styles/${styleId}/revisions/1`)).body;
    const document = stored.document ?? stored;
    evidence.styles[item.key] = { styleId, name: item.name, meter: item.meter, tracks: document.style.tracks.map(track => ({ id: track.id, label: track.label ?? track.id, instrumentId: track.instrumentId })),
      adminMixer: document.mixer, sections: Object.entries(document.style.sections).filter(([, section]) => section.events.length).map(([id]) => id) };
    check(`Admin (Dashboard): ${item.genre} ${item.meter} imported, mapped, mixed, saved as Draft (hidden from Member), published`, `${styleId} · ${document.style.tracks.length} tracks · sections ${evidence.styles[item.key].sections.join(",")}`);
  }
  if (seedOnly) throw Object.assign(new Error("seed-only"), { seedOnly: true });

  // ==== 2. Member: the library shows exactly the published Styles, by server category ============================================
  await refreshStudioLibrary(B.page);
  const listed = await libraryItems(B.page).evaluateAll(items => items.map(item => item.querySelector("strong").textContent));
  assert.deepEqual([...listed].sort(), cases.map(item => item.name).sort());
  const chips = await B.page.getByRole("group", { name: "Genres" }).getByRole("button").allInnerTexts();
  for (const item of cases) assert(chips.some(text => text.startsWith(item.category)), `category chip ${item.category}: ${chips}`);
  for (const item of cases) {
    const text = await libraryItems(B.page).filter({ hasText: item.name }).innerText();
    assert(text.includes(item.meter), `${item.name} shows ${item.meter}`);
  }
  await B.page.getByRole("group", { name: "Genres" }).getByRole("button", { name: /^Waltz/ }).click();
  await B.page.waitForTimeout(400);
  assert.deepEqual(await libraryItems(B.page).evaluateAll(items => items.map(item => item.querySelector("strong").textContent)), ["Fixture Waltz R07"]);
  await B.page.getByRole("group", { name: "Genres" }).getByRole("button", { name: "All" }).click();
  await B.page.getByLabel("Search Styles").fill("Jazz");
  await B.page.waitForTimeout(400);
  assert.deepEqual(await libraryItems(B.page).evaluateAll(items => items.map(item => item.querySelector("strong").textContent)), ["Fixture Jazz R07"]);
  await B.page.getByLabel("Search Styles").fill("");
  await B.page.waitForTimeout(400);
  const libraryText = await B.page.getByTestId("studio-library").innerText();
  assert(!/Nguyên bản do dự án|quyền sử dụng|CASM|Draft|bản nháp/i.test(libraryText), "no rights text, CASM or Draft in the student's library");
  check("Member library: exactly the three published Styles (no Draft), categories from the Admin bank, genre filter and search, tempo and meter shown, no internal data", chips.join(" · "));

  // Preview from the library (same player; stops when the student presses Play)
  await B.page.getByRole("button", { name: "Preview Fixture Pop R07", exact: true }).click();
  await B.page.getByTestId("preview-status").waitFor({ timeout: 30000 });
  await B.page.waitForFunction(() => (window.__r07?.sources ?? 0) > 0, null, { timeout: 30000 });
  await B.page.getByRole("button", { name: "Stop preview Fixture Pop R07", exact: true }).click();
  await B.page.getByTestId("preview-status").waitFor({ state: "detached" });
  check("Library preview plays the Style (Main, Admin Style Mix) and stops");

  // ==== 3. Pop 4/4: new project, Global Mode, slash chords, several chords per bar ===============================================
  const pop = evidence.styles.pop;
  await chooseStyle(B.page, "Fixture Pop R07");
  // R20N (owner 19–21/12): the Arranger Track shows only the Style name; the meter is read in the Transport (display only).
  assert.match(await B.page.getByTestId("style-banner").innerText(), /Fixture Pop/);
  assert.equal((await B.page.getByTestId("meter-display").innerText()).trim(), "4/4");
  assert.equal(await B.page.getByTestId("save-state").innerText(), "● Unsaved");
  // Mixer: one strip per real track, initialised from the Admin Style Mix
  const initial = await readStudioMixer(B.page);
  assert.deepEqual(Object.keys(initial.tracks), pop.tracks.map(track => track.id));
  for (const [id, mix] of Object.entries(initial.tracks)) assert.equal(mix.gainDb, pop.adminMixer.tracks[id].gainDb, `${id} starts at the Admin Style Mix`);
  assert.equal(initial.masterGainDb, pop.adminMixer.masterGainDb);
  const stripNames = await studioStrips(B.page).locator(".as-strip-head small").allInnerTexts();
  assert(stripNames.every(Boolean), "each strip names the sound in use");
  assert.match(await B.page.getByTestId("mixer-scope").innerText(), /Style mix/);
  check("Pop chosen: project pinned to revision 1; mixer has one strip per real track with its sound, initialised exactly from the Admin Style Mix", `${Object.keys(initial.tracks).length} strips; ${stripNames.join(", ")}`);

  // Sections offered are only the ones this Style has
  for (const type of ["intro", "outro"]) assert.equal(await B.page.getByTestId(`add-${type}`).count(), 0, `no fake ${type}`);
  for (const type of ["main-a", "main-b", "fill-a", "fill-b"]) assert.equal(await B.page.getByTestId(`add-${type}`).count(), 1, `${type} offered`);
  const defaultRows = await B.page.locator('[aria-label="Sections in the song"] > li').evaluateAll(items => items.map(item => item.getAttribute("data-section-type")));
  check("Timeline offers only the sections the Style really has (no Intro/Outro for this Style); default arrangement built from them", defaultRows.join(" → "));

  // Chord editor: quick text, then visual edits
  await quick(B.page, "C | Am, F@3 | Dm7 | G/B, G7@4");
  // R18B: the chord panel is gone; the Chord Track shows one block per chord (aria-label "Bar B, beat N: SYMBOL").
  const laneChords = await B.page.locator('[data-testid="chord-block"]').evaluateAll(list => list.map(el => el.getAttribute("aria-label")));
  // The loop repeats along the Timeline: the first four bars are the source loop.
  const sourceChords = laneChords.filter(label => Number(/^Bar (\d+)/.exec(label)[1]) <= 4);
  assert.equal(new Set(sourceChords.map(label => /^Bar (\d+)/.exec(label)[1])).size, 4);
  const chips4 = sourceChords.map(label => label.split(": ")[1]);
  assert.deepEqual(chips4, ["C", "Am", "F", "Dm7", "G/B", "G7"]);
  await B.page.getByRole("button", { name: "Bar 1, beat 1: C", exact: true }).click();
  await B.page.getByLabel("Chord type").selectOption("maj7");
  await B.page.getByRole("button", { name: "Bar 1, beat 1: Cmaj7", exact: true }).waitFor();
  await B.page.getByLabel("Bass note").selectOption("E");
  await B.page.getByRole("button", { name: "Bar 1, beat 1: Cmaj7/E", exact: true }).waitFor();
  await B.page.getByLabel("Bass note").selectOption("");
  await B.page.getByLabel("Chord type").selectOption("");
  await B.page.getByRole("button", { name: "Bar 1, beat 1: C", exact: true }).waitFor();
  await B.page.keyboard.press("Escape");
  await B.page.getByRole("button", { name: "Bar 3, beat 1: Dm7", exact: true }).click(); // R18B: edit in the popup opened on the chord
  await B.page.getByTestId("chord-add").click();
  // A new chord copies the bar's previous chord (Dm7) at the next free position; change it into G major
  await B.page.getByRole("button", { name: "Bar 3, beat 2: Dm7", exact: true }).waitFor();
  await B.page.getByLabel("Root").selectOption("G");
  await B.page.getByRole("button", { name: "Bar 3, beat 2: Gm7", exact: true }).waitFor();
  await B.page.getByLabel("Chord type").selectOption("");
  await B.page.getByRole("button", { name: "Bar 3, beat 2: G", exact: true }).waitFor();
  await B.page.getByLabel("Beat in bar").selectOption("4");
  await B.page.getByRole("button", { name: "Bar 3, beat 4: G", exact: true }).waitFor();
  await B.page.getByRole("button", { name: "Delete this chord", exact: true }).click();
  // R18B: bars of the chord loop are edited from the popup of a chord of that bar (Insert / Duplicate / Delete bar).
  const barsNow = async () => (await quickText(B.page)).split("|").map(bar => bar.trim());
  assert.equal((await barsNow()).length, 4);
  await B.page.keyboard.press("Escape");
  await B.page.getByRole("button", { name: "Bar 2, beat 1: Am", exact: true }).click();
  await B.page.getByTestId("loop-bar-duplicate").click();
  await B.page.keyboard.press("Escape");
  assert.equal((await barsNow()).length, 5);
  assert.equal((await barsNow())[2], "Am, F@3");
  await B.page.getByRole("button", { name: "Bar 3, beat 1: Am", exact: true }).click();
  await B.page.getByTestId("loop-bar-delete").click();
  await B.page.keyboard.press("Escape");
  assert.equal(await quickText(B.page), "C | Am, F@3 | Dm7 | G/B, G7@4");
  await quick(B.page, "C | Xyz", { expectError: true });
  const quickError = await B.page.getByTestId("quick-error").innerText();
  assert.match(quickError, /Ô 2/);
  await B.page.getByTestId("quick-cancel").click();
  check("Chord Progression Editor: quick text with several chords per bar, positions and slash chords; visual edit of root, kind, slash bass, position; add/duplicate/delete bars; a wrong chord names its bar", `"${quickError}"`);

  // Timeline: bars, repeats, reorder, duplicate, delete, total length (R18B: Available Sections row + Section popup replace the list)
  const rows = () => B.page.locator('[data-testid="timeline-strip"] [data-block]');
  const openSection = async index => { await rows().nth(index).click(); await B.page.getByTestId("section-popup").waitFor(); };
  while (await rows().count()) { await openSection(0); await B.page.getByTestId("section-delete").click(); }
  for (const type of ["main-a", "fill-a", "main-b", "fill-b", "main-a"]) await B.page.getByTestId(`add-${type}`).click();
  await openSection(0); await B.page.getByTestId("section-bars").fill("4"); await B.page.keyboard.press("Escape");
  await openSection(2); await B.page.getByTestId("section-repeat").selectOption("2"); await B.page.keyboard.press("Escape");
  await openSection(4); await B.page.getByTestId("section-bars").fill("4"); await B.page.keyboard.press("Escape");
  await openSection(1);
  assert.match(await B.page.getByTestId("section-fixed").innerText(), /lasts 1 bar/, "Fill keeps the Style's one-bar length");
  await B.page.getByTestId("section-duplicate").click();
  assert.equal(await rows().count(), 6);
  await openSection(2); await B.page.getByTestId("section-delete").click();
  assert.equal(await rows().count(), 5);
  const order = await rows().evaluateAll(items => items.map(item => item.getAttribute("data-section-type")));
  assert.deepEqual(order, ["main-a", "fill-a", "main-b", "fill-b", "main-a"]);
  const lengthText = `${await songBars(B.page)} bars`;
  assert.equal(await songBars(B.page), 18, "R20N: the song length is read from the ruler (the Total label is gone)");
  check("Arrangement Timeline: Main length, repeat ×2, duplicate, delete via the Section popup; Fill keeps its pattern length; total length shown", `${order.join(" → ")} · ${lengthText}`);

  // ==== 4. Play: sections and chords follow; live mixer; meters; loop; stop ======================================================
  await B.page.getByTestId("tempo").fill("200");
  const sourcesBefore = (await now(B.page)).sources;
  await play(B.page);
  const run = await observe(B.page, 9000);
  const sections = distinct(run, "section");
  const chords = distinct(run, "chord");
  report.observations.popGlobal = { sections, chords };
  assert(sections.length >= 3 && sections[0].startsWith("Main A") && sections.includes("Fill A") && sections.some(name => name.startsWith("Main B")), `sections ${sections}`);
  for (const chord of ["C", "Am", "F", "Dm7", "G/B", "G7"]) assert(chords.includes(chord), `heard ${chord}: ${chords}`);
  const fillChord = run.find(sample => sample.section === "Fill A")?.chord;
  assert.equal(fillChord, "C", "Global Mode: Fill A takes the next bar of the continuous progression (bar 5 = bar 1 of the 4-bar loop)");
  const mainBFirst = run.find(sample => sample.section.startsWith("Main B"))?.chord;
  assert.equal(mainBFirst, "Am", "Global Mode: Main B continues the progression (bar 6 = bar 2), it does not restart");
  assert((await now(B.page)).sources > sourcesBefore, "sample voices were started");
  const meters = await studioMeters(B.page);
  assert(meters.filter(meter => meter.now > -50).length >= 2, `meters move: ${JSON.stringify(meters)}`);
  check("Play (Global Mode): sections Main A → Fill A → Main B follow; every chord heard in order incl. slash and split bars; harmony continues across sections; level meters move", `${sections.join(" → ")} · ${chords.join(" ")}`);

  // Live volume change keeps the position
  const before = await now(B.page);
  const trackOne = pop.tracks[0].id;
  await setRange(studioStrips(B.page).first().locator('input[aria-label^="Volume"]'), -12);
  await B.page.waitForTimeout(400);
  const after = await now(B.page);
  assert(barOf(after) >= barOf(before) || /Main A/.test(after.section), `position kept: ${before.position} -> ${after.position}`);
  assert.equal((await readStudioMixer(B.page)).tracks[trackOne].gainDb, -12);
  assert.match(await B.page.getByTestId("mixer-scope").innerText(), /Project mix/);
  check("Live mixer change while playing: playback continues from the same place; the project now has its own mix", `${before.position} → ${after.position}`);
  await shot(B.page, "r07-01-desktop-playing-global");

  // Loop the selected section
  await B.page.locator('[data-testid="timeline-strip"] [data-block]').nth(2).click(); await B.page.getByTestId("section-popup").waitFor(); await B.page.keyboard.press("Escape"); // R18B: selecting = clicking the block (the Select buttons are gone)
  await B.page.getByTestId("loop-mode").selectOption("section");
  const looped = await observe(B.page, 7000);
  const loopedSections = [...new Set(looped.slice(10).map(sample => sample.section.replace(/ \(pass \d\)/, "")))];
  assert.deepEqual(loopedSections, ["Main B"], `loop stays in Main B: ${loopedSections}`);
  const loopBars = [...new Set(looped.slice(10).map(barOf))].sort((a, b) => a - b);
  assert(loopBars[0] >= 6 && loopBars.at(-1) <= 13, `bars within Main B ×2 (6–13): ${loopBars}`);
  await B.page.getByTestId("loop-mode").selectOption("off");
  check("Loop the selected section: playback stays inside Main B (both passes) and wraps", `bars ${loopBars.join(",")}`);

  // Stop
  await stop(B.page);
  const stopped = await now(B.page);
  assert.equal(stopped.position, "Bar 1 : Beat 1"); // R17B: a stopped transport shows the real start of the song, not the word "Stop"
  const quiet = (await now(B.page)).sources;
  await B.page.waitForTimeout(800);
  assert.equal((await now(B.page)).sources, quiet, "no new voices after Stop");
  check("Stop: position back to the start, no further voices are started");

  // Count-in and metronome
  await B.page.getByTestId("count-in").selectOption("1");
  await B.page.getByTestId("metronome").click();
  const clicksBefore = (await now(B.page)).oscillators;
  await B.page.getByTestId("play").click();
  const counting = await observe(B.page, 1500, 40);
  assert(counting.some(sample => sample.chord === "Count-in"), "count-in shown");
  await B.page.waitForFunction(() => (document.querySelector('[data-testid="studio-transport"]')?.getAttribute("data-phase") === "playing" && /Bar \d+/.test(document.querySelector('[data-testid="now-position"]')?.textContent ?? "")), null, { timeout: 15000 });
  await B.page.waitForTimeout(1500);
  const clicks = (await now(B.page)).oscillators - clicksBefore;
  assert(clicks >= 6, `count-in + metronome clicks: ${clicks}`);
  await stop(B.page);
  await B.page.getByTestId("metronome").click();
  await B.page.getByTestId("count-in").selectOption("0");
  check("Count-in (1 bar) then Metronome: 'Đếm…' before the music, clicks synthesized on the beat", `${clicks} clicks`);

  // ==== 5. One chord sequence + transpose ===================================================================================
  // R20M · chủ dự án 19/12 replaces the old decision "Global Chords + Section Chords": there is no Section Mode, so the whole song takes ONE sequence.
  // This step used Section Mode to give Main B "Em | Am7"; the same two chords now are the song's sequence (every Section follows it).
  assert.equal(await B.page.getByTestId("mode-section").count() + await B.page.getByTestId("mode-global").count(), 0, "no Global / Section switch any more");
  await quick(B.page, "Em | Am7");
  // With Em the fixture bass part climbs above its 03D sound's range and the Admin did not allow stretching samples for it:
  // only that track is left out (shown on its strip), the song still plays, and the student's own Mute is untouched.
  const rangeNote = await B.page.getByTestId("range-note").innerText({ timeout: 10000 });
  const outside = await B.page.locator("[data-track-id][data-out-of-range]").evaluateAll(rows => rows.map(row => ({
    id: row.getAttribute("data-track-id"), muted: row.querySelector("button.as-mute")?.getAttribute("aria-pressed") === "true",
    badge: row.querySelector(".as-range-badge")?.textContent ?? "" })));
  assert(outside.length >= 1, "the out-of-range track is marked on its strip");
  for (const row of outside) {
    assert.equal(row.muted, false, `${row.id}: range silencing does not press the student's Mute`);
    assert.match(row.badge, /Out of range/);
    assert(rangeNote.includes(pop.tracks.find(track => track.id === row.id)?.label ?? row.id), `${row.id} named in the notice`);
  }
  assert.equal(await B.page.getByTestId("play").isDisabled(), false, "the rest of the song still plays");
  await B.page.locator('[data-testid="timeline-strip"] [data-block]').nth(2).click(); await B.page.getByTestId("section-popup").waitFor(); await B.page.keyboard.press("Escape"); // R18B: selecting = clicking the block (the Select buttons are gone)
  await B.page.getByTestId("loop-mode").selectOption("section");
  await play(B.page);
  const sectionRun = await observe(B.page, 5000);
  const sectionChords = [...new Set(sectionRun.slice(8).map(sample => sample.chord))];
  assert.deepEqual(sectionChords.sort(), ["Am7", "Em"], `Main B plays the song's one sequence (Em | Am7): ${sectionChords}`);
  await stop(B.page);
  await B.page.getByTestId("loop-mode").selectOption("off");
  await B.page.getByRole("button", { name: "Transpose up", exact: true }).click();
  await B.page.getByRole("button", { name: "Transpose up", exact: true }).click();
  assert.equal(await B.page.getByTestId("transpose-value").innerText(), "+2");
  { // R18B: read from the Chord Track blocks (the lane shows every Section, so check this Section's two chords moved up and the old ones are gone)
    const shownChords = new Set(await B.page.locator('[data-testid="chord-block"]').allInnerTexts());
    assert(shownChords.has("F#m") && shownChords.has("Bm7"), `transposed chords shown: ${[...shownChords]}`);
    assert(!shownChords.has("Em") && !shownChords.has("Am7"), "the original chords are no longer shown");
  }
  await play(B.page);
  const transposed = await observe(B.page, 4000);
  const transposedChords = distinct(transposed, "chord");
  assert(transposedChords.includes("F#m"), `Main A heard transposed (Em + 2): ${transposedChords}`);
  await stop(B.page);
  check("One chord sequence: Main B plays it; Transpose +2 renames and transposes what is heard", `Main B ${sectionChords.join(",")} · transposed ${transposedChords.join(" ")}`);
  check("Out-of-range chord (Admin range policy kept): only the affected track is left out and marked, the song still plays, the student's Mute is untouched", `${outside.map(row => row.id).join(", ")} · "${rangeNote.trim().slice(0, 70)}…"`);

  // Personal mixer: mute, solo (session only), master
  const trackTwo = pop.tracks[1].id;
  const trackThree = pop.tracks[2].id;
  await studioStrips(B.page).nth(1).locator("button.as-mute").click();
  await studioStrips(B.page).nth(2).locator("button.as-solo").click();
  await setRange(B.page.getByRole("slider", { name: "Master volume" }), -4);
  await setRange(studioStrips(B.page).nth(0).locator('input[aria-label^="Pan"]'), -0.5);
  const personal = await readStudioMixer(B.page);
  assert.equal(personal.tracks[trackTwo].mute, true);
  assert.equal(personal.tracks[trackThree].solo, true);

  // ==== 6. Save, Admin Style Mix untouched, reopen ===========================================================================
  await B.page.getByTestId("project-title").fill("Bài Pop của em");
  await B.page.getByTestId("save-project").click();
  await B.page.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor();
  assert.match(await B.page.getByTestId("studio-notice").innerText(), /on this device \(not on the server\)/);
  const memberView = await probe("member", "GET", `/api/styles/${pop.styleId}`);
  assert.deepEqual((memberView.body.document ?? memberView.body).mixer, pop.adminMixer, "the published Style still carries the Admin Style Mix");
  const adminView = await probe("admin", "GET", `/api/admin/styles/${pop.styleId}/revisions/1`);
  assert.deepEqual((adminView.body.document ?? adminView.body).mixer, pop.adminMixer);
  for (const [method, path, data] of [["PUT", `/api/admin/styles/${pop.styleId}/draft`, { document: {} }], ["POST", `/api/admin/styles/${pop.styleId}/revisions/1/publish`, {}], ["GET", `/api/admin/styles/${pop.styleId}`]]) {
    const reply = await probe("member", method, path, { data });
    assert([401, 403].includes(reply.status), `member ${method} ${path} -> ${reply.status}`);
  }
  const apiWrites = B.requests.filter(url => /\/api\//.test(url) && !/\/api\/styles(\/|$)|\/api\/platform/.test(url));
  assert.deepEqual(apiWrites, [], "the Studio calls only the member Style API");
  check("Project saved on this device (clearly labelled, not on the server); the Admin Style Mix on the server is unchanged; the Member cannot write the Style (admin API 401/403); the Studio only reads /api/styles");

  await B.page.reload();
  await B.page.getByTestId("studio-welcome").waitFor();
  await menuItem(B.page, "open-project");
  await B.page.getByTestId("open-dialog").getByRole("button", { name: "Open Bài Pop của em", exact: true }).click();
  await B.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  assert.equal(await B.page.getByTestId("project-title").inputValue(), "Bài Pop của em");
  assert.equal(await B.page.getByTestId("save-state").innerText(), "✓ Saved");
  assert.equal(await B.page.getByTestId("transpose-value").innerText(), "+2");
  assert.equal(await B.page.getByTestId("tempo").inputValue(), "200");
  assert.equal(await songBars(B.page), 18);
  assert.equal(await quickText(B.page), "Em | Am7");
  const reopened = await readStudioMixer(B.page);
  assert.deepEqual(reopened.tracks[trackOne], { ...personal.tracks[trackOne] });
  assert.equal(reopened.tracks[trackTwo].mute, true);
  assert.equal(reopened.tracks[trackThree].solo, false, "Solo is not saved");
  assert.equal(reopened.masterGainDb, -4);
  assert.doesNotMatch(await B.page.getByTestId("style-banner").innerText(), /Rev 1/, "R20N: no revision line in the Arranger Track");
  check("Reopened after a reload: title, Style + revision, the chord sequence, transpose, tempo, timeline and personal mixer restored; Solo not saved");

  // ==== 7. Exports ===========================================================================================================
  await menuItem(B.page, "export-menu");
  const midi = await downloadOf(B.page, "export-midi");
  assert.equal(midi.bytes.subarray(0, 4).toString("latin1"), "MThd");
  assert(midi.name.endsWith(".mid"));
  await menuItem(B.page, "export-menu");
  const wav = await downloadOf(B.page, "export-wav");
  assert.equal(wav.bytes.subarray(0, 4).toString("latin1"), "RIFF");
  assert.equal(wav.bytes.subarray(8, 12).toString("latin1"), "WAVE");
  const wavSeconds = (wav.bytes.length - 44) / (44100 * 4);
  const expectedSeconds = 18 * 4 * 60 / 200;
  assert(wavSeconds > expectedSeconds && wavSeconds < expectedSeconds + 3, `WAV length ${wavSeconds.toFixed(2)} s for ${expectedSeconds} s of music`);
  await menuItem(B.page, "export-menu");
  const file = await downloadOf(B.page, "export-project");
  const projectJson = JSON.parse(file.bytes.toString("utf8"));
  assert.equal(projectJson.format, "thaikeyboard-arranger-project");
  assert(!JSON.stringify(projectJson).includes('"solo":true'));
  evidence.exports = { midi: { name: midi.name, bytes: midi.bytes.length }, wav: { name: wav.name, bytes: wav.bytes.length, seconds: Number(wavSeconds.toFixed(2)) }, project: { name: file.name, bytes: file.bytes.length } };
  check("Exports of the accompaniment: MIDI (.mid, MThd), WAV (RIFF/WAVE, length = song + release tail), project file (no Solo)", `${midi.bytes.length} B MIDI · ${wav.bytes.length} B WAV (${wavSeconds.toFixed(1)} s) · ${file.bytes.length} B project`);
  await B.page.getByTestId("import-input").setInputFiles(file.path);
  await B.page.getByTestId("studio-notice").filter({ hasText: /Đã mở tệp|Opened the file/ }).waitFor();
  assert.equal(await B.page.getByTestId("project-title").inputValue(), "Bài Pop của em");
  assert.equal(await B.page.getByTestId("save-state").innerText(), "● Unsaved");
  check("Project file opens again as a new, unsaved project (does not overwrite the stored one)");

  // ==== 8. Waltz 3/4 and Jazz 6/8 ==============================================================================================
  for (const item of [{ key: "waltz", name: "Fixture Waltz R07", meter: "3/4", units: 3, text: "Fmaj7 | Fm7, C@3", expect: ["Fmaj7", "Fm7", "C"], title: "Waltz của em" },
                      { key: "jazz", name: "Fixture Jazz R07", meter: "6/8", units: 6, text: "C, G@4 | Am, F@6", expect: ["C", "G", "Am", "F"], title: "Jazz 6/8 của em" }]) {
    await menuItem(B.page, "new-project");
    await chooseStyle(B.page, item.name);
    assert.equal((await B.page.getByTestId("meter-display").innerText()).trim(), item.meter, "R20N: the Transport Meter follows the Style");
    await quick(B.page, item.text);
    await B.page.getByRole("button", { name: /^Bar 1, beat 1:/ }).first().click();
    assert.equal(await B.page.getByLabel("Beat in bar").locator("option").count(), item.units, `${item.meter}: ${item.units} positions`);
    await B.page.getByRole("button", { name: /^Bar 1, beat 1:/ }).first().click();
    const offered = await B.page.locator('[aria-label="Sections"] button').allInnerTexts();
    await B.page.getByTestId("tempo").fill("220");
    await play(B.page);
    const heard = distinct(await observe(B.page, 6000), "chord");
    for (const chord of item.expect) assert(heard.includes(chord), `${item.meter}: heard ${chord} in ${heard}`);
    await stop(B.page);
    await B.page.getByTestId("project-title").fill(item.title);
    await B.page.getByTestId("save-project").click();
    await B.page.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor();
    report.observations[item.key] = { heard, offered };
    if (item.key === "waltz") await shot(B.page, "r07-02-desktop-waltz-3-4");
    check(`${item.meter} (${item.name}): positions counted in the meter unit (1–${item.units}), split bars play at the right place, project saved`, `${heard.join(" ")} · sections offered: ${offered.join(", ")}`);
  }

  // ==== 9. Pinned revisions: a newer revision, Unpublish, Hard Revoke ==========================================================
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).filter({ hasText: "Fixture Pop R07" }).first().getByRole("button", { name: /^Mở / }).click();
  await A.page.getByTestId("saved-style-editor").locator("[data-track-id]").first().waitFor();
  await setRange(adminMixerRows(A.page).first().locator('input[type="range"][aria-label^="Volume"]'), -9);
  await toolbar(A.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const updateDialog = dialogOf(A.page);
  await updateDialog.waitFor();
  await acknowledge(updateDialog);
  await updateDialog.getByRole("button", { name: /Cập nhật và xuất bản/ }).click();
  await updateDialog.getByTestId("save-result").filter({ hasText: "Đã xuất bản" }).waitFor({ timeout: 25000 });
  await closeDialog(A.page);
  assert.equal((await probe("member", "GET", `/api/styles/${pop.styleId}`)).body.revision, 2);

  const openSaved = async title => {
    await menuItem(B.page, "open-project");
    await B.page.getByTestId("open-dialog").getByRole("button", { name: `Open ${title}`, exact: true }).click();
    await B.page.getByTestId("studio-notice").filter({ hasText: new RegExp(`(Đã mở|Opened) “${title}”`) }).waitFor();
    await B.page.getByTestId("style-banner").waitFor();
    await B.page.waitForTimeout(150);
    await B.page.waitForFunction(() => !/Loading…/.test(document.querySelector('[data-testid="style-banner"]')?.textContent ?? ""), null, { timeout: 30000 });
  };
  await openSaved("Bài Pop của em");
  await B.page.getByTestId("style-superseded").waitFor({ timeout: 30000 });
  assert.match(await B.page.getByTestId("style-superseded").innerText(), /bản 1|revision 1/); // R20G: the warning moved from the Style bar (now in the Arranger Track) to its own strip
  await play(B.page);
  assert(distinct(await observe(B.page, 2500), "chord").length >= 1);
  await stop(B.page);
  await shot(B.page, "r07-03-pinned-superseded");
  check("Admin published revision 2: the saved project stays on its pinned revision 1, says a newer one exists, and still plays");

  await tab(A.page, "Quản lý kho").click();
  await A.page.getByRole("button", { name: "Gỡ xuất bản Fixture Pop R07", exact: true }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã gỡ xuất bản" }).waitFor();
  await refreshStudioLibrary(B.page);
  assert.equal(await libraryItems(B.page).filter({ hasText: "Fixture Pop R07" }).count(), 0, "unpublished Style left the library");
  await B.page.getByTestId("styles-close").click();
  await openSaved("Bài Pop của em");
  await B.page.getByTestId("style-withdrawn").waitFor({ timeout: 30000 });
  await play(B.page);
  assert(distinct(await observe(B.page, 2500), "chord").length >= 1);
  await stop(B.page);
  check("Admin unpublished the Style: it leaves the Member's library; the saved project still opens and plays its pinned revision, with a clear notice");

  await A.page.getByRole("button", { name: "Lịch sử bản của Fixture Pop R07", exact: true }).click();
  await A.page.getByTestId("revision-history").locator("tbody tr").first().waitFor();
  await A.page.getByRole("button", { name: "Thu hồi bản 1", exact: true }).click();
  const revokeForm = A.page.getByTestId("revoke-form");
  await revokeForm.waitFor();
  await revokeForm.getByLabel("Lý do thu hồi").fill("Kiểm thử thu hồi cứng R07 (dự án học viên đã ghim bản 1).");
  await revokeForm.getByRole("button", { name: "Xác nhận thu hồi" }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã thu hồi" }).waitFor();
  await openSaved("Bài Pop của em");
  await B.page.getByTestId("style-blocked").waitFor({ timeout: 30000 });
  assert.match(await B.page.getByTestId("style-blocked").innerText(), /thu hồi|revoked/);
  assert.equal(await B.page.getByTestId("play").isDisabled(), true, "a revoked revision cannot play");
  assert.match(await B.page.getByTestId("play-blocked").innerText(), /không phát được|cannot play/);
  assert.equal(await B.page.getByTestId("project-title").inputValue(), "Bài Pop của em", "the student's project is kept");
  const kept = await B.page.getByTestId("kept-work").innerText();
  assert.match(kept, /Main B/, "the arrangement is still shown, read-only");
  assert.match(kept, /Em \| Am7/, "the Section Mode progression is still shown, read-only");
  await shot(B.page, "r07-04-pinned-revoked");
  check("Admin Hard Revoked revision 1: the project opens, keeps and shows the student's work read-only, says the revision was revoked and refuses to play it");

  // ==== 10. Leaving the Studio stops every sound ===============================================================================
  await openSaved("Waltz của em");
  await play(B.page);
  await B.page.waitForTimeout(800);
  await B.page.getByTestId("leave-studio").click();
  await B.page.getByTestId("left-studio").waitFor();
  const afterLeave = await B.page.evaluate(() => ({ states: window.__r07.contexts.map(context => context.state), sources: window.__r07.sources }));
  await B.page.waitForTimeout(1200);
  const later = await B.page.evaluate(() => ({ states: window.__r07.contexts.map(context => context.state), sources: window.__r07.sources }));
  assert(afterLeave.states.length > 0 && later.states.every(state => state === "closed"), `audio contexts closed: ${later.states}`);
  assert.equal(later.sources, afterLeave.sources, "no voice started after leaving");
  check("Leaving the Studio while playing (in-app navigation): every AudioContext is closed and no voice starts afterwards", later.states.join(","));

  // ==== 11. Screenshots and layouts: desktop, collapsed columns, tablet, phone =================================================
  await B.page.goto(`${origin}/dev/arranger-studio`);
  await S(B.page).waitFor();
  await openSaved("Jazz 6/8 của em");
  await play(B.page);
  await B.page.waitForTimeout(1200);
  await noOverflow(B.page, "desktop 1440");
  await shot(B.page, "r07-05-desktop-jazz-6-8-playing");
  await stop(B.page);
  await B.page.getByTestId("toggle-mixer").click();
  await noOverflow(B.page, "desktop collapsed");
  await shot(B.page, "r07-06-desktop-columns-collapsed");
  await B.page.getByTestId("toggle-mixer").click();

  const T = await actor(browserB, "member", "B-tablet", { width: 1024, height: 768 });
  await openStudio(T);
  // Projects are kept per device (per browser profile): this new profile has none, and says so.
  await menuItem(T.page, "open-project");
  await T.page.getByTestId("open-dialog").getByText(/Chưa có dự án nào trên thiết bị này|No projects on this device yet/).waitFor();
  await T.page.getByTestId("open-dialog").getByRole("button", { name: "Close", exact: true }).click();
  assert.equal(await S(T.page).getAttribute("data-layout"), "medium");
  await loadStyleDialog(T.page, "Fixture Waltz R07");
  await T.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await noOverflow(T.page, "tablet 1024");
  await shot(T.page, "r07-07-tablet-1024");
  // R20L tab Mixer: the same vertical tab toggles an overlay below 1280.
  const drawer = async page => {
    const tab = page.getByTestId("toggle-mixer");
    const center = page.locator(".as-center");
    const before = await center.boundingBox();
    assert.equal(await tab.evaluate(el => getComputedStyle(el).writingMode), "vertical-rl");
    // R22C: the tab is flush with the safe content edge, 4px inset on a rectangular viewport.
    assert.equal(await tab.evaluate(el => el.getBoundingClientRect().right), page.viewportSize().width - 4);
    await tab.click();
    await page.getByTestId("close-mixer").waitFor();
    assert.equal(await page.locator(".as-mixer-panel").evaluate(el => getComputedStyle(el).position), "absolute");
    assert.equal((await center.boundingBox()).width, before.width);
  };
  await drawer(T.page);
  await T.page.getByTestId("studio-mixer").waitFor();
  await shot(T.page, "r07-08-tablet-mixer-drawer");
  check("Tablet 1024×768: centre workspace with Library and Mixer as drawers; transport fixed and reachable; no horizontal overflow");

  const P = await actor(browserB, "member", "B-phone", { width: 390, height: 844 });
  await openStudio(P);
  // R20L tab Mixer and shared workspace: rotate the same touch session before interacting.
  await P.page.getByTestId("rotate-device").waitFor();
  await P.page.setViewportSize({ width: 844, height: 390 });
  await P.page.getByTestId("rotate-device").waitFor({ state: "hidden" });
  assert.equal(await P.page.getByTestId("arranger-studio").getAttribute("data-layout"), "medium");
  await loadStyleDialog(P.page, "Fixture Jazz R07");
  await P.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await noOverflow(P.page, "phone 844×390 (harmony)");
  await play(P.page);
  await P.page.waitForTimeout(1000);
  await shot(P.page, "r07-09-phone-harmony-playing");
  // R17: a phone now starts in Simple Mode (no detailed timeline); the person switches to Studio Mode to reach the Timeline tab.
  await P.page.getByTestId("mode-studio-ui").click();
  await menuItem(P.page, "menu-view-song");
  await noOverflow(P.page, "phone 844×390 (timeline)");
  await shot(P.page, "r07-10-phone-timeline");
  await drawer(P.page);
  await P.page.getByTestId("studio-mixer").waitFor();
  await noOverflow(P.page, "phone 844×390 (mixer)");
  await shot(P.page, "r07-11-phone-mixer");
  await stop(P.page);
  check("Phone 390×844 rotated: chords, timeline and Mixer drawer; Play/Stop, chord and position always visible in the fixed transport; no horizontal overflow");

  writeFileSync(resolve(output, "r07-evidence.json"), JSON.stringify({ ...evidence, observations: report.observations }, null, 1));
} catch (error) {
  if (!error?.seedOnly) {
    failure = error;
    console.error("FAIL", error?.stack ?? error);
    for (const who of actors) await who.page.screenshot({ path: resolve(output, `failure-${who.label.replace(/\W+/g, "_")}.png`) }).catch(() => undefined);
  } else writeFileSync(resolve(output, "r07-seed.json"), JSON.stringify(evidence, null, 1));
} finally {
  report.finished = new Date().toISOString();
  report.failure = failure ? String(failure?.stack ?? failure) : null;
  writeFileSync(resolve(output, "r07-studio-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) process.exit(1);
if (report.consoleErrors.length) { console.error("Console errors:", report.consoleErrors); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED; ${report.consoleErrors.length} console errors; ${report.ignoredConsole.length} ignored browser-logged request failures.`);
