// HISTORICAL — superseded by check-r18-multitrack.mjs (R18); not part of the baseline; kept for reference.
// It drives the R09–R12 design (REC MIDI / REC AUDIO buttons, single-take panels) and is not expected to pass on the current UI.
// Without ARRANGER_RUN_HISTORICAL=1 it prints a notice and exits 0 without starting anything.
// SUPERSEDED BY R18 (not in the regression): this check drives the R09–R12 design — separate REC MIDI / REC AUDIO buttons and the single-take
// Performance / Audio panels — which R18 replaced by one common Record button, Recording Tracks and Clips. Its coverage now lives in
// check-r18-multitrack.mjs (see docs/arranger-studio/audits/MT-05V2-R18-AUDIT.md, section "Old Chromium checks"). Kept for history; it fails on the R18 UI.
// MT-05V2.R12 acceptance in Chromium: the WHOLE Module 5 journey in one project, in the main app, on the integrated development
// environment (real main client + Worker + D1 test bed, one origin), plus the built site.
//
//   Admin publishes a Style (Dashboard -> Style Manager). A member, from the Home banner:
//     chooses the Style, writes the chords, sets tempo and transpose, records a MIDI performance (stand-in Web MIDI keyboard, as R09)
//     and a microphone take (Chromium's fake capture device, as R10) — each recording locks the other — balances the mixer, saves,
//     reloads, and exports the full mix as MP3 and WAV and the accompaniment + performance as MIDI (R11). The chords written stay
//     the harmony throughout. The phone layout reaches every panel. Leaving closes all audio, the microphone and the keyboard.
//   Built site: the Worker serves /arranger-studio; the Studio and the MP3 encoder are separate chunks, the encoder only reachable
//   from the Studio, by a dynamic import.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r12-journey.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { menuItem } from "./studio-menu.mjs";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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
function fakeMidi(mode) {
  if (mode === "unsupported") { delete Navigator.prototype.requestMIDIAccess; return; }
  if (mode === "denied") {
    Navigator.prototype.requestMIDIAccess = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    return;
  }
  const input = { id: "r12-input", name: "Đàn thử R12", manufacturer: "THAIKEYBOARD test", type: "input", state: "connected", connection: "open", onmidimessage: null };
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
  window.__r12 = state;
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
  await context.addInitScript(fakeMidi, "device");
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
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R12");
  await dialog.getByLabel("Danh mục Style").selectOption({ label: "Pop" });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R12).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Quản lý kho").click();
  const row = page.locator('[data-testid="catalog-admin"] li[data-style-id]').filter({ hasText: "Fixture Pop R12" }).first();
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
  await loadStyleDialog(page, "Fixture Pop R12", { timeout: 30000 });
  await page.getByTestId("style-banner").filter({ hasText: "Fixture Pop R12" }).waitFor({ timeout: 30000 });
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
  // ==== 0. The built site (no browser) ==========================================================================================
  {
    const { default: worker } = await import(pathToFileURL(resolve(repo, "dist/server/index.js")).href);
    const get = async path => worker.fetch(new Request(new URL(path, "https://training.example")), {});
    const home = await (await get("/")).text();
    const studioPage = await get("/arranger-studio");
    assert.equal(studioPage.status, 200);
    assert.equal(await studioPage.text(), home, "/arranger-studio is the app page");
    const entry = /<script[^>]+src="(\/assets\/[^"]+\.js)"/.exec(home)?.[1];
    const entryText = await (await get(entry)).text();
    // A string only the LAME encoder holds (its WAV-header reader), to tell its code apart from the Studio's own mentions of it.
    const lameMarker = "extended fmt chunk not implemented";
    assert(!entryText.includes(lameMarker) && !/lamejs-[\w-]+\.js/.test(entryText), "the MP3 encoder is neither in nor loaded by the entry chunk");
    const chunks = [...new Set([...entryText.matchAll(/assets\/[\w.-]+\.js/g)].map(match => `/${match[0]}`))].filter(path => path !== entry);
    let studioChunk, studioText;
    for (const path of chunks) { const text = await (await get(path)).text(); if (text.includes("studio-transport")) { studioChunk = path; studioText = text; break; } }
    assert(studioChunk, "the Studio chunk");
    assert(!studioText.includes(lameMarker), "the encoder is not inside the Studio chunk");
    const encoderChunk = /import\("\.\/(lamejs-[\w-]+\.js)"\)/.exec(studioText)?.[1];
    assert(encoderChunk, "the Studio reaches the encoder only through a dynamic import");
    const encoder = await get(`/assets/${encoderChunk}`);
    assert.equal(encoder.status, 200);
    const encoderText = await encoder.text();
    assert(encoderText.includes(lameMarker), "the encoder chunk is LAME");
    report.observations.built = { entry, studioChunk, encoderChunk, encoderBytes: encoderText.length };
    check("Built site: /arranger-studio is served; the Studio is a lazy chunk and the MP3 encoder another one, reached only from the Studio by a dynamic import",
      `${studioChunk} → /assets/${encoderChunk} (${(encoderText.length / 1024).toFixed(0)} KB)`);
  }

  start("integrated-dev", process.execPath, [resolve(repo, "node_modules/vite/bin/vite.js"), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  check("integrated dev environment started (main client; Worker + D1 test bed in front, fresh D1)", origin);

  const admin = await actor(browserA, "admin", "A-admin", "device", { width: 1600, height: 1000 });
  await publishFixture(admin.page);
  check("Admin publishes the fixture Pop 4/4 Style (Dashboard -> Style Manager)");

  // ==== 1. From the Home banner to a project =====================================================================================
  const B = await actor(browserB, "member", "B-member");
  await B.page.goto(`${origin}/`);
  const banner = B.page.getByRole("region", { name: "Arranger Studio — Đệm theo Style" });
  await banner.waitFor({ timeout: 60000 });
  await banner.getByRole("link").click();
  await S(B.page).waitFor({ timeout: 60000 });
  await loadStyleDialog(B.page, "Fixture Pop R12", { timeout: 30000 });
  await B.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await chords(B.page, "C | Am | F | G");
  await B.page.getByTestId("tempo").fill("90");
  await B.page.getByTestId("tempo").blur();
  await B.page.getByRole("button", { name: "Transpose up" }).click();
  await B.page.getByRole("button", { name: "Transpose down" }).click();
  await B.page.getByRole("button", { name: "Transpose down" }).click();
  assert.equal(await B.page.getByTestId("transpose-value").innerText(), "-1");
  await B.page.getByTestId("project-title").fill("Bài hành trình R12").catch(() => undefined);
  check("Member: Home banner → Studio → Style, chords C | Am | F | G, tempo 90, transpose −1");

  // ==== 2. MIDI performance and microphone take; each recording locks the other =================================================
  await B.page.getByTestId("midi-connect").click();
  await B.page.getByTestId("midi-input").waitFor();
  await B.page.getByTestId("audio-connect").click();
  await B.page.getByTestId("audio-device").waitFor();
  // As in R09: record from the top, play in bars 2 and 3.
  if (await B.page.getByTestId("stop").isEnabled()) await B.page.getByTestId("stop").click();
  await B.page.getByTestId("record").click();
  await B.page.getByTestId("record").filter({ hasText: "Stop recording" }).waitFor();
  assert(await B.page.getByTestId("audio-record").isDisabled(), "no microphone recording while the MIDI performance records");
  await waitForBar(B.page, 2, 1);
  await B.page.waitForTimeout(100);
  await B.page.evaluate(() => window.__midiSend([0x90, 72, 100]));
  await B.page.waitForTimeout(300);
  await B.page.evaluate(() => window.__midiSend([0x80, 72, 0]));
  await waitForBar(B.page, 3, 1);
  await B.page.waitForTimeout(100);
  await B.page.evaluate(() => { for (const key of [64, 67, 71]) window.__midiSend([0x90, key, 90]); });   // an E minor triad over the written F
  await B.page.waitForTimeout(400);
  await B.page.evaluate(() => { for (const key of [64, 67, 71]) window.__midiSend([0x80, key, 0]); });
  await B.page.getByTestId("record").click();
  await B.page.getByTestId("performance-summary").filter({ hasText: /^4 notes · bars 2–3$/ }).waitFor({ timeout: 15000 })
    .catch(async error => { throw new Error(`${error.message}\nsummary: ${await B.page.getByTestId("performance-summary").innerText()}`); });

  await seekToBar(B.page, 2);
  await B.page.getByTestId("audio-record").click();
  await B.page.getByTestId("audio-record").filter({ hasText: "Stop" }).waitFor();
  assert(await B.page.getByTestId("record").isDisabled(), "no MIDI recording while the microphone records");
  await waitForBar(B.page, 4, 1);
  await B.page.getByTestId("audio-record").click();
  await B.page.getByTestId("audio-summary").filter({ hasText: /^Take 0:0[4-6] · from bar 2 · 90 BPM$/ }).waitFor({ timeout: 15000 });
  const strips = await B.page.locator('[data-testid="studio-mixer"] li[data-track-id]').evaluateAll(items => items.map(item => item.getAttribute("data-track-id")));
  assert(strips.includes("performance") && strips.includes("audio-take"), `both recordings have a mixer strip: ${strips}`);
  check("A MIDI performance (4 notes, bars 2–3) and a microphone take (bars 2–3) in the same project; each recording locks the other; both have mixer strips",
    `${strips.length} strips`);

  // ==== 3. Mixer, save, reload ===================================================================================================
  const takeStrip = B.page.locator('[data-testid="studio-mixer"] li[data-track-id="audio-take"]');
  const volume = takeStrip.getByRole("slider").first();
  await volume.focus();
  for (let i = 0; i < 4; i++) await volume.press("ArrowLeft");
  await B.page.getByTestId("save-project").click();
  let stored = (await storedProjects(B.page))[0];
  assert(stored.audioTake.mix.gainDb < 0, `the take's volume is saved with the project: ${stored.audioTake.mix.gainDb} dB`);
  assert.equal(stored.performance.notes.length, 4);
  assert.equal(stored.transposeSemitones, -1);
  assert.deepEqual(stored.globalProgression.map(bar => bar.chords.map(chord => chord.symbol)), [["C"], ["Am"], ["F"], ["G"]], "the chords written are the harmony; the keyboard did not change them");
  await B.page.reload();
  await S(B.page).waitFor({ timeout: 60000 });
  await menuItem(B.page, "open-project");
  await B.page.getByTestId("open-dialog").getByRole("button", { name: /^Open / }).first().click();
  await B.page.getByTestId("audio-summary").filter({ hasText: "from bar 2" }).waitFor({ timeout: 30000 });
  await B.page.getByTestId("performance-summary").filter({ hasText: /4 notes/ }).waitFor();
  assert.equal(await B.page.getByTestId("transpose-value").innerText(), "-1");
  await shot(B.page, "r12-project");
  report.observations.project = { title: stored.title, transposeSemitones: stored.transposeSemitones, tempoBpm: stored.tempoBpm, notes: stored.performance.notes.length,
    take: { startTick: stored.audioTake.startTick, frames: stored.audioTake.frames, gainDb: stored.audioTake.mix.gainDb } };
  check("Mixer change, save and reload keep everything: chords, transpose, tempo, performance, take and its volume", `take gain ${stored.audioTake.mix.gainDb} dB`);

  // ==== 4. Exports: everything as MP3 and WAV, MIDI with the performance ========================================================
  const wavAccompaniment = await downloadOf(B.page, "export-wav");
  const wavAll = await downloadOf(B.page, "export-wav-all");
  assert.match(wavAll.name, /-toan-bo\.wav$/);
  await menuItem(B.page, "export-menu");
  assert.match(await B.page.getByTestId("export-wav-all").innerText(), /everything \(backing \+ performance \+ take\)/);
  await B.page.getByTestId("export-format-mp3").check();
  await B.page.getByTestId("export-dialog").getByRole("button", { name: "Close" }).click();
  const mp3All = await downloadOf(B.page, "export-wav-all");
  assert.match(mp3All.name, /-toan-bo\.mp3$/);
  const compared = await decodeAndCompare(B.page, mp3All.bytes, wavAll.bytes);
  assert(compared.match.correlation > 0.97, `the MP3 is the full mix: correlation ${compared.match.correlation}`);
  const accompaniment = wavOnset(wavAccompaniment.bytes), all = wavOnset(wavAll.bytes);
  assert(!wavAll.bytes.equals(wavAccompaniment.bytes) && all.peak >= accompaniment.peak * 0.9, "the full mix holds more than the accompaniment");
  const midi = readMidi((await downloadOf(B.page, "export-midi-both")).bytes);
  const performanceTrack = midi.find(track => track.name === "Biểu diễn");
  assert(performanceTrack && performanceTrack.notes.length === 4, `the MIDI has the performance track: ${midi.map(track => `${track.name}:${track.notes.length}`)}`);
  assert(!midi.some(track => track.name === "Bản thu"), "MIDI holds no audio take");
  report.observations.exports = { wavAll: all, mp3All: compared.mp3, correlation: compared.match.correlation, midiTracks: midi.map(track => `${track.name}:${track.notes.length}`) };
  check("Exports of the whole project: WAV and MP3 of everything (the MP3 matches the WAV), MIDI with the performance track, never the audio take",
    `MP3 ${(mp3All.bytes.length / 1048576).toFixed(2)} MB, correlation ${compared.match.correlation.toFixed(4)}, MIDI ${midi.length} tracks`);

  // ==== 5. Phone layout ==========================================================================================================
  await B.page.setViewportSize({ width: 390, height: 844 });
  await B.page.getByTestId("tab-harmony").waitFor({ timeout: 15000 });
  await B.page.getByTestId("tab-harmony").click();
  await B.page.getByTestId("performance-panel").scrollIntoViewIfNeeded();
  await B.page.getByTestId("audio-panel").scrollIntoViewIfNeeded();
  assert(await B.page.getByTestId("audio-panel").isVisible() && await B.page.getByTestId("performance-panel").isVisible());
  await B.page.waitForTimeout(400); // let the tab colours finish their transition
  await shot(B.page, "r12-phone-harmony");
  await B.page.getByTestId("tab-mixer").click();
  await B.page.locator('[data-testid="studio-mixer"] li[data-track-id="audio-take"]').waitFor();
  await B.page.locator('[data-testid="studio-mixer"] li[data-track-id="performance"]').waitFor();
  await B.page.waitForTimeout(400); // let the tab colours finish their transition
  await shot(B.page, "r12-phone-mixer");
  const overflow = await B.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `no sideways scrolling on a phone: ${overflow}px`);
  assert(await B.page.getByTestId("play").isVisible(), "the transport stays on screen");
  await B.page.setViewportSize({ width: 1440, height: 900 });
  check("Phone layout (390 px): the Harmony tab holds the MIDI and microphone panels, the Mixer tab both new strips, transport on screen, no sideways scroll");

  // ==== 6. Leaving ==================================================================================================================
  // The page was reloaded: open the microphone and the keyboard again, so that leaving has something to release.
  await B.page.getByTestId("audio-connect").click();
  await B.page.getByTestId("audio-device").waitFor();
  await B.page.getByTestId("midi-connect").click();
  await B.page.getByTestId("midi-input").waitFor();
  await B.page.getByTestId("play").click();
  await waitForBar(B.page, 1, 2);
  await B.page.getByTestId("studio-home").click();
  await B.page.getByRole("heading", { name: "Chọn một bài học" }).waitFor({ timeout: 30000 });
  await B.page.waitForTimeout(800);
  const states = await B.page.evaluate(() => window.__r12.contexts.map(context => context.state));
  assert(states.length > 0 && states.every(state => state === "closed"), `audio closed after leaving: ${states}`);
  const tracks = await B.page.evaluate(() => window.__streams.flatMap(stream => stream.getTracks().map(track => track.readyState)));
  assert(tracks.length > 0 && tracks.every(state => state === "ended"), `microphone released after leaving: ${tracks}`);
  const notesBefore = await B.page.evaluate(() => window.__midi.sent.length);
  await B.page.evaluate(() => window.__midiSend([0x90, 60, 100])); // a key pressed after leaving reaches nothing (no error, no sound)
  assert.equal(await B.page.evaluate(() => window.__midi.sent.length), notesBefore + 1);
  check("Leaving the Studio closes every audio context, releases the microphone; a key pressed afterwards reaches nothing", `${states.length} context(s), ${tracks.length} capture track(s) ended`);

  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors in any browser", `${report.ignoredConsole.length} network notes ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r12-journey-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
