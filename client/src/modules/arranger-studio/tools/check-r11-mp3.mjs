// HISTORICAL — superseded by check-r18-multitrack.mjs (R18); not part of the baseline; kept for reference.
// It drives the R09–R12 design (REC MIDI / REC AUDIO buttons, single-take panels) and is not expected to pass on the current UI.
// Without ARRANGER_RUN_HISTORICAL=1 it prints a notice and exits 0 without starting anything.
// SUPERSEDED BY R18 (not in the regression): this check drives the R09–R12 design — separate REC MIDI / REC AUDIO buttons and the single-take
// Performance / Audio panels — which R18 replaced by one common Record button, Recording Tracks and Clips. Its coverage now lives in
// check-r18-multitrack.mjs (see docs/arranger-studio/audits/MT-05V2-R18-AUDIT.md, section "Old Chromium checks"). Kept for history; it fails on the R18 UI.
// MT-05V2.R11 acceptance in Chromium: MP3 export from the Arranger Studio of the main app (/arranger-studio), on the integrated
// development environment (real main client + Worker + D1 test bed, one origin).
//
//   - The export dialog offers WAV (default, as in R07) or MP3; one choice applies to every audio button, MIDI and the project file
//     are unchanged.
//   - The LAME encoder (@breezystack/lamejs) is fetched only when the first MP3 is exported, once.
//   - The MP3 is MPEG-1 Layer III, 44.1 kHz, 192 kbps, the expected size; decoded by the browser it matches the WAV render of the
//     same mix (same length, same peak, high correlation once the encoder delay is allowed for).
//   - The full mix and the take-only exports work as MP3 too; the take starts where the project says (plus the encoder delay).
//   - Switching back to WAV gives the same WAV as before (within the 1-step rounding two WAV renders in a row already show).
//
// A take is recorded first with Chromium's fake capture device (as in check-r10-audio.mjs).
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r11-mp3.mjs <output-dir-outside-the-repo>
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
  window.__r11 = state;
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
function readMidiTrackNames(bytes) {
  assert.equal(bytes.subarray(0, 4).toString("latin1"), "MThd");
  return [...bytes.toString("latin1").matchAll(/\xff\x03([\s\S])/g)].length;
}
/** First MPEG audio frame header, skipping an ID3v2 tag. */
function firstFrame(bytes) {
  let offset = 0;
  if (bytes.subarray(0, 3).toString("latin1") === "ID3") offset = 10 + ((bytes[6] & 0x7f) << 21 | (bytes[7] & 0x7f) << 14 | (bytes[8] & 0x7f) << 7 | (bytes[9] & 0x7f));
  for (; offset + 4 <= bytes.length; offset++) {
    if (bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) continue;
    const version = (bytes[offset + 1] >> 3) & 3, layer = (bytes[offset + 1] >> 1) & 3, rate = bytes[offset + 2] >> 4, sample = (bytes[offset + 2] >> 2) & 3;
    if (version !== 3 || layer !== 1 || rate === 0 || rate === 15 || sample === 3) continue;
    return { offset, mpeg1: true, layer3: true, kbps: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320][rate], sampleRate: [44100, 48000, 32000][sample], channelMode: bytes[offset + 3] >> 6 };
  }
  return undefined;
}
/**
 * Decodes an MP3 (and optionally the WAV of the same mix) with the browser's own decoder and compares them: length, peak, onset,
 * and the best correlation of the left channel over a window, searching the encoder delay.
 */
async function decodeAndCompare(page, mp3, wav, windowSeconds = [4, 6]) {
  return page.evaluate(async ([mp3Text, wavText, window]) => {
    const bytesOf = text => Uint8Array.from(atob(text), char => char.charCodeAt(0)).buffer;
    const context = new OfflineAudioContext(2, 128, 44100);
    const decoded = await context.decodeAudioData(bytesOf(mp3Text));
    const describe = buffer => {
      const left = buffer.getChannelData(0), right = buffer.getChannelData(buffer.numberOfChannels - 1);
      let peak = 0, first = -1;
      for (let i = 0; i < left.length; i++) { const level = Math.max(Math.abs(left[i]), Math.abs(right[i])); peak = Math.max(peak, level); if (first < 0 && level > 0.02) first = i; }
      return { seconds: buffer.duration, rate: buffer.sampleRate, channels: buffer.numberOfChannels, peak, onset: first < 0 ? null : first / buffer.sampleRate };
    };
    const result = { mp3: describe(decoded) };
    if (wavText) {
      const reference = await context.decodeAudioData(bytesOf(wavText));
      result.wav = describe(reference);
      const a = reference.getChannelData(0), b = decoded.getChannelData(0);
      const from = Math.round(window[0] * 44100), to = Math.round(window[1] * 44100);
      let best = { lag: 0, correlation: -1 };
      for (let lag = 0; lag <= 4000; lag++) {
        let ab = 0, aa = 0, bb = 0;
        for (let i = from; i < to; i += 2) { const x = a[i], y = b[i + lag] ?? 0; ab += x * y; aa += x * x; bb += y * y; }
        const correlation = ab / Math.sqrt(aa * bb || 1);
        if (correlation > best.correlation) best = { lag, correlation };
      }
      result.match = best;
    }
    return result;
  }, [mp3.toString("base64"), wav ? wav.toString("base64") : "", windowSeconds]);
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
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R11");
  await dialog.getByLabel("Danh mục Style").selectOption({ label: "Pop" });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R11).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Quản lý kho").click();
  const row = page.locator('[data-testid="catalog-admin"] li[data-style-id]').filter({ hasText: "Fixture Pop R11" }).first();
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
  await loadStyleDialog(page, "Fixture Pop R11", { timeout: 30000 });
  await page.getByTestId("style-banner").filter({ hasText: "Fixture Pop R11" }).waitFor({ timeout: 30000 });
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

  // ==== 1. A project with a take ===================================================================================================
  const B = await actor(browserB, "member", "B-member");
  const encoderRequests = [];
  B.page.on("request", request => { if (/lamejs/i.test(request.url())) encoderRequests.push(request.url()); });
  await openStudioWithStyle(B.page);
  await chords(B.page, "C | Am | F | G");
  await B.page.getByTestId("tempo").fill("90");
  await B.page.getByTestId("tempo").blur();
  await B.page.getByTestId("audio-connect").click();
  await B.page.getByTestId("audio-device").waitFor();
  await seekToBar(B.page, 2);
  await B.page.getByTestId("audio-record").click();
  await B.page.getByTestId("audio-record").filter({ hasText: "Stop" }).waitFor();
  await waitForBar(B.page, 4, 1);
  await B.page.getByTestId("audio-record").click();
  await B.page.getByTestId("audio-summary").filter({ hasText: /^Take 0:0[4-6] · from bar 2 · 90 BPM$/ }).waitFor({ timeout: 15000 });
  await B.page.getByTestId("save-project").click();
  const take = (await storedProjects(B.page))[0].audioTake;
  const spt = 60 / (960 * 90);
  check("A project with a recorded take (bar 2, 90 BPM) to export", `startTick ${take.startTick.toFixed(2)}`);

  // ==== 2. The dialog: WAV by default, the encoder not loaded =====================================================================
  const wavBefore = await downloadOf(B.page, "export-wav");
  assert.match(wavBefore.name, /\.wav$/);
  await menuItem(B.page, "export-menu");
  const dialog = B.page.getByTestId("export-dialog");
  assert(await dialog.getByTestId("export-format-wav").isChecked(), "WAV is the default, as in R07");
  assert.equal(await dialog.getByTestId("export-wav").innerText(), "WAV · backing");
  const credit = dialog.getByTestId("mp3-credit");
  assert.match(await credit.innerText(), /LAME[\s\S]*LGPL/);
  assert.equal(await credit.getByRole("link").getAttribute("href"), "https://lame.sourceforge.net/");
  assert.equal(encoderRequests.length, 0, `the MP3 encoder is not loaded before an MP3 export: ${encoderRequests}`);
  await dialog.getByTestId("export-format-mp3").check();
  assert.equal(await dialog.getByTestId("export-wav").innerText(), "MP3 · backing");
  assert.match(await dialog.getByTestId("export-wav-all").innerText(), /^MP3 · backing \+ take$/);
  assert.match(await dialog.getByTestId("export-wav-take").innerText(), /^MP3 · take only$/);
  assert.match(await dialog.getByTestId("export-midi").innerText(), /MIDI/);
  await shot(B.page, "r11-export-dialog");
  await dialog.getByRole("button", { name: "Close" }).click();
  check("The export dialog offers WAV (default) or MP3 for every audio button, credits LAME with a link; the encoder is not loaded yet");

  // ==== 3. Accompaniment as MP3 ===================================================================================================
  // The choice holds while the Studio stays open; record the encoder's progress label while it runs.
  await B.page.evaluate(() => {
    window.__labels = new Set();
    new MutationObserver(() => document.querySelectorAll('[data-testid="export-dialog"] button').forEach(button => window.__labels.add(button.textContent))).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await menuItem(B.page, "export-menu");
  assert(await B.page.getByTestId("export-format-mp3").isChecked(), "the format chosen stays chosen while the Studio is open");
  await B.page.getByTestId("export-dialog").getByRole("button", { name: "Close" }).click();
  const mp3 = await downloadOf(B.page, "export-wav");
  assert.match(mp3.name, /^[A-Za-z0-9-]+\.mp3$/);
  const frame = firstFrame(mp3.bytes);
  assert(frame && frame.mpeg1 && frame.layer3 && frame.kbps === 192 && frame.sampleRate === 44100 && frame.channelMode !== 3, `MPEG-1 Layer III 192 kbps 44.1 kHz stereo: ${JSON.stringify(frame)}`);
  const wavInfo = wavOnset(wavBefore.bytes);
  const expectedBytes = 192000 / 8 * wavInfo.seconds;
  assert(mp3.bytes.length > expectedBytes * 0.97 && mp3.bytes.length < expectedBytes * 1.05, `size ${mp3.bytes.length} vs ${expectedBytes.toFixed(0)} expected`);
  assert(mp3.bytes.length * 5 < wavBefore.bytes.length, "much smaller than the WAV");
  const accompaniment = await decodeAndCompare(B.page, mp3.bytes, wavBefore.bytes);
  assert(Math.abs(accompaniment.mp3.seconds - accompaniment.wav.seconds) < 0.12, `same length: ${accompaniment.mp3.seconds} vs ${accompaniment.wav.seconds}`);
  assert(Math.abs(accompaniment.mp3.peak - accompaniment.wav.peak) < accompaniment.wav.peak * 0.12, `same level: peak ${accompaniment.mp3.peak} vs ${accompaniment.wav.peak}`);
  assert(accompaniment.match.correlation > 0.97, `the MP3 is the WAV render, encoded: correlation ${accompaniment.match.correlation} at lag ${accompaniment.match.lag}`);
  const labels = await B.page.evaluate(() => [...window.__labels]);
  assert(labels.some(label => /^Đang mã hóa MP3… \d+%$/.test(label)), `the encoding progress is shown: ${labels.join(" | ")}`);
  assert.equal(encoderRequests.length, 1, `the encoder is fetched once, on the first MP3 export: ${encoderRequests}`);
  await B.page.getByText(/^Đã xuất MP3 nhạc đệm \(0:\d\d, 44\.1 kHz, 192 kbps stereo, \d+\.\d MB\)\.$/).waitFor();
  report.observations.accompaniment = { name: mp3.name, bytes: mp3.bytes.length, wavBytes: wavBefore.bytes.length, frame, ...accompaniment };
  check("Accompaniment as MP3: MPEG-1 Layer III, 192 kbps, 44.1 kHz stereo, the expected size; decoded, it matches the WAV render; progress shown; encoder fetched once",
    `${(mp3.bytes.length / 1048576).toFixed(2)} MB vs WAV ${(wavBefore.bytes.length / 1048576).toFixed(2)} MB, correlation ${accompaniment.match.correlation.toFixed(4)}, encoder delay ${accompaniment.match.lag} samples`);

  // ==== 4. Full mix and take only as MP3 =========================================================================================
  const all = await downloadOf(B.page, "export-wav-all");
  assert.match(all.name, /-toan-bo\.mp3$/);
  const takeOnly = await downloadOf(B.page, "export-wav-take");
  assert.match(takeOnly.name, /-ban-thu\.mp3$/);
  const allDecoded = await decodeAndCompare(B.page, all.bytes);
  const takeDecoded = await decodeAndCompare(B.page, takeOnly.bytes);
  const expectedStart = take.startTick * spt;
  const delay = accompaniment.match.lag / 44100;
  assert(takeDecoded.mp3.onset !== null && Math.abs(takeDecoded.mp3.onset - (expectedStart + delay)) < 0.012,
    `the take starts where the project says, plus the encoder delay: ${takeDecoded.mp3.onset} vs ${expectedStart} + ${delay.toFixed(4)}`);
  assert(takeDecoded.mp3.peak > 0.04, `the take is audible: ${takeDecoded.mp3.peak}`);
  assert(allDecoded.mp3.peak >= accompaniment.mp3.peak * 0.9 && !all.bytes.equals(mp3.bytes), "the full mix differs from the accompaniment");
  assert(Math.abs(allDecoded.mp3.seconds - accompaniment.mp3.seconds) < 0.001 && Math.abs(takeDecoded.mp3.seconds - accompaniment.mp3.seconds) < 0.001, "same length");
  assert.equal(encoderRequests.length, 1, "no new download of the encoder");
  const midi = await downloadOf(B.page, "export-midi");
  assert.match(midi.name, /\.mid$/);
  assert(readMidiTrackNames(midi.bytes) > 0);
  report.observations.all = { bytes: all.bytes.length, ...allDecoded };
  report.observations.take = { bytes: takeOnly.bytes.length, expectedStart, delay, ...takeDecoded };
  check("The full mix and the take alone export as MP3 too; the take starts at its project position (plus the encoder delay); MIDI unchanged",
    `take onset ${takeDecoded.mp3.onset.toFixed(4)} s = ${expectedStart.toFixed(4)} s + ${delay.toFixed(4)} s delay`);

  // ==== 5. Back to WAV =============================================================================================================
  await menuItem(B.page, "export-menu");
  await B.page.getByTestId("export-format-wav").check();
  await B.page.getByTestId("export-dialog").getByRole("button", { name: "Close" }).click();
  const wavAfter = await downloadOf(B.page, "export-wav");
  assert.match(wavAfter.name, /\.wav$/);
  const wavAgain = await downloadOf(B.page, "export-wav");
  const sampleDiff = (x, y) => {
    let max = 0, count = 0, first = -1;
    const n = Math.min(x.length, y.length);
    for (let at = 44; at + 1 < n; at += 2) { const d = Math.abs(x.readInt16LE(at) - y.readInt16LE(at)); if (d) { count++; if (first < 0) first = (at - 44) / 4 / 44100; } max = Math.max(max, d); }
    return { sameLength: x.length === y.length, max, count, firstSeconds: first };
  };
  report.observations.wavRepeat = { beforeVsAfter: sampleDiff(wavBefore.bytes, wavAfter.bytes), afterVsAgain: sampleDiff(wavAfter.bytes, wavAgain.bytes) };
  // Two WAV renders in a row already differ by at most 1 step of 16 bits in a few dozen samples (the browser's offline rendering
  // is not bit-exact between runs), so "the same WAV" means: same length, same header, every sample within 1 step.
  const { beforeVsAfter, afterVsAgain } = report.observations.wavRepeat;
  assert(wavAfter.bytes.subarray(0, 44).equals(wavBefore.bytes.subarray(0, 44)) && beforeVsAfter.sameLength && beforeVsAfter.max <= 1,
    `the same WAV as before MP3 was chosen: ${JSON.stringify(beforeVsAfter)}`);
  assert(afterVsAgain.sameLength && afterVsAgain.max <= 1, `two WAV exports in a row: ${JSON.stringify(afterVsAgain)}`);
  await B.page.reload();
  await S(B.page).waitFor({ timeout: 60000 });
  await menuItem(B.page, "open-project");
  await B.page.getByTestId("open-dialog").getByRole("button", { name: /^Open / }).first().click();
  await B.page.getByTestId("audio-summary").filter({ hasText: "from bar 2" }).waitFor({ timeout: 30000 });
  await menuItem(B.page, "export-menu");
  assert(await B.page.getByTestId("export-format-wav").isChecked(), "a new visit starts on WAV, as in R07");
  await B.page.getByTestId("export-dialog").getByRole("button", { name: "Close" }).click();
  check("Back to WAV gives the WAV exported before (same header and length, every sample within 1 step of 16 bits, as two WAV exports in a row); a new visit starts on WAV",
    `${beforeVsAfter.count} samples differ by 1 step (two WAV exports in a row: ${afterVsAgain.count})`);

  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors in any browser", `${report.ignoredConsole.length} network notes ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r11-mp3-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
