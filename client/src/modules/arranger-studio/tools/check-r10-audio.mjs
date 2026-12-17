// HISTORICAL — superseded by check-r18-multitrack.mjs (R18); not part of the baseline; kept for reference.
// It drives the R09–R12 design (REC MIDI / REC AUDIO buttons, single-take panels) and is not expected to pass on the current UI.
// Without ARRANGER_RUN_HISTORICAL=1 it prints a notice and exits 0 without starting anything.
// SUPERSEDED BY R18 (not in the regression): this check drives the R09–R12 design — separate REC MIDI / REC AUDIO buttons and the single-take
// Performance / Audio panels — which R18 replaced by one common Record button, Recording Tracks and Clips. Its coverage now lives in
// check-r18-multitrack.mjs (see docs/arranger-studio/audits/MT-05V2-R18-AUDIT.md, section "Old Chromium checks"). Kept for history; it fails on the R18 UI.
// MT-05V2.R10 acceptance in Chromium: recording a MICROPHONE / AUDIO INTERFACE take in the Arranger Studio of the main app
// (/arranger-studio), on the integrated development environment (real main client + Worker + D1 test bed, one origin).
//
// Chromium here has no microphone, so it runs with its own fake capture device fed by a WAV file this script writes (a steady
// 440 Hz tone): getUserMedia, the AudioWorklet capture, IndexedDB, the engine and the exports are the real code.
//   - Record from bar 2 over the accompaniment; the take lands at bar 2 (latency subtracted), has its own mixer strip, is heard on
//     playback only from where it starts, and plays only at the tempo it was recorded at.
//   - Nudge; save + reload keeps it (samples in IndexedDB, description in the project).
//   - Exports: accompaniment (unchanged), everything, the take alone — the take starts in the WAV exactly where the project says.
//   - A project file opened on another device says the take's audio is not there; copies share a take safely; deleting the last
//     project that uses a take deletes its samples.
//   - No getUserMedia / refused permission are told so; no record button pretends to work.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r10-audio.mjs <output-dir-outside-the-repo>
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

// ---- the microphone: Chromium's fake capture device plays this file ------------------------------------------------------------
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
function fakeMicrophone(mode) {
  window.__streams = [];
  if (mode === "unsupported") { delete MediaDevices.prototype.getUserMedia; return; }
  if (mode === "denied") {
    MediaDevices.prototype.getUserMedia = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    return;
  }
  const original = MediaDevices.prototype.getUserMedia;
  MediaDevices.prototype.getUserMedia = async function getUserMedia(...args) {
    const stream = await original.apply(this, args);
    window.__streams.push(stream);
    return stream;
  };
}
function instrumentAudio() {
  const state = { contexts: [] };
  window.__r10 = state;
  const Native = window.AudioContext;
  window.AudioContext = class extends Native { constructor(...args) { super(...args); state.contexts.push(this); } };
}

// ---- browsers -------------------------------------------------------------------------------------------------------
const launch = () => chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage",
  "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${tonePath}`] });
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
async function actor(browser, kind, label, microphone = "device", viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true });
  if (kind) await context.addCookies([{ name: "tk-test-user", value: kind, url: origin }]);
  await context.addInitScript(instrumentAudio);
  await context.addInitScript(fakeMicrophone, microphone);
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
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R10");
  await dialog.getByLabel("Danh mục Style").selectOption({ label: "Pop" });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R10).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Quản lý kho").click();
  const row = page.locator('[data-testid="catalog-admin"] li[data-style-id]').filter({ hasText: "Fixture Pop R10" }).first();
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
  await loadStyleDialog(page, "Fixture Pop R10", { timeout: 30000 });
  await page.getByTestId("style-banner").filter({ hasText: "Fixture Pop R10" }).waitFor({ timeout: 30000 });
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
const stripOf = page => page.locator('[data-testid="studio-mixer"] li[data-track-id="audio-take"]');
const meterOf = locator => locator.locator('[role="meter"]').evaluate(element => Number(element.getAttribute("aria-valuenow")));
const takeKeys = page => page.evaluate(() => indexedDB.databases().then(list => list.map(item => item.name)).then(names => new Promise((done, fail) => {
  // R20B: one take database per account ("thaikeyboard-arranger-takes.a.<namespace>", version 2); the legacy name when none.
  const opening = indexedDB.open(names.find(name => name?.startsWith("thaikeyboard-arranger-takes.a.")) ?? "thaikeyboard-arranger-takes");
  opening.onsuccess = () => {
    const database = opening.result;
    const request = database.transaction("takes").objectStore("takes").getAllKeys();
    request.onsuccess = () => { done(request.result); database.close(); };
    request.onerror = () => fail(request.error);
  };
  opening.onerror = () => fail(opening.error);
})));
/** Mono view of a 16-bit stereo WAV: the first frame whose level passes `threshold`, and the peak. */
function wavOnset(bytes, threshold = 0.02) {
  const rate = bytes.readUInt32LE(24);
  const channels = bytes.readUInt16LE(22);
  let first = -1;
  let peak = 0;
  for (let at = 44, frame = 0; at + 2 * channels <= bytes.length; at += 2 * channels, frame++) {
    let level = 0;
    for (let c = 0; c < channels; c++) level = Math.max(level, Math.abs(bytes.readInt16LE(at + 2 * c)) / 32768);
    peak = Math.max(peak, level);
    if (first < 0 && level > threshold) first = frame;
  }
  return { rate, firstSeconds: first < 0 ? undefined : first / rate, peak, seconds: (bytes.length - 44) / 2 / channels / rate };
}
async function seekToBar(page, bar) {
  const totalBars = await page.evaluate(() => Number(/Total: (\d+)/.exec(document.body.innerText)?.[1] ?? 0));
  const value = Math.ceil((bar - 1) * 1000 / totalBars) + 1;
  await page.getByLabel("Song position").evaluate((element, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, String(v));
    element.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
  await page.getByTestId("now-position").filter({ hasText: `Bar ${bar} : Beat 1` }).waitFor({ timeout: 5000 }).catch(() => undefined);
}

let failure;
try {
  start("integrated-dev", process.execPath, [resolve(repo, "node_modules/vite/bin/vite.js"), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  check("integrated dev environment started (main client; Worker + D1 test bed in front, fresh D1)", origin);

  const admin = await actor(browserA, "admin", "A-admin", "device", { width: 1600, height: 1000 });
  await publishFixture(admin.page);
  check("Admin publishes the fixture Pop 4/4 Style (Dashboard -> Style Manager)");

  // ==== 1. No getUserMedia / refused permission ==============================================================================
  const plain = await actor(browserB, "member", "no-capture", "unsupported");
  await openStudioWithStyle(plain.page);
  await plain.page.getByTestId("audio-unsupported").waitFor();
  assert.equal(await plain.page.getByTestId("audio-record").count(), 0);
  assert.equal(await plain.page.getByTestId("audio-connect").count(), 0);
  await plain.context.close();
  const refused = await actor(browserB, "member", "refused", "denied");
  await openStudioWithStyle(refused.page);
  await refused.page.getByTestId("audio-connect").click();
  await refused.page.getByTestId("audio-denied").waitFor();
  assert.equal(await refused.page.getByTestId("audio-record").count(), 0);
  await refused.context.close();
  check("A browser that cannot capture says so and shows no record button; a refused microphone is reported, still no record button");

  // ==== 2. Record from bar 2 ====================================================================================================
  const B = await actor(browserB, "member", "B-member");
  await openStudioWithStyle(B.page);
  await chords(B.page, "C | Am | F | G");
  await B.page.getByTestId("tempo").fill("90");
  await B.page.getByTestId("tempo").blur();
  assert.equal(await B.page.evaluate(() => window.__streams.length), 0, "the microphone is opened only on the student's click");
  await B.page.getByTestId("audio-connect").click();
  await B.page.getByTestId("audio-device").waitFor();
  assert.equal(await stripOf(B.page).count(), 0, "no take strip before a take exists");
  await seekToBar(B.page, 2);
  await B.page.getByTestId("audio-record").click();
  await B.page.getByTestId("audio-record").filter({ hasText: "Stop" }).waitFor();
  await waitForBar(B.page, 3, 1);
  const level = await meterOf(B.page.getByTestId("audio-panel"));
  assert(level > -30, `the input meter shows the microphone while recording: ${level} dB`);
  await waitForBar(B.page, 4, 1);
  await B.page.getByTestId("audio-record").click();
  await B.page.getByTestId("audio-summary").filter({ hasText: /^Take 0:0[4-6] · from bar 2 · 90 BPM$/ }).waitFor({ timeout: 15000 });
  assert(await B.page.getByTestId("audio-record").isEnabled());
  assert.match(await B.page.getByTestId("audio-record").innerText(), /Record again/);
  await shot(B.page, "r10-recorded");
  await B.page.getByTestId("save-project").click();
  let stored = (await storedProjects(B.page))[0];
  const take = stored.audioTake;
  const barTicks = 3840;
  const spt = 60 / (960 * 90);
  assert(Math.abs(take.startTick - barTicks) <= 1, `the take starts at bar 2 after latency compensation: tick ${take.startTick}`);
  assert.equal(take.tempoBpm, 90);
  assert(take.compensationMs > 0 && take.compensationMs < 300, `measured latency subtracted: ${take.compensationMs} ms`);
  const takeSeconds = take.frames / take.sampleRate;
  assert(takeSeconds > 4.6 && takeSeconds < 6.5, `about two bars at 90 BPM (5.3 s): ${takeSeconds.toFixed(2)} s`);
  assert.deepEqual(await takeKeys(B.page), [take.id], "the samples are in this browser's IndexedDB");
  assert.deepEqual(stored.globalProgression.map(bar => bar.chords.map(chord => chord.symbol)), [["C"], ["Am"], ["F"], ["G"]]);
  report.observations.take = { ...take, takeSeconds };
  check("Recording from bar 2: the take starts at bar 2 once the measured latency is subtracted, lasts the two recorded bars, its samples are in IndexedDB",
    `startTick ${take.startTick.toFixed(2)}, ${takeSeconds.toFixed(2)} s at ${take.sampleRate} Hz, compensation ${take.compensationMs} ms`);

  // ==== 3. Mixer strip, heard only from where it starts =========================================================================
  await stripOf(B.page).waitFor();
  assert.match(await stripOf(B.page).innerText(), /Bản thu[\s\S]*Micro \/ audio interface/);
  await B.page.getByTestId("stop").click();
  await B.page.getByTestId("play").click();
  await waitForBar(B.page, 1, 2);
  let before = -Infinity;
  for (const until = Date.now() + 1500; Date.now() < until;) { before = Math.max(before, await meterOf(stripOf(B.page))); await B.page.waitForTimeout(40); }
  await waitForBar(B.page, 2, 2);
  let during = -Infinity;
  for (const until = Date.now() + 1500; Date.now() < until;) { during = Math.max(during, await meterOf(stripOf(B.page))); await B.page.waitForTimeout(40); }
  await B.page.getByTestId("stop").click();
  assert(before <= -59, `silent in bar 1, before the take: ${before} dB`);
  assert(during > -30, `heard in bar 2: ${during} dB`);
  check("The take is a mixer strip of its own (Bản thu · Micro / audio interface): silent in bar 1, heard from bar 2 through the same engine",
    `bar 1 ${before} dB, bar 2 ${during.toFixed(1)} dB`);

  // ==== 4. Nudge; tempo guard ===================================================================================================
  await B.page.getByTestId("audio-nudge-later").click();
  await B.page.getByTestId("save-project").click();
  stored = (await storedProjects(B.page))[0];
  const nudged = stored.audioTake.startTick - take.startTick;
  assert(Math.abs(nudged - 14.4) < 0.01, `+10 ms at 90 BPM = 14.4 ticks: ${nudged}`);
  await B.page.getByTestId("tempo").fill("100");
  await B.page.getByTestId("tempo").blur();
  await B.page.getByTestId("audio-tempo").waitFor();
  await menuItem(B.page, "export-menu");
  await B.page.getByTestId("export-take-note").waitFor();
  assert.equal(await B.page.getByTestId("export-wav-take").count(), 0, "no take export at another tempo");
  await B.page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await B.page.getByTestId("audio-reset-tempo").click();
  await B.page.getByTestId("audio-tempo").waitFor({ state: "detached" });
  assert.equal(await B.page.getByTestId("tempo").inputValue(), "90");
  await B.page.getByTestId("save-project").click();
  check("+10 ms moves the take 14.4 ticks at 90 BPM; at 100 BPM the take is not played or exported (audio does not stretch) and one click restores 90 BPM");

  // ==== 5. Reload ===================================================================================================================
  await B.page.reload();
  await S(B.page).waitFor({ timeout: 60000 });
  await menuItem(B.page, "open-project");
  await B.page.getByTestId("open-dialog").getByRole("button", { name: /^Open / }).first().click();
  await B.page.getByTestId("audio-summary").filter({ hasText: "from bar 2" }).waitFor({ timeout: 30000 });
  await stripOf(B.page).waitFor();
  assert.equal(await B.page.getByTestId("audio-missing").count(), 0);
  check("After a reload the saved project opens with its take (samples read back from IndexedDB) and its mixer strip");

  // ==== 6. Exports ==================================================================================================================
  const accompaniment = wavOnset((await downloadOf(B.page, "export-wav")).bytes);
  const allDownload = await downloadOf(B.page, "export-wav-all");
  const all = wavOnset(allDownload.bytes);
  const onlyTake = wavOnset((await downloadOf(B.page, "export-wav-take")).bytes);
  const expectedStart = (take.startTick + nudged) * spt;
  assert(onlyTake.firstSeconds !== undefined && Math.abs(onlyTake.firstSeconds - expectedStart) < 0.01,
    `the take starts in the WAV where the project says: ${onlyTake.firstSeconds?.toFixed(4)} s vs ${expectedStart.toFixed(4)} s`);
  assert(onlyTake.peak > 0.05, `the take is audible in the WAV: peak ${onlyTake.peak}`);
  assert(Math.abs(onlyTake.seconds - accompaniment.seconds) < 0.001, "same length as the song");
  assert(all.peak >= accompaniment.peak * 0.9 && !(await downloadOf(B.page, "export-wav")).bytes.equals(allDownload.bytes), "the full mix differs from the accompaniment");
  const midi = readMidi((await downloadOf(B.page, "export-midi")).bytes);
  assert(!midi.some(track => track.name === "Bản thu"), "MIDI has no audio take track");
  report.observations.exports = { accompaniment, all, onlyTake, expectedStart };
  check("Exports: accompaniment WAV unchanged, the full mix, the take alone — the take starts in the WAV exactly at its project position; MIDI has no take",
    `take onset ${onlyTake.firstSeconds.toFixed(4)} s (expected ${expectedStart.toFixed(4)} s), peak ${onlyTake.peak.toFixed(3)}`);

  // ==== 7. The project file on another device ===================================================================================
  const fileDownload = await downloadOf(B.page, "export-project");
  const filePath = resolve(output, "project-with-take.tkarranger.json");
  writeFileSync(filePath, fileDownload.bytes);
  const other = await actor(browserA, "member", "other-device");
  await other.page.goto(`${origin}/arranger-studio`);
  await S(other.page).waitFor({ timeout: 60000 });
  await other.page.getByTestId("import-input").setInputFiles(filePath);
  await other.page.getByTestId("audio-missing").waitFor({ timeout: 30000 });
  await menuItem(other.page, "export-menu");
  await other.page.getByTestId("export-take-note").waitFor();
  assert.equal(await other.page.getByTestId("export-wav-all").count(), 0);
  await other.context.close();
  check("The project file opened in another browser keeps the take's description but says its audio is not on this device; no take export is offered");

  // ==== 8. Copies share a take; the last project using it takes the samples with it =============================================
  await menuItem(B.page, "save-copy");
  await B.page.getByTestId("audio-clear").click();
  await B.page.getByTestId("audio-summary").filter({ hasText: "Chưa có bản thu." }).waitFor();
  assert.equal(await stripOf(B.page).count(), 0);
  await B.page.getByTestId("save-project").click();
  await B.page.waitForTimeout(300);
  assert.deepEqual(await takeKeys(B.page), [take.id], "the original project still uses the take: its samples stay");
  await menuItem(B.page, "open-project");
  const original = B.page.getByTestId("open-dialog").locator("li").filter({ hasNotText: "(copy)" }).first();
  await original.getByRole("button", { name: /^Delete / }).click();
  await B.page.waitForTimeout(300);
  assert.deepEqual(await takeKeys(B.page), [], "no saved project uses the take any more: its samples are deleted");
  await B.page.getByTestId("open-dialog").getByRole("button", { name: "Close" }).click();
  check("'Lưu bản sao' shares the take safely: clearing it in the copy keeps the samples for the original; deleting the original deletes them");

  // ==== 9. Leaving =====================================================================================================================
  // The page was reloaded: the microphone is closed until the student allows it again.
  assert.equal(await B.page.evaluate(() => window.__streams.length), 0);
  await B.page.getByTestId("audio-connect").click();
  await B.page.getByTestId("audio-device").waitFor();
  await B.page.getByTestId("play").click();
  await waitForBar(B.page, 1, 2);
  await B.page.getByTestId("studio-home").click();
  await B.page.getByRole("heading", { name: "Chọn một bài học" }).waitFor({ timeout: 30000 });
  await B.page.waitForTimeout(800);
  const states = await B.page.evaluate(() => window.__r10.contexts.map(context => context.state));
  assert(states.every(state => state === "closed"), `audio closed after leaving: ${states}`);
  const tracks = await B.page.evaluate(() => window.__streams.flatMap(stream => stream.getTracks().map(track => track.readyState)));
  assert(tracks.length > 0 && tracks.every(state => state === "ended"), `microphone released after leaving: ${tracks}`);
  check("Leaving the Studio closes the audio and releases the microphone", `${tracks.length} capture track(s) ended`);

  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors in any browser", `${report.ignoredConsole.length} network notes ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r10-audio-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
