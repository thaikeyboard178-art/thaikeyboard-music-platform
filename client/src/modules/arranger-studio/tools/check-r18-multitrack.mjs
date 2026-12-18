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
  if (mode === "nodevice") {
    // R20D: the browser allows MIDI, but no keyboard is plugged in (the owner's own case).
    window.__midi = { asked: 0, sent: [] };
    const input = { id: "r20e-input", name: "Đàn thử R20E", manufacturer: "THAIKEYBOARD test", type: "input", state: "connected", connection: "open", onmidimessage: null };
    const access = { inputs: new Map(), outputs: new Map(), sysexEnabled: false, onstatechange: null };
    Navigator.prototype.requestMIDIAccess = function requestMIDIAccess() { window.__midi.asked++; return Promise.resolve(access); };
    /** R20E: plugs the keyboard in / pulls it out after the page is open; the browser tells the page by a state change. */
    window.__midiPlug = () => { input.state = "connected"; input.connection = "open"; access.inputs.set(input.id, input); access.onstatechange?.({ port: input }); };
    window.__midiUnplug = () => { input.state = "disconnected"; input.connection = "closed"; access.inputs.delete(input.id); access.onstatechange?.({ port: input }); };
    return;
  }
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
      else if(kind===0x80||kind===0x90){
        const on=track.notes.find(n=>n.key===a&&n.end===undefined);
        if(on)on.end=tick;
      }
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

  const B = await actor(browserB, "member", "B-member", "keyboard", { width: 1440, height: 900 });
  const P = B.page;
  const laneIds = async () => P.$$eval('[data-lane="rec"]', rows => rows.map(row => row.getAttribute("data-track-id")));
  const clipsIn = id => P.locator(`[data-testid="lane-${id}"] [data-testid="clip"]`);
  const stored = async () => (await storedProjects(P)).at(-1);
  async function addTrack(kind, name) {
    const before = await laneIds();
    await P.getByTestId(kind === "midi" ? "add-midi-track" : "add-audio-track").click();
    await P.waitForFunction(n => document.querySelectorAll('[data-lane="rec"]').length === n + 1, before.length);
    const id = (await laneIds()).find(x => !before.includes(x));
    // R18B: the name is edited on the Track List itself (double-click), not in the Inspector.
    await P.getByTestId(`track-name-${id}`).dblclick();
    await P.getByTestId(`track-rename-${id}`).fill(name);
    await P.getByTestId(`track-rename-${id}`).press("Enter");
    return id;
  }
  async function recordPass(notes, barFrom = 2, barTo = 4) {
    await P.getByTestId("record").click();
    await waitForBar(P, barFrom);
    for (const key of notes) { await P.evaluate(k => window.__midiSend([0x90, k, 100]), key); await P.waitForTimeout(150); await P.evaluate(k => window.__midiSend([0x80, k, 0]), key); }
    await waitForBar(P, barTo);
    await P.getByTestId("stop").click();
    await P.getByTestId("record-state").filter({ hasText: /armed|ready|Record/i }).first().waitFor({ timeout: 15000 }).catch(() => undefined);
  }
  await P.goto(`${origin}/arranger-studio`);
  await S(P).waitFor({ timeout: 60000 });
  // 1-2. Studio Project + Load Style
  await loadStyleDialog(P, "Fixture Pop R18", { timeout: 30000 });
  await P.getByTestId("style-banner").filter({ hasText: "Fixture Pop R18" }).waitFor({ timeout: 30000 });
  if (process.env.ARRANGER_TEST_PERSONAL) await (await import("./check-personal.mjs")).checkPersonal(P,origin,check);
  await menuItem(P, "menu-view-studio");
  await P.getByTestId("track-area").waitFor();
  assert.equal(await P.getByTestId("record").isDisabled(), true, "Record is disabled with no armed track");
  check("Steps 1-2: Studio Project created and Style loaded; Record is disabled while no track is armed");
  // 3. chord loop with several chords in one bar
  await chords(P, "C, G@3 | Dm | Em | F");
  assert((await P.getByTestId("chord-block").count()) >= 5, "five chord blocks (two in bar 1)");
  await shot(P, "r18-step03-chords");
  check("Step 3: a bar with two chords (C @3 G) gives five blocks on the Chord Track");
  // 4. Sections
  assert((await P.locator('[data-testid="lane-arranger"] [data-section], [data-testid="lane-arranger"] button').count()) > 0);
  check("Step 4: the Arranger Track shows the Section blocks");
  // 5-6. MIDI Piano
  await P.getByTestId("tempo").fill("90");
  const piano = await addTrack("midi", "Piano");
  await menuItem(P, "menu-midi-settings"); // R18B: MIDI connection lives in Tools > MIDI Settings
  await P.getByTestId("midi-connect").click();
  await P.getByTestId("midi-input").waitFor();
  await P.getByTestId("midi-latency").fill("10");
  assert.equal(await P.getByTestId("midi-latency").inputValue(), "10");
  await P.keyboard.press("Escape");
  await P.getByTestId(`arm-${piano}`).click();
  assert.equal(await P.getByTestId("record").isDisabled(), false, "Record enabled once a track is armed");
  await recordPass([60, 64, 67]);
  await clipsIn(piano).first().waitFor({ timeout: 15000 });
  assert.equal(await clipsIn(piano).count(), 1);
  await shot(P, "r18-step06-piano");
  check("Steps 5-6: MIDI Piano track created, armed, recorded; one MIDI Clip with notes");
  // 7-8. MIDI Strings while hearing Piano
  const strings = await addTrack("midi", "Strings");
  await P.getByTestId(`track-sound-${strings}`).click(); // R18B: the sound is chosen right on the Track List
  await P.getByTestId("sound-search").fill("violin");
  await P.locator('[data-testid^="sound-"]:not([data-testid^="sound-listen"]):not([data-testid="sound-selector"]):not([data-testid="sound-search"])').first().click();
  await P.keyboard.press("Escape");
  await P.getByTestId(`arm-${strings}`).click();
  assert.equal(await P.getByTestId(`arm-${piano}`).getAttribute("aria-pressed"), "false", "only one MIDI track armed");
  await recordPass([55, 59, 62]);
  await clipsIn(strings).first().waitFor({ timeout: 15000 });
  assert.equal(await clipsIn(piano).count(), 1, "the Piano clip is untouched (no overwrite)");
  check("Steps 7-8: MIDI Strings recorded as an overdub; the Piano clip is untouched", "violin");
  // 9-10. Audio Guitar
  const guitar = await addTrack("audio", "Guitar");
  await P.getByTestId("toggle-inspector").click(); // R18B: the Inspector is closed by default
  await P.getByTestId("audio-connect").click();
  await P.getByTestId("audio-device").waitFor({ timeout: 20000 });
  await P.getByTestId("audio-latency").fill("12");
  assert.equal(await P.getByTestId("audio-latency").inputValue(), "12");
  await P.getByTestId(`arm-${guitar}`).click();
  await P.getByTestId("record").click();
  await waitForBar(P, 4);
  await P.getByTestId("stop").click();
  await clipsIn(guitar).first().waitFor({ timeout: 20000 });
  assert((await P.locator(`[data-testid="lane-${guitar}"] [data-testid="waveform"]`).count()) >= 1, "real waveform drawn");
  check("Steps 9-10: Audio Guitar recorded with a waveform (simulated microphone: 440 Hz tone)");
  // 11-12. Audio Vocal
  const vocal = await addTrack("audio", "Vocal");
  await P.getByTestId(`arm-${vocal}`).click();
  await P.getByTestId("record").click();
  await waitForBar(P, 3);
  await P.getByTestId("stop").click();
  await clipsIn(vocal).first().waitFor({ timeout: 20000 });
  await shot(P, "r18-step12-four-tracks");
  assert.equal((await laneIds()).length, 4);
  check("Steps 11-12: Audio Vocal recorded; four Recording Tracks exist");
  await (await import("./check-edits.mjs")).checkEdits(P,clipsIn,piano,guitar,check);
  // 13. move a clip
  const clip = clipsIn(piano).first();
  const startBefore = Number(await clip.getAttribute("data-start"));
  await clip.click();
  await P.getByTestId("clip-later").click();
  await P.waitForTimeout(100);
  const startAfter = Number(await clipsIn(piano).first().getAttribute("data-start"));
  assert(startAfter > startBefore, "clip moved later");
  const inspectorBottom = P.getByTestId("insp-clip").locator("button").last();
  await inspectorBottom.scrollIntoViewIfNeeded();
  assert(await inspectorBottom.isVisible());
  const bounds = await inspectorBottom.boundingBox();
  const transport = await P.getByTestId("studio-transport").boundingBox();
  assert(bounds.y + bounds.height <= transport.y + 1, "Inspector's final action can scroll above the Transport");
  await clipsIn(piano).first().scrollIntoViewIfNeeded();
  const box = await clipsIn(piano).first().boundingBox();
  await P.mouse.move(box.x + 10, box.y + box.height / 2);
  await P.mouse.down();
  await P.mouse.move(box.x + 130, box.y + box.height / 2, { steps: 8 });
  await P.mouse.up();
  const startDragged = Number(await clipsIn(piano).first().getAttribute("data-start"));
  await shot(P, "r18-step13-drag"); assert(startDragged > startAfter, `clip dragged later on the shared timeline (${startAfter} -> ${startDragged}, box ${JSON.stringify(box)})`);
  check("Step 13: a clip moves by the Inspector nudge and by dragging on the Timeline", `${startBefore} → ${startAfter} → ${startDragged} ticks`);
  // 14. Mixer
  await P.getByTestId("mute-" + vocal).click();
  assert.equal(await P.getByTestId("mute-" + vocal).getAttribute("aria-pressed"), "true");
  await P.getByTestId("mute-" + vocal).click();
  await P.getByTestId("solo-" + strings).click();
  await P.getByTestId("solo-" + strings).click();
  await P.getByTestId("mixer-tab-project").click(); // R18B: the student's tracks are on the Project Mixer tab
  const groups = await P.locator('[data-testid^="mixer-group-"]').evaluateAll(list => list.map(el => el.getAttribute("data-testid")));
  assert(groups.includes("mixer-group-midi") && groups.includes("mixer-group-audio"), `mixer groups: ${groups}`);
  await P.getByTestId("mixer-tab-arranger").click();
  await P.getByTestId("lane-chords").scrollIntoViewIfNeeded();
  const chordLayout = await P.getByTestId("track-scroll").evaluate(scroller => {
    const initial = scroller.scrollTop;
    scroller.scrollTop = scroller.scrollHeight;
    const ruler = scroller.querySelector('[data-testid="ruler"]').getBoundingClientRect();
    const label = scroller.querySelector('[data-testid="lane-chords"] b').getBoundingClientRect();
    const result = { scrolled: scroller.scrollTop > 0, rulerBottom: ruler.bottom, labelTop: label.top };
    scroller.scrollTop = initial;
    return result;
  });
  assert(chordLayout.scrolled && chordLayout.labelTop >= chordLayout.rulerBottom, "sticky ruler never covers the chord label");
  const meterHeight = await P.getByTestId("studio-mixer").locator(".as-strips .level-meter").first().evaluate(meter => meter.clientHeight);
  assert(meterHeight >= 9, "track meter leaves room for the CLIP label");
  await shot(P, "r18-step14-mixer");
  check("Step 14: Mixer has Arranger / MIDI / Audio groups; Mute and Solo toggle on a Recording Track");
  // 15-17. Save, reload, reopen, verify
  await menuItem(P, "menu-save-project");
  await P.waitForTimeout(800);
  const before = await stored();
  assert.equal(before.schemaVersion, 2);
  assert.equal(before.recTracks.length, 4);
  assert.equal(before.clips.length, 4);
  const sizeBefore = JSON.stringify(before.clips.map(c => [c.trackId, c.startTick, c.kind]));
  await P.reload();
  await S(P).waitFor({ timeout: 60000 });
  await menuItem(P, "open-project");
  await P.getByTestId("open-dialog").getByRole("button", { name: /^Open / }).first().click();
  await P.waitForTimeout(1500);
  if (await P.getByTestId("open-dialog").isVisible()) { await shot(P, "r18-step16-open-failed"); throw new Error("open failed: " + (await P.locator('[role="status"],[role="alert"],.as-notice').allInnerTexts()).join(" | ")); }
  await shot(P, "r18-step16-opened");
  await P.waitForTimeout(1500);
  if (!(await P.getByTestId("track-area").isVisible().catch(() => false))) await menuItem(P, "menu-view-studio");
  await P.getByTestId("track-area").waitFor({ timeout: 30000 });
  await P.waitForFunction(() => document.querySelectorAll('[data-testid="lane-chords"] [data-testid="chord-block"]').length >= 5);
  assert.equal((await laneIds()).length, 4);
  assert.equal(await P.locator('[data-lane="rec"] [data-testid="clip"]').count(), 4);
  await P.locator('[data-testid="waveform"]').first().waitFor({ timeout: 20000 });
  const audioClips = P.locator('[data-testid="clip"][data-clip-kind="audio"]');
  await P.getByTestId("tempo").fill("92");
  await P.waitForFunction(() => document.querySelectorAll('[data-testid="clip"][data-clip-kind="audio"].is-blocked').length === 2);
  await P.getByTestId("tempo").fill("90");
  await P.waitForFunction(() => document.querySelectorAll('[data-testid="clip"][data-clip-kind="audio"].is-blocked').length === 0);
  assert.equal(await audioClips.count(), 2, "restoring the recorded tempo keeps both audio clips");
  const after = await stored();
  assert.equal(JSON.stringify(after.clips.map(c => [c.trackId, c.startTick, c.kind])), sizeBefore);
  await shot(P, "r18-step17-reopened");
  check("Steps 15-17: saved, page reloaded, project reopened: 4 tracks, 4 clips (positions equal), Audio waveforms read back from IndexedDB");
  // 18. exports
  await menuItem(P, "export-menu");
  await P.getByTestId("export-format-wav").check();
  const [wavDl] = await Promise.all([P.waitForEvent("download", { timeout: 180000 }), P.getByTestId("export-wav-all").click()]);
  const wavPath = resolve(output, "mixdown.wav"); await wavDl.saveAs(wavPath);
  const wav = readFileSync(wavPath);
  const mixPeak = wavPeak(wav);
  assert(mixPeak > 0.05, `mixdown has signal (peak ${mixPeak})`);
  if (!(await P.getByTestId("export-dialog").isVisible())) await menuItem(P, "export-menu");
  const [bkDl] = await Promise.all([P.waitForEvent("download", { timeout: 180000 }), P.getByTestId("export-wav").click()]);
  const bkPath = resolve(output, "backing.wav"); await bkDl.saveAs(bkPath);
  const bk = readFileSync(bkPath);
  assert.notDeepEqual(bk.subarray(44, 20000), wav.subarray(44, 20000), "the mixdown differs from the backing-only export");
  if (!(await P.getByTestId("export-dialog").isVisible())) await menuItem(P, "export-menu");
  await P.getByTestId("export-format-mp3").check();
  const mp3Credit = P.getByTestId("mp3-credit");
  assert.match(await mp3Credit.innerText(), /LAME[\s\S]*LGPL/);
  assert.equal(await mp3Credit.getByRole("link").getAttribute("href"), "https://lame.sourceforge.net/");
  const [mp3Dl] = await Promise.all([P.waitForEvent("download", { timeout: 240000 }), P.getByTestId("export-wav-all").click()]);
  const mp3Path = resolve(output, "mixdown.mp3"); await mp3Dl.saveAs(mp3Path);
  const mp3 = readFileSync(mp3Path);
  assert(mp3.length > 5000 && (mp3[0] === 0xff || mp3.subarray(0, 3).toString("latin1") === "ID3"), "MP3 header");
  if (!(await P.getByTestId("export-dialog").isVisible())) await menuItem(P, "export-menu");
  assert((await P.getByTestId("export-midi-note").innerText()).includes("cannot be exported"), "the dialog says Audio cannot be exported as MIDI");
  const [midDl] = await Promise.all([P.waitForEvent("download", { timeout: 60000 }), P.getByTestId("export-midi-all").click()]);
  const midPath = resolve(output, "all.mid"); await midDl.saveAs(midPath);
  const tracks = readMidi(readFileSync(midPath));
  assert(tracks.some(t => t.name === "Piano" && t.notes.length === 3), JSON.stringify(tracks.map(t => [t.name, t.notes.length])));
  assert(tracks.some(t => t.name === "Strings" && t.notes.length === 3));
  assert(!tracks.some(t => /Guitar|Vocal/.test(t.name)), "audio tracks are not in the MIDI file");
  await shot(P, "r18-step18-export");
  check("Step 18: WAV mixdown, backing WAV, MP3 mixdown and MIDI exported", `WAV peak ${mixPeak.toFixed(2)}, MP3 ${mp3.length} bytes, MIDI tracks ${tracks.map(t => `${t.name}:${t.notes.length}`).join(", ")}`);
  await P.keyboard.press("Escape");
  // project file with embedded audio
  if(await P.getByTestId("export-dialog").isVisible()) await P.getByTestId("export-dialog").getByRole("button", { name: "Close" }).click();
  const [pfDl] = await Promise.all([P.waitForEvent("download", { timeout: 60000 }), menuItem(P, "export-project-menu")]);
  const pfPath = resolve(output, "project.tkarranger.json"); await pfDl.saveAs(pfPath);
  const pf = JSON.parse(readFileSync(pfPath, "utf8"));
  assert(pf.assets && Object.keys(pf.assets).length === 2 && Object.values(pf.assets).every(a => a.pcm16.length > 1000), "project file embeds both audio recordings");
  check("Project export carries the audio data itself (2 assets embedded), not only a pointer to IndexedDB", `${Object.keys(pf.assets).length} assets`);
  await (await import("./check-edits.mjs")).verifyEdits(P,pfPath,pf,tracks,check);
  // 19. Simple <-> Studio
  await menuItem(P, "menu-view-simple");
  // R18B: Simple is built on the same Timeline (Chord + Arranger tracks), but has no recording tools.
  assert.equal(await P.locator('[data-lane="rec"], [data-testid="add-midi-track"], [data-testid="add-audio-track"]').count(), 0, "Simple shows no multitrack tools");
  assert.equal(await P.getByTestId("record").count(), 0, "Simple shows no Record button");
  await menuItem(P, "menu-view-studio");
  await P.getByTestId("track-area").waitFor();
  assert.equal((await laneIds()).length, 4);
  assert.equal(await P.locator('[data-lane="rec"] [data-testid="clip"]').count(), 4);
  check("Step 19: Simple hides the recording tools; back in Studio all 4 tracks and 4 clips are still there");
  // 20a. Key Commands: remap, refuse reserved keys, report conflicts, ignore keys while typing or in a dialog, persist.
  const metro = () => P.getByTestId("metronome");
  const metroOn = async () => (await metro().getAttribute("aria-pressed")) === "true";
  await menuItem(P, "menu-key-commands");
  await P.getByTestId("keys-dialog").waitFor();
  await P.getByTestId("keys-search").fill("metronome");
  assert.equal(await P.locator('[data-testid^="key-row-"]').count(), 1, "search narrows the list to Metronome");
  await P.getByTestId("key-set-metronome").click();
  await P.keyboard.press("b");
  assert.match(await P.getByTestId("key-set-metronome").innerText(), /B/, "Metronome is now B");
  await P.getByTestId("keys-search").fill("loop");
  await P.getByTestId("key-set-loop").click();
  await P.keyboard.press("Control+w");
  assert(await P.getByTestId("keys-message").isVisible(), "a reserved browser key (Ctrl+W) is refused with a message");
  // the dialog keeps listening after a refusal, so the next key is the user's second try
  await P.keyboard.press("b");
  assert(await P.getByTestId("keys-message").isVisible(), "a key that Metronome already uses is reported as a conflict");
  await P.keyboard.press("Escape");
  const metroBefore = await metroOn();
  await P.keyboard.press("b");
  assert.equal(await metroOn(), metroBefore, "keys do nothing while the Key Commands dialog is open");
  await P.getByTestId("keys-done").click();
  await P.getByTestId("keys-dialog").waitFor({ state: "detached" });
  await P.keyboard.press("b");
  assert.equal(await metroOn(), !metroBefore, "B now toggles the Metronome");
  await P.keyboard.press("c");
  assert.equal(await metroOn(), !metroBefore, "the old key C no longer does");
  await P.keyboard.press("b");
  assert.equal(await metroOn(), metroBefore);
  assert.equal(await metro().getAttribute("data-tip-keys"), "B", "the tooltip shows the new key");
  // typing in a text box must not trigger commands
  const nameBox = P.locator('[data-testid^="track-rename-"]');
  if (await nameBox.count()) { await nameBox.focus(); await P.keyboard.type("bb"); await nameBox.press("Control+a"); await nameBox.press("Backspace"); assert.equal(await metroOn(), metroBefore, "typing in a text box does not trigger keys"); await P.getByTestId("track-area").click({ position: { x: 5, y: 5 } }).catch(() => undefined); }
  // reload: the choice is remembered
  await P.reload();
  await S(P).waitFor({ timeout: 60000 });
  await menuItem(P, "menu-key-commands");
  await P.getByTestId("keys-search").fill("metronome");
  assert.match(await P.getByTestId("key-set-metronome").innerText(), /B/, "the remapped key survives a reload");
  await shot(P, "r18-step20-keys");
  await P.getByTestId("keys-reset-all").click();
  assert.match(await P.getByTestId("key-set-metronome").innerText(), /C/, "Reset All brings back C");
  await P.getByTestId("keys-done").click();
  check("Step 20a: Key Commands — remap, reserved key refused, conflict reported, inert in dialog/typing, remembered after reload, Reset All");
  // 20b. Language: instant switch, remembered, playback not interrupted.
  await menuItem(P, "open-project");
  await P.getByTestId("open-dialog").getByRole("button", { name: /^Open / }).first().click();
  await P.getByTestId("play").click().catch(() => undefined);
  await P.waitForTimeout(600);
  await menuItem(P, "menu-preferences");
  await P.getByTestId("preferences-dialog").waitFor();
  await P.getByTestId("pref-lang-vi").check();
  await P.waitForTimeout(300);
  assert.equal(await P.evaluate(() => document.documentElement.getAttribute("data-studio-lang")), "vi");
  assert.match(await P.getByTestId("preferences-dialog").innerText(), /Ngôn ngữ|Tiếng Việt/);
  const playing = await P.getByTestId("play").evaluate(el => el.classList.contains("is-on"));
  await P.getByTestId("preferences-done").click();
  const menuText = await P.getByTestId("menubar").innerText();
  assert(/Tệp|Chỉnh sửa|Trợ giúp/.test(menuText), `menu is Vietnamese: ${menuText.replace(/\s+/g, " ")}`);
  assert.equal(await P.getByTestId("play").evaluate(el => el.classList.contains("is-on")), playing, "playback state unchanged by the language switch");
  await P.getByTestId("stop").click().catch(() => undefined);
  await shot(P, "r18-step20-vietnamese");
  await P.reload();
  await S(P).waitFor({ timeout: 60000 });
  assert.equal(await P.evaluate(() => document.documentElement.getAttribute("data-studio-lang")), "vi", "Tiếng Việt is remembered after a reload");
  await menuItem(P, "menu-help-guide");
  await P.getByTestId("help-dialog").waitFor();
  assert.equal(await P.locator('[data-testid^="guide-topic-"]').count() >= 14, true, "14 guide topics");
  assert.match(await P.getByTestId("guide-article").innerText(), /[ăâđêôơư]/i, "the guide article is Vietnamese");
  await P.getByTestId("help-close").click();
  await menuItem(P, "menu-preferences");
  await P.getByTestId("pref-lang-en").check();
  await P.getByTestId("preferences-done").click();
  assert.equal(await P.evaluate(() => document.documentElement.getAttribute("data-studio-lang")), "en");
  await menuItem(P, "menu-help-guide");
  assert.doesNotMatch(await P.getByTestId("guide-article").innerText(), /[ăâđêôơư]/i, "the guide article is English again");
  await P.getByTestId("help-close").click();
  check("Step 20b: English ⇄ Tiếng Việt switches instantly, keeps playback, is remembered after reload, and the User Guide follows");
  // ---- R18 acceptance part 2: an older (R17-era, schema 1) project, and device problems. SIMULATED devices only. ----
  const M = await actor(browserB, "member", "M-member", "keyboard", { width: 1440, height: 900 });
  const Q = M.page;
  await openStudioWithStyle(Q);
  await chords(Q, "C, G@3 | Dm | Em | F");
  await menuItem(Q, "menu-save-project");
  await Q.waitForTimeout(800);
  const made = (await storedProjects(Q)).at(-1);
  const v1 = { ...made, id: "old-r17-project", title: "Old R17 project", schemaVersion: 1,
    performance: { instrumentId: "piano", mix: { gainDb: -3, pan: 0.2, mute: false }, notes: [{ key: 72, velocity: 100, startTick: 1920, endTick: 2100 }, { key: 76, velocity: 90, startTick: 2400, endTick: 2600 }], inputName: "Old keyboard" } };
  delete v1.recTracks; delete v1.clips;
  await Q.evaluate(([key, text, summary]) => {
    localStorage.setItem(key, text);
    const index = JSON.parse(localStorage.getItem("thaikeyboard.arranger-studio.projects.v1") ?? "[]");
    localStorage.setItem("thaikeyboard.arranger-studio.projects.v1", JSON.stringify([...index, summary]));
  }, ["thaikeyboard.arranger-studio.project.v1.old-r17-project", JSON.stringify(v1),
    { id: "old-r17-project", title: "Old R17 project", styleName: v1.style.name, styleRevision: v1.style.revision, updatedAt: new Date().toISOString() }]);
  await Q.reload();
  await S(Q).waitFor({ timeout: 60000 });
  await menuItem(Q, "open-project");
  // R20B: a project in the pre-R20B (unowned) store is listed under "Older projects on this device" and is copied into the account first.
  await Q.getByTestId("legacy-projects").getByRole("button", { name: /^Copy Old R17 project/ }).click();
  await Q.getByTestId("open-dialog").getByRole("button", { name: /^Open Old R17 project/ }).first().waitFor({ timeout: 15000 });
  assert.equal(await Q.evaluate(() => localStorage.getItem("thaikeyboard.arranger-studio.project.v1.old-r17-project") !== null), true, "the original stays where it was");
  check("R20B · the older unowned project is offered under 'Older projects on this device' and copied into the signed-in account; the original stays");
  await Q.getByTestId("open-dialog").getByRole("button", { name: /^Open Old R17 project/ }).first().click();
  await Q.waitForTimeout(1500);
  if (!(await Q.getByTestId("track-area").isVisible().catch(() => false))) await menuItem(Q, "menu-view-studio");
  await Q.getByTestId("track-area").waitFor({ timeout: 30000 });
  await Q.waitForFunction(() => document.querySelectorAll('[data-testid="lane-chords"] [data-testid="chord-block"]').length >= 5);
  assert.equal(await Q.locator('[data-lane="rec"]').count(), 1, "the old MIDI performance became one MIDI track");
  assert.equal(await Q.locator('[data-lane="rec"] [data-testid="clip"]').count(), 1, "…holding one clip");
  await shot(Q, "r18-old-project-opened");
  check("Older project (schema 1, R17 era) opens in Studio: 5 chord blocks, the old MIDI performance is now one MIDI track with one clip, chords untouched");
  await menuItem(Q, "menu-save-project");
  // R20F: wait for the saved state (the stored project is schema 2), not a fixed pause, then read it.
  const savedAsV2 = async () => (await storedProjects(Q)).find(p => p.id !== made.id && p.title === "Old R17 project" && p.schemaVersion === 2 && p.clips?.[0]?.notes?.length === 2);
  for (let attempt = 0; attempt < 100 && !(await savedAsV2()); attempt += 1) await Q.waitForTimeout(100);
  const upgraded = (await savedAsV2()) ?? (await storedProjects(Q)).at(-1);
  assert.equal(upgraded.schemaVersion, 2);
  assert.deepEqual(upgraded.globalProgression, made.globalProgression, "chords equal after the upgrade");
  assert.equal(upgraded.clips[0].notes.length, 2, "both old notes are kept");
  check("Saving the old project writes schema 2 with the same chords and both notes");

  // Device problems
  async function deviceCase(label, midi, extra, body) {
    const A = await actor(browserB, "member", label, midi, { width: 1440, height: 900 });
    if (extra) await A.context.addInitScript(extra);
    await openStudioWithStyle(A.page);
    await menuItem(A.page, "menu-view-studio");
    await A.page.getByTestId("track-area").waitFor();
    await body(A.page);
    await A.context.close();
  }
  await deviceCase("dev-nomidi", "unsupported", undefined, async page => {
    await page.getByTestId("add-midi-track").click();
    await menuItem(page, "menu-midi-settings");
    await page.getByTestId("midi-unsupported").waitFor({ timeout: 10000 });
    check("No Web MIDI in the browser: the Inspector says so and nothing crashes", (await page.getByTestId("midi-unsupported").innerText()).slice(0, 90));
  });
  await deviceCase("dev-midi-denied", "denied", undefined, async page => {
    await page.getByTestId("add-midi-track").click();
    await menuItem(page, "menu-midi-settings");
    await page.getByTestId("midi-connect").click();
    await page.getByTestId("midi-denied").waitFor({ timeout: 10000 });
    assert.equal(await page.getByTestId("record").isDisabled(), true, "Record stays disabled");
    check("MIDI permission refused: a clear message, Record stays disabled", (await page.getByTestId("midi-denied").innerText()).slice(0, 90));
  });
  await deviceCase("dev-mic-denied", "keyboard", () => {
    const reject = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    navigator.mediaDevices.getUserMedia = reject;
  }, async page => {
    await page.getByTestId("add-audio-track").click();
    await page.getByTestId("toggle-inspector").click();
    await page.getByTestId("audio-connect").click();
    await page.getByTestId("audio-denied").waitFor({ timeout: 10000 });
    assert.equal(await page.getByTestId("record").isDisabled(), true, "Record stays disabled");
    check("Microphone permission refused: a clear message, Record stays disabled", (await page.getByTestId("audio-denied").innerText()).slice(0, 90));
  });
  // ---- R20D · arming a track is the click that asks the browser for the device; the problem is told ON the track ----------------------------
  const countMic = () => { window.__micAsked = 0; const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = c => { window.__micAsked++; return real(c); }; };
  const inspectorShut = async page => assert.equal(await page.getByTestId("audio-connect").count() + await page.getByTestId("midi-settings").count(), 0, "no Inspector or MIDI Settings is open");
  await deviceCase("r20d-first-arm-mic", "keyboard", countMic, async page => {
    await page.getByTestId("add-audio-track").click();
    assert.equal(await page.evaluate(() => window.__micAsked), 0, "adding a track asks nothing");
    await page.locator('[data-testid^="arm-"]').first().click();
    await page.waitForFunction(() => window.__micAsked >= 1, null, { timeout: 10000 });
    await inspectorShut(page);
    await page.waitForFunction(() => !document.querySelector('[data-testid^="track-input-note-"]'), null, { timeout: 10000 });
    check("R20D · the first Arm of an Audio track calls getUserMedia in that click, with the Inspector closed; once allowed there is no notice on the track");
  });
  await deviceCase("r20d-mic-denied", "keyboard", () => { window.__micAsked = 0; navigator.mediaDevices.getUserMedia = () => { window.__micAsked++; return Promise.reject(new DOMException("Permission denied", "NotAllowedError")); }; }, async page => {
    await page.getByTestId("add-audio-track").click();
    await page.locator('[data-testid^="arm-"]').first().click();
    const note = page.locator('[data-testid^="track-input-note-"]');
    await note.waitFor({ timeout: 10000 });
    assert.equal(await note.getAttribute("data-problem"), "audio-denied");
    assert.match(await note.innerText(), /lock icon/);
    await inspectorShut(page);
    await shot(page, "r20d-after-mic-denied");
    check("R20D · microphone refused: the sentence on how to allow it appears on the track itself", (await note.innerText()).replace(/\s+/g, " ").slice(0, 100));
  });
  await deviceCase("r20d-no-webmidi", "unsupported", undefined, async page => {
    await page.getByTestId("add-midi-track").click();
    await page.locator('[data-testid^="arm-"]').first().click();
    const note = page.locator('[data-testid^="track-input-note-"]');
    await note.waitFor({ timeout: 10000 });
    assert.equal(await note.getAttribute("data-problem"), "midi-unsupported");
    assert.match(await note.innerText(), /Chrome or Edge/);
    await inspectorShut(page);
    check("R20D · a browser without Web MIDI: the 'use Chrome or Edge' sentence is on the track", (await note.innerText()).slice(0, 90));
  });
  await deviceCase("r20d-midi-no-device", "nodevice", undefined, async page => {
    await page.getByTestId("lang-vi").click();
    await page.getByTestId("add-midi-track").click();
    await page.locator('[data-testid^="arm-"]').first().click();
    const note = page.locator('[data-testid^="track-input-note-"]');
    await note.waitFor({ timeout: 10000 });
    assert.equal(await note.getAttribute("data-problem"), "midi-no-device");
    assert.match(await note.innerText(), /Chưa thấy đàn MIDI\. Cắm đàn qua USB rồi bấm Thử lại\./);
    assert.equal(await page.evaluate(() => window.__midi.asked), 1, "the click asked for MIDI access once");
    await inspectorShut(page);
    await shot(page, "r20d-after-midi-no-device");
    // The Record button is not locked just because the input is missing: pressing it asks again (inside the click).
    assert.equal(await page.getByTestId("record").isDisabled(), false, "Record can be pressed");
    await page.getByTestId("record").click();
    await page.waitForFunction(() => window.__midi.asked >= 2, null, { timeout: 5000 });
    await page.locator(`[data-testid^="input-retry-"]`).first().click();
    await page.waitForFunction(() => window.__midi.asked >= 3, null, { timeout: 5000 });
    check("R20D · the owner's case — MIDI allowed, no keyboard: «Chưa thấy đàn MIDI. Cắm đàn qua USB rồi bấm Thử lại.» on the track; Record and Try again ask again", (await note.innerText()).replace(/\s+/g, " ").slice(0, 90));
  });
  await deviceCase("r20e-midi-hotplug", "nodevice", undefined, async page => {
    await page.getByTestId("add-midi-track").click();
    await page.locator('[data-testid^="arm-"]').first().click();
    const note = page.locator('[data-testid^="track-input-note-"]');
    await note.waitFor({ timeout: 10000 });
    assert.equal(await note.getAttribute("data-problem"), "midi-no-device");
    await page.evaluate(() => window.__midiPlug());
    await note.waitFor({ state: "detached", timeout: 5000 });
    await page.waitForFunction(() => !document.querySelector('[data-testid="record"]')?.hasAttribute("disabled"), null, { timeout: 5000 });
    await page.evaluate(() => window.__midiUnplug());
    await note.waitFor({ timeout: 5000 });
    assert.equal(await note.getAttribute("data-problem"), "midi-no-device");
    await page.evaluate(() => window.__midiPlug());
    await note.waitFor({ state: "detached", timeout: 5000 });
    check("R20E · plugging the keyboard in after Arm removes the 'no MIDI keyboard' sentence and the track is usable at once; pulling it out brings the sentence back");
  });
  // ---- R20E · words next to every icon; the Recording Editor and Chord Track toolbars fit at 1440, 1024 and 390 px (no sideways scrolling) ------------------
  await deviceCase("r20e-layout", "keyboard", undefined, async page => {
    await page.getByTestId("add-midi-track").click();
    await page.locator('[data-testid^="arm-"]').first().click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="record"]')?.hasAttribute("disabled"), null, { timeout: 15000 });
    await page.getByTestId("record").click();
    await waitForBar(page, 1, 2);
    await page.evaluate(() => window.__midiSend([0x90, 60, 100]));
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__midiSend([0x80, 60, 0]));
    await page.getByTestId("stop").click();
    await page.locator('[data-lane="rec"] [data-testid="clip"]').first().waitFor({ timeout: 15000 });
    await page.locator('[data-lane="rec"] [data-testid="clip"]').first().dblclick();
    await page.getByTestId("recording-tools").waitFor({ timeout: 15000 });
    // R20J (owner, 18/12) replaces R20H here: EVERY Recording Editor button shows a word again (Split, Draw, Undo and Redo included) and has a name
    const words = await page.evaluate(() => [...document.querySelectorAll('[data-testid="recording-tools"] button')].map(b => ({ n: (b.textContent ?? "").replace(/[^\p{L}]/gu, "").length, name: (b.getAttribute("aria-label") ?? "").length })));
    assert(words.length >= 8 && words.every(b => b.n >= 3), `R20J: every Recording Editor button shows a word: ${JSON.stringify(words)}`);
    const labels = (await page.getByTestId("recording-tools").locator("button").allInnerTexts()).map(t => t.replace(/\s+/g, " ").trim());
    for (const [width, height] of [[1440, 900], [1024, 768], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      await page.screenshot({ path: resolve(output, `r20e-state-${width}.png`) });
      if (!(await page.getByTestId("recording-tools").isVisible().catch(() => false))) { // a narrower layout closes the editor: open it again at this width
        if (width < 600 && (await page.getByTestId("mode-studio-ui").isVisible().catch(() => false))) { await page.getByTestId("mode-studio-ui").click(); await page.waitForTimeout(600); } // a phone starts in Simple
        const clip = page.locator('[data-lane="rec"] [data-testid="clip"]').first();
        if (await clip.count()) {
          await clip.scrollIntoViewIfNeeded();
          await clip.dblclick();
          await page.getByTestId("recording-tools").waitFor({ timeout: 15000 });
        } else { report.observations.r20eNoEditorAt = [...(report.observations.r20eNoEditorAt ?? []), width]; }
      }
      const fit = await page.evaluate(() => {
        const bar = document.querySelector('[data-testid="recording-tools"]');
        return { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, bar: bar ? bar.scrollWidth - bar.clientWidth : -1,
          right: bar ? Math.round(bar.getBoundingClientRect().right) : -1 };
      });
      assert(fit.page <= 1, `no sideways page scroll at ${width}px (${fit.page})`);
      { // R20H: icon buttons are big enough to hit (32 px on a desktop, 40 px on a phone / touch) and the Transport labels are not cut
        const sizes = await page.evaluate(() => [...document.querySelectorAll('[data-testid="record"], [data-testid="transport-export"], [data-testid="play"], [data-testid="pause"], [data-testid="stop"], [data-testid="theme-toggle"], [data-testid^="track-menu-"]')].filter(b => b.offsetParent).map(b => { const rect = b.getBoundingClientRect(); return { id: b.getAttribute("data-testid") ?? b.getAttribute("aria-label"), w: Math.round(rect.width), h: Math.round(rect.height) }; }));
        const need = width <= 600 ? 40 : 32;
        assert(sizes.length >= 6, `R20H: found the icon buttons at ${width}px: ${JSON.stringify(sizes)}`);
        assert(sizes.every(b => b.w >= need && b.h >= need), `R20H: every icon-only button is at least ${need}x${need}px at ${width}px: ${JSON.stringify(sizes.filter(b => b.w < need || b.h < need))}`);
        const cut = await page.evaluate(() => { return [...document.querySelectorAll(".as-frame .as-tlabel")].filter(l => l.offsetParent).map(l => { const box = l.closest(".as-frame").getBoundingClientRect(); const rect = l.getBoundingClientRect(); return { text: l.textContent, top: Math.round(rect.top - box.top), bottom: Math.round(box.bottom - rect.bottom), left: Math.round(rect.left - box.left) }; }).filter(l => l.top < 0 || l.bottom < 0 || l.left < 0 || l.top + l.bottom < 0); });
        assert.deepEqual(cut, [], `R20J: no Transport label is cut at ${width}px`);
        const frames = await page.evaluate(() => [...document.querySelectorAll(".as-transport .as-frame")].map(f => { const r = f.getBoundingClientRect(); return { id: f.getAttribute("data-testid"), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), over: f.scrollWidth - f.clientWidth, row: document.querySelector(".as-transport-row").scrollWidth - document.querySelector(".as-transport-row").clientWidth }; }));
        assert.equal(frames.length, 3, "R20J: the Transport has three frames");
        assert(frames.every(f => f.over <= 1 && f.row <= 1), `R20J: nothing scrolls sideways inside the Transport at ${width}px: ${JSON.stringify(frames)}`);
        if (width >= 1280) assert(Math.max(...frames.map(f => f.y)) - Math.min(...frames.map(f => f.y)) <= 12, `R20J: three frames on one row at ${width}px: ${JSON.stringify(frames)}`);
        (report.observations.r20jFrames ??= {})[width] = frames;
        (report.observations.r20hIconSizes ??= {})[width] = sizes;
      }
      assert(fit.bar <= 1, `the Recording Editor toolbar does not overflow at ${width}px (${fit.bar})`);
      if (await page.getByTestId("recording-tools").isVisible().catch(() => false)) {
        await page.getByTestId("recording-tools").scrollIntoViewIfNeeded();
        await page.getByTestId("recording-tools").screenshot({ path: resolve(output, `r20e-recording-tools-${width}.png`) });
      }
      await page.getByTestId("lane-chords").scrollIntoViewIfNeeded().catch(() => undefined);
      await page.screenshot({ path: resolve(output, `r20e-studio-${width}.png`) });
      report.screenshots.push(`r20e-recording-tools-${width}.png`, `r20e-studio-${width}.png`);
      const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(pageOverflow <= 1, `no sideways page scroll at ${width}px with the Chord Track in view (${pageOverflow})`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    check("R20J · Recording Editor: every button shows a word; icon buttons are 32 px (40 px on a phone); Transport labels not cut; toolbar and page do not overflow sideways at 1440, 1024 and 390 px", `${labels.join(" | ")} · no editor reachable at: ${JSON.stringify(report.observations.r20eNoEditorAt ?? [])}`);
  });
  await deviceCase("dev-midi-unplug", "keyboard", undefined, async page => {
    await page.getByTestId("add-midi-track").click();
    await menuItem(page, "menu-midi-settings");
    await page.getByTestId("midi-connect").click();
    await page.keyboard.press("Escape");
    await page.locator('[data-testid^="arm-"]').first().click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="record"]')?.hasAttribute("disabled"), null, { timeout: 15000 });
    await page.getByTestId("record").click();
    await waitForBar(page, 1, 2);
    await page.evaluate(() => window.__midiSend([0x90, 60, 100]));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__midiUnplug());
    await page.waitForTimeout(1200);
    const stopped = await page.getByTestId("play").evaluate(el => !el.classList.contains("is-on"));
    const state = (await page.getByTestId("record-state").innerText()).trim();
    const note = await page.getByTestId("studio-notice").innerText().catch(() => "");
    await shot(page, "r18-midi-unplugged");
    report.observations.midiUnplug = { stopped, state, note: note.slice(0, 160), clips: await page.locator('[data-lane="rec"] [data-testid="clip"]').count() };
    assert(stopped, `unplugging the keyboard while recording stops safely (state "${state}", notice "${note}")`);
    check("Keyboard unplugged during recording: recording stops safely", JSON.stringify(report.observations.midiUnplug));
  });
  // R20F: the playhead sits exactly on the timeline at every width (the name column has one source of truth).
  await deviceCase("dev-playhead", "keyboard", undefined, async page => {
    const centre = async () => page.evaluate(() => { const r = document.querySelector('[data-testid="playhead"]').getBoundingClientRect(); return r.left + r.width / 2; });
    const barLeft = async index => page.evaluate(i => document.querySelectorAll('[data-testid="ruler"] .as-ruler-bar')[i].getBoundingClientRect().left, index);
    /** Scroll the lanes so that bar `index` starts a little right of the name column, so it can be clicked. */
    const bringBar = async index => page.evaluate(i => {
      const scroller = document.querySelector('[data-testid="track-scroll"]');
      const head = document.querySelector(".as-ta-head").getBoundingClientRect().width;
      const bar = document.querySelectorAll('[data-testid="ruler"] .as-ruler-bar')[i].getBoundingClientRect();
      scroller.scrollLeft += bar.left - (scroller.getBoundingClientRect().left + head + 10);
    }, index);
    const sizes = [[1800, 1000, "zoom 80%"], [1440, 900, ""], [1024, 768, ""], [900, 800, ""], [768, 1024, ""], [720, 800, "zoom 200%"], [390, 844, "phone"]];
    const rows = [];
    for (const [width, height, note] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      if (width < 600 && (await page.getByTestId("mode-studio-ui").isVisible().catch(() => false))) { await page.getByTestId("mode-studio-ui").click(); await page.waitForTimeout(600); }
      await page.getByTestId("track-area").waitFor({ timeout: 15000 });
      await page.getByTestId("track-scroll").evaluate(el => { el.scrollLeft = 0; });
      await page.getByTestId("track-area").scrollIntoViewIfNeeded();
      const bars = await page.locator('[data-testid="ruler"] .as-ruler-bar').count();
      assert(bars >= 3, `at least 3 bars in the ruler at ${width}px (${bars})`);
      const headCss = await page.evaluate(() => getComputedStyle(document.querySelector(".as-ta-inner")).getPropertyValue("--as-head-w").trim());
      const startAt = await position(page);
      if (!/Bar 1 : Beat 1/.test(startAt)) { // the page may open part-way in; put the song at the start by clicking the very start of bar 1
        const first = await page.locator('[data-testid="ruler"] .as-ruler-bar').first().boundingBox();
        await page.mouse.click(first.x + 2, first.y + first.height / 2);
        await page.waitForTimeout(250);
      }
      const a = Math.abs(await centre() - await barLeft(0));
      if (a > 1) await shot(page, `r20f-playhead-FAIL-${width}`);
      const why = await page.evaluate(() => { const r = e => { const b = e?.getBoundingClientRect(); return b && [Math.round(b.left), Math.round(b.width)]; }; return JSON.stringify({ playhead: r(document.querySelector('[data-testid="playhead"]')), bar1: r(document.querySelector('[data-testid="ruler"] .as-ruler-bar')), ruler: r(document.querySelector('[data-testid="ruler"]')), head: r(document.querySelector(".as-ta-head")), inner: r(document.querySelector(".as-ta-inner")), left: document.querySelector('[data-testid="playhead"]').style.left, scroll: document.querySelector('[data-testid="track-scroll"]').scrollLeft }); });
      assert(a <= 1, `${width}px: resting playhead is ${a.toFixed(2)} px from the start of bar 1 at ${await position(page)} ${why}`);
      if (width === 1440 || width === 900 || width === 390) await shot(page, `r20f-playhead-${width}`);
      // (b) seek to bar 3: click the ruler at the start of bar 3 (the app rounds down to the beat)
      await bringBar(2);
      let box = await page.locator('[data-testid="ruler"] .as-ruler-bar').nth(2).boundingBox();
      await page.mouse.click(box.x + 2, box.y + box.height / 2);
      await page.waitForTimeout(250);
      const where3 = await position(page);
      assert(/Bar 3\b/.test(where3), `${width}px: seeking to bar 3 reads "${where3}"`);
      const b = Math.abs(await centre() - await barLeft(2));
      assert(b <= 1, `${width}px: playhead after seeking to bar 3 is ${b.toFixed(2)} px from the start of bar 3`);
      // (c) click in the middle of bar 2
      await bringBar(1);
      box = await page.locator('[data-testid="ruler"] .as-ruler-bar').nth(1).boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(250);
      const where2 = await position(page);
      assert(/Bar 2\b/.test(where2), `${width}px: a click in the middle of bar 2 reads "${where2}"`);
      rows.push({ width, note, startedAt: startAt.replace(/\s+/g, " "), head: headCss, bars, rest: +a.toFixed(2), bar3: +b.toFixed(2), clickBar2: where2.replace(/\s+/g, " ") });
    }
    report.observations.r20fPlayhead = rows;
    await page.setViewportSize({ width: 1440, height: 900 });
    check("R20F · Playhead on the timeline at 1800 (zoom 80%), 1440, 1024, 900, 768, 720 (zoom 200%) and 390 px: at rest on bar 1 and after a seek to bar 3 within 1 px; a click in bar 2 reads Bar 2", JSON.stringify(rows));
  });
  // R20F (d): a Section dragged into the middle shows the insertion line at the right boundary and lands there.
  await deviceCase("dev-section-drag", "keyboard", undefined, async page => {
    const rows = [];
    for (const [width, height] of [[1440, 900], [900, 800], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      if (width < 600 && (await page.getByTestId("mode-studio-ui").isVisible().catch(() => false))) { await page.getByTestId("mode-studio-ui").click(); await page.waitForTimeout(600); }
      const types = async () => page.locator('[data-testid="timeline-strip"] [data-block]').evaluateAll(list => list.map(item => item.getAttribute("data-section-type")));
      const before = await types();
      if (before.length < 2) throw new Error(`a drag target needs 2+ Sections, found ${before.length}`);
      const palette = page.getByTestId("add-main-b");
      await palette.scrollIntoViewIfNeeded();
      const from = await palette.boundingBox();
      await page.getByTestId("timeline-strip").scrollIntoViewIfNeeded();
      const target = await page.locator('[data-testid="timeline-strip"] [data-block]').nth(1).boundingBox();
      const strip = await page.getByTestId("timeline-strip").boundingBox();
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      await page.mouse.down();
      await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2 + 12, { steps: 4 });
      await page.mouse.move(target.x + 3, strip.y + strip.height / 2, { steps: 12 });
      const marker = await page.getByTestId("drop-marker").boundingBox();
      const gap = Math.abs(marker.x + marker.width / 2 - target.x);
      assert(gap <= 4, `${width}px: insertion line is ${gap.toFixed(1)} px from the start of Section 2`);
      await shot(page, `r20f-section-drag-${width}`);
      await page.mouse.up();
      await page.waitForTimeout(300);
      const after = await types();
      assert.equal(after.length, before.length + 1, `${width}px: one Section added`);
      assert.deepEqual([after[0], ...after.slice(2)], before, `${width}px: the new Section went in at position 2 (${before} → ${after})`);
      rows.push({ width, gap: +gap.toFixed(1), before: before.join(","), after: after.join(",") });
    }
    report.observations.r20fSectionDrag = rows;
    await page.setViewportSize({ width: 1440, height: 900 });
    check("R20F · Dragging a Section into the middle: the insertion line sits on the boundary and the Section lands there at 1440, 900 and 390 px", JSON.stringify(rows));
  });
  // R20F (3): what the speakers lag behind the audio clock, as this browser reports it (evidence for the Audit).
  await deviceCase("dev-latency", "keyboard", undefined, async page => {
    report.observations.r20fLatency = await page.evaluate(async () => {
      const context = new AudioContext();
      await context.resume().catch(() => undefined);
      await new Promise(done => setTimeout(done, 400));
      const stamp = context.getOutputTimestamp ? context.getOutputTimestamp() : {};
      return { state: context.state, baseLatency: context.baseLatency, outputLatency: context.outputLatency, stamp: { contextTime: stamp.contextTime, performanceTime: stamp.performanceTime }, currentTime: context.currentTime, sinkId: typeof context.sinkId };
    });
    check("R20F · Output latency reported by this browser (headless: no real sound card)", JSON.stringify(report.observations.r20fLatency));
  });
  // R20J (owner 18/12): Recording Editor + Transport tooltips (EN and VI), Space is always the Transport key, Space option (a)/(b), own Pause / Stop keys.
  await deviceCase("r20j-space-tips", "keyboard", undefined, async page => {
    const phase = () => page.getByTestId("studio-transport").getAttribute("data-phase");
    const waitPhase = want => page.waitForFunction(w => document.querySelector('[data-testid="studio-transport"]')?.getAttribute("data-phase") === w, want, { timeout: 20000, polling: 20 });
    // the position reads "Bar 3 : Beat 2" in English and "Ô nhịp 3 : Phách 2" in Vietnamese: the first number is the bar
    const bar = async () => Number(/(\d+)/.exec(await position(page))?.[1] ?? 0);
    const waitBarAtLeast = (n, beat = 1) => page.waitForFunction(([b, k]) => { const m = /(\d+)\D+(\d+)/.exec(document.querySelector('[data-testid="now-position"]')?.textContent ?? ""); return !!m && (Number(m[1]) > b || (Number(m[1]) === b && Number(m[2]) >= k)); }, [n, beat], { timeout: 30000, polling: 10 });
    const tipBox = page.getByTestId("tooltip");
    const hoverTip = async locator => {
      await page.mouse.move(2, 2); await page.waitForTimeout(120);
      await locator.hover({ force: true });
      await tipBox.waitFor({ state: "visible", timeout: 5000 });
      return { text: (await tipBox.innerText()).replace(/\s+/g, " ").trim(), body: (await tipBox.locator(".as-tip-body").innerText().catch(() => "")).trim(), keys: (await tipBox.getByTestId("tooltip-keys").innerText().catch(() => "")).trim() };
    };
    await page.getByTestId("add-midi-track").click();
    await page.locator('[data-testid^="arm-"]').first().click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="record"]')?.hasAttribute("disabled"), null, { timeout: 15000 });
    await page.getByTestId("record").click();
    await waitForBar(page, 1, 2);
    await page.evaluate(() => window.__midiSend([0x90, 60, 100]));
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__midiSend([0x80, 60, 0]));
    await page.getByTestId("stop").click();
    await page.locator('[data-lane="rec"] [data-testid="clip"]').first().waitFor({ timeout: 15000 });
    await page.locator('[data-lane="rec"] [data-testid="clip"]').first().dblclick();
    await page.getByTestId("recording-tools").waitFor({ timeout: 15000 });
    const tools = page.getByTestId("recording-tools");
    const editorTargets = () => [
      ...["selectTool", "rangeTool", "splitTool", "glueTool", "eraseTool", "drawTool"].map(id => [id, page.getByTestId(`re-${id}`)]),
      ["grid", tools.locator("select").first()], ["quantize", tools.locator("button").filter({ hasText: /Quantize/ }).first()], ["strength", tools.locator('input[type="number"]').first()],
      ["undo", page.getByTestId("re-undo")], ["redo", page.getByTestId("re-redo")],
    ];
    const seen = {};
    for (const lang of ["en", "vi"]) {
      await page.getByTestId(`lang-${lang}`).click();
      await page.waitForTimeout(300);
      // (a) every Recording Editor control says what it is for, in both languages (recognised by data-tip-always, not by the words on screen)
      for (const [id, locator] of editorTargets()) {
        const got = await hoverTip(locator);
        assert(got.body.length > 8, `${lang}: Recording Editor "${id}" has a tooltip with its purpose: ${got.text}`);
        (seen[id] ??= {})[lang] = got;
        if (/Tool$/.test(id)) assert(got.keys.length > 0, `${lang}: ${id} tooltip shows its key`);
      }
      assert((await hoverTip(page.getByTestId("re-redo"))).text.length > 0);
      // (b) Play / Pause / Stop show their keys
      for (const [id, key] of [["play", "Space"], ["pause", "Shift+Space"], ["stop", "Shift+Home"]]) {
        const got = await hoverTip(page.getByTestId(id));
        assert(got.keys === key || got.text.includes(key), `${lang}: ${id} tooltip shows ${key}: ${got.text}`);
        assert(got.body.length > 8, `${lang}: ${id} tooltip says its purpose`);
      }
      assert((await hoverTip(page.getByTestId("record"))).keys === "R", `${lang}: Record tooltip shows R`);
      assert((await hoverTip(page.getByTestId("transport-export"))).body.length > 8, `${lang}: Export tooltip says its purpose`);
      await page.mouse.move(2, 2);
      // (c) after pressing Solo in the Mixer, Space is still the Transport key and Solo does not change
      const solo = page.getByTestId("studio-mixer").locator("button.as-solo").first();
      await solo.click();
      assert.equal(await solo.getAttribute("aria-pressed"), "true");
      await page.keyboard.press("Space");
      await waitPhase("playing");
      assert.equal(await solo.getAttribute("aria-pressed"), "true", `${lang}: Space after Solo played the music and left Solo as it was`);
      await page.keyboard.press("Space");
      await waitPhase("stopped");
      assert.equal(await solo.getAttribute("aria-pressed"), "true", `${lang}: Solo unchanged after Space stopped it`);
      await solo.click();
      // (d) Mute on a track header, then Space
      const mute = page.locator('[data-testid^="mute-"]').first();
      await mute.click();
      assert.equal(await mute.getAttribute("aria-pressed"), "true");
      await page.keyboard.press("Space");
      await waitPhase("playing");
      assert.equal(await mute.getAttribute("aria-pressed"), "true", `${lang}: Space after Mute played the music and left Mute as it was`);
      await page.keyboard.press("Space");
      await waitPhase("stopped");
      await mute.click();
      // (e) typing in the project name: Space is a space, the music does not start
      const title = page.getByTestId("project-title");
      await title.click();
      await page.keyboard.press("End");
      const before = await title.inputValue();
      await page.keyboard.type(" x y");
      assert.equal(await title.inputValue(), before + " x y", `${lang}: Space typed a space in the project name`);
      assert.equal(await phase(), "stopped", `${lang}: typing a space did not start the music`);
      await title.fill(before);
      // a number box (Tempo) does not take Space: it is the Transport key there
      await page.getByTestId("tempo").focus();
      await page.keyboard.press("Space");
      await waitPhase("playing");
      await page.keyboard.press("Space");
      await waitPhase("stopped");
      // (f) option (a): Space stops and returns to the start
      await page.getByTestId("play").click();
      await waitPhase("playing");
      await waitBarAtLeast(1, 2);
      await page.keyboard.press("Space");
      await waitPhase("stopped");
      assert.equal(await bar(), 1, `${lang}: option (a): Space stopped and went back to the start (${await position(page)})`);
      // option (b): Space pauses where it is, the next Space continues from there
      await menuItem(page, "menu-preferences");
      await page.getByTestId("pref-space-pause").check();
      await page.getByTestId("preferences-done").click();
      await page.keyboard.press("Space");
      await waitPhase("playing");
      await waitBarAtLeast(2, 1);
      await page.keyboard.press("Space");
      await waitPhase("paused");
      const pausedBar = await bar();
      assert(pausedBar >= 2, `${lang}: option (b): paused at bar ${pausedBar}, not at the start`);
      await page.waitForTimeout(500);
      assert.equal(await bar(), pausedBar, `${lang}: option (b): it stays where it paused`);
      await page.keyboard.press("Space");
      await waitPhase("playing");
      assert(await bar() >= pausedBar, `${lang}: option (b): the next Space continues from bar ${pausedBar}, now ${await position(page)}`);
      // (g) own keys: Shift+Space pauses / resumes, Shift+Home stops and returns to the start
      await page.keyboard.press("Shift+Space");
      await waitPhase("paused");
      await page.keyboard.press("Shift+Space");
      await waitPhase("playing");
      await page.keyboard.press("Shift+Home");
      await waitPhase("stopped");
      assert.equal(await bar(), 1, `${lang}: Shift+Home stopped and returned to the start`);
      await menuItem(page, "menu-preferences");
      await page.getByTestId("pref-space-stop").check();
      await page.getByTestId("preferences-done").click();
      // keys can be changed in Key Commands, with a conflict check
      await menuItem(page, "menu-key-commands");
      await page.getByTestId("key-set-pause").click();
      await page.keyboard.press("J");
      assert.match(await page.getByTestId("key-row-pause").innerText(), /\bJ\b/, `${lang}: Pause key changed to J`);
      await page.getByTestId("key-set-stop").click();
      await page.keyboard.press("J");
      await page.getByTestId("keys-message").waitFor({ timeout: 3000 });
      await page.keyboard.press("Escape");
      await page.getByTestId("keys-done").click();
      await page.keyboard.press("Space");
      await waitPhase("playing");
      await page.keyboard.press("Shift+Space");
      await page.waitForTimeout(300);
      assert.equal(await phase(), "playing", `${lang}: the old Pause key does nothing after it was changed`);
      await page.keyboard.press("J");
      await waitPhase("paused");
      await page.keyboard.press("Shift+Home");
      await waitPhase("stopped");
      await menuItem(page, "menu-key-commands");
      await page.getByTestId("keys-reset-all").click();
      await page.getByTestId("keys-done").click();
    }
    for (const id of Object.keys(seen)) assert.notEqual(seen[id].en.body, seen[id].vi.body, `the tooltip of ${id} is translated`);
    await page.getByTestId("lang-en").click();
    report.observations.r20jTips = Object.fromEntries(Object.entries(seen).map(([id, v]) => [id, { en: v.en.text, vi: v.vi.text }]));
    check("R20J · Recording Editor tooltips (purpose, key, lock reason) in EN and VI; Play / Pause / Stop / Record / Export tooltips with keys; Space is always the Transport key (after Solo, after Mute, in a number box) except in a text box; Space option (a) stop / (b) pause; Shift+Space and Shift+Home; keys changeable with a conflict check", `${Object.keys(seen).length} editor controls × 2 languages`);
  });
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
