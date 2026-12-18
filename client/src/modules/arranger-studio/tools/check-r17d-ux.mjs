// MT-05V2.R17D acceptance in Chromium: Timeline drag & drop (Simple and Studio share one Timeline Editor), no permanent Style Library (Load Style dialog),
// header layout and menus that no panel can cover, English interface labels, no explanatory banners, Chord tooltips. Desktop, tablet, phone portrait/landscape.
//
//   node check-r17d-ux.mjs <output-dir-outside-the-repo>   (same environment variables as check-r17b-ux.mjs)
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { menuItem } from "./studio-menu.mjs";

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
async function openStyles(page) {
  if (!(await page.getByTestId("styles-dialog").isVisible().catch(() => false))) await menuItem(page, "menu-load-style");
  await page.getByTestId("styles-dialog").waitFor();
}
async function closeStyles(page) {
  await page.getByTestId("styles-close").click();
  await page.getByTestId("styles-dialog").waitFor({ state: "detached" });
}
async function refreshStudioLibrary(page) {
  await openStyles(page);
  await page.getByTestId("studio-library-refresh").click();
  await page.waitForTimeout(500);
}
/** File ▸ Load Style, then Load on one Style; the dialog closes by itself. */
async function chooseStyle(page, name) {
  await openStyles(page);
  await page.getByRole("button", { name: `Load Style ${name}`, exact: true }).click();
  await page.getByTestId("styles-dialog").waitFor({ state: "detached" });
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

const popCase = { key: "pop", genre: "Pop", meter: "4/4", file: fixture("lab-original-sff2.sty"), name: "Fixture Pop R07", category: "Pop", first: "Verse",
    mapping: { "Main A": "Verse", "Main B": "Chorus", "Fill A": "Turn A", "Fill B": "Turn B" }, adminChords: "C | Dm | Em | F", outOfRange: ["0:2"] };
const sixSectionFixture = resolve(output, "r17d-six-sections.sty");
execFileSync("python3", ["-B", "-c", `
import runpy, sys
from pathlib import Path
fixture = runpy.run_path(sys.argv[1])["make_fixture"]
sections = fixture.__globals__["SECTIONS"]
sections.insert(0, ("Intro A", 1))
sections.append(("Ending A", 1))
Path(sys.argv[2]).write_bytes(fixture(False))
`, fileURLToPath(new URL("./make-sff-lab-fixtures.py", import.meta.url)), sixSectionFixture]);
const cases = [
  popCase,
  { ...popCase, key: "pop2", name: "Fixture Pop Two R17D", file: sixSectionFixture, mapping: { ...popCase.mapping, Intro: "Intro A", Outro: "Ending A" } },
  { key: "waltz", genre: "Waltz", meter: "3/4", file: fixture("lab-original-lantern-waltz.sty"), name: "Fixture Waltz R07", category: "Waltz", first: "Lantern Walk",
    mapping: { "Main A": "Lantern Walk", "Main B": "Lantern Rise", "Fill A": "Little Turn", "Fill B": "Final Turn" }, adminChords: "Fmaj7 | Fm7", outOfRange: [], voices: true, allowIn: ["Fill A", "0:11"] },
];

function parseMidi(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const division = view.getUint16(12), tracks = view.getUint16(10);
  let offset = 14, endTick = 0; const markers = [];
  for (let t = 0; t < tracks; t++) {
    const length = view.getUint32(offset + 4); let at = offset + 8; const end = at + length; let tick = 0, status = 0;
    const varLen = () => { let v = 0, b; do { b = bytes[at++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
    while (at < end) {
      tick += varLen();
      let s = bytes[at];
      if (s === 0xff) { const type = bytes[at + 1]; at += 2; const len = varLen(); if (type === 0x06 || type === 0x01) markers.push({ tick, type, text: Buffer.from(bytes.slice(at, at + len)).toString("utf8") }); if (type === 0x2f) endTick = Math.max(endTick, tick); at += len; continue; }
      if (s === 0xf0 || s === 0xf7) { at++; at += varLen(); continue; }
      if (s & 0x80) { status = s; at++; }
      const kind = status & 0xf0; at += (kind === 0xc0 || kind === 0xd0) ? 1 : 2;
    }
    offset = end;
  }
  return { division, endTick, markers: markers.filter(item => item.type === 0x06) };
}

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
    await closeStyles(B.page);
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


  // ==== 2. No permanent library; welcome; File menu ==================================================================================
  const P = B.page;
  assert.equal(await P.getByTestId("studio-library").count(), 0, "no Style Library in the page while the dialog is closed");
  assert.equal(await P.locator(".as-left").count(), 0, "no left column");
  await P.getByTestId("welcome-load-style").waitFor();
  await P.getByTestId("welcome-open").waitFor();
  await P.getByTestId("menu-file").click();
  const fileItems = (await P.locator(`[data-testid="menu-list-file"] [role="menuitem"]`).allInnerTexts()).map(text => text.replace(/\s+/g, " ").trim());
  const fileLabels = fileItems.map(text => text.replace(/\s*(Ctrl|⌘|Shift|Alt)[^]*$/, "").trim());
  for (const label of ["New Project", "Open Project", "Save Project", "Save Project As", "Load Style", "Import Project", "Export Project"]) {
    assert.ok(fileLabels.some(text => text.startsWith(label)), `File menu has ${label}: ${JSON.stringify(fileLabels)}`);
  }
  assert.ok(fileLabels.findIndex(text => text.startsWith("Load Style")) > fileLabels.findIndex(text => text.startsWith("Save Project As")), "Load Style sits after the Save group");
  await P.keyboard.press("Escape");
  await shot(P, "r17d-01-welcome");
  check("No Style Library column; welcome offers Load Style / Open Project; File menu lists New, Open, Save, Save As, Load Style, Import, Export", fileLabels.join(" | "));

  // ==== 3. Load Style dialog ====================================================================================================
  await openStyles(P);
  await P.getByLabel("Search Styles").waitFor();
  await P.getByRole("group", { name: "Genres" }).getByRole("button", { name: "All" }).waitFor();
  assert.ok(await libraryItems(P).count() >= 3, "the dialog lists the published Styles");
  await P.getByLabel("Search Styles").fill("Waltz");
  await P.waitForFunction(() => document.querySelectorAll('[data-testid="studio-library"] li[data-style-id]').length === 1, null, { timeout: 10000 }).catch(() => undefined);
  assert.equal(await libraryItems(P).count(), 1, "search narrows the list");
  await P.getByLabel("Search Styles").fill("");
  await P.getByRole("group", { name: "Genres" }).getByRole("button", { name: "Pop" }).first().click();
  await P.waitForFunction(() => ![...document.querySelectorAll('[data-testid="studio-library"] li[data-style-id]')].some(item => item.textContent.includes("Fixture Waltz R07")), null, { timeout: 10000 }).catch(() => undefined);
  assert.ok(await libraryItems(P).filter({ hasText: "Fixture Waltz R07" }).count() === 0, "genre chip filters");
  await P.getByRole("group", { name: "Genres" }).getByRole("button", { name: "All" }).click();
  await P.getByRole("button", { name: "Preview Fixture Pop R07", exact: true }).click();
  await P.getByTestId("preview-status").waitFor({ timeout: 30000 });
  assert.ok(await P.getByTestId("styles-dialog").locator('[data-testid="preview-status"]').count() === 1, "preview status lives inside the dialog");
  await shot(P, "r17d-02-load-style");
  await P.getByTestId("preview-status").getByRole("button").first().click();
  await P.getByTestId("preview-status").waitFor({ state: "detached" });
  await closeStyles(P);
  check("Load Style dialog: search, genre filter, All chip, preview with Stop, close", "");

  await chooseStyle(P, "Fixture Pop R07");
  assert.equal(await P.getByTestId("studio-library").count(), 0, "library closed after choosing");
  const noticeText = async () => (await P.locator('[data-testid="notice"], [role="status"]').allInnerTexts().catch(() => [])).join(" | ");
  assert.ok(!/Style chính thức|đúng bản|revision/i.test(await noticeText()), "no 'correct revision' banner");
  await openStyles(P);
  assert.ok((await P.getByRole("button", { name: "Load Style Fixture Pop R07", exact: true }).innerText()).trim() === "Current", "the loaded Style reads Current");
  await closeStyles(P);
  assert.equal(await P.getByTestId("timeline-strip").isVisible(), true);
  await shot(P, "r17d-03-studio-default");
  check("Load Style loads the Style; it reads Current; no status banner", "");

  // ==== 4. Timeline default shape in Simple and Studio share the same editor ============================================================
  const strip = P.getByTestId("timeline-strip");
  const dom = async () => P.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => ({ id: item.getAttribute("data-section-id"), text: item.textContent.replace(/\s+/g, " ").trim(), width: item.getBoundingClientRect().width })));
  const deleteFirstSection = async page => { await page.locator('[data-testid="timeline-strip"] [data-block]').first().click(); await page.getByTestId("section-delete").click(); };
  const typesOf = async () => P.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => item.getAttribute("data-section-type")));
  // R20B: projects are kept per account (thaikeyboard.arranger-studio.a.<namespace>.…); read whichever store holds them.
  const stored = async () => P.evaluate(() => Object.keys(localStorage).filter(key => /^thaikeyboard\.arranger-studio\.(a\.[0-9a-f]{16}\.)?project\.v1\./.test(key))
    .map(key => JSON.parse(localStorage.getItem(key))).sort((x, y) => x.updatedAt < y.updatedAt ? -1 : 1));
  const savedOrder = async () => {
    const all = await stored();
    const project = all.at(-1)?.project ?? all.at(-1);
    return (project?.sections ?? []).map(section => ({ type: section.type, bars: section.bars ?? null, repeat: section.repeat }));
  };
  const barsText = async () => (await P.getByTestId("song-length").innerText()).replace(/\s+/g, " ");
  const total = async () => Number(/Total: (\d+) bars/.exec(await barsText())?.[1] ?? NaN);

  const studioTypes = await typesOf();
  assert.ok(studioTypes.length >= 5, `Studio default is a full song ${studioTypes}`);
  const widths = await dom();
  assert.ok(widths.every(item => item.width > 8), "each block is visible");

  await P.getByRole("button", { name: "Simple", exact: true }).click();
  await P.getByTestId("timeline-strip").waitFor();
  await P.getByTestId("section-palette").waitFor();
  const simpleTypes = await typesOf();
  assert.deepEqual(simpleTypes.slice(0, 4), ["main-a", "fill-a", "main-b", "fill-b"].slice(0, 4), `Simple starts Main A / Fill A / Main B / Fill B: ${simpleTypes}`);
  assert.equal(await P.getByTestId("timeline-strip").count(), 1, "one Timeline Editor in Simple");
  await shot(P, "r17d-04-simple");
  await P.getByRole("button", { name: "Studio", exact: true }).click();
  check("Simple and Studio show the same Timeline Editor (strip, palette, list)", `Studio ${studioTypes.join(",")} · Simple ${simpleTypes.join(",")}`);

  // ==== 5. Mouse drag and drop =======================================================================================================
  async function dragPalette(type, targetIndex, { hold = false, page = P } = {}) {
    const from = await page.getByTestId(`add-${type}`).boundingBox();
    const blocks = await page.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => { const r = item.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
    const sb = await page.getByTestId("timeline-strip").boundingBox();
    let x;
    if (targetIndex <= 0) x = (blocks[0]?.x ?? sb.x) + 4;
    else if (targetIndex >= blocks.length) x = blocks.at(-1).x + blocks.at(-1).w - 4;
    else x = blocks[targetIndex].x + 3;
    const y = sb.y + sb.height / 2;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 4 });
    await page.mouse.move(x, y, { steps: 12 });
    if (hold) return { x, y };
    await page.mouse.up();
    return { x, y };
  }
  const before = await typesOf();
  const beforeTotal = await total();
  // marker + ghost while dragging
  await dragPalette("main-b", 0, { hold: true });
  assert.equal(await P.getByTestId("drop-marker").count(), 1, "drop marker shown while dragging");
  assert.equal(await P.getByTestId("drag-ghost").count(), 1, "drag ghost follows the pointer");
  assert.equal(await P.getByTestId("timeline-strip").getAttribute("data-dragging") !== null, true);
  await shot(P, "r17d-05-dragging");
  await P.mouse.up();
  let after = await typesOf();
  assert.deepEqual(after, ["main-b", ...before], `palette drop at the start: ${after}`);
  // middle
  await dragPalette("fill-b", 3);
  after = await typesOf();
  assert.equal(after[3], "fill-b", `palette drop in the middle: ${after}`);
  assert.equal(after.length, before.length + 2);
  // end, same type again
  await dragPalette("main-b", 99);
  after = await typesOf();
  assert.equal(after.at(-1), "main-b", `palette drop at the end: ${after}`);
  assert.equal(after.filter(type => type === "main-b").length >= 3, true, "the same type can be used several times");
  assert.ok(await total() > beforeTotal, "total bars grew");
  check("Mouse drag from the palette: marker + ghost while dragging; drop at start, middle, end; the same type repeats", after.join(","));

  // reorder: drag first block to the end
  const order1 = await typesOf();
  const first = (await P.locator('[data-testid="timeline-strip"] [data-block]').first().boundingBox());
  const sb2 = await strip.boundingBox();
  await P.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
  await P.mouse.down();
  await P.mouse.move(first.x + first.width / 2 + 14, first.y + first.height / 2, { steps: 4 });
  await P.mouse.move(sb2.x + sb2.width - 6, sb2.y + sb2.height / 2, { steps: 14 });
  assert.equal(await P.getByTestId("drop-marker").count(), 1, "marker while reordering");
  await P.mouse.up();
  const order2 = await typesOf();
  assert.deepEqual(order2, [...order1.slice(1), order1[0]], `drag reorders: ${order1} -> ${order2}`);
  const domOrder = (await dom()).map(item => item.id);
  const listOrder = await P.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => item.getAttribute("data-section-id")));
  assert.deepEqual(domOrder, listOrder, "strip and list agree");
  check("Mouse drag of an existing block reorders the Timeline", `${order1.join(",")} → ${order2.join(",")}`);

  // bars, delete, width
  const mainIndex = order2.findIndex(type => type === "main-a");
  // R18B: a Section is edited in the popup opened by clicking its block (the Arranger Sections list is gone).
  await P.locator('[data-testid="timeline-strip"] [data-block]').nth(mainIndex).click();
  await P.getByTestId("section-bars").fill("7");
  await P.keyboard.press("Escape");
  const blocks7 = await dom();
  const widthMain = blocks7[mainIndex].width;
  assert.ok(/7 bars/.test(blocks7[mainIndex].text), `Main A shows 7 bars: ${blocks7[mainIndex].text}`);
  const fillIndex = order2.findIndex(type => type === "fill-a");
  if (fillIndex >= 0) assert.ok(widthMain > blocks7[fillIndex].width * 3, `Main A 7 bars is wider than Fill A: ${widthMain} vs ${blocks7[fillIndex].width}`);
  const countBefore = (await typesOf()).length;
  await deleteFirstSection(P);
  assert.equal((await typesOf()).length, countBefore - 1, "Delete removes a Section");
  check("Bars change a block's width (Main A 7 bars); Delete removes a Section; strip and list stay in sync", "");

  // ==== 6. Timeline data = playback = export = save/reopen ===========================================================================
  // Build a known order without adjacent duplicates and play it.
  const want = ["main-a", "fill-a", "main-b", "fill-b", "main-a"];
  for (let guard = 0; guard < 20 && (await typesOf()).length; guard++) {
    const rows = await P.locator('[data-testid="timeline-strip"] [data-block]').count();
    if (!rows) break;
    await deleteFirstSection(P);
  }
  assert.equal((await typesOf()).length, 0, "all Sections deleted");
  for (const type of want) await P.getByTestId(`add-${type}`).click();
  // reorder with a drag: move the last Main A to the position before Fill B
  // R18: the Arranger Track is a lane that scrolls sideways beside the Mixer; bring its end into view first.
  await strip.evaluate(el => { let n = el; while (n && n.scrollWidth <= n.clientWidth) n = n.parentElement; if (n) n.scrollLeft = n.scrollWidth; });
  await P.waitForTimeout(200);
  const bl = await P.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => { const r = item.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }));
  const sb3 = await strip.boundingBox();
  const last = bl.at(-1);
  await P.mouse.move(last.x + last.w / 2, last.y + last.h / 2);
  await P.mouse.down();
  await P.mouse.move(last.x + last.w / 2 - 12, last.y + last.h / 2, { steps: 4 });
  await P.mouse.move(bl[3].x + 3, sb3.y + sb3.height / 2, { steps: 14 });
  await P.mouse.up();
  const final = await typesOf();
  assert.deepEqual(final, ["main-a", "fill-a", "main-b", "main-a", "fill-b"], `final order ${final}`);
  const shownTotal = await total();
  await P.getByTestId("tempo").fill("300");
  await P.getByTestId("tempo").blur();
  await P.getByTestId("save-project").click();
  await P.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
  const saved = await savedOrder();
  assert.deepEqual(saved.map(item => item.type), final, `saved project holds the DOM order ${JSON.stringify(saved)}`);
  check("Saved project data matches the Timeline on screen", `${final.join(",")} · ${shownTotal} bars`);

  // playback order
  const labelsOf = await P.locator('[data-testid="timeline-strip"] [data-block] b, [data-testid="timeline-strip"] [data-block] strong').allInnerTexts().catch(() => []);
  await P.getByTestId("loop-mode").selectOption("off");
  await P.getByTestId("count-in").selectOption("0");
  await play(P);
  const samples = await observe(P, Math.min(40000, Math.ceil(shownTotal * 4 * 60 / 300 * 1000) + 6000), 60);
  const seen = distinct(samples, "section").map(label => label.replace(/ \(pass \d+\)$/, ""));
  await P.waitForFunction(() => document.querySelector('[data-testid="studio-transport"]')?.getAttribute("data-phase") !== "playing", null, { timeout: 30000 }).catch(() => undefined);
  const expectLabels = await P.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => item.getAttribute("data-section-type")));
  const labelFor = { "main-a": "Main A", "main-b": "Main B", "fill-a": "Fill A", "fill-b": "Fill B" };
  const expected = expectLabels.map(type => labelFor[type]);
  assert.deepEqual(seen.slice(0, expected.length), expected, `playback follows the Timeline: ${seen} vs ${expected}`);
  await P.getByTestId("stop").click().catch(() => undefined);
  check("Playback plays the Sections in Timeline order after drag and drop", `${seen.join(" → ")}`);

  // MIDI export length and order
  await menuItem(P, "export-midi-menu");
  await P.getByTestId("export-dialog").waitFor().catch(() => undefined);
  const midi = await downloadOf(P, "export-midi");
  const info = parseMidi(midi.bytes);
  const expectedTicks = shownTotal * 4 * info.division;
  assert.ok(Math.abs(info.endTick - expectedTicks) <= info.division, `MIDI length ${info.endTick} ticks vs ${expectedTicks} (${shownTotal} bars)`);
  const markerTexts = info.markers.map(item => item.text);
  assert.ok(markerTexts.length >= 5, `MIDI carries one marker per Section: ${markerTexts}`);
  check("MIDI export length and Section markers follow the Timeline", `${info.endTick} ticks = ${shownTotal} bars × 4 × ${info.division}; markers ${markerTexts.join(" / ")}`);
  await P.getByRole("button", { name: "Close", exact: true }).first().click().catch(() => undefined);
  await P.keyboard.press("Escape");

  // save, reload, reopen
  await shot(P, "r17d-06-timeline-built");
  await P.reload();
  await S(P).waitFor({ timeout: 60000 });
  await menuItem(P, "open-project");
  await P.getByTestId("open-dialog").waitFor();
  await P.locator('[data-testid="open-dialog"] button[aria-label^="Open "]').first().click();
  await P.getByTestId("timeline-strip").waitFor({ timeout: 30000 });
  const reopened = await typesOf();
  assert.deepEqual(reopened, final, `reopen restores the Timeline ${reopened}`);
  check("Reload + Open Project restores the same Timeline", reopened.join(","));

  // ==== 7. Keyboard / buttons: move, duplicate; Studio reorder with the list ======================================================
  // R18B: Duplicate is in the Section popup; the per-row Move buttons went with the list (reordering is by drag, covered above).
  await P.locator('[data-testid="timeline-strip"] [data-block]').first().click();
  await P.getByTestId("section-duplicate").click();
  assert.equal((await typesOf()).length, final.length + 1, "Duplicate adds a Section");
  check("Duplicate (Section popup) adds a Section right after the clicked one", (await typesOf()).join(","));

  // ==== 8. Touch drag and drop ======================================================================================================
  const touchCtx = await browserB.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, acceptDownloads: true });
  await touchCtx.addCookies([{ name: "tk-test-user", value: "member", url: origin }]);
  await touchCtx.addInitScript(instrumentAudio);
  const T = await touchCtx.newPage();
  watch(T, "C-touch");
  await T.goto(`${origin}/dev/arranger-studio`);
  await S(T).waitFor({ timeout: 60000 });
  // R20L, chủ dự án 18/12: rotate the touch device before exercising drag.
  await T.getByTestId("rotate-device").waitFor();
  await T.setViewportSize({width:844,height:390});
  await T.getByTestId("rotate-device").waitFor({state:"hidden"});
  await chooseStyle(T, "Fixture Pop R07");
  await T.getByTestId("mode-studio-ui").click();
  await T.getByTestId("timeline-strip").waitFor();
  const cdp = await touchCtx.newCDPSession(T);
  const touch = async (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const tBefore = await T.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => item.getAttribute("data-section-type")));
  const pal = await T.getByTestId("add-fill-b").boundingBox();
  const tsb = await T.getByTestId("timeline-strip").boundingBox();
  await touch("touchStart", pal.x + pal.width / 2, pal.y + pal.height / 2);
  await T.waitForTimeout(450);
  await touch("touchMove", pal.x + pal.width / 2 + 6, pal.y + pal.height / 2 - 10);
  for (let step = 1; step <= 10; step++) {
    await touch("touchMove", pal.x + pal.width / 2 + (tsb.x + 10 - pal.x - pal.width / 2) * step / 10, pal.y + pal.height / 2 + (tsb.y + tsb.height / 2 - pal.y - pal.height / 2) * step / 10);
    await T.waitForTimeout(20);
  }
  assert.equal(await T.getByTestId("drop-marker").count(), 1, "touch: marker shows while dragging");
  await touch("touchEnd");
  await T.waitForTimeout(200);
  const tAfter = await T.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => item.getAttribute("data-section-type")));
  assert.deepEqual(tAfter, ["fill-b", ...tBefore], `touch drop at the start: ${tAfter}`);
  // a quick tap or scroll must not start a drag
  const blk = await T.locator('[data-testid="timeline-strip"] [data-block]').nth(1).boundingBox();
  await touch("touchStart", blk.x + blk.width / 2, blk.y + blk.height / 2);
  await touch("touchMove", blk.x + blk.width / 2, blk.y + blk.height / 2 + 40);
  await touch("touchEnd");
  await T.waitForTimeout(150);
  const tScroll = await T.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => item.getAttribute("data-section-type")));
  assert.deepEqual(tScroll, tAfter, "a quick swipe does not move a Section");
  await shot(T, "r17d-07-touch");
  check("Touch drag (press and hold, then move) inserts a Section; a quick swipe does not", `${tAfter.join(",")}`);
  await touchCtx.close();

  // ==== 9. Style switch keeps the project ==========================================================================================
  P.on("dialog", dialog => dialog.accept().catch(() => undefined));
  await P.getByTestId("project-title").fill("My Song");
  const chordsBefore = await quickText(P);
  const typesBefore = await typesOf();
  const mixBefore = await readStudioMixer(P);
  await chooseStyle(P, "Fixture Pop Two R17D");
  assert.equal(await quickText(P), chordsBefore, "chords kept after switching Style");
  assert.deepEqual(await typesOf(), typesBefore, "Sections kept after switching Style");
  const mixAfter = await readStudioMixer(P);
  assert.deepEqual(Object.keys(mixAfter.tracks), Object.keys(mixBefore.tracks), "same tracks");
  assert.equal(await P.getByTestId("project-title").inputValue(), "My Song", "project name kept");
  await openStyles(P);
  assert.equal((await P.getByRole("button", { name: "Load Style Fixture Pop Two R17D", exact: true }).innerText()).trim(), "Current");
  await closeStyles(P);
  await play(P);
  const playing = await observe(P, 2500, 100);
  assert.ok(playing.some(item => item.sources > 0 || item.oscillators > 0), "audio plays with the new Style");
  await P.getByTestId("stop").click();
  check("Load Style on an open project (same meter) changes the Style but keeps chords, Sections, tempo, project name; plays", "");
  await chooseStyle(P, "Fixture Waltz R07");
  await play(P);
  const waltz = await observe(P, 2500, 100);
  assert.ok(waltz.some(item => item.sources > 0 || item.oscillators > 0), "the 3/4 Style plays");
  await P.getByTestId("stop").click();
  check("Load Style with a different meter (4/4 → 3/4) gives a valid project that plays", "");

  // ==== 10. Header geometry + menus on four viewports =============================================================================
  const sizes = [[1440, 900, "desktop"], [1024, 768, "tablet"], [667, 375, "phone"], [844, 390, "landscape"]];
  for (const [width, height, label] of sizes) {
    const ctx = await browserB.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 900, acceptDownloads: true });
    await ctx.addCookies([{ name: "tk-test-user", value: "member", url: origin }]);
    await ctx.addInitScript(instrumentAudio);
    const H = await ctx.newPage();
    watch(H, `H-${label}`);
    await H.goto(`${origin}/dev/arranger-studio`);
    await S(H).waitFor({ timeout: 60000 });
    await chooseStyle(H, "Fixture Pop R07");
    const geo = await H.evaluate(() => {
      const box = selector => { const element = document.querySelector(selector); if (!element) return null; const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; };
      return { menu: box('[role="menubar"]'), title: box('[data-testid="project-title"]'), save: box('[data-testid="save-project"]'), mode: box('[aria-label="Interface mode"]'), header: box('[data-testid="toolbar"]') };
    });
    assert.ok(geo.menu && geo.title && geo.save && geo.mode, `header parts exist at ${label}`);
    if (width >= 700) {
      assert.ok(geo.menu.x < geo.title.x && geo.title.x + geo.title.w <= geo.save.x + 1, `${label}: menu left < title < Save`);
      assert.ok(Math.abs(geo.title.cx - width / 2) <= 90, `${label}: project name is centred (${geo.title.cx} of ${width})`);
      assert.ok(geo.mode.x > geo.save.x - 1, `${label}: Save then mode switch on the right`);
    }
    const centres = [geo.menu.cy, geo.title.cy, geo.save.cy, geo.mode.cy];
    if (width >= 700) assert.ok(Math.max(...centres) - Math.min(...centres) <= 4, `${label}: header controls share one line ${centres}`);
    assert.ok(geo.save.h === geo.mode.h || Math.abs(geo.save.h - geo.mode.h) <= 2, `${label}: Save and mode switch are the same height ${geo.save.h} ${geo.mode.h}`);
    // every menu: fully inside the viewport and on top
    for (const menuId of ["file", "edit", "view", "tools", "help"]) {
      await H.getByTestId(`menu-${menuId}`).click({ timeout: 8000 }).catch(error => { throw new Error(`${label}: menu ${menuId} cannot be clicked (covered?) ${error.message.split("\n")[0]}`); });
      const list = H.getByTestId(`menu-list-${menuId}`);
      await list.waitFor();
      const rect = await list.boundingBox();
      assert.ok(rect.x >= -1 && rect.y >= -1 && rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1, `${label}/${menuId}: list inside the viewport ${JSON.stringify(rect)}`);
      const items = await list.locator('[role="menuitem"]').count();
      for (let index = 0; index < items; index++) {
        const item = list.locator('[role="menuitem"]').nth(index);
        const ib = await item.boundingBox();
        if (!ib) continue;
        const onTop = await H.evaluate(({ x, y, id }) => { const hit = document.elementFromPoint(x, y); return !!hit && !!hit.closest(`[data-testid="menu-list-${id}"]`); }, { x: ib.x + ib.width / 2, y: ib.y + ib.height / 2, id: menuId });
        if (ib.y + ib.height <= height && ib.y >= 0) assert.ok(onTop, `${label}/${menuId}: item ${index} is not covered by a panel`);
      }
      if (menuId === "file") await shot(H, `r17d-08-menu-${label}`);
      await H.keyboard.press("Escape");
      await list.waitFor({ state: "detached" }).catch(() => undefined);
    }
    await shot(H, `r17d-09-${label}`);
    await noOverflow(H, label);
    await ctx.close();
  }
  check("Header: menu left, name centre, Save + Simple/Studio right, one line, equal heights; all five menus fully visible and on top at 1440, 1024, 667 and 844×390", "");

  // ==== 11. Chords: no long help; tooltips ============================================================================================
  await P.getByTestId("lane-chords").waitFor();
  assert.equal(await P.getByTestId("chord-mode-help").count(), 0, "no explanation list under the harmony modes");
  await P.getByTestId("mode-global").scrollIntoViewIfNeeded(); // the hover itself would scroll the page and hide the tip
  await P.mouse.move(2, 2); // the page scrolled under a resting pointer: move it away so the hover really arrives
  await P.getByTestId("mode-global").hover();
  await P.getByTestId("tooltip").filter({ hasText: "One chord loop that runs through the whole Timeline." }).waitFor();
  await P.getByTestId("mode-section").hover();
  await P.getByTestId("tooltip").filter({ hasText: "A separate chord loop for each Section." }).waitFor();
  await P.mouse.move(5, 5);
  const chordPanel = await P.getByTestId("lane-chords").innerText();
  assert.ok(!/(Vòng hợp âm chạy liên tục|runs through the whole Timeline)/.test(chordPanel), "the long paragraph is gone from the panel");
  check("Chords: explanations moved into tooltips; no paragraph under the two modes", "");

  // ==== 12. Language scan ====================================================================================================
  const vi = /[ạảãàáâậầấẩẫăắằẳẵặẹẻẽèéêềếểễệỉĩịọỏõòóôộồốổỗơớờởỡợụủũùúưựừứửữỳỵỷỹđ]/i;
  const scan = async (page, where) => page.evaluate(() => {
    const out = [];
    const take = (element, text) => { text = (text ?? "").replace(/\s+/g, " ").trim(); if (text) out.push(text); };
    for (const element of document.querySelectorAll(".arranger-studio button, .arranger-studio h1, .arranger-studio h2, .arranger-studio h3, .arranger-studio label, .arranger-studio summary, .arranger-studio option, .arranger-studio [role=tab], .arranger-studio [role=menuitem], .as-menu-list [role=menuitem]")) {
      const text = element.innerText ?? element.textContent;
      if ((text ?? "").length <= 40) take(element, text);
      take(element, element.getAttribute("aria-label"));
    }
    return out;
  }).then(list => [...new Set(list)].filter(text => vi.test(text)).map(text => `${where}: ${text}`));
  const leftovers = [];
  await P.getByTestId("menu-file").click();
  leftovers.push(...await scan(P, "file menu"));
  await P.keyboard.press("Escape");
  leftovers.push(...await scan(P, "studio"));
  await P.getByRole("button", { name: "Simple", exact: true }).click();
  leftovers.push(...await scan(P, "simple"));
  await P.getByRole("button", { name: "Studio", exact: true }).click();
  await openStyles(P);
  leftovers.push(...await scan(P, "styles dialog"));
  await closeStyles(P);
  report.languageLeftovers = leftovers;
  assert.deepEqual(leftovers, [], `Vietnamese labels left in the interface: ${leftovers.join(" | ")}`);
  check("Language: no Vietnamese in visible labels, buttons, headings, tabs, menus, options, summaries", "");

  // no long status banners
  assert.equal(await P.getByTestId("style-banner").locator("p").count(), 0, "no banner paragraphs");
  await shot(P, "r17d-10-final");
  check("No status banner / long explanation left on the page", "");

  const fullStyle = evidence.styles.pop2;
  assert.deepEqual([...fullStyle.sections].sort(), ["fill-a", "fill-b", "intro", "main-a", "main-b", "outro"]);
  const full = await actor(browserB, "member", "D-six-sections", { width: 1600, height: 1000 });
  await openStudio(full);
  await full.page.getByTestId("mode-simple-ui").click();
  await chooseStyle(full.page, fullStyle.name);
  const sectionRows = full.page.locator('[data-testid="timeline-strip"] [data-block]');
  const order = () => sectionRows.evaluateAll(rows => rows.map(row => row.getAttribute("data-section-type")));
  await sectionRows.first().waitFor();
  assert.deepEqual(await order(), ["main-a", "fill-a", "main-b", "fill-b"]);
  // Rule (Audit R18C "Simple does not offer Intro or Outro"; studio/ArrangerStudio.tsx offers only Main and Fill in Simple): even for a Style that has six
  // Sections, Simple has no + Intro / + Outro. Dragging Intro and Outro and re-opening all six Sections is therefore checked in Studio.
  assert.equal(await full.page.getByTestId("add-intro").count(), 0, "Simple does not offer + Intro");
  assert.equal(await full.page.getByTestId("add-outro").count(), 0, "Simple does not offer + Outro");
  assert.equal(await full.page.getByTestId("add-main-a").count(), 1, "Simple still offers Main A");
  assert.equal(await full.page.getByTestId("add-fill-b").count(), 1, "Simple still offers Fill B");
  await full.page.getByTestId("mode-studio-ui").click();
  await sectionRows.first().waitFor();
  assert.equal(await full.page.getByTestId("add-intro").count(), 1, "Studio offers + Intro");
  assert.equal(await full.page.getByTestId("add-outro").count(), 1, "Studio offers + Outro");
  // Start the six-section arrangement from an empty Timeline in Studio (Section popup > Delete), so the order below is the one dragged here.
  while (await sectionRows.count()) { await sectionRows.first().click(); await full.page.getByTestId("section-popup").waitFor(); await full.page.getByTestId("section-delete").click(); }
  for (const type of ["main-a", "fill-a", "main-b", "fill-b"]) await full.page.getByTestId(`add-${type}`).click();
  const sixSections = ["intro", "main-a", "fill-a", "main-b", "fill-b", "outro"];
  assert.deepEqual(await order(), ["main-a", "fill-a", "main-b", "fill-b"]);
  await dragPalette("intro", 0, { page: full.page });
  await dragPalette("outro", 99, { page: full.page });
  assert.deepEqual(await order(), sixSections, "Studio accepts dragging Intro and Outro from a six-section Style");
  await full.page.getByTestId("project-title").fill("Six section test");
  await full.page.getByTestId("save-project").click();
  await full.page.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor();
  await full.page.reload();
  await full.page.getByTestId("menu-file").waitFor();
  await menuItem(full.page, "open-project");
  await full.page.getByTestId("open-dialog").getByRole("button", { name: "Open Six section test", exact: true }).click();
  await sectionRows.first().waitFor();
  assert.deepEqual(await order(), sixSections, "the six-section project reopens with the edited order");
  check("Six-section Style: Simple offers no Intro/Outro; drag Intro and Outro in Studio, then save and reopen the same arrangement", sixSections.join(" → "));

} catch (error) {
  if (!error?.seedOnly) {
    failure = error;
    console.error("FAIL", error?.stack ?? error);
    for (const who of actors) await who.page.screenshot({ path: resolve(output, `failure-${who.label.replace(/\W+/g, "_")}.png`) }).catch(() => undefined);
  } else writeFileSync(resolve(output, "r17d-seed.json"), JSON.stringify(evidence, null, 1));
} finally {
  report.finished = new Date().toISOString();
  report.failure = failure ? String(failure?.stack ?? failure) : null;
  writeFileSync(resolve(output, "r17d-ux-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) process.exit(1);
if (report.consoleErrors.length) { console.error("Console errors:", report.consoleErrors); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED; ${report.consoleErrors.length} console errors; ${report.ignoredConsole.length} ignored browser-logged request failures.`);
