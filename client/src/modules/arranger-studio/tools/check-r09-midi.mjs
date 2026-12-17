// HISTORICAL — superseded by check-r18-multitrack.mjs (R18); not part of the baseline; kept for reference.
// It drives the R09–R12 design (REC MIDI / REC AUDIO buttons, single-take panels) and is not expected to pass on the current UI.
// Without ARRANGER_RUN_HISTORICAL=1 it prints a notice and exits 0 without starting anything.
// SUPERSEDED BY R18 (not in the regression): this check drives the R09–R12 design — separate REC MIDI / REC AUDIO buttons and the single-take
// Performance / Audio panels — which R18 replaced by one common Record button, Recording Tracks and Clips. Its coverage now lives in
// check-r18-multitrack.mjs (see docs/arranger-studio/audits/MT-05V2-R18-AUDIT.md, section "Old Chromium checks"). Kept for history; it fails on the R18 UI.
// MT-05V2.R09 acceptance in Chromium: recording the student's MIDI PERFORMANCE in the Arranger Studio of the main app
// (/arranger-studio), on the integrated development environment (real main client + Worker + D1 test bed, one origin).
//
// Chromium here has no MIDI keyboard attached, so the page gets a stand-in for the browser's Web MIDI API (navigator.requestMIDIAccess)
// with one input, "Đàn thử R09", that this script plays into: note-on/off and sustain-pedal messages with the browser's own timestamps,
// exactly the shape a real keyboard delivers. Everything after the API (Studio, recorder, engine, exports) is the real code.
//   - Record over the accompaniment; the notes land in the bars where they were played; a chord played on the keyboard does NOT
//     change the accompaniment's harmony; the performance is its own track ("Biểu diễn") in the mixer, heard on playback.
//   - Punch-in replaces only from where recording started; nudge; instrument; save + reload keeps it.
//   - Exports: accompaniment only (unchanged), accompaniment + performance, performance only — MIDI and WAV.
//   - A browser without Web MIDI and a refused permission are told so; no recording button pretends to work.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r09-midi.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { menuItem } from "./studio-menu.mjs";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// HISTORICAL guard: skip unless explicitly asked (see the notice at the top of this file).
if (process.env.ARRANGER_RUN_HISTORICAL !== "1") {
  console.log("SKIPPED %s: historical script, superseded by check-r18-multitrack.mjs (set ARRANGER_RUN_HISTORICAL=1 to run it anyway).", import.meta.url.split("/").pop());
  process.exit(0);
}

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
  const input = { id: "r09-input", name: "Đàn thử R09", manufacturer: "THAIKEYBOARD test", type: "input", state: "connected", connection: "open", onmidimessage: null };
  const access = { inputs: new Map([[input.id, input]]), outputs: new Map(), sysexEnabled: false, onstatechange: null };
  window.__midi = { asked: 0, sent: [] };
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
  window.__r09 = state;
  const Native = window.AudioContext;
  window.AudioContext = class extends Native { constructor(...args) { super(...args); state.contexts.push(this); } };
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
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R09");
  await dialog.getByLabel("Danh mục Style").selectOption({ label: "Pop" });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R09).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Quản lý kho").click();
  const row = page.locator('[data-testid="catalog-admin"] li[data-style-id]').filter({ hasText: "Fixture Pop R09" }).first();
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
  await loadStyleDialog(page, "Fixture Pop R09", { timeout: 30000 });
  await page.getByTestId("style-banner").filter({ hasText: "Fixture Pop R09" }).waitFor({ timeout: 30000 });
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

  // ==== 1. No Web MIDI / refused permission: said plainly, no record button =================================================
  const plain = await actor(browserB, "member", "no-midi", "unsupported");
  await openStudioWithStyle(plain.page);
  await plain.page.getByTestId("midi-unsupported").waitFor();
  assert.equal(await plain.page.getByTestId("record").count(), 0, "no record button without Web MIDI");
  assert.equal(await plain.page.getByTestId("midi-connect").count(), 0);
  await plain.context.close();
  const refused = await actor(browserB, "member", "refused", "denied");
  await openStudioWithStyle(refused.page);
  await refused.page.getByTestId("midi-connect").click();
  await refused.page.getByTestId("midi-denied").waitFor();
  assert.equal(await refused.page.getByTestId("record").count(), 0, "no record button when permission is refused");
  await refused.context.close();
  check("A browser without Web MIDI says so and shows no record button; a refused MIDI permission is reported, still no record button");

  // ==== 2. Connect, record over the accompaniment =============================================================================
  const B = await actor(browserB, "member", "B-member");
  await openStudioWithStyle(B.page);
  await chords(B.page, "C | Am | F | G");
  await B.page.getByTestId("tempo").fill("90");
  await B.page.getByTestId("tempo").blur();
  assert.equal(await B.page.getByTestId("midi-connect").count(), 1);
  assert.equal(await B.page.evaluate(() => window.__midi.asked), 0, "MIDI access is asked only on the student's click");
  await B.page.getByTestId("midi-connect").click();
  await B.page.getByTestId("midi-input").waitFor();
  assert.equal(await B.page.getByTestId("midi-input").locator("option:checked").innerText(), "Đàn thử R09");
  assert.equal(await stripOf(B.page).count(), 0, "no performance strip before anything is recorded");
  await B.page.getByTestId("record").click();
  await B.page.getByTestId("record").filter({ hasText: "Stop recording" }).waitFor();
  // Bar 2, beat 1: a single note; bar 3: an E minor triad (a chord that is NOT the written F) held with the sustain pedal.
  await waitForBar(B.page, 2, 1);
  // The position readout follows the audio clock; the recorder uses the moment the student HEARS (after the output latency).
  // A short wait keeps the key inside beat 1 on both clocks.
  await B.page.waitForTimeout(100);
  const sentBar2 = await B.page.evaluate(() => window.__midiSend([0x90, 72, 100]));
  // The audio clock as the page reports it, for the report (output latency of this machine's audio path).
  const clockSample = await B.page.evaluate(() => {
    const context = window.__r09.contexts.at(-1);
    const stamp = context.getOutputTimestamp?.();
    return { currentTime: context.currentTime, performanceNow: performance.now(), outputLatency: context.outputLatency, baseLatency: context.baseLatency,
      stampContextTime: stamp?.contextTime, stampPerformanceTime: stamp?.performanceTime, position: document.querySelector('[data-testid="now-position"]')?.textContent };
  });
  await B.page.waitForTimeout(250);
  await B.page.evaluate(() => window.__midiSend([0x80, 72, 0]));
  await waitForBar(B.page, 3, 1);
  await B.page.waitForTimeout(100);
  await B.page.evaluate(() => { window.__midiSend([0xb0, 64, 127]); for (const key of [64, 67, 71]) window.__midiSend([0x90, key, 90]); });
  await B.page.waitForTimeout(150);
  await B.page.evaluate(() => { for (const key of [64, 67, 71]) window.__midiSend([0x80, key, 0]); });
  const heardWhileChordHeld = await chordsHeard(B.page, 500);
  await B.page.evaluate(() => window.__midiSend([0xb0, 64, 0]));
  assert.match((await B.page.getByTestId("performance-summary").innerText()), /Recording · [1-4] notes/);
  await waitForBar(B.page, 4, 1);
  await B.page.getByTestId("record").click();
  await B.page.getByTestId("performance-summary").filter({ hasText: "4 notes · bars 2–3" }).waitFor({ timeout: 10000 });
  assert(heardWhileChordHeld.every(chord => chord === "F"), `bar 3 stays F while E minor is played: ${heardWhileChordHeld}`);
  report.observations.afterTake = await B.page.getByTestId("record").evaluate(element => ({ disabled: element.disabled, title: element.title, text: element.textContent }));
  assert(await B.page.getByTestId("record").isEnabled(), `● Ghi is ready again after a take: ${JSON.stringify(report.observations.afterTake)}`);
  await shot(B.page, "r09-recorded");
  check("Recording over the accompaniment: 4 notes land in bars 2–3; an E minor triad played over bar 3 leaves the written F chord in place",
    `heard in bar 3 while playing Em: ${[...new Set(heardWhileChordHeld)].join(",")}`);

  // ==== 3. Where the notes landed; the project still holds only the written chords ===============================================
  await B.page.getByTestId("save-project").click();
  let stored = (await storedProjects(B.page))[0];
  const barTicks = 3840; // PPQ 960 × 4 beats (model.ts)
  const notes = stored.performance.notes;
  report.observations.recorded = { notes, clock: clockSample };
  assert.equal(notes.length, 4);
  const single = notes.find(note => note.key === 72);
  assert(single.startTick >= barTicks && single.startTick < barTicks + barTicks / 4, `C5 starts in bar 2, beat 1: tick ${single.startTick}`);
  const triad = notes.filter(note => note.key !== 72);
  assert.deepEqual(triad.map(note => note.key).sort(), [64, 67, 71]);
  for (const note of triad) {
    assert(note.startTick >= 2 * barTicks && note.startTick < 2 * barTicks + barTicks / 4, `triad starts in bar 3, beat 1: ${note.startTick}`);
    // Keys released after 150 ms (216 ticks at 90 BPM); the pedal was lifted about 500 ms later.
    assert(note.endTick - note.startTick > 600, `the pedal held ${note.key} beyond its key release: ${note.endTick - note.startTick} ticks`);
  }
  assert.deepEqual(stored.globalProgression.map(bar => bar.chords.map(chord => chord.symbol)), [["C"], ["Am"], ["F"], ["G"]], "written chords unchanged");
  assert.equal(stored.performance.inputName, "Đàn thử R09");
  report.observations.recorded = { notes, sentBar2, clock: clockSample };
  check("Stored performance: C5 at bar 2 beat 1, the triad at bar 3 beat 1 held by the pedal, chords of the project unchanged (C | Am | F | G)",
    notes.map(note => `${note.key}@${note.startTick}-${note.endTick}`).join(" "));

  // ==== 4. Mixer strip, playback through the same engine ===========================================================================
  await stripOf(B.page).waitFor();
  assert.match(await stripOf(B.page).innerText(), /Biểu diễn/);
  await B.page.getByTestId("stop").click();
  await B.page.getByTestId("play").click();
  await waitForBar(B.page, 2, 1);
  // The recorded C5 sounds for about 270 ms early in bar 2: the highest reading of the strip's meter over that beat.
  let meter = -Infinity;
  for (const until = Date.now() + 1200; Date.now() < until;) {
    meter = Math.max(meter, await stripOf(B.page).locator('[role="meter"]').evaluate(element => Number(element.getAttribute("aria-valuenow"))));
    await B.page.waitForTimeout(30);
  }
  assert(meter > -60, `the performance strip shows signal in bar 2: ${meter} dB`);
  await B.page.getByTestId("stop").click();
  check("The performance is a mixer strip of its own (Biểu diễn) and is heard on playback through the same engine", `meter ${meter.toFixed(1)} dB in bar 2`);

  // ==== 5. Punch-in, nudge, instrument ===============================================================================================
  await B.page.getByTestId("stop").click().catch(() => undefined);
  // Start at bar 3 (the timeline's Main A begins there? seek by the position slider: 2/16 of the song is bar 3 of 16 bars).
  const totalBars = await B.page.evaluate(() => Number(/Total: (\d+)/.exec(document.body.innerText)?.[1] ?? 0));
  await B.page.getByLabel("Song position").evaluate((element, fraction) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, String(Math.round(fraction * 1000)));
    element.dispatchEvent(new Event("input", { bubbles: true }));
  }, 2 / totalBars);
  await B.page.getByTestId("record").click();
  await waitForBar(B.page, 3, 2);
  await B.page.evaluate(() => window.__midiSend([0x90, 79, 110]));
  await B.page.waitForTimeout(200);
  await B.page.evaluate(() => window.__midiSend([0x80, 79, 0]));
  await waitForBar(B.page, 4, 1);
  await B.page.getByTestId("record").click();
  await B.page.getByTestId("performance-summary").filter({ hasText: "2 notes · bars 2–3" }).waitFor({ timeout: 10000 });
  await B.page.getByTestId("save-project").click();
  stored = (await storedProjects(B.page))[0];
  assert.deepEqual(stored.performance.notes.map(note => note.key), [72, 79], "punch-in from bar 3 replaced the triad, kept bar 2");
  const before = stored.performance.notes.map(note => note.startTick);
  await B.page.getByTestId("nudge-later").click();
  await B.page.getByTestId("performance-instrument").selectOption("rhodes");
  await B.page.getByTestId("save-project").click();
  stored = (await storedProjects(B.page))[0];
  const moved = stored.performance.notes.map((note, index) => note.startTick - before[index]);
  // 10 ms at 90 BPM: 960 ticks per 0.6667 s → 14.4 ticks.
  assert(moved.every(delta => delta === 14), `+10 ms moves every note by 14 ticks at 90 BPM: ${moved}`);
  assert.equal(stored.performance.instrumentId, "rhodes");
  assert.match(await stripOf(B.page).innerText(), /Rhodes|Electric Piano|Điện/i);
  check("Punch-in from bar 3 replaces only what follows (bar 2 kept); +10 ms moves every note 14 ticks at 90 BPM; the instrument changes to Rhodes",
    stored.performance.notes.map(note => `${note.key}@${note.startTick}`).join(" "));

  // ==== 6. Reload keeps it ===============================================================================================
  await B.page.reload();
  await S(B.page).waitFor({ timeout: 60000 });
  await menuItem(B.page, "open-project");
  await B.page.getByTestId("open-dialog").getByRole("button", { name: /^Open / }).first().click();
  await B.page.getByTestId("performance-summary").filter({ hasText: "2 notes · bars 2–3" }).waitFor({ timeout: 30000 });
  await stripOf(B.page).waitFor();
  // The keyboard is not connected after the reload: the performance can still be played, edited and exported.
  await B.page.getByTestId("midi-connect").waitFor();
  assert.equal(await B.page.getByTestId("record").count(), 0);
  for (const id of ["performance-clear", "nudge-later", "nudge-earlier"]) assert(await B.page.getByTestId(id).isEnabled(), `${id} works without a keyboard`);
  assert.equal(await B.page.getByTestId("performance-instrument").inputValue(), "rhodes");
  check("After a reload the saved project opens with its performance (2 notes, Rhodes) and its mixer strip; without a keyboard connected it can still be edited, cleared and exported");

  // ==== 7. Exports ===========================================================================================================
  const accompanimentMid = readMidi((await downloadOf(B.page, "export-midi")).bytes);
  const bothMid = readMidi((await downloadOf(B.page, "export-midi-both")).bytes);
  const performanceMid = readMidi((await downloadOf(B.page, "export-midi-performance")).bytes);
  assert(!accompanimentMid.some(track => track.name === "Biểu diễn"), "accompaniment MIDI has no performance track");
  const bothPerformance = bothMid.find(track => track.name === "Biểu diễn");
  assert(bothPerformance, "the 'both' MIDI has a Biểu diễn track");
  assert.deepEqual(bothPerformance.notes.map(note => note.key), [72, 79]);
  assert.equal(bothMid.length, accompanimentMid.length + 1);
  const performanceTracks = performanceMid.filter(track => track.notes.length);
  assert.deepEqual(performanceTracks.map(track => track.name), ["Biểu diễn"], "performance-only MIDI holds only the performance");
  const accompanimentWav = (await downloadOf(B.page, "export-wav")).bytes;
  const bothWav = (await downloadOf(B.page, "export-wav-both")).bytes;
  const performanceWav = (await downloadOf(B.page, "export-wav-performance")).bytes;
  for (const wav of [accompanimentWav, bothWav, performanceWav]) assert.equal(wav.subarray(8, 12).toString("latin1"), "WAVE");
  assert(!accompanimentWav.equals(bothWav), "the two WAVs differ");
  const performancePeak = wavPeak(performanceWav);
  assert(performancePeak > 0.01, `performance-only WAV is not silent: peak ${performancePeak}`);
  report.observations.exports = { midiTracks: { accompaniment: accompanimentMid.length, both: bothMid.length, performance: performanceTracks.length },
    wavBytes: { accompaniment: accompanimentWav.length, both: bothWav.length, performance: performanceWav.length }, performancePeak };
  check("Exports kept apart: accompaniment only (no Biểu diễn track), accompaniment + performance, performance only — MIDI and WAV",
    `MIDI tracks ${accompanimentMid.length}/${bothMid.length}/${performanceTracks.length}; performance WAV peak ${performancePeak.toFixed(3)}`);

  // ==== 8. Clear =============================================================================================================
  await B.page.getByTestId("performance-clear").click();
  await B.page.getByTestId("performance-summary").filter({ hasText: "No performance yet." }).waitFor();
  assert.equal(await stripOf(B.page).count(), 0);
  check("'Delete MIDI take' (confirmed) removes the notes and the mixer strip");

  // Leaving stops every sound (MIDI listener included).
  await B.page.getByTestId("play").click();
  await waitForBar(B.page, 1, 2);
  await B.page.getByTestId("studio-home").click();
  await B.page.getByRole("heading", { name: "Chọn một bài học" }).waitFor({ timeout: 30000 });
  await B.page.waitForTimeout(800);
  const states = await B.page.evaluate(() => window.__r09.contexts.map(context => context.state));
  assert(states.every(state => state === "closed"), `audio closed after leaving: ${states}`);
  await B.page.evaluate(() => window.__midiSend([0x90, 60, 100])); // a key pressed after leaving reaches nothing
  await B.page.waitForTimeout(300);
  check("Leaving the Studio closes the audio; a key pressed afterwards reaches nothing");

  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors in any browser", `${report.ignoredConsole.length} network notes ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r09-midi-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
