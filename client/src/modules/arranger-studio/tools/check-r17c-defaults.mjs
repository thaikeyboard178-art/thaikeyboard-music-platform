import { songBars, waitSongBars } from "./studio-bars.mjs";
// MT-05V2.R17C acceptance in Chromium: default starting points of Arranger Studio, on the integrated development environment (R06B).
// Simple: count-in 1 bar, loop on, Main A 3 + Fill A 1 + Main B 3 + Fill B 1 = 8 bars, no Intro/Outro.
// Studio: count-in off, loop off, Intro 1 + Main A 3 + Fill A 1 + Main A 3 + Fill B 1 + Main B 4 + Outro 1 = 14 bars, stops by itself after the Outro.
// Saved and edited projects are never rewritten; switching mode keeps the user's edits.
//
//   node check-r17c-defaults.mjs <output-dir-outside-the-repo>   (same environment variables as check-r17b-ux.mjs)
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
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

const sixSectionFixture = resolve(output, "r17c-six-sections.sty");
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
  { key: "pop", genre: "Pop", meter: "4/4", file: sixSectionFixture, name: "Fixture Pop R17C", category: "Pop", first: "Verse",
    mapping: { Intro: "Intro A", "Main A": "Verse", "Main B": "Chorus", "Fill A": "Turn A", "Fill B": "Turn B", Outro: "Ending A" }, adminChords: "C | Dm | Em | F", outOfRange: ["0:2"] },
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

  // ==== R17C · default starting points ===========================================================================================================
  const style = evidence.styles.pop;
  const stored = async page => page.evaluate(() => {
    const keys = Object.keys(localStorage).filter(key => /^thaikeyboard\.arranger-studio\.(a\.[0-9a-f]{16}\.)?project\.v1\./.test(key));
    return keys.map(key => JSON.parse(localStorage.getItem(key)));
  });
  const savedNow = async page => {
    await page.getByTestId("save-project").click();
    await page.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
    return (await stored(page)).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
  };
  const shape = project => project.sections.map(section => `${section.type}${section.bars ? `:${section.bars}` : ""}${section.repeat > 1 ? `x${section.repeat}` : ""}`);
  const controls = async page => ({ loop: await page.getByTestId("loop-mode").inputValue(), countIn: await page.getByTestId("count-in").inputValue() });
  const snapshot = async page => {
    const [download] = await Promise.all([page.waitForEvent("download"), menuItem(page, "export-project-menu")]);
    return JSON.parse(readFileSync(await download.path(), "utf8"));
  };
  assert.deepEqual([...style.sections].sort(), ["fill-a", "fill-b", "intro", "main-a", "main-b", "outro"]);
  const studioShape = ["intro", "main-a:3", "fill-a", "main-a:3", "fill-b", "main-b:4", "outro"];
  const studioBars = 14;
  const simpleShape = ["main-a:3", "fill-a", "main-b:3", "fill-b"];

  // 1. Studio Mode (desktop default): a new project starts with the 14-bar song, Loop OFF, Count-in OFF.
  await refreshStudioLibrary(B.page);
  await chooseStyle(B.page, style.name);
  assert.equal(await B.page.getByTestId("mode-studio-ui").getAttribute("aria-pressed"), "true", "desktop starts in Studio Mode");
  assert.deepEqual(await controls(B.page), { loop: "off", countIn: "0" });
  const studio1 = await snapshot(B.page);
  assert.deepEqual(shape(studio1), studioShape);
  assert.equal(studio1.loop.mode, "off");
  assert.equal(studio1.countInBars, 0);
  assert.equal(String(await songBars(B.page)), String(studioBars), "song length (ruler cells) is unchanged");
  check("Studio Mode default: Intro 1 · Main A 3 · Fill A 1 · Main A 3 · Fill B 1 · Main B 4 · Outro 1, Loop OFF, Count-in OFF", shape(studio1).join(" · "));

  // 2. Switching to Simple on an untouched project gives the Simple start: 8 bars, Loop ON, Count-in 1 bar, no Intro/Outro.
  await B.page.getByTestId("mode-simple-ui").click();
  await B.page.getByTestId("count-in").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "song", countIn: "1" });
  // R22B: read local Save on an independent fresh project. Saving B would mark it touched before step 4.
  const twin = await actor(browserB,"member","simple-local",{width:1440,height:900});
  await openStudio(twin); await refreshStudioLibrary(twin.page); await chooseStyle(twin.page,style.name);
  await twin.page.getByTestId("mode-simple-ui").click();
  const simple1 = await savedNow(twin.page);
  assert.deepEqual(await controls(twin.page),await controls(B.page));
  assert.equal(await songBars(twin.page),await songBars(B.page));
  await twin.page.context().close();
  assert.deepEqual(shape(simple1), simpleShape);
  assert.equal(simple1.loop.mode, "song");
  assert.equal(simple1.countInBars, 1);
  assert.equal(simple1.harmonyMode, "global");
  check("Simple Mode default: Main A 3 · Fill A 1 · Main B 3 · Fill B 1 = 8 bars, no Intro/Outro, Loop ON, Count-in 1 bar (an untouched project follows the mode)", shape(simple1).join(" · "));

  // 3. Count-in only when playback starts: it shows once, and the 8-bar loop wraps without a new count-in.
  const samples = [];
  await B.page.getByTestId("play").click();
  const until = Date.now() + 40000;
  let wrapped = false;
  let seenCount = false;
  let countAfterStart = 0;
  let started = false;
  let last = 0;
  while (Date.now() < until && !wrapped) {
    const sample = await now(B.page);
    samples.push(sample);
    if (sample.chord === "Count-in") { seenCount = true; if (started) countAfterStart += 1; }
    const bar = barOf(sample);
    if (seenCount && bar > 0 && sample.chord !== "Count-in") started = true;
    if (started && last === 8 && bar === 1) wrapped = true;
    if (bar) last = bar;
    await B.page.waitForTimeout(60);
  }
  // keep sampling a little after the wrap to catch a second count-in
  for (let n = 0; n < 25; n++) { const sample = await now(B.page); if (sample.chord === "Count-in") countAfterStart += 1; await B.page.waitForTimeout(80); }
  await stop(B.page);
  assert(seenCount, "a count-in is shown when playback starts");
  assert(wrapped, "the 8-bar Simple loop wraps from bar 8 back to bar 1");
  assert.equal(countAfterStart, 0, "no count-in after the first start, not on the loop wrap either");
  check("Simple playback: Count-in once at the start, then the 8-bar loop wraps (bar 8 → bar 1) with no new count-in", `bars seen ${[...new Set(samples.map(barOf))].join(",")}`);

  // 4. Back to Studio (still untouched): the Studio start again.
  await B.page.getByTestId("mode-studio-ui").click();
  await B.page.getByTestId("loop-mode").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "off", countIn: "0" });
  assert.deepEqual(shape(await snapshot(B.page)), studioShape);

  // 5. Studio playback stops by itself after the Outro (tempo raised only to keep the test short).
  await B.page.getByTestId("tempo").fill("300");
  await B.page.getByTestId("tempo").blur();
  await B.page.getByTestId("play").click();
  const barsSeen = new Set();
  let heardOutro = false;
  const studioEnd = Date.now() + 40000;
  let stopped = false;
  let reachedPlaying = false;
  while (Date.now() < studioEnd) {
    const phase = await B.page.getByTestId("studio-transport").getAttribute("data-phase");
    if (phase === "playing") {
      reachedPlaying = true;
      const position = await now(B.page);
      barsSeen.add(barOf(position));
      if (barOf(position) === studioBars && position.section === "Outro") heardOutro = true;
    }
    if (reachedPlaying && phase !== "playing" && phase !== "loading") { stopped = true; break; }
    await B.page.waitForTimeout(50);
  }
  assert(stopped, "Studio playback ends by itself");
  assert(heardOutro, `playback reached Outro at bar 14 (bars ${[...barsSeen].join(",")})`);
  assert(Math.max(...barsSeen) <= studioBars, "it does not play past the last bar");
  await B.page.waitForTimeout(600);
  const after = await now(B.page);
  assert.equal(await B.page.getByTestId("studio-transport").getAttribute("data-phase"), "stopped", `stopped by itself: ${JSON.stringify(after)}`);
  check("Studio playback: 14 bars, no loop, stops by itself after the Outro", `bars seen up to ${Math.max(...barsSeen)}`);

  // 6. Studio -> Simple -> Studio (rule: Audit R18C "Simple does not offer Intro or Outro ... Entering Simple from that project offers an explicitly
  //    confirmed eight-bar practice copy. The original remains saved"; Simple defaults 8 bars, Loop on, Count-in 1; see studio/ArrangerStudio.tsx changeMode).
  //    This 14-bar Studio project has Intro/Outro and is not a valid Simple length, so Simple works on its own practice copy and the Studio edits stay untouched.
  await B.page.getByTestId("loop-mode").selectOption("song");
  await B.page.getByTestId("count-in").selectOption("2");
  await B.page.getByTestId("mode-simple-ui").click(); // the confirmation dialog is answered "yes" by watch()
  await B.page.getByTestId("count-in").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "song", countIn: "1" }, "the practice copy starts from the Simple defaults (Loop on, Count-in 1)");
  const practice = await savedNow(B.page);
  assert.match(practice.title, /\(practice\)$/, "Simple works on a separate practice copy");
  assert.equal(practice.sections.reduce((sum, section) => sum + (section.bars ?? 0) * (section.repeat ?? 1), 0) > 0, true);
  assert(!shape(practice).some(item => /^(intro|outro)/.test(item)), `the practice copy has no Intro/Outro: ${shape(practice)}`);
  assert.deepEqual(shape(practice), ["main-a:3", "fill-a", "main-b:3", "fill-b"], "the practice copy uses the Simple starting pattern (8 bars)");
  assert.equal(await B.page.locator('[data-testid="timeline-strip"] [role="listitem"]').last().getAttribute("aria-label").then(label => Number(/to (\d+)$/.exec(label)[1])), 8, "the practice copy is 8 bars long");
  await B.page.getByTestId("mode-studio-ui").click();
  await B.page.getByTestId("loop-mode").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "song", countIn: "2" }, "back in Studio the original Loop and Count-in are intact");
  const back = await savedNow(B.page);
  assert.notEqual(back.id, practice.id, "the original is a different project from the practice copy");
  assert.deepEqual(shape(back), studioShape, "back in Studio the original 14-bar arrangement is intact");
  assert.equal(back.loop.mode, "song");
  assert.equal(back.countInBars, 2);
  assert.equal(back.tempoBpm, 300);
  assert.equal(String(await songBars(B.page)), String(studioBars), "song length (ruler cells) is unchanged");
  check("Studio edits (Loop ON, Count-in 2, tempo 300, 14 bars with Intro/Outro) are kept; Simple works on a separate 8-bar practice copy (Loop on, Count-in 1, no Intro/Outro) and Studio returns to the original", `loop ${back.loop.mode} · count-in ${back.countInBars} · practice ${shape(practice).join(",")}`);

  // 7. A saved project is opened exactly as saved, whatever mode the screen is in; a fresh project in that mode still gets its own start.
  const savedTitle = back.title;
  await B.page.reload();
  await S(B.page).waitFor({ timeout: 60000 });
  await B.page.getByTestId("mode-simple-ui").click();
  await menuItem(B.page, "open-project");
  await B.page.getByTestId("open-dialog").getByRole("button", { name: `Open ${savedTitle}`, exact: true }).click();
  await B.page.getByTestId("style-banner").waitFor();
  await B.page.waitForFunction(() => !/Loading…/.test(document.querySelector('[data-testid="style-banner"]')?.textContent ?? ""), null, { timeout: 30000 });
  await B.page.getByTestId("count-in").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "song", countIn: "2" });
  await B.page.getByTestId("mode-studio-ui").click();
  await B.page.getByTestId("loop-mode").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "song", countIn: "2" });
  const reopened = await stored(B.page);
  assert(reopened.some(project => JSON.stringify(shape(project)) === JSON.stringify(studioShape) && project.loop.mode === "song" && project.countInBars === 2), "the stored project is untouched");
  // R18B: the "Total: N bars" line is gone with the Arranger Sections panel; the last Section block ends at the song's last bar.
  assert.match(await B.page.locator('[data-testid="timeline-strip"] [role="listitem"]').last().getAttribute("aria-label"), new RegExp(`to ${studioBars}$`));
  await menuItem(B.page, "new-project");
  await B.page.getByTestId("loop-mode").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "off", countIn: "0" }, "New Project in Studio Mode starts from the Studio defaults");
  const savedDefault = await savedNow(B.page);
  // Rule (Audit R17C "after Save the project keeps its layout when switching modes" + Audit R18C "Simple does not offer Intro or Outro ... entering Simple
  // from that project offers an explicitly confirmed eight-bar practice copy. The original remains saved"): the saved 14-bar Studio project is not
  // changed; Simple opens its own 8-bar practice copy with the Simple defaults, and returning to Studio shows the saved original again.
  await B.page.getByTestId("mode-simple-ui").click(); // the confirmation dialog is answered "yes" by watch()
  await B.page.getByTestId("count-in").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "song", countIn: "1" }, "Simple opens a practice copy with the Simple defaults");
  assert.deepEqual(shape(await savedNow(B.page)), ["main-a:3", "fill-a", "main-b:3", "fill-b"], "the practice copy is the 8-bar Simple pattern without Intro/Outro");
  assert.deepEqual((await stored(B.page)).find(project => project.id === savedDefault.id), savedDefault, "the saved Studio original is untouched in storage");
  await B.page.getByTestId("mode-studio-ui").click();
  await B.page.getByTestId("loop-mode").waitFor();
  assert.deepEqual(await controls(B.page), { loop: "off", countIn: "0" }, "back in Studio the original settings are intact");
  assert.deepEqual(shape(await snapshot(B.page)), studioShape, "back in Studio the original 14-bar arrangement is intact");
  check("A saved project opens exactly as saved (sections, Loop, Count-in) in either mode; New Project starts from the current mode's defaults", `${savedTitle}`);

} catch (error) {
  if (!error?.seedOnly) {
    failure = error;
    console.error("FAIL", error?.stack ?? error);
    for (const who of actors) await who.page.screenshot({ path: resolve(output, `failure-${who.label.replace(/\W+/g, "_")}.png`) }).catch(() => undefined);
  } else writeFileSync(resolve(output, "r17c-seed.json"), JSON.stringify(evidence, null, 1));
} finally {
  report.finished = new Date().toISOString();
  report.failure = failure ? String(failure?.stack ?? failure) : null;
  writeFileSync(resolve(output, "r17c-ux-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) process.exit(1);
if (report.consoleErrors.length) { console.error("Console errors:", report.consoleErrors); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED; ${report.consoleErrors.length} console errors; ${report.ignoredConsole.length} ignored browser-logged request failures.`);
