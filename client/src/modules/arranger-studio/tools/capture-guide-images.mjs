// MT-05V2.R18 acceptance in Chromium: MULTITRACK RECORDING & STUDIO WORKSPACE in the Arranger Studio of the main app (/arranger-studio),
// on the integrated development environment (real main client + Worker + D1 test bed, one origin).
//
// Chromium here has no MIDI keyboard and no microphone: the page gets a stand-in for Web MIDI (one input, played by this script) and
// Chromium runs with its own fake capture device fed by a WAV tone. Everything after those two inputs (Studio, recorder, engine, IndexedDB,
// exports) is the real code. This is a SIMULATED-DEVICE test; it is not a test with real hardware.
//
//   node check-r18-multitrack.mjs <output-dir-outside-the-repo>   (same environment variables as check-r09-midi.mjs)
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
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const devPort = Number(process.env.ARRANGER_INTEGRATED_PORT ?? 4187);
const port = Number(process.env.ARRANGER_TESTBED_PORT ?? 4197);
const origin = `http://127.0.0.1:${port}`;
const output = process.argv[2];
assert(output, "Pass an output directory (outside the repository).");
assert(process.env.ARRANGER_CORE_SOUND_ASSETS, "Set ARRANGER_CORE_SOUND_ASSETS to the Core Sound Library 03D sample directory.");
mkdirSync(output, { recursive: true });
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const persist = resolve(output, "persist");
const fixture = name => fileURLToPath(new URL(`../style-lab/fixtures/${name}`, import.meta.url));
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

// ---- the stand-in for Web MIDI (runs in the page before any script) ----------------------------------------------------------
function fakeMidi(mode) {
  if (mode === "unsupported") { delete Navigator.prototype.requestMIDIAccess; return; }
  if (mode === "denied") {
    Navigator.prototype.requestMIDIAccess = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    return;
  }
  const input = { id: "r18-input", name: "Đàn thử R18", manufacturer: "THAIKEYBOARD test", type: "input", state: "connected", connection: "open", onmidimessage: null };
  const access = { inputs: new Map([[input.id, input]]), outputs: new Map(), sysexEnabled: false, onstatechange: null };
  window.__midi = { asked: 0, sent: [] };
  /** Unplugs the keyboard: the browser tells the page by a state change. */
  window.__midiUnplug = () => { input.state = "disconnected"; input.connection = "closed"; access.inputs.delete(input.id); access.onstatechange?.({ port: input }); };
  Navigator.prototype.requestMIDIAccess = function requestMIDIAccess() { window.__midi.asked++; return Promise.resolve(access); };
  /** Sends one message now, with the browser's own clock, the way a keyboard's message arrives. */
  window.__midiSend = bytes => {
    const timeStamp = performance.now();
    window.__midi.sent.push({ bytes, timeStamp });
    input.onmidimessage?.({ data: Uint8Array.from(bytes), timeStamp, target: input });
    return timeStamp;
  };
}
function instrumentAudio() {
  const state = { contexts: [] };
  window.__r18 = state;
  const Native = window.AudioContext;
  window.AudioContext = class extends Native { constructor(...args) { super(...args); state.contexts.push(this); } };
}

// ---- fake microphone tone ----
const toneRate = 48000;
const tonePath = resolve(output, "fake-mic-440hz.wav");
{
  const seconds = 40;
  const frames = toneRate * seconds;
  const bytes = Buffer.alloc(44 + frames * 2);
  bytes.write("RIFF", 0, "latin1"); bytes.writeUInt32LE(36 + frames * 2, 4); bytes.write("WAVE", 8, "latin1"); bytes.write("fmt ", 12, "latin1");
  bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(toneRate, 24); bytes.writeUInt32LE(toneRate * 2, 28);
  bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write("data", 36, "latin1"); bytes.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) bytes.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / toneRate) * 0.25 * 32767), 44 + i * 2);
  writeFileSync(tonePath, bytes);
}

// ---- browsers -------------------------------------------------------------------------------------------------------
const launch = () => chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${tonePath}`] });
const browserA = await launch();
const browserB = await launch();

function watch(page, label) {
  page.on("console", message => {
    if (message.type() !== "error") return;
    const location = message.location()?.url ?? "";
    if (/favicon/.test(location) || /favicon/.test(message.text())) return;
    const line = `${label}: ${message.text()} ${location}`;
    (/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_FAILED|net::|@vite\/client|WebSocket/.test(`${message.text()} ${location}`) ? report.ignoredConsole : report.consoleErrors).push(line);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
  page.on("dialog", dialog => void dialog.accept());
}
async function actor(browser, kind, label, midi = "keyboard", viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true });
  if (kind) await context.addCookies([{ name: "tk-test-user", value: kind, url: origin }]);
  await context.addInitScript(instrumentAudio);
  await context.addInitScript(fakeMidi, midi);
  const page = await context.newPage();
  watch(page, label);
  return { context, page, label };
}
async function shot(page, name) {
  await page.screenshot({ path: resolve(output, `${name}.png`) });
  report.screenshots.push(`${name}.png`);
}
async function downloadOf(page, testId) {
  await menuItem(page, "export-menu");
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.getByTestId(testId).click()]);
  const path = resolve(output, `download-${testId}-${download.suggestedFilename()}`);
  await download.saveAs(path);
  return { name: download.suggestedFilename(), bytes: readFileSync(path) };
}

// ---- reading exported files ------------------------------------------------------------------------------------------------
function readMidi(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(bytes.subarray(0, 4).toString("latin1"), "MThd");
  const trackCount = view.getUint16(10);
  let offset = 14;
  const tracks = [];
  for (let index = 0; index < trackCount; index++) {
    const length = view.getUint32(offset + 4);
    let at = offset + 8;
    const end = at + length;
    let tick = 0;
    let status = 0;
    const track = { name: "", notes: [] };
    const readVar = () => { let value = 0; let byte; do { byte = bytes[at++]; value = (value << 7) | (byte & 0x7f); } while (byte & 0x80); return value; };
    while (at < end) {
      tick += readVar();
      if (bytes[at] & 0x80) status = bytes[at++];
      if (status === 0xff) {
        const type = bytes[at++];
        const size = readVar();
        if (type === 0x03) track.name = new TextDecoder().decode(bytes.subarray(at, at + size));
        at += size;
        continue;
      }
      const kind = status & 0xf0;
      if (kind === 0xc0 || kind === 0xd0) { at += 1; continue; }
      const a = bytes[at++];
      const b = bytes[at++];
      if (kind === 0x90 && b > 0) track.notes.push({ tick, key: a, velocity: b });
    }
    tracks.push(track);
    offset = end;
  }
  return tracks;
}
function wavPeak(bytes) {
  let peak = 0;
  for (let at = 44; at + 1 < bytes.length; at += 2) peak = Math.max(peak, Math.abs(bytes.readInt16LE(at)));
  return peak / 32768;
}

// ---- Admin side: publish one fixture Style ------------------------------------------------------------------------------------
const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const toolbar = page => page.locator('[data-testid="editor-toolbar"]:visible');
async function publishFixture(page) {
  await page.goto(`${origin}/admin`);
  const nav = page.getByRole("navigation", { name: "Quản trị" });
  await nav.waitFor({ timeout: 60000 });
  await nav.getByRole("link", { name: "Style Manager", exact: true }).click();
  await page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await page.waitForSelector("button.stop", { timeout: 90000 });
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 90000 });
  await tab(page, "Style Editor").click();
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(fixture("lab-original-sff2.sty"));
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  if ((await page.getByRole("button", { name: "Nâng cao", exact: true }).getAttribute("aria-pressed")) !== "true") await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.waitForFunction(() => document.body.innerText.includes("Verse"), null, { timeout: 90000 });
  await page.waitForTimeout(500);
  for (const [label, name] of Object.entries({ "Main A": "Verse", "Main B": "Chorus", "Fill A": "Turn A", "Fill B": "Turn B" })) {
    await page.getByLabel(`Section nguồn cho ${label}`).selectOption(name, { timeout: 60000 });
  }
  await page.locator(".chord-input input").fill("C | Dm | Em | F");
  await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
  // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  await page.locator("button.stop").first().click().catch(() => undefined);
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R18");
  await dialog.getByLabel("Danh mục Style").selectOption({ label: "Pop" });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R18).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Quản lý kho").click();
  const row = page.locator('[data-testid="catalog-admin"] li[data-style-id]').filter({ hasText: "Fixture Pop R18" }).first();
  await row.waitFor();
  await row.getByRole("button", { name: /^Xuất bản / }).click();
  const review = page.getByTestId("publish-check");
  await review.waitFor();
  const box = review.getByRole("checkbox", { name: /Tôi đã xem/ });
  if (await box.count()) await box.check();
  await review.getByRole("button", { name: "Xác nhận xuất bản" }).click();
  await page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
}

// ---- Studio helpers ---------------------------------------------------------------------------------------------------------
const S = page => page.getByTestId("arranger-studio");
async function openStudioWithStyle(page) {
  await page.goto(`${origin}/arranger-studio`);
  await S(page).waitFor({ timeout: 60000 });
  await loadStyleDialog(page, "Fixture Pop R18", { timeout: 30000 });
  await page.getByTestId("style-banner").filter({ hasText: "Fixture Pop R18" }).waitFor({ timeout: 30000 });
  await page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
}
async function chords(page, text) {
  if (!(await page.getByTestId("quick-text").isVisible().catch(() => false))) await page.getByTestId("quick-open").click();
  await page.getByTestId("quick-text").fill(text);
  await page.getByTestId("quick-apply").click();
  await page.getByTestId("quick-text").waitFor({ state: "detached" });
}
const position = page => page.getByTestId("now-position").innerText();
async function waitForBar(page, bar, beat = 1) {
  await page.waitForFunction(([b, k]) => {
    const match = /Bar (\d+) : Beat (\d+)/.exec(document.querySelector('[data-testid="now-position"]')?.textContent ?? "");
    return !!match && (Number(match[1]) > b || (Number(match[1]) === b && Number(match[2]) >= k));
  }, [bar, beat], { timeout: 60000, polling: 5 });
}
/** The heard chord readout over a stretch of playback. */
async function chordsHeard(page, ms) {
  const seen = [];
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const text = await page.getByTestId("now-chord").innerText();
    if (text !== seen.at(-1)) seen.push(text);
    await page.waitForTimeout(40);
  }
  return seen;
}
const storedProjects = page => page.evaluate(() => Object.entries(localStorage).filter(([key]) => /^thaikeyboard\.arranger-studio\.(a\.[0-9a-f]{16}\.)?project\.v1\./.test(key)).map(([, value]) => JSON.parse(value)));
const stripOf = page => page.locator('[data-testid="studio-mixer"] li[data-track-id="performance"]');
let failure;
try {
  start("integrated-dev", process.execPath, [resolve(repo, "node_modules/vite/bin/vite.js"), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  check("integrated dev environment started (main client; Worker + D1 test bed in front, fresh D1)", origin);
  const admin = await actor(browserA, "admin", "A-admin", "keyboard", { width: 1600, height: 1000 });
  await publishFixture(admin.page);
  check("Admin publishes the fixture Pop 4/4 Style (Dashboard -> Style Manager)");
  // ---- User Guide pictures: real screens of this build, English and Tiếng Việt (viewport 1280x800, 1x). ----
  const G = await actor(browserB, "member", "guide", "keyboard", { width: 1280, height: 800 });
  const W = G.page;
  const pics = resolve(output, "guide-images"); mkdirSync(pics, { recursive: true });
  await openStudioWithStyle(W);
  await chords(W, "C, G@3 | Dm | Em | F");
  await menuItem(W, "menu-view-studio");
  await W.getByTestId("track-area").waitFor();
  await W.getByTestId("tempo").fill("90");
  const gp = await (async () => {
    const before = await W.$$eval('[data-lane="rec"]', rows => rows.map(row => row.getAttribute("data-track-id")));
    await W.getByTestId("add-midi-track").click();
    await W.waitForFunction(n => document.querySelectorAll('[data-lane="rec"]').length === n + 1, before.length);
    const id = (await W.$$eval('[data-lane="rec"]', rows => rows.map(row => row.getAttribute("data-track-id")))).find(x => !before.includes(x));
    await W.getByTestId(`track-name-${id}`).dblclick();
    await W.getByTestId(`track-rename-${id}`).fill("Piano");
    await W.keyboard.press("Enter");
    return id;
  })();
  await menuItem(W, "menu-midi-settings");
  await W.getByTestId("midi-connect").click();
  await W.getByTestId("midi-input").waitFor();
  await W.keyboard.press("Escape");
  await W.getByTestId(`arm-${gp}`).click();
  await W.getByTestId("record").click();
  await waitForBar(W, 2);
  for (const k of [60, 64, 67]) { await W.evaluate(n => window.__midiSend([0x90, n, 100]), k); await W.waitForTimeout(150); await W.evaluate(n => window.__midiSend([0x80, n, 0]), k); }
  await waitForBar(W, 4);
  await W.getByTestId("stop").click();
  await W.locator(`[data-testid="lane-${gp}"] [data-testid="clip"]`).first().waitFor({ timeout: 15000 });
  await W.locator(`[data-testid="lane-${gp}"] [data-testid="clip"]`).first().click();
  const shotOf = async (name, lang, locator) => {
    const file = resolve(pics, `${name}-${lang}.png`);
    if (locator) await locator.screenshot({ path: file }); else await W.screenshot({ path: file, clip: { x: 0, y: 0, width: 1280, height: 520 } });
    report.screenshots.push(`guide-images/${name}-${lang}.png`);
  };
  async function capture(lang) {
    await menuItem(W, "menu-preferences");
    await W.getByTestId(`pref-lang-${lang}`).check();
    await shotOf("prefs", lang, W.getByTestId("preferences-dialog").locator(".as-dialog-card"));
    await W.getByTestId("preferences-done").click();
    await shotOf("modes", lang);
    await menuItem(W, "menu-load-style");
    await W.getByTestId("styles-dialog").waitFor();
    await shotOf("style", lang, W.getByTestId("styles-dialog").locator(".as-dialog-card, > div").first());
    await W.keyboard.press("Escape");
    if (await W.getByTestId("styles-dialog").isVisible().catch(() => false)) await W.getByTestId("styles-dialog").getByRole("button", { name: /close|đóng|✕/i }).first().click();
    await W.locator('[data-testid="chord-block"]').first().click();
    await W.getByTestId("chord-popup").waitFor();
    await shotOf("chords", lang, W.getByTestId("chord-popup"));
    await W.keyboard.press("Escape");
    if (!(await W.getByTestId("quick-text").isVisible().catch(() => false))) await W.getByTestId("quick-open").click();
    await shotOf("notation", lang, W.getByTestId("quick-dialog"));
    await W.getByTestId("quick-apply").click();
    await W.getByTestId("quick-text").waitFor({ state: "detached" });
    await shotOf("sections", lang, W.getByTestId("section-palette"));
    await shotOf("tracks", lang, W.getByTestId("track-area"));
    await shotOf("overdub", lang, W.getByTestId("track-area"));
    await shotOf("record", lang, W.getByTestId("studio-transport"));
    if (!(await W.getByTestId("inspector").isVisible().catch(() => false))) await W.getByTestId("toggle-inspector").click();
    await shotOf("clips", lang, W.getByTestId("inspector"));
    await shotOf("mixer", lang, W.getByTestId("studio-mixer"));
    await W.getByTestId("menu-file").click();
    await shotOf("save", lang, W.getByTestId("menu-list-file"));
    await W.keyboard.press("Escape");
    await menuItem(W, "export-menu");
    await shotOf("export", lang, W.getByTestId("export-dialog").locator(".as-dialog-card"));
    await W.keyboard.press("Escape");
    if (await W.getByTestId("export-dialog").isVisible().catch(() => false)) await W.getByTestId("export-dialog").getByRole("button", { name: /close|đóng|✕/i }).first().click();
    await menuItem(W, "menu-key-commands");
    await shotOf("keys", lang, W.getByTestId("keys-dialog").locator(".as-dialog-card"));
    await W.getByTestId("keys-done").click();
  }
  await capture("en");
  await capture("vi");
  await menuItem(W, "menu-preferences");
  await W.getByTestId("pref-lang-en").check();
  await W.getByTestId("preferences-done").click();
  check("User Guide pictures captured from the real UI (14 topics × English and Tiếng Việt)", `${report.screenshots.filter(x => x.startsWith("guide-images/")).length} files`);
  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors in any browser", `${report.ignoredConsole.length} network notes ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r18-multitrack-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
