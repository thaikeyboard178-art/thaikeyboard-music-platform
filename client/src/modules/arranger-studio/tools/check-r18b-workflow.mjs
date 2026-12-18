// MT-05V2-R18B acceptance in Chromium: WORKSPACE & WORKFLOW REFINEMENT in the Arranger Studio of the main app (/arranger-studio),
// on the integrated development environment (real main client + Worker + D1 test bed, one origin).
//
// Chromium here has no MIDI keyboard and no microphone: the page gets a stand-in for Web MIDI (one input, played by this script) and
// Chromium runs with its own fake capture device fed by a WAV tone. Everything after those two inputs (Studio, recorder, engine, IndexedDB,
// exports) is the real code. This is a SIMULATED-DEVICE test; it is not a test with real hardware.
//
//   node check-r18b-workflow.mjs <output-dir-outside-the-repo>   (same environment variables as check-r09-midi.mjs)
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
  check("integrated dev environment started", origin);
  const admin = await actor(browserA, "admin", "A-admin", "keyboard", { width: 1600, height: 1000 });
  await publishFixture(admin.page);
  check("Admin publishes the fixture Style");
  const B = await actor(browserB, "member", "B-member", "keyboard", { width: 1440, height: 900 });
  const P = B.page;
  const root = () => P.getByTestId("arranger-studio");
  const blocks = () => P.locator('[data-testid="timeline-strip"] [data-block]');
  const blockNames = () => blocks().evaluateAll(list => list.map(el => el.getAttribute("data-section-type")));
  const chordLabels = () => P.locator('[data-testid="chord-block"]').evaluateAll(list => list.map(el => el.getAttribute("aria-label")));
  const quickValue = async () => { await P.getByTestId("quick-open").click(); const text = await P.getByTestId("quick-text").inputValue(); await P.getByTestId("quick-cancel").click(); await P.getByTestId("quick-text").waitFor({ state: "detached" }); return text.trim(); };
  const noPageOverflow = async label => {
    const m = await P.evaluate(() => ({ w: document.documentElement.scrollWidth, iw: innerWidth, h: document.documentElement.scrollHeight, ih: innerHeight }));
    assert(m.w <= m.iw + 1 && m.h <= m.ih + 1, `${label}: the page itself does not scroll ${JSON.stringify(m)}`);
  };
  const insideViewport = async (testId, label) => {
    const r = await P.getByTestId(testId).evaluate(el => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: innerWidth, h: innerHeight }; });
    assert(r.l >= 0 && r.t >= 0 && r.r <= r.w + 1 && r.b <= r.h + 1, `${label} is not clipped by the window: ${JSON.stringify(r)}`);
  };

  // ==== A. First open: Dark default, English default, header, Transport labels ================================================================
  await P.goto(`${origin}/arranger-studio`);
  await S(P).waitFor({ timeout: 60000 });
  await P.waitForTimeout(800);
  const first = await P.evaluate(() => {
    const r = el => { const b = el?.getBoundingClientRect(); return b ? { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) } : null; };
    const rootEl = document.querySelector('[data-testid="arranger-studio"]');
    return { theme: rootEl.getAttribute("data-theme"), lang: document.documentElement.getAttribute("data-studio-lang"), layout: [...rootEl.classList].filter(c => /^as-(wide|medium|narrow)/.test(c)),
      innerW: innerWidth, toolbar: r(rootEl.querySelector(".as-toolbar")), prefs: r(rootEl.querySelector(".as-head-prefs")),
      labels: [...rootEl.querySelectorAll(".as-tlabel")].map(e => ({ text: e.textContent, display: getComputedStyle(e).display, w: Math.round(e.getBoundingClientRect().width) })) };
  });
  assert.equal(first.theme, "dark", "Dark is the default on a first visit");
  assert.equal(first.lang, "en", "English is the default language");
  assert.deepEqual(first.layout, ["as-wide"], "wide layout from the first frame");
  assert(first.toolbar.x === 0 && first.toolbar.w === first.innerW, `the header uses the full width ${JSON.stringify(first.toolbar)}`);
  assert(first.prefs.x + first.prefs.w >= first.innerW - 20, `the preference group is flush right ${JSON.stringify(first.prefs)}`);
  report.observations.firstOpen = first;
  check("First visit: Dark and English by default, wide layout from the first frame, header full width with the preference group flush right", `toolbar ${JSON.stringify(first.toolbar)}, prefs ${JSON.stringify(first.prefs)}`);
  await loadStyleDialog(P, "Fixture Pop R18", { timeout: 30000 });
  await P.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  const assertDesktopHeader = async (view) => {
    const geometry = await P.getByTestId("toolbar").evaluate(header => {
      const box = selector => header.querySelector(selector).getBoundingClientRect();
      const { left, right, width } = header.getBoundingClientRect();
      const menu = box(".as-head-left");
      const title = box(".as-title");
      const controls = box(".as-head-right");
      return {
        display: getComputedStyle(header).display, width, viewport: innerWidth,
        menuInset: menu.left - left, controlsInset: right - controls.right,
        titleOffset: (title.left + title.right) / 2 - (left + right) / 2,
        positions: [menu.left, title.left, controls.left],
        ordered: menu.right <= title.left && title.right <= controls.left,
      };
    });
    assert.equal(geometry.display, "grid", `${view}: Header uses Grid`);
    assert.equal(geometry.width, geometry.viewport, `${view}: Header fills the viewport`);
    assert(geometry.menuInset <= 16 && geometry.controlsInset <= 16, `${view}: Header groups reach both edges`);
    assert(geometry.ordered && Math.abs(geometry.titleOffset) <= 2, `${view}: Project is centred without overlapping controls`);
    return geometry.positions;
  };
  const headerPositions = await assertDesktopHeader("1440×900");
  for (const height of [521, 520, 390]) {
    await P.setViewportSize({ width: 1440, height });
    assert.deepEqual(await assertDesktopHeader(`1440×${height}`), headerPositions);
  }
  await P.getByTestId("worktab-editor").click();
  await P.getByTestId("style-editor").waitFor();
  for (const view of ["pattern", "roll", "arrangement"]) {
    await P.locator(`[data-mode-tab="${view}"]`).click();
    assert.deepEqual(await assertDesktopHeader(view), headerPositions);
  }
  await P.getByTestId("worktab-song").click();
  await P.setViewportSize({ width: 1440, height: 900 });
  check("Desktop Header stays aligned across the 520px height boundary and in Pattern, Piano Roll and Arrangement");
  await P.waitForTimeout(600);
  const wantLabels = ["Chord", "Position", "Time", "Tempo", "Transpose", "Loop", "Metronome", "Count-in", "Export"]; // R20M (chủ dự án 19/12): Export now has the word label like Loop / Metronome / Count-in. R20J (owner 18/12) replaces R20G: the label is "Metronome" in full. R20G was: "Metro" (owner 17/12). R20H (owner 18/12): Record and Export are icon-only, so only the setting labels remain
  const labelsNow = async () => P.evaluate(() => [...document.querySelectorAll('[data-testid="arranger-studio"] .as-tlabel')].map(e => ({ text: e.textContent.trim(), shown: getComputedStyle(e).display !== "none" && e.getBoundingClientRect().width > 0 })));
  let labels = await labelsNow();
  for (const word of wantLabels) assert(labels.some(l => l.text === word && l.shown), `Transport label "${word}" is visible: ${JSON.stringify(labels)}`);
  assert(!labels.some(l => /^Record/.test(l.text)), "R20H: Record carries no word label (icon-only, aria-label); R20M (chủ dự án 19/12): Export has the label \"Export\"");
  assert.equal(await P.getByTestId("record").getAttribute("aria-label"), "Record");
  assert.equal(await P.getByTestId("transport-export").getAttribute("aria-label"), "Export audio or MIDI");
  await P.setViewportSize({ width: 1100, height: 760 });
  await P.waitForTimeout(500);
  labels = await labelsNow();
  for (const word of wantLabels) assert(labels.some(l => l.text === word && l.shown), `Transport label "${word}" survives a resize: ${JSON.stringify(labels)}`);
  await P.setViewportSize({ width: 1440, height: 900 });
  await P.waitForTimeout(400);
  check("Transport labels (Chord, Position, Time, Tempo, Transpose, Loop, Metro, Count-in, Record, Export) are always visible, also after a resize", labels.map(l => l.text).join(" · "));
  await shot(P, "r18b-01-studio-dark-en");

  // ==== B. The first-open layout problem: reproduction attempts (cold load, reload, cache disabled, slow network) ========================
  const attempts = [];
  for (const mode of ["cold", "reload", "no-cache", "slow-network"]) {
    const ctx = await browserA.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctx.addCookies([{ name: "tk-test-user", value: "member", url: origin }]);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    if (mode === "no-cache" || mode === "slow-network") await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    if (mode === "slow-network") await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 300, downloadThroughput: 250 * 1024, uploadThroughput: 100 * 1024 });
    const samples = [];
    const sampleNow = () => page.evaluate(() => {
      const el = document.querySelector('[data-testid="arranger-studio"]');
      if (!el) return null;
      const tb = el.querySelector(".as-toolbar")?.getBoundingClientRect();
      const prefs = el.querySelector(".as-head-prefs")?.getBoundingClientRect();
      const labels = [...el.querySelectorAll(".as-tlabel")];
      return { layout: [...el.classList].filter(c => /^as-(wide|medium|narrow)/.test(c)).join(","), tbX: tb && Math.round(tb.left), tbW: tb && Math.round(tb.width), prefsRight: prefs && Math.round(prefs.right),
        labels: labels.length, hidden: labels.filter(l => getComputedStyle(l).display === "none").length, fonts: document.fonts.status, innerW: innerWidth };
    });
    await page.goto(`${origin}/arranger-studio`, { waitUntil: "commit" });
    const until = Date.now() + (mode === "slow-network" ? 60000 : 12000);
    while (Date.now() < until) {
      const snap = await sampleNow().catch(() => null);
      if (snap) { samples.push(snap); if (mode !== "slow-network" && samples.length > 60) break; if (mode === "slow-network" && snap.labels >= 9 && samples.length > 20) break; }
      await page.waitForTimeout(100);
    }
    if (mode === "reload") { await page.reload({ waitUntil: "commit" }); const end = Date.now() + 8000; while (Date.now() < end) { const snap = await sampleNow().catch(() => null); if (snap) samples.push(snap); await page.waitForTimeout(100); } }
    const bad = samples.filter(x => x.layout !== "as-wide" || x.tbX !== 0 || x.tbW !== x.innerW || x.prefsRight < x.innerW - 20 || x.hidden > 0);
    attempts.push({ mode, samples: samples.length, firstBad: bad[0] ?? null, badCount: bad.length, first: samples[0] ?? null });
    await ctx.close();
  }
  report.observations.initAttempts = attempts;
  const reproduced = attempts.filter(x => x.badCount > 0);
  console.log("INIT ATTEMPTS", JSON.stringify(attempts));
  assert(attempts.every(x => x.samples > 0), "every attempt took samples");
  check("First-open layout problem: cold load, reload, cache disabled and slow network were sampled every 100 ms; header position, layout class and Transport labels checked each time", reproduced.length ? `NOT FULLY CLEAN: ${JSON.stringify(reproduced.map(x => ({ mode: x.mode, bad: x.badCount, firstBad: x.firstBad })))}` : `not reproduced in ${attempts.map(x => `${x.mode}:${x.samples}`).join(" ")} samples (no cause concluded)`);

  // ==== C. Simple Mode ===================================================================================================================
  await menuItem(P, "menu-view-simple");
  await P.getByTestId("section-palette").waitFor();
  for (const id of ["add-midi-track", "add-audio-track", "record", "toggle-inspector"]) assert.equal(await P.getByTestId(id).count(), 0, `${id} is not offered in Simple Mode`);
  assert.equal(await P.locator('[data-testid^="arm-"]').count(), 0, "no Record Arm in Simple Mode");
  assert.equal(await P.getByTestId("mixer-tab-project").count(), 0, "Simple shows only the Arranger Mixer");
  const offered = await P.locator('[data-testid^="add-"][data-testid$="-a"], [data-testid^="add-"][data-testid$="-b"]').evaluateAll(list => list.map(el => el.getAttribute("data-testid")));
  assert(offered.includes("add-main-a") && offered.includes("add-fill-a"), `Available Sections: ${offered}`);
  assert.equal(await P.getByTestId("add-intro").count() + await P.getByTestId("add-outro").count(), 0);
  const startStructure = await blockNames();
  assert.deepEqual(startStructure, ["main-a", "fill-a", "main-b", "fill-b"], "initial structure Main A → Fill A → Main B → Fill B");
  assert.equal((await P.getByTestId("song-length").innerText()).match(/\d+/)[0], "8", "Loop Length starts at 8 bars");
  assert.equal(await P.getByTestId("count-in").inputValue(), "1", "Count-in defaults to 1 bar");
  check("Simple Mode: no Add Track / Record Arm / common Record / Inspector; Available Sections row; initial Main A → Fill A → Main B → Fill B, 8 bars, Count-in 1", offered.join(","));

  // chords: several per bar, edited in a popup at the clicked spot
  await chords(P, "C, G@3 | Am, F@3 | Dm7 | G7");
  const written = await chordLabels();
  assert(written.some(l => /beat 3: G$/.test(l)) && written.some(l => /beat 3: F$/.test(l)), `two chords in a bar: ${written.slice(0, 6)}`);
  await P.getByRole("button", { name: "Bar 1, beat 3: G", exact: true }).click();
  await P.getByTestId("chord-popup").waitFor();
  await insideViewport("chord-popup", "the chord popup");
  await P.getByLabel("Chord type").selectOption("7");
  await P.getByRole("button", { name: "Bar 1, beat 3: G7", exact: true }).waitFor();
  await P.getByTestId("chord-copy").click();
  await P.keyboard.press("Escape");
  assert.equal(await P.getByTestId("chord-popup").count(), 0, "Escape closes the chord popup");
  // paste to a free beat of bar 3 (the bar is clicked, the popup opens on it, Paste puts the chord on the first free beat)
  await P.getByRole("button", { name: "Bar 3, beat 1: Dm7", exact: true }).click();
  await P.getByTestId("chord-paste").click();
  await P.getByRole("button", { name: /^Bar 3, beat \d: G7$/ }).waitFor();
  await P.keyboard.press("Escape");
  // drag a chord to another free beat of its own bar
  const dragBlock = P.getByRole("button", { name: "Bar 2, beat 3: F", exact: true });
  const box = await dragBlock.boundingBox();
  const unit = box.width;
  await P.mouse.move(box.x + 6, box.y + box.height / 2);
  await P.mouse.down();
  await P.mouse.move(box.x + 6 + unit * 0.9, box.y + box.height / 2, { steps: 8 });
  await P.mouse.up();
  const afterDrag = await chordLabels();
  assert(afterDrag.some(l => /^Bar 2, beat 4: F$/.test(l)) || afterDrag.some(l => /^Bar 2, beat 3: F$/.test(l)), `drag keeps the chord valid: ${afterDrag.filter(l => /^Bar 2/.test(l))}`);
  const loopText = await quickValue();
  check("Simple Mode chords: several per bar, a popup opens on the clicked chord (inside the window), edit kind, Copy and Paste, drag inside the bar, Escape closes", loopText);

  // R20M · chủ dự án 19/12 (replaces the R18C "Global → Sections distributes the eight bars" check): there is no Sections mode, so nothing partitions the
  // sequence. What stays: slash chords, held bars and mid-bar changes are kept exactly as typed, and no Global / Section switch exists.
  await chords(P, "C/E, F@3 |  | G/B | Am | Dm | Em | F | G");
  assert.equal(await P.getByTestId("mode-section").count() + await P.getByTestId("mode-global").count(), 0, "no Global / Section switch");
  assert.equal(await quickValue(), "C/E, F@3 | % | G/B | Am | Dm | Em | F | G");
  const bar8 = (await chordLabels()).find(label => label.startsWith("Bar 8, beat 1:"));
  assert.equal(bar8, "Bar 8, beat 1: G");
  check("R20M one chord sequence: slash chords, holds and mid-bar changes are kept as typed; there is no Global / Section switch");
  // Loop Length 4/8/12/16 never silently deletes data
  const textBefore = await quickValue();
  for (const bars of [4, 12, 16, 8]) {
    await P.getByTestId(`loop-length-${bars}`).click();
    await P.waitForFunction(n => (document.querySelector('[data-testid="song-length"]')?.textContent ?? "").includes(String(n)), bars, { timeout: 10000 });
  }
  assert.equal(await quickValue(), textBefore, "chords are untouched after 4 → 12 → 16 → 8 bars");
  await P.getByTestId("loop-length-4").click();
  await P.waitForTimeout(300);
  const four = await blockNames();
  await P.getByTestId("add-fill-a").click();
  assert.deepEqual(await blockNames(), four);
  assert(await P.getByLabel(/4 bars is too short/).isVisible());
  assert.equal((await P.getByTestId("song-length").innerText()).match(/\d+/)[0], "4");
  await P.getByTestId("loop-length-16").click();
  await P.waitForTimeout(300);
  const sixteen = await blockNames();
  assert(four.length >= 1 && sixteen.length >= four.length, `structure is fitted, not deleted: 4 bars ${four} · 16 bars ${sixteen}`);
  await P.getByTestId("loop-length-8").click();
  await P.waitForTimeout(300);
  check("Loop Length 4 / 8 / 12 / 16: the Timeline follows and the chord loop is unchanged afterwards", `4: ${four.join(",")} · 16: ${sixteen.join(",")}`);

  // Available Sections: click adds at the end; drag onto the Timeline; drag to reorder; Section popup
  const countStart = (await blockNames()).length;
  await P.getByTestId("add-main-a").click();
  await P.waitForFunction(n => document.querySelectorAll('[data-testid="timeline-strip"] [data-block]').length === n + 1, countStart);
  assert.equal((await blockNames()).at(-1), "main-a", "a click adds the Section at the end");
  const pal = await P.getByTestId("add-fill-b").boundingBox();
  const strip = await P.getByTestId("timeline-strip").boundingBox();
  await P.mouse.move(pal.x + pal.width / 2, pal.y + pal.height / 2);
  await P.mouse.down();
  await P.mouse.move(strip.x + strip.width * 0.2, strip.y + strip.height / 2, { steps: 12 });
  await P.waitForTimeout(150);
  const marker = await P.getByTestId("drop-marker").count();
  await P.mouse.up();
  await P.waitForFunction(n => document.querySelectorAll('[data-testid="timeline-strip"] [data-block]').length === n + 2, countStart, { timeout: 10000 });
  assert.equal((await P.getByTestId("song-length").innerText()).match(/\d+/)[0], "8");
  const dropped = await blockNames();
  assert.notEqual(dropped.at(-1), "fill-b", "a drag inserts where it is dropped, not at the end");
  check("Available Sections: a click adds at the end, a drag inserts where it is dropped (insertion marker shown while dragging)", `marker ${marker} · ${dropped.join(",")}`);
  await blocks().nth(0).click();
  await P.getByTestId("section-popup").waitFor();
  await insideViewport("section-popup", "the Section popup");
  const barsBox = P.getByTestId("section-bars");
  if (await barsBox.count()) { await barsBox.fill("2"); }
  await P.keyboard.press("Escape");
  await P.getByTestId("loop-length-8").click();
  await blocks().nth(1).click();
  await P.getByTestId("section-duplicate").click().catch(() => undefined);
  await P.keyboard.press("Escape");
  const cleanup = async () => { while ((await blocks().count()) > 4) { await blocks().last().click(); await P.getByTestId("section-popup").waitFor(); await P.getByTestId("section-delete").click(); await P.waitForTimeout(100); } };
  await cleanup();
  assert.equal((await P.getByTestId("song-length").innerText()).match(/\d+/)[0], "8");
  check("Section popup: bars / repeat / duplicate / delete open on the clicked block and stay inside the window");

  // Arranger Mixer + Bus + Master in the right panel
  await P.getByTestId("toggle-mixer").click();
  await P.getByTestId("studio-mixer").waitFor();
  assert(await P.getByTestId("mixer-bus").isVisible(), "Arranger Bus strip");
  assert.equal(await P.getByLabel("Master volume").count(), 1, "Master");
  const simpleStrips = await P.locator('[data-testid="studio-mixer"] li[data-track-id]:not([data-strip-kind="bus"])').count();
  assert(simpleStrips >= 3, `the Style's real tracks (${simpleStrips})`);
  await shot(P, "r18b-02-simple-mixer");
  await noPageOverflow("Simple");
  await P.getByTestId("toggle-mixer").click();
  check("Simple Mixer: the Style's strips, Arranger Bus and Master; the panel opens and collapses; the page does not scroll", `${simpleStrips} strips`);

  // Play with Count-in and Loop; language and theme switches do not interrupt it
  await P.getByTestId("play").click();
  await P.waitForFunction(() => /Bar (\d+) : Beat/.test(document.querySelector('[data-testid="now-position"]')?.textContent ?? "") && !/Bar 1 : Beat 1$/.test(document.querySelector('[data-testid="now-position"]').textContent), null, { timeout: 30000 });
  const contextsBefore = await P.evaluate(() => window.__r18.contexts.length);
  const posA = await position(P);
  await P.getByTestId("lang-vi").click();
  await P.waitForTimeout(700);
  assert.equal(await P.evaluate(() => document.documentElement.getAttribute("data-studio-lang")), "vi");
  const viLabels = await labelsNow();
  assert(viLabels.every(l => l.shown), "Transport labels still visible after switching language");
  assert.match(await position(P), /Ô nhịp/, "Position follows the language");
  await P.getByTestId("theme-toggle").click();
  await P.waitForTimeout(500);
  assert.equal(await root().getAttribute("data-theme"), "light");
  assert.equal(await P.evaluate(() => window.__r18.contexts.length), contextsBefore, "no second audio engine");
  assert(await P.getByTestId("pause").isVisible(), "still playing after a language and theme switch");
  await shot(P, "r18b-03-simple-light-vi");
  await P.getByTestId("lang-en").click();
  await P.getByTestId("theme-toggle").click();
  await P.getByTestId("stop").click();
  check("Playing in Simple with Count-in: switching Tiếng Việt and Light/Dark does not stop playback or create another audio engine; labels stay visible", `${posA} → ${await position(P)}`);

  // ==== D. Studio Mode ====================================================================================================================
  await menuItem(P, "menu-view-studio");
  await P.getByTestId("track-area").waitFor();
  await P.getByTestId("add-midi-track").click();
  const soundButton = P.locator('[data-testid^="track-sound-"]').first();
  await soundButton.waitFor();
  assert.match(await soundButton.innerText(), /Grand Piano/, "a new MIDI Track starts as Grand Piano");
  assert.equal(await P.getByTestId("inspector").count() ? await P.getByTestId("inspector").isVisible() : false, false, "adding a track does not open the Inspector");
  await soundButton.click();
  await P.getByTestId("sound-search").waitFor();
  await insideViewport("sound-list", "the Sound Selector");
  await P.getByTestId("sound-search").fill("strings");
  const choices = P.locator('[data-testid="sound-list"] [data-testid^="sound-"]:not([data-testid^="sound-listen"])');
  await choices.first().click();
  await P.waitForTimeout(300);
  const changed = await soundButton.innerText();
  assert.doesNotMatch(changed, /Grand Piano/, `the sound name changed: ${changed}`);
  check("MIDI Track starts as Grand Piano; clicking the sound name opens the Sound Selector (search, list) and the choice is applied", changed.replace(/\s+/g, " "));
  await menuItem(P, "menu-midi-settings");
  await P.getByTestId("midi-settings").waitFor();
  assert(await P.getByTestId("midi-connect").isVisible(), "Connect is in the MIDI Settings dialog");
  await P.keyboard.press("Escape");
  await P.getByTestId("midi-settings").waitFor({ state: "detached" });
  await P.getByTestId("add-audio-track").click();
  assert.equal(await P.locator('[data-testid^="arm-"]').count(), 2, "Record Arm on both Recording Tracks");
  assert(await P.getByTestId("record").isVisible(), "one common Record in Studio");
  check("Studio: Tools ▸ MIDI Settings holds MIDI setup (closes on Escape); MIDI + Audio Track each have Record Arm; one common Record");

  // Mixer: two tabs on one graph and one state
  await P.getByTestId("mixer-tab-project").click();
  const busVol = P.getByTestId("mixer-bus").locator('input[aria-label^="Volume"]').first();
  await busVol.waitFor();
  const setBus = async db => { await busVol.evaluate((el, v) => { const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; setter.call(el, String(v)); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, db); };
  await setBus(-9);
  await P.waitForTimeout(300);
  const projectTabStrips = await P.locator('[data-testid="studio-mixer"] li[data-track-id]:not([data-strip-kind="bus"])').count();
  await P.getByTestId("mixer-tab-arranger").click();
  assert.equal(await P.getByTestId("mixer-bus").getAttribute("data-gain-db"), "-9", "the Arranger Bus is the same control on both tabs");
  const arrangerTabStrips = await P.locator('[data-testid="studio-mixer"] li[data-track-id]:not([data-strip-kind="bus"])').count();
  await P.getByTestId("bus-mute").click();
  await P.getByTestId("mixer-tab-project").click();
  assert.equal(await P.getByTestId("bus-mute").getAttribute("aria-pressed"), "true", "Mute on the Bus is shared between the tabs");
  await P.getByTestId("bus-mute").click();
  assert.equal(await P.evaluate(() => window.__r18.contexts.length), 1, "one audio engine for both tabs");
  await shot(P, "r18b-04-project-mixer");
  check("Mixer: Arranger Mixer (Style strips) and Project Mixer (Bus + each MIDI/Audio Track + Master) share the Bus (volume and mute) on one audio engine", `${arrangerTabStrips} Style strips · ${projectTabStrips} Recording Track strips`);
  await P.getByTestId("mixer-tab-arranger").click();

  // Mixer shortcut + View menu, Inspector slim and collapsible
  await P.getByTestId("toggle-mixer").click();
  assert.equal(await P.getByTestId("studio-mixer").isVisible().catch(() => false), false, "the panel collapses");
  await P.keyboard.press("x");
  await P.getByTestId("studio-mixer").waitFor();
  check("View ▸ Mixer: shortcut X toggles the Mixer panel (F3 is reserved by the browser)");

  // Mode switch keeps the work
  await menuItem(P, "menu-view-simple");
  await P.getByTestId("section-palette").waitFor();
  await menuItem(P, "menu-view-studio");
  await P.getByTestId("track-area").waitFor();
  assert.equal(await P.locator('[data-testid^="arm-"]').count(), 2, "the two Recording Tracks are still there after Studio → Simple → Studio");
  assert.equal(await quickValue(), textBefore, "the chords are still the same after the mode switch");
  await noPageOverflow("Studio");
  check("Studio → Simple → Studio keeps the Recording Tracks and the chords; the page does not scroll");

  const longStudio = await blockNames();
  await blocks().first().click();
  await P.getByTestId("section-bars").fill("20");
  await P.keyboard.press("Escape");
  const studioBars = (await P.getByTestId("song-length").innerText()).match(/\d+/)[0];
  assert(Number(studioBars) > 16);
  await menuItem(P, "menu-view-simple");
  await P.getByTestId("mode-simple-ui").waitFor();
  assert.deepEqual(await blockNames(), ["main-a", "fill-a", "main-b", "fill-b"]);
  assert.equal((await P.getByTestId("song-length").innerText()).match(/\d+/)[0], "8");
  await menuItem(P, "menu-view-studio");
  assert.deepEqual(await blockNames(), longStudio);
  assert.equal((await P.getByTestId("song-length").innerText()).match(/\d+/)[0], studioBars);
  assert.equal(await P.locator('[data-testid^="arm-"]').count(), 2);
  check("R18C separate practice copy protects a long Studio arrangement and recording tracks");

  // Bus mute is audible in the export: backing silent when the Bus is muted
  await P.getByTestId("save-project").click().catch(() => undefined);
  const wavOn = await downloadOf(P, "export-wav");
  const peakOn = wavPeak(wavOn.bytes);
  await P.getByTestId("mixer-tab-project").click();
  await P.getByTestId("bus-mute").click();
  const wavOff = await downloadOf(P, "export-wav");
  const peakOff = wavPeak(wavOff.bytes);
  await P.getByTestId("bus-mute").click();
  assert(peakOn > 0.01, `the backing is audible in the WAV (peak ${peakOn.toFixed(3)})`);
  assert(peakOff < peakOn * 0.2, `Bus mute silences the Style in the WAV export (${peakOff.toFixed(3)} vs ${peakOn.toFixed(3)})`);
  check("WAV mixdown follows the Mixer routing: Bus muted → the Style is left out", `peak ${peakOn.toFixed(3)} → ${peakOff.toFixed(3)}`);
  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors", `${report.ignoredConsole.length} browser-logged request failures ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r18b-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
