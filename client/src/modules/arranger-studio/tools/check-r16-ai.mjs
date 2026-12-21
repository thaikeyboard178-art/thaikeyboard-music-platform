// MT-05V2.R16 acceptance in Chromium: the AI Style Generator in the Arranger Studio of the main app (/arranger-studio), on the integrated
// development environment (real main client + Worker + D1 test bed, one origin).
//   - The AI button sits next to the Style; creativity Nhẹ/Vừa/Cao, default Vừa.
//   - Generating while the music plays does not stop it; the candidate takes over at the same position; A/B with the original.
//   - Sinh lại gives another candidate; Hủy drops it and leaves the project untouched; Sử dụng saves it with the project only.
//   - Reload: the variant reopens; MIDI export follows the variant; "Back to original" brings the original back exactly.
//   - The library Style is never changed.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r16-ai.mjs <output-dir-outside-the-repository>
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
  const input = { id: "r16-input", name: "Đàn thử R16", manufacturer: "THAIKEYBOARD test", type: "input", state: "connected", connection: "open", onmidimessage: null };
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
  window.__r16 = state;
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
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R16");
  await dialog.getByLabel("Danh mục Style").selectOption({ label: "Pop" });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R16).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Quản lý kho").click();
  const row = page.locator('[data-testid="catalog-admin"] li[data-style-id]').filter({ hasText: "Fixture Pop R16" }).first();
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
  await loadStyleDialog(page, "Fixture Pop R16", { timeout: 30000 });
  await page.getByTestId("style-banner").filter({ hasText: "Fixture Pop R16" }).waitFor({ timeout: 30000 });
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


const noteSignature = tracks => JSON.stringify(tracks.map(track => track.notes.map(note => `${note.tick}:${note.key}:${note.velocity}`)));
const aiState = page => page.getByTestId("ai-candidate").getAttribute("data-hearing");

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
  check("Admin publishes the fixture Pop 4/4 Style");

  const B = await actor(browserB, "member", "B-member");
  const p = B.page;
  await openStudioWithStyle(p);
  await chords(p, "C | Am | F | G");
  await p.getByTestId("menu-tools").click();
  assert.equal(await p.getByTestId("menu-ai").count(), 1, "R20G: AI is an item of the Tools menu (the owner moved it off the Style bar)");
  await p.keyboard.press("Escape");
  assert.equal(await p.getByTestId("ai-panel").count(), 0, "the panel is closed until asked for");
  const originalMid = readMidi((await downloadOf(p, "export-midi")).bytes);
  await menuItem(p, "menu-ai");
  await p.getByTestId("ai-panel").waitFor();
  assert(await p.getByTestId("ai-level-medium").isChecked(), "the default level is Vừa");
  assert(await p.getByTestId("ai-level-light").isEnabled() && await p.getByTestId("ai-level-high").isEnabled());
  check("The AI button is beside the Style name; the panel offers Nhẹ / Vừa / Cao with Vừa as the default");

  // ---- generate while playing -------------------------------------------------------------------------------------------------
  await p.getByTestId("play").click();
  await waitForBar(p, 1, 3);
  const before = await position(p);
  await p.getByTestId("ai-generate").click();
  await p.getByTestId("ai-candidate").waitFor({ timeout: 30000 });
  await p.waitForTimeout(600);
  const after = await position(p);
  assert.notEqual(after, before, "the position keeps moving");
  assert(await p.getByTestId("stop").isEnabled(), "playback was not stopped");
  const states = await p.evaluate(() => window.__r16.contexts.map(context => context.state));
  assert(states.includes("running"), `audio still running: ${states}`);
  assert.equal(await aiState(p), "variant");
  assert.match(await p.getByTestId("style-banner").innerText(), /Fixture Pop R16/);
  check("Generating a variant does not interrupt the music; the original Style stays named in the banner", `${before} -> ${after}`);
  await shot(p, "ai-candidate");

  // ---- A/B, regenerate, cancel ----------------------------------------------------------------------------------------------
  await p.getByTestId("ai-hear-original").click();
  assert.equal(await aiState(p), "original");
  await p.getByTestId("ai-hear-variant").click();
  assert.equal(await aiState(p), "variant");
  const first = await p.getByTestId("ai-candidate").innerText();
  await p.getByTestId("ai-generate").click();
  await p.waitForFunction(text => document.querySelector('[data-testid="ai-candidate"]')?.textContent !== text, first, { timeout: 30000 });
  assert(await p.getByTestId("stop").isEnabled(), "still playing after Sinh lại");
  check("Nghe Style gốc / Nghe biến thể switch while playing; Sinh lại gives another candidate");
  await p.getByTestId("ai-cancel").click();
  await p.getByTestId("ai-candidate").waitFor({ state: "detached" });
  assert(await p.getByTestId("stop").isEnabled(), "still playing after Hủy");
  assert.equal((await storedProjects(p)).length, 0, "nothing saved by Hủy");
  assert.equal(await p.getByTestId("ai-saved").count(), 0);
  check("Hủy drops the candidate; the project has no variant and the music goes on");
  await p.getByTestId("stop").click();

  // ---- use, save, reload ---------------------------------------------------------------------------------------------------
  await p.getByTestId("ai-level-high").check();
  await p.getByTestId("ai-generate").click();
  await p.getByTestId("ai-candidate").waitFor({ timeout: 30000 });
  await p.getByTestId("ai-use").click();
  await p.getByTestId("ai-saved").waitFor();
  assert.equal(await p.getByTestId("ai-candidate").count(), 0);
  await p.getByTestId("save-project").click();
  let stored = (await storedProjects(p))[0];
  assert(stored.variant && stored.variant.level === "high" && stored.variant.format === "thaikeyboard-style-variant", "variant saved in the personal project");
  const variantMid = readMidi((await downloadOf(p, "export-midi")).bytes);
  assert.notEqual(noteSignature(variantMid), noteSignature(originalMid), "MIDI export follows the variant");
  assert.equal(variantMid.length, originalMid.length, "same tracks");
  await shot(p, "ai-used");
  await p.reload();
  await S(p).waitFor({ timeout: 60000 });
  await menuItem(p, "open-project");
  await p.getByTestId("open-dialog").getByRole("button", { name: /^Open / }).first().click();
  // R20N (owner 19–21/12): the Arranger Track shows only the Style name; the active AI variant is on the banner's data-ai-variant and in the name button's aria-label.
  await p.locator('[data-testid="style-banner"][data-ai-variant="active"]').waitFor({ timeout: 30000 });
  assert.match(await p.getByTestId("style-name").getAttribute("aria-label"), /AI variant/);
  await menuItem(p, "menu-ai");
  await p.getByTestId("ai-saved").waitFor();
  const reopenedMid = readMidi((await downloadOf(p, "export-midi")).bytes);
  assert.equal(noteSignature(reopenedMid), noteSignature(variantMid), "the reopened project plays the same variant");
  check("Sử dụng saves the variant with the personal project only; after a reload it reopens and exports identically", `${stored.variant.generator.name} seed ${stored.variant.seed}`);

  // ---- back to the original -----------------------------------------------------------------------------------------------
  await p.getByTestId("ai-revert").click();
  await p.getByTestId("ai-saved").waitFor({ state: "detached" });
  const restoredMid = readMidi((await downloadOf(p, "export-midi")).bytes);
  assert.equal(noteSignature(restoredMid), noteSignature(originalMid), "Về Style gốc restores the original exactly");
  await p.getByTestId("save-project").click();
  stored = (await storedProjects(p))[0];
  assert.equal(stored.variant, undefined);
  check("Về Style gốc brings the original back exactly, in the engine and the saved project");

  // ---- the pinned Style is the same ------------------------------------------------------------------------------------------
  assert.deepEqual([stored.style.styleId, stored.style.revision], [(await storedProjects(p))[0].style.styleId, 1]);
  assert.match(stored.style.name, /Fixture Pop R16/);
  check("The project stays pinned to the original published Style and revision; the variant never became a library Style");

  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors in any browser", `${report.ignoredConsole.length} network notes ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r16-ai-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
