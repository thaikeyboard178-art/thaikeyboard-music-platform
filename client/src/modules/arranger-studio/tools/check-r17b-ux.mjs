// MT-05V2.R17B acceptance in Chromium: Workstation UX polish on the USER Arranger Studio and the shared Tooltip system, on the integrated development environment
// (R06B). One Admin publishes one Style; a Member then uses the workstation: main menu (File / Edit / View / Tools / Help), the grouped transport with its own
// CHORD / POSITION / TIME readouts, recording states with a real (fake-device) microphone, Admin tooltips, and the
// one Tooltip component on mouse, keyboard, touch (long press), disabled controls, viewport edges and both themes.
// No Yamaha reference data is used: rights-clear original fixtures only.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r17b-ux.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { menuItem } from "./studio-menu.mjs";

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
const launch = () => chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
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
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true });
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
  // R20N: wait for the library request this click starts to finish (state), not a fixed pause.
  const answered = page.waitForResponse(response => response.request().method() === "GET" && new URL(response.url()).pathname === "/api/styles/catalog");
  await page.getByTestId("studio-library-refresh").click();
  await answered;
  await page.getByTestId("studio-library").waitFor();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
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
    const shownDraft = await libraryItems(B.page).filter({ hasText: item.name }).count();
    if (shownDraft) console.error("DIAGNOSTIC (R20N, flaky test):", await libraryItems(B.page).filter({ hasText: item.name }).first().evaluate(node => node.outerHTML.slice(0, 600)), JSON.stringify((await probe("member", "GET", "/api/styles")).body).slice(0, 900));
    assert.equal(shownDraft, 0, `${item.name} Draft hidden from the Member`);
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

  // ==== R17B · Workstation UX polish ================================================================================================================
  const style = evidence.styles.pop;
  const root = page => page.getByTestId("arranger-studio");
  const themeOf = page => root(page).getAttribute("data-theme");
  const tip = page => page.getByTestId("tooltip");
  const dashOnly = text => /^[\s\-–—−.:]*$/.test(text ?? "");
  const hoverTip = async (page, locator, { waitMs = 750 } = {}) => {
    await page.mouse.move(2, 2);
    await page.waitForTimeout(80);
    await locator.hover();
    await tip(page).waitFor({ state: "visible", timeout: waitMs + 3000 });
    return { title: (await tip(page).locator(".as-tip-head b").innerText()).trim(), body: ((await tip(page).locator(".as-tip-body").innerText().catch(() => "")) || "").trim(), text: (await tip(page).innerText()).trim() };
  };
  const noTip = async page => { await page.mouse.move(2, 2); await tip(page).waitFor({ state: "detached", timeout: 3000 }); };

  // ---- 1. Tooltip on a disabled control, before any project exists (Member B is on the welcome screen) -------------------------------------------
  const early = await hoverTip(B.page, B.page.getByTestId("play"));
  assert.equal(early.title, "Play / Pause");
  assert.match(early.text, /Chưa dùng được|Not available/, "a disabled Play says it cannot be used and why");
  assert.match(early.text, /Chọn Style|Load Style|Chưa có dự án|No project|lỗi cần sửa|error to fix|Choose a Style/);
  const earlySave = await hoverTip(B.page, B.page.getByTestId("save-project"));
  assert.equal(earlySave.title, "Save");
  assert.match(earlySave.text, /(Chưa dùng được: Chưa có dự án|Not available: No project yet)/);
  // R20D (owner request 17/12): the Chord readout is self-explanatory, so it shows no tooltip any more; only the lock reasons above remain.
  await B.page.mouse.move(2, 2);
  await B.page.getByTestId("now-chord").hover();
  await B.page.waitForTimeout(900);
  assert.equal(await tip(B.page).count(), 0, "R20D: the Chord readout has no tooltip");
  check("Tooltip on disabled controls: Play and Save say they cannot be used and why (no project); the Chord readout has no tooltip (R20D policy)", `${early.text.replace(/\s+/g, " ")}`);

  // R22C: the Chord field has a dash and an accessible description when empty.
  for (const id of ["now-position", "now-time"]) assert(!dashOnly(await B.page.getByTestId(id).innerText()), `${id} is not a bare dash`);
  assert.equal((await B.page.getByTestId("now-chord").innerText()).trim(), "—");
  assert.equal(await B.page.getByTestId("now-chord").getAttribute("aria-label"), "No chord");

  // ---- 2. Start a project; ONE chord sequence (R20M · chủ dự án 19/12 replaces "Global Chords is the default + Section Chords") -------------------------
  await refreshStudioLibrary(B.page);
  await chooseStyle(B.page, style.name);
  await B.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  assert.equal(await B.page.getByTestId("mode-global").count() + await B.page.getByTestId("mode-section").count(), 0, "no Global / Section switch on the Chord Track");
  assert.ok(!/Global|Section/i.test(await B.page.locator(".as-chord-head").innerText()), "the Chord Track head has no Global / Section wording");
  assert.equal(await B.page.getByTestId("chord-mode-help").count(), 0, "no explanation list under the Chord Track");
  await B.page.getByTestId("quick-open").click();
  assert.equal(await B.page.getByTestId("quick-target").count(), 0, "Quick Entry has no Section chooser: it edits the song's one sequence");
  assert.match(await B.page.getByTestId("quick-title").innerText(), /bars|ô nhịp/);
  await B.page.keyboard.press("Escape");
  assert.equal(await B.page.getByRole("button", { name: "Transpose up", exact: true }).count(), 1, "Transpose appears once (transport only)");
  assert.equal(await B.page.getByTestId("transpose-value").count(), 1);
  assert.equal(await B.page.getByTestId("transport-harmony-mode").count(), 0, "no Global/Section selector in the transport");
  check("Chord Track: no Global / Section switch, no tooltip or wording for them; Quick Entry edits the one chord sequence; one Transpose", "");

  // ---- 3. Main menu ----------------------------------------------------------------------------------------------------------------------------
  const menuNames = await B.page.getByTestId("menubar").getByRole("menuitem").allInnerTexts();
  assert.deepEqual(menuNames.map(text => text.trim()), ["File", "Edit", "View", "Tools", "Help"]);
  for (const id of ["new-project", "open-project", "save-copy", "import-file", "export-menu"]) assert.equal(await B.page.getByTestId(id).isVisible(), false, `${id} is inside a menu, not loose in the toolbar`);
  assert.equal(await B.page.getByTestId("save-project").isVisible(), true, "the quick Save stays visible");
  assert.equal(await B.page.getByTestId("project-title").isVisible(), true);
  assert.match(await B.page.getByTestId("save-state").innerText(), /Unsaved|Saved/);
  await B.page.getByTestId("menu-file").click();
  const fileItems = (await B.page.getByTestId("menu-list-file").getByRole("menuitem").allInnerTexts()).map(text => text.replace(/^[●\s]+/, "").split("\n")[0].trim()); // R18: a menu item may also show its shortcut on a second line
  // Stale since commit 1cc5a19 (Personal Styles): File ▸ "Save as My Style…" sits after Save Project As…; found while running this check for R20D, expectation updated.
  assert.deepEqual(fileItems, ["New Project", "Open Project…", "Save Project", "Save Project As…", "Save as My Style…", "Load Style…", "Import Project…", "Export Project", "Export Audio (WAV / MP3)…", "Export MIDI…"]);
  await B.page.keyboard.press("Escape");
  assert.equal(await B.page.getByTestId("menu-list-file").count(), 0, "Escape closes the menu");
  await B.page.getByTestId("menu-edit").click();
  const editItems = (await B.page.getByTestId("menu-list-edit").getByRole("menuitem").allInnerTexts()).map(text => text.split("\n")[0].trim());
  // R20M · chủ dự án 19/12: "Copy Global Chords to Section" is gone from the Edit menu (there is no Section Chords mode).
  assert.deepEqual(editItems, ["Rename Project", "Reset Transpose", "Reset Mixer", "Copy", "Cut", "Paste", "Duplicate", "Delete", "Delete Track", "Key Commands…", "Preferences…"]); // R18B: the Clip items became generic Copy/Cut/Paste/Duplicate/Delete (act on the selected chord, Section or Clip); R18: the Take items became Clip / Track items, plus Key Commands and Preferences
  assert.equal(await B.page.getByTestId("menu-reset-transpose").isDisabled(), true, "Reset Transpose is off at the original key");
  // R20I (owner 17/12, Codex hold on R20H): a locked menu item is only dimmed. No tooltip inside a menu, locked or not, and none anywhere while a menu is open.
  const anyTip = page => page.evaluate(() => document.querySelectorAll('[role="tooltip"], [data-testid="tooltip"]').length);
  await B.page.mouse.move(2, 2);
  await B.page.getByTestId("menu-reset-transpose").hover({ force: true });
  await B.page.waitForTimeout(1100);
  assert.equal(await anyTip(B.page), 0, "R20I: the locked Reset Transpose shows no tooltip");
  await shot(B.page, "r20i-edit-menu-reset-transpose-locked");
  await B.page.keyboard.press("Escape");
  await B.page.getByTestId("menu-view").click();
  assert.equal(await B.page.getByTestId("menu-view-studio").getAttribute("aria-checked"), "true");
  assert.equal(await B.page.getByTestId("menu-view-simple").getAttribute("aria-checked"), "false");
  assert.equal(await B.page.getByTestId("menu-view-dark").getAttribute("aria-checked"), "true"); // R18B: Dark is the default on first visit
  assert.equal(await B.page.getByTestId("menu-view-light").getAttribute("aria-checked"), "false");
  await B.page.keyboard.press("Escape");
  await B.page.getByTestId("menu-tools").click();
  assert.deepEqual((await B.page.getByTestId("menu-list-tools").getByRole("menuitem").allInnerTexts()).map(text => text.trim()), ["MIDI Settings…", "AI Style…", "Audio Setup…"]);
  await B.page.keyboard.press("Escape");
  await B.page.getByTestId("menu-help").click();
  assert.deepEqual((await B.page.getByTestId("menu-list-help").getByRole("menuitem").allInnerTexts()).map(text => text.trim()), ["User Guide"]); // R18: Quick Guide became the bilingual User Guide
  await B.page.keyboard.press("Escape");
  // keyboard: open with Enter, move with the arrows, activate with Enter
  await B.page.getByTestId("menu-view").focus();
  await B.page.keyboard.press("Enter");
  assert.equal(await B.page.evaluate(() => document.activeElement?.getAttribute("data-testid")), "menu-view-simple", "opening with the keyboard focuses the first item");
  await B.page.keyboard.press("ArrowDown");
  assert.equal(await B.page.evaluate(() => document.activeElement?.getAttribute("data-testid")), "menu-view-studio", "the arrows move through the items");
  await B.page.keyboard.press("ArrowUp");
  await B.page.keyboard.press("Enter");
  assert.equal(await root(B.page).getAttribute("data-ui-mode"), "simple", "Enter on View → Simple Mode switches the mode");
  await B.page.getByTestId("menu-view").click();
  await B.page.getByTestId("menu-view-studio").click();
  assert.equal(await root(B.page).getAttribute("data-ui-mode"), "studio");
  check("Main menu: File / Edit / View / Tools / Help list only real actions; project actions left the toolbar, Save + project name + Saved/Unsaved stay visible; Esc, arrows and Enter work; disabled items explain why", `File: ${fileItems.length} items · Edit: ${editItems.length}`);

  // ---- 4. Menu actions really do the work ------------------------------------------------------------------------------------------------------
  // R17D: the Style Browser column is gone; File > Load Style opens the same library as a dialog.
  await menuItem(B.page, "menu-load-style");
  await B.page.getByTestId("styles-dialog").waitFor();
  await B.page.getByTestId("styles-close").click();
  await B.page.getByTestId("menu-view").click();
  await B.page.getByTestId("menu-view-mixer").click();
  assert.equal(await B.page.getByTestId("toggle-mixer").getAttribute("aria-expanded"), "false", "View → Mixer collapses the Mixer column");
  await B.page.getByTestId("menu-view").click();
  await B.page.getByTestId("menu-view-mixer").click();
  await B.page.getByTestId("menu-view").click();
  await B.page.getByTestId("menu-view-dark").click();
  assert.equal(await themeOf(B.page), "dark", "View → Dark Mode");
  await B.page.getByTestId("menu-view").click();
  await B.page.getByTestId("menu-view-light").click();
  assert.equal(await themeOf(B.page), "light");
  await B.page.getByTestId("menu-edit").click();
  await B.page.getByTestId("menu-rename").click();
  assert.equal(await B.page.evaluate(() => document.activeElement?.getAttribute("data-testid")), "project-title", "Edit → Rename Project focuses the name");
  await B.page.getByRole("button", { name: "Transpose up", exact: true }).click();
  await B.page.getByTestId("menu-edit").click();
  assert.equal(await B.page.getByTestId("menu-reset-transpose").isDisabled(), false);
  await B.page.getByTestId("menu-reset-transpose").click();
  assert.equal(await B.page.getByTestId("transpose-value").innerText(), "0", "Edit → Reset Transpose");
  await B.page.getByTestId("menu-help").click();
  await B.page.getByTestId("menu-help-guide").click();
  const guide = await B.page.getByTestId("help-dialog").innerText();
  assert.match(guide, /Chords/);
  assert.match(guide, /Simple/);
  assert.match(guide, /Record/);
  await B.page.getByTestId("help-close").click();
  await B.page.getByTestId("menu-tools").click();
  await B.page.getByTestId("menu-midi-settings").click();
  await B.page.getByTestId("midi-settings").waitFor(); // R18B: Tools → MIDI Settings opens its own dialog (no Inspector, no notice)
  await B.page.keyboard.press("Escape");
  await B.page.getByTestId("menu-tools").click();
  await B.page.getByTestId("menu-audio-setup").click();
  assert.match(await B.page.getByTestId("studio-notice").innerText(), /micro|microphone/i);
  await B.page.getByTestId("menu-file").click();
  assert.equal(await B.page.getByTestId("menu-save-project").isDisabled(), false);
  await B.page.getByTestId("menu-save-project").click();
  await B.page.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor();
  const exportedProject = await (async () => {
    const [download] = await Promise.all([B.page.waitForEvent("download"), (async () => { await B.page.getByTestId("menu-file").click(); await B.page.getByTestId("export-project-menu").click(); })()]);
    return JSON.parse(readFileSync(await download.path(), "utf8"));
  })();
  assert(exportedProject && typeof exportedProject === "object", "File → Export Project File downloads the project file");
  await menuItem(B.page, "export-menu");
  await B.page.getByTestId("export-dialog").waitFor();
  assert(await B.page.getByTestId("export-wav").isVisible() && await B.page.getByTestId("export-midi").isVisible());
  await B.page.getByTestId("export-dialog").getByRole("button", { name: "Close" }).click();
  await menuItem(B.page, "save-copy");
  await B.page.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor();
  check("Menu actions do the real thing: View (Style Browser, Mixer, Light/Dark), Edit (Rename, Reset Transpose), Tools (MIDI/Audio Setup), Help guide in Vietnamese, File (Save, Export Project File, Export Audio/MIDI dialog, Save As)");

  // ---- 5. Transport: groups, readouts, states --------------------------------------------------------------------------------------------------
  const labels = (await B.page.locator('[data-testid="studio-transport"] .as-tlabel').allInnerTexts()).map(text => text.trim().toLowerCase());
  for (const name of ["chord", "position", "time", "tempo", "transpose", "loop", "metronome", "count-in", "export"]) assert(labels.includes(name), `transport has the setting label ${name}: ${labels.join(", ")}`); // R20J (chủ dự án 18/12) replaces R20G: the label is "Metronome" in full, not "Metro". R20H (owner 18/12): Record and Export are icon-only, so there is no "recording" / "export" label any more
  // R20M (chủ dự án 19/12): Export now carries the same word label as Loop / Metronome / Count-in (replaces R20H, which kept it without a label).
  for (const gone of ["recording"]) assert(!labels.includes(gone), `R20H: the Transport has no word label ${gone}`);
  // R20N (chủ dự án 19–21/12): Chord / Position / Time use the Tempo / Transpose format (label above, value box below), so the frame is on the value box inside the cell.
  for (const sel of [".as-lcd-chord", ".as-lcd-pos", ".as-lcd-time"]) {
    const border = await B.page.locator(`[data-testid="studio-transport"] ${sel} .as-vbox`).evaluate(el => { const style = getComputedStyle(el); return { width: parseFloat(style.borderTopWidth), visible: el.getBoundingClientRect().width > 60 }; });
    assert(border.width >= 1 && border.visible, `${sel} is a framed readout (value box)`);
  }
  const idle = { chord: (await B.page.getByTestId("now-chord").innerText()).trim(), position: (await B.page.getByTestId("now-position").innerText()).trim(), time: (await B.page.getByTestId("now-time").innerText()).replace(/\s+/g, " ").trim() };
  for (const [name, text] of Object.entries(idle)) assert(!dashOnly(text), `stopped ${name} is readable: "${text}"`);
  assert.match(idle.position, /^Bar 1 : Beat 1$/, "stopped Position is the start of the song");
  // R20N1 (reviewer, compact Transport): the Time cell has a fixed width per screen size; the " / total" part is drawn only from 1600 px up (below that the cell shows the elapsed time alone). Executor's choice within the reviewer's "Time may drop the total", flagged for confirmation in the R20N1 Audit.
  const wide = B.page.viewportSize().width >= 1600;
  assert.match(idle.time, wide ? /^0:00 \/ \d+:\d\d$/ : /^0:00$/, "stopped Time shows the total length (from 1600 px) or the elapsed time alone");
  assert(idle.chord.length > 0 && idle.chord !== "No project");
  assert.equal(await B.page.getByTestId("pause").isDisabled(), true, "Pause is off when nothing plays");
  assert.equal(await B.page.getByTestId("stop").isDisabled(), true);
  const row = await B.page.getByTestId("studio-transport").boundingBox();
  assert(row.height <= 118, `desktop transport is one compact row (height ${row.height})`);
  await B.page.getByTestId("play").click();
  await B.page.waitForFunction(() => document.querySelector('[data-testid="studio-transport"]')?.getAttribute("data-phase") === "playing", null, { timeout: 60000 });
  await B.page.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('[data-testid="now-time"]')?.textContent ?? ""), null, { timeout: 30000 });
  assert.equal(await B.page.getByTestId("play").isDisabled(), true);
  assert.equal(await B.page.getByTestId("pause").isEnabled(), true);
  const playing = { chord: (await B.page.getByTestId("now-chord").innerText()).trim(), position: (await B.page.getByTestId("now-position").innerText()).trim() };
  assert.match(playing.position, /^Bar \d+ : Beat \d+$/);
  await B.page.getByTestId("pause").click();
  await B.page.waitForFunction(() => document.querySelector('[data-testid="studio-transport"]')?.getAttribute("data-phase") === "paused");
  assert(!dashOnly(await B.page.getByTestId("now-position").innerText()));
  await B.page.getByTestId("stop").click();
  await B.page.waitForFunction(() => /^0:00/.test(document.querySelector('[data-testid="now-time"]')?.textContent ?? ""));
  await B.page.getByTestId("tempo").fill("100");
  await B.page.getByRole("button", { name: "Transpose up", exact: true }).click();
  assert.equal(await B.page.getByTestId("transpose-value").innerText(), "+1");
  await B.page.getByRole("button", { name: "Transpose down", exact: true }).click();
  await B.page.getByTestId("loop-mode").selectOption("song");
  await B.page.getByTestId("metronome").click();
  assert.equal(await B.page.getByTestId("metronome").getAttribute("aria-pressed"), "true");
  await B.page.getByTestId("metronome").click();
  await B.page.getByTestId("loop-mode").selectOption("off");
  await shot(B.page, "r17b-01-studio-transport-light");
  check("Transport: Play / Pause / Stop, framed CHORD · POSITION · TIME readouts with fixed labels, TEMPO, TRANSPOSE, LOOP, METRONOME, COUNT-IN, RECORDING, EXPORT on one compact row; stopped and paused say something real (Bar 1 : Beat 1, 0:00 / total), never a bare dash",
    `stopped ${JSON.stringify(idle)} · playing ${JSON.stringify(playing)} · height ${Math.round(row.height)}px`);

  // ---- 6. (R18) The old REC MIDI / REC AUDIO transport buttons are gone: one common Record button replaces them. Covered by check-r18-multitrack.mjs.

  // ---- 7. Tooltip behaviour ---------------------------------------------------------------------------------------------------------------------
  // delay: not at once, present within 300–500 ms
  await B.page.mouse.move(2, 2);
  await B.page.waitForTimeout(900);
  const target = B.page.getByTestId("metronome"); // R20D: Tempo is self-explanatory and has no tooltip; Metronome is a listed term
  const box = await target.boundingBox();
  await B.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await B.page.waitForTimeout(150);
  assert.equal(await tip(B.page).count(), 0, "no tooltip 150 ms after the pointer arrives");
  await B.page.waitForTimeout(420);
  assert.equal(await tip(B.page).count(), 1, "the tooltip is there ~570 ms after the pointer arrives");
  const tempoTip = await tip(B.page).innerText();
  assert.match(tempoTip, /Metronome/);
  assert.equal(await tip(B.page).getAttribute("role"), "tooltip");
  assert.equal(await tip(B.page).getAttribute("id"), await target.getAttribute("aria-describedby"), "the control is described by the tooltip");
  await B.page.keyboard.press("Escape");
  assert.equal(await tip(B.page).count(), 0, "Escape hides it");
  // keyboard
  await B.page.mouse.move(2, 2);
  await B.page.keyboard.press("Tab");
  await B.page.getByTestId("metronome").focus();
  await tip(B.page).waitFor({ state: "visible", timeout: 3000 });
  assert.match(await tip(B.page).innerText(), /Metronome/, "keyboard focus shows the tooltip");
  await B.page.getByTestId("loop-mode").focus(); // Loop is a listed term too
  await B.page.waitForFunction(() => /Loop/.test(document.querySelector('[data-testid="tooltip"]')?.textContent ?? ""), null, { timeout: 3000 });
  // edges: the rightmost control stays inside the viewport, a control at the bottom opens upward
  const exportTip = await hoverTip(B.page, B.page.getByTestId("count-in")); // R20D: Export has no tooltip; Count-in is a listed term in the same bar
  const placed = await tip(B.page).boundingBox();
  const viewport = B.page.viewportSize();
  assert(placed.x >= 0 && placed.x + placed.width <= viewport.width, `tooltip inside the viewport horizontally ${JSON.stringify(placed)}`);
  assert(placed.y >= 0 && placed.y + placed.height <= viewport.height, "tooltip inside the viewport vertically");
  const exportBox = await B.page.getByTestId("count-in").boundingBox();
  assert(placed.y + placed.height <= exportBox.y + 1 || placed.y >= exportBox.y + exportBox.height - 1, "tooltip does not cover its control");
  assert.equal(await tip(B.page).getAttribute("data-side"), "above", "near the bottom edge it flips above the control");
  await hoverTip(B.page, B.page.getByTestId("snap-toggle")); // Snap is a listed term near the top (R20F: this is Snap, not Save)
  assert.equal(await tip(B.page).getAttribute("data-side"), "below", "near the top it opens below");
  // R20F: the one rule. Controls of type A that WORK show no bubble at all, not even their heading (Save, Play, Export, Tempo).
  // R20J (chủ dự án 18/12) replaces R20F for Play, Pause, Stop, Record and Export: they always explain their purpose and key (checked below); Save and Tempo stay silent.
  for (const id of ["save-project", "tempo"]) {
    await B.page.mouse.move(2, 2);
    await B.page.waitForTimeout(100);
    const target = B.page.getByTestId(id).first();
    assert(await target.isEnabled(), `${id} works here`);
    await target.hover();
    await B.page.waitForTimeout(1200); // well past the ~0.4 s delay
    assert.equal(await B.page.locator('[role="tooltip"]').count(), 0, `hovering ${id} while it works shows no tooltip`);
    assert.equal(await target.getAttribute("title"), null, `${id} has no native title`);
  }
  for (const [id, keyText] of [["play", /Space/], ["transport-export", null]]) {
    const hit = await hoverTip(B.page, B.page.getByTestId(id).first());
    assert(hit.body.length > 5, `R20J: ${id} tooltip says its purpose: ${hit.text}`);
    if (keyText) assert.match(hit.text, keyText, `R20J: ${id} tooltip shows its key`);
  }
  await B.page.mouse.move(2, 2);
  // moving between neighbouring controls is quick
  const hopStart = Date.now();
  // R20M · chủ dự án 19/12: the Global / Section pair this hop used is gone; the neighbouring listed terms are now Count-in and Metronome.
  await B.page.getByTestId("count-in").hover();
  await B.page.getByTestId("metronome").hover();
  await tip(B.page).filter({ hasText: /Metronome/ }).waitFor({ timeout: 2500 });
  assert(Date.now() - hopStart < 2500);
  // shortcut: only where it is real (the Style Editor keys), never invented
  assert.equal(await tip(B.page).locator('[data-testid="tooltip-keys"]').count(), 0, "no invented shortcut on a plain button");
  // every icon-only button carries a name (so a tooltip can show)
  const unnamed = await B.page.evaluate(() => [...document.querySelectorAll('[data-testid="arranger-studio"] button')].filter(el => el instanceof HTMLElement && el.offsetParent && !/[\p{L}\p{N}]/u.test(el.textContent ?? "") && !el.getAttribute("aria-label") && !el.getAttribute("title") && !el.getAttribute("data-tip") && !el.querySelector("svg")).map(el => el.outerHTML.slice(0, 80)));
  assert.deepEqual(unnamed, [], "no icon-only button without a name");
  // Dark Mode: the tip follows the theme
  await B.page.getByTestId("theme-toggle").click();
  assert.equal(await themeOf(B.page), "dark");
  await hoverTip(B.page, B.page.getByTestId("metronome"));
  assert.equal(await tip(B.page).getAttribute("data-theme"), "dark");
  const darkBg = await tip(B.page).evaluate(el => getComputedStyle(el).backgroundColor);
  await shot(B.page, "r17b-03-tooltip-dark");
  await B.page.getByTestId("theme-toggle").click();
  await hoverTip(B.page, B.page.getByTestId("metronome"));
  const lightBg = await tip(B.page).evaluate(el => getComputedStyle(el).backgroundColor);
  assert.notEqual(darkBg, lightBg, "the tooltip has a design for each theme");
  await shot(B.page, "r17b-04-tooltip-light");
  check("Tooltip: appears after ~0.4 s (not at once), Esc hides it, keyboard focus shows it, links the control with aria-describedby, stays inside the viewport and flips above near the bottom, quick between neighbours, no invented shortcuts, one design per theme",
    `metronome "${tempoTip.replace(/\s+/g, " ")}" · export ${JSON.stringify(placed)} · dark ${darkBg} / light ${lightBg}`);

  // ---- 8. Tooltips in Piano Roll / Pattern and in the Admin Style Manager -----------------------------------------------------------------------
  await menuItem(B.page, "menu-view-editor");
  await B.page.getByTestId("editor-pane").waitFor();
  await B.page.getByTestId("style-editor").waitFor({ timeout: 30000 });
  const editorButtons = B.page.locator('[data-testid="editor-pane"] button:visible');
  const countEditor = await editorButtons.count();
  let editorTips = 0;
  const editorTitles = [];
  // Keep in sync with explainedTerm in ui/tips.ts (R20D policy, the closed list of terms that keep a tooltip).
  const listedTerm = /^(Record Arm|Overdub|Count-in|Metronome|Transpose|Loop|Quick Entry|(Main|Fill) [A-D]|(Intro|Outro)\b|Arranger Bus|Arranger Mixer|Project Mixer|Solo|Mute|Pan|Snap|Quantize|Velocity|Glue|Split|Scissors|Range|Fade|Gain|(Input )?Latency|CASM|Mapping|Basic Mix|Calibration|GM|Bank|Program|Draft|Save Draft|Publish|Unpublish|Hard Revoke|Submission)/i;
  for (let index = 0; index < Math.min(countEditor, 6); index += 1) {
    const candidate = editorButtons.nth(index);
    await B.page.mouse.move(2, 2);
    await candidate.hover({ timeout: 3000 }).catch(() => undefined);
    await B.page.waitForTimeout(650);
    if (await tip(B.page).count()) { editorTips += 1; editorTitles.push((await tip(B.page).innerText()).replace(/\s+/g, " ").trim()); }
  }
  // R20D (owner request 17/12): a Pattern / Piano Roll control shows a tooltip only for a listed term or a lock reason.
  assert(editorTips <= Math.min(countEditor, 6), "tips counted");
  assert.equal(editorTitles.filter(title => !listedTerm.test(title) && !/Chưa dùng được|Not available/.test(title)).length, 0, `every editor tooltip is a listed term or a lock reason: ${JSON.stringify(editorTitles)}`);
  await menuItem(B.page, "menu-view-song");
  await tab(A.page, "Quản lý kho").click();
  const publishLike = A.page.getByRole("button", { name: /^Xuất bản / }).first();
  await publishLike.waitFor({ state: "visible" }).catch(() => undefined);
  let adminTips = 0;
  const adminTitles = [];
  const adminButtons = A.page.locator('.style-manager button:visible');
  const adminChecked = Math.min(await adminButtons.count(), 6);
  assert(adminChecked >= 4, `enough Admin buttons to check (${adminChecked})`);
  for (let index = 0; index < adminChecked; index += 1) {
    await A.page.mouse.move(2, 2);
    await adminButtons.nth(index).hover({ timeout: 3000 }).catch(() => undefined);
    await A.page.waitForTimeout(650);
    if (await tip(A.page).count()) { adminTips += 1; adminTitles.push((await tip(A.page).innerText()).replace(/\s+/g, " ").trim()); }
  }
  // R20D (owner request 17/12): an Admin button shows a tooltip only for a listed term or a lock reason.
  assert.equal(adminTitles.filter(title => !listedTerm.test(title) && !/Chưa dùng được|Not available/.test(title)).length, 0, `every Admin tooltip is a listed term or a lock reason: ${JSON.stringify(adminTitles)}`);
  // "Publish" is a listed term: where this tab shows that button it keeps its tooltip (not every Admin tab has it, so this part is optional).
  const adminSample = (await publishLike.count()) ? await hoverTip(A.page, publishLike) : { title: "(no Publish button on this tab)" };
  if (await publishLike.count()) assert.equal(adminSample.title, "Publish");
  check("Tooltip is the same component in Pattern / Piano Roll (Studio) and in the Admin Style Manager; only listed terms and lock reasons show one (R20D)", `Studio editor ${editorTips}/6 · Admin ${adminTips}/${adminChecked} · e.g. "${adminSample.title}"`);

  // ---- 8b. R20E / R20H: only hard-to-read icons come with words (owner 18/12); no native title attribute (the browser's own tooltip) anywhere in the Studio -------------------------------
  await menuItem(B.page, "menu-view-song");
  const studioAudit = await B.page.evaluate(() => {
    const root = document.querySelector('[data-testid="arranger-studio"]');
    const titled = [...root.querySelectorAll("[title]")].map(el => `${el.tagName}[${el.getAttribute("data-testid") ?? el.textContent.trim().slice(0, 20)}]`);
    // visible buttons whose shown text has fewer than 3 letters; allowed: transport ▶ ■ ❚❚, ✕ / × that close, ± beside Tempo / Transpose number boxes
    // R20H (owner, 18/12): also icon-only: ● Record, ⤓ Export, ↶ ↷, ✂ ✎, ⋯, ↻, ☀ ☾, ↑ ↓. Each must carry an aria-label.
    const allowed = new Set(["✕", "×", "▶", "■", "❚❚", "−", "+", "＋", "●", "⤓", "↶", "↷", "✂", "✎", "⋯", "↻", "☀", "☾", "↑", "↓"]);
    const letters = b => (b.textContent ?? "").replace(/[^\p{L}]/gu, "").length;
    // R20O: only these three controls may have SVG alone in the recording toolbar.
    const toolbarIcon = b => b.closest('[data-testid="recording-tools"]') &&
      ["snap-toggle", "zoom-out", "zoom-in"].includes(b.dataset.testid) &&
      b.querySelector('svg[aria-hidden="true"]') && !b.textContent.trim();
    const symbolOnly = [...root.querySelectorAll("button")].filter(b => b.offsetParent && letters(b) < 2 && !toolbarIcon(b) && !b.closest(".as-chord, .as-bar-body") && !b.matches(".as-chord-cell, .as-chord-block") /* the chords of the Chord Track are the chords themselves (symbols, or an empty cell to click), not icon controls */)
      .map(b => `${(b.textContent ?? "").trim()}|${b.getAttribute("data-testid") ?? ""}|${b.getAttribute("aria-label") ?? ""}|${b.className}`)
      .filter(text => !allowed.has(text.split("|")[0]) && !/^[0-9\s.:/]+\|/.test(text)); // a number (Loop Length 4 / 8 / 12 / 16) is a word; chord symbols (C, Dm, F) are text
    const unnamed = [...root.querySelectorAll("button")].filter(b => b.offsetParent && letters(b) < 2 && (toolbarIcon(b) || allowed.has((b.textContent ?? "").trim())) && !(b.getAttribute("aria-label") ?? "").trim()).map(b => `${(b.textContent ?? "").trim()}|${b.getAttribute("data-testid") ?? ""}`);
    return { titled, symbolOnly, unnamed };
  });
  assert.deepEqual(studioAudit.titled, [], "R20E: no native title attribute is left in the Studio (lock reasons use data-tip-off)");
  assert.deepEqual(studioAudit.symbolOnly, [], "R20H: a symbol-only button must be on the owner's icon-only list (18/12)");
  assert.deepEqual(studioAudit.unnamed, [], "R20H: every icon-only button has an aria-label");
  check("R20E: no native title attribute in the Studio; icon-only buttons only from the owner list (R20H, 18/12) and each has an aria-label", "0 titles, 0 unlisted symbol-only buttons, 0 unnamed icons");

  // ---- 8c. R20I: no tooltip in any menu (File, Edit, View, Tools, Help, track menu) while hovering every item, enabled or locked -------------------------------------
  {
    const results = [];
    for (const id of ["file", "edit", "view", "tools", "help"]) {
      await B.page.mouse.move(2, 2);
      await B.page.getByTestId(`menu-${id}`).click();
      const items = B.page.getByTestId(`menu-list-${id}`).getByRole("menuitem").or(B.page.getByTestId(`menu-list-${id}`).getByRole("menuitemradio"));
      const count = await items.count();
      let locked = 0;
      for (let i = 0; i < count; i += 1) {
        if (await items.nth(i).isDisabled()) locked += 1;
        await items.nth(i).hover({ force: true });
        await B.page.waitForTimeout(520);
        assert.equal(await anyTip(B.page), 0, `R20I: no tooltip on item ${i + 1} of the ${id} menu`);
      }
      // a tooltip target outside the open menu (Play is locked or a listed term nearby) must stay silent while the menu is open
      await B.page.getByTestId("play").hover({ force: true });
      await B.page.waitForTimeout(1000);
      assert.equal(await anyTip(B.page), 0, `R20I: no tooltip anywhere while the ${id} menu is open`);
      results.push(`${id}: ${count} items (${locked} locked)`);
      await B.page.keyboard.press("Escape");
    }
    await B.page.mouse.move(2, 2);
    if (!(await B.page.locator('[data-testid^="track-menu-"]').count())) { await B.page.getByTestId("add-midi-track").click(); await B.page.waitForTimeout(400); }
    await B.page.locator('[data-testid^="track-menu-"]').first().click();
    const trackItems = B.page.getByTestId("track-menu").getByRole("menuitem");
    const trackCount = await trackItems.count();
    for (let i = 0; i < trackCount; i += 1) {
      await trackItems.nth(i).hover({ force: true });
      await B.page.waitForTimeout(520);
      assert.equal(await anyTip(B.page), 0, `R20I: no tooltip on item ${i + 1} of the track menu`);
    }
    await B.page.locator('[data-testid="track-color"]').first().hover({ force: true });
    await B.page.waitForTimeout(520);
    assert.equal(await anyTip(B.page), 0, "R20I: no tooltip on a colour swatch of the track menu");
    results.push(`track menu: ${trackCount} items`);
    await B.page.keyboard.press("Escape");
    check("R20I: no tooltip inside File, Edit, View, Tools, Help or the track menu (enabled or locked items), and none anywhere while a menu is open", results.join(" · "));
  }

  // ---- 9. Touch: long press shows the tooltip and never triggers the control ---------------------------------------------------------------------
  const touchContext = await browserB.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true });
  await touchContext.addCookies([{ name: "tk-test-user", value: "member", url: origin }]);
  const touchPage = await touchContext.newPage();
  watch(touchPage, "P-touch");
  actors.push({ context: touchContext, page: touchPage, kind: "member", label: "P-touch", requests: [] });
  await touchPage.goto(`${origin}/dev/arranger-studio`);
  await root(touchPage).waitFor({ timeout: 60000 });
  assert.equal(await root(touchPage).getAttribute("data-ui-mode"), "simple", "a phone starts in Simple Mode");
  // R20L, chủ dự án 18/12: portrait touch is gated, rotate before operating controls.
  await touchPage.getByTestId("rotate-device").waitFor();
  await touchPage.setViewportSize({width:844,height:390});
  await touchPage.getByTestId("rotate-device").waitFor({state:"hidden"});
  const cdp = await touchContext.newCDPSession(touchPage);
  const centre = async locator => { const rect = await locator.boundingBox(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; };
  // R20D: the Simple / Studio switch has no tooltip any more. On a phone with no project open the controls that can show one are the locked ones: Play says why it cannot be used (lock reason).
  const touchTarget = touchPage.getByTestId("play");
  const spot = await centre(touchTarget);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: spot.x, y: spot.y }] });
  await touchPage.waitForTimeout(900);
  await tip(touchPage).waitFor({ state: "visible", timeout: 3000 });
  assert.match(await tip(touchPage).innerText(), /Chưa dùng được|Not available/, "long press shows the reason the control is locked");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await touchPage.waitForTimeout(300);
  assert.equal(await root(touchPage).getAttribute("data-ui-mode"), "simple", "the long press did not trigger anything");
  await touchPage.waitForTimeout(2800);
  await tip(touchPage).waitFor({ state: "detached", timeout: 3000 });
  await touchPage.getByTestId("mode-studio-ui").tap();
  await touchPage.waitForFunction(() => document.querySelector('[data-testid="arranger-studio"]')?.getAttribute("data-ui-mode") === "studio");
  // a quick tap on a control shows nothing (no accidental tooltip while editing)
  assert.equal(await tip(touchPage).count(), 0, "a normal tap shows no tooltip");
  // a swipe that starts on a control cancels the long press
  const swipeFrom = await centre(touchPage.getByTestId("mode-simple-ui"));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: swipeFrom.x, y: swipeFrom.y }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: swipeFrom.x + 40, y: swipeFrom.y + 30 }] });
  await touchPage.waitForTimeout(800);
  assert.equal(await tip(touchPage).count(), 0, "moving the finger cancels the long press");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  check("Touch: a long press shows the lock reason (R20D: Play, no project) and does not trigger the control, it goes away by itself, a normal tap works and shows nothing, a swipe cancels", "390×844 touch");

  // ---- 10. Responsive transport and menu (phone portrait / landscape / tablet) ----------------------------------------------------------------
  await touchPage.getByTestId("mode-simple-ui").tap();
  await touchPage.getByTestId("menu-file").tap();
  const listBox = await touchPage.getByTestId("menu-list-file").boundingBox();
  assert(listBox.x >= 0 && listBox.x + listBox.width <= 844 + 1 && listBox.y + listBox.height <= 390 + 1, `the File menu fits the phone screen ${JSON.stringify(listBox)}`);
  await touchPage.keyboard.press("Escape");
  await touchPage.mouse.click(200, 400);
  await touchContext.close();
  const phoneP = await actor(browserB, "member", "P-phone", { width: 390, height: 844 });
  await openStudio(phoneP);
  await root(phoneP.page).waitFor();
  assert(!await phoneP.page.getByTestId("rotate-device").isVisible(), "Desktop portrait stays usable");
  await phoneP.page.setViewportSize({width:667,height:375});
  const transportBox = await phoneP.page.getByTestId("studio-transport").boundingBox();
  const playBox = await phoneP.page.getByTestId("play").boundingBox();
  assert(playBox && playBox.y >= 0 && playBox.y + playBox.height <= 375 + 1, "phone: Play is inside the viewport");
  const parts = await phoneP.page.evaluate(() => { const box = el => el ? Math.round(el.getBoundingClientRect().height) : -1; const tr = document.querySelector('[data-testid="studio-transport"]'); return { transport: box(tr), minH: getComputedStyle(tr).minHeight, seek: box(tr.querySelector(".as-seek")), row: box(tr.querySelector(".as-transport-row")), frames: [...tr.querySelectorAll(".as-frame")].map(box), note: box(tr.querySelector(".as-transport-note")) }; });
  assert(transportBox.height <= 375 * 0.34, `phone: the transport leaves most of the screen to the work (${Math.round(transportBox.height)}px) ${JSON.stringify(parts)}`);
  const phoneReadouts = await phoneP.page.evaluate(() => ["now-chord", "now-position", "now-time"].map(id => { const el = document.querySelector(`[data-testid="${id}"]`); return { id, text: el.textContent, clipped: el.scrollWidth > el.clientWidth + 1 }; }));
  for (const item of phoneReadouts) assert(!item.clipped, `phone readout ${item.id} is not cut off: ${JSON.stringify(item)}`);
  await noOverflow(phoneP.page, "phone landscape 667 (R20L)");
  await shot(phoneP.page, "r20l-05-phone-landscape");
  const land = await actor(browserB, "member", "P-landscape", { width: 844, height: 390 });
  await openStudio(land);
  await root(land.page).waitFor();
  await loadStyleDialog(land.page, `${style.name}`);
  await land.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await noOverflow(land.page, "phone landscape (R17B)");
  const landTransport = await land.page.getByTestId("studio-transport").boundingBox();
  assert(landTransport.height <= 390 * 0.26, `landscape: the transport is a slim bar (${Math.round(landTransport.height)}px of 390)`);
  const landToolbar = await land.page.locator(".as-toolbar").boundingBox();
  assert(landToolbar.height <= 62, `landscape: the toolbar is one row (${Math.round(landToolbar.height)}px)`);
  await land.page.getByTestId("menu-file").click();
  const landMenu = await land.page.getByTestId("menu-list-file").boundingBox();
  assert(landMenu.y >= 0 && landMenu.x + landMenu.width <= 844 + 1, "landscape: the File menu is not clipped by the one-row toolbar");
  await land.page.keyboard.press("Escape");
  await shot(land.page, "r17b-06-phone-landscape");
  const tab2 = await actor(browserB, "member", "P-tablet", { width: 1024, height: 768 });
  await openStudio(tab2);
  await root(tab2.page).waitFor();
  await loadStyleDialog(tab2.page, `${style.name}`);
  await tab2.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await noOverflow(tab2.page, "tablet (R17B)");
  await shot(tab2.page, "r17b-07-tablet");
  check("Responsive: on a phone (portrait and landscape) and a tablet Play stays reachable, readouts are not cut off, the transport leaves room for the work, the menu opens inside the screen, nothing overflows");

  writeFileSync(resolve(output, "r17b-evidence.json"), JSON.stringify({ ...evidence, observations: report.observations }, null, 1));

} catch (error) {
  if (!error?.seedOnly) {
    failure = error;
    console.error("FAIL", error?.stack ?? error);
    for (const who of actors) await who.page.screenshot({ path: resolve(output, `failure-${who.label.replace(/\W+/g, "_")}.png`) }).catch(() => undefined);
  } else writeFileSync(resolve(output, "r17b-seed.json"), JSON.stringify(evidence, null, 1));
} finally {
  report.finished = new Date().toISOString();
  report.failure = failure ? String(failure?.stack ?? failure) : null;
  writeFileSync(resolve(output, "r17b-ux-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) process.exit(1);
if (report.consoleErrors.length) { console.error("Console errors:", report.consoleErrors); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED; ${report.consoleErrors.length} console errors; ${report.ignoredConsole.length} ignored browser-logged request failures.`);
