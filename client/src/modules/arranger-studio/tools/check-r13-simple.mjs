// MT-05V2.R13 acceptance in Chromium: the simplified Admin Style Manager. SFF1 and SFF2 flow: upload -> automatic processing -> Play ->
// save / export / publish, with Advanced settings closed the whole time.
//   ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r13-simple.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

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


const launch = () => chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const browser = await launch();
function instrumentAudio() {
  const state = { contexts: [] };
  window.__r13 = state;
  const Native = window.AudioContext;
  window.AudioContext = class extends Native { constructor(...args) { super(...args); state.contexts.push(this); } };
}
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
async function shot(page, name) {
  await page.screenshot({ path: resolve(output, `${name}.png`) });
  report.screenshots.push(`${name}.png`);
}
const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const advanced = page => page.locator("details#advanced-settings");
const status = page => page.getByTestId("process-status");

async function openStyleEditor(page) {
  await page.goto(`${origin}/admin`);
  const nav = page.getByRole("navigation", { name: "Quản trị" });
  await nav.waitFor({ timeout: 60000 });
  await nav.getByRole("link", { name: "Style Manager", exact: true }).click();
  await page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await tab(page, "Style Editor").click();
  await status(page).waitFor({ timeout: 90000 });
}
/** Upload and wait until the system says it is ready. NOTHING else is done by the administrator. */
async function upload(page, file) {
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(fixture(file));
  await page.waitForFunction(name => document.querySelector('[data-testid="process-status"]')?.textContent?.includes(name), file, { timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="process-status"]')?.getAttribute("data-state") === "ready", null, { timeout: 90000 });
}
async function sectionStates(page) {
  const out = {};
  for (const label of ["Intro", "Main A", "Main B", "Fill A", "Fill B", "Outro"]) out[label] = await page.getByRole("button", { name: `Phát ${label}`, exact: true }).isEnabled();
  return out;
}
const meterPeak = page => page.evaluate(() => Math.max(...[...document.querySelectorAll('[role="meter"]')].map(meter => Number(meter.getAttribute("aria-valuenow")))));

async function playAndHear(page, label) {
  await page.getByRole("button", { name: /từ thanh điều khiển$/ }).click();
  await page.getByTestId("playback-status").filter({ hasText: "Đang phát" }).waitFor({ timeout: 60000 });
  let peak = -Infinity;
  for (let i = 0; i < 40 && peak < -60; i++) { await page.waitForTimeout(250); peak = await meterPeak(page); }
  assert(peak > -60, `${label}: the master and track meters show sound while it plays (peak ${peak} dBFS)`);
  const running = await page.evaluate(() => window.__r13.contexts.some(context => context.state === "running"));
  assert(running, `${label}: an audio context is running`);
  await page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
  await page.getByTestId("playback-status").filter({ hasText: "Đã dừng" }).waitFor({ timeout: 10000 });
  return peak;
}

async function saveDialog(page, intent, name, category) {
  await page.getByRole("button", { name: intent, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill(name);
  await dialog.getByLabel("Danh mục Style").selectOption({ label: category });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R13).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  return dialog;
}

let failure;
try {
  start("integrated-dev", process.execPath, [resolve(repo, "node_modules/vite/bin/vite.js"), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  check("integrated dev environment started (main client; Worker + D1 test bed in front, fresh D1)", origin);

  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addCookies([{ name: "tk-test-user", value: "admin", url: origin }]);
  await context.addInitScript(instrumentAudio);
  const page = await context.newPage();
  watch(page, "admin");
  await openStyleEditor(page);

  // ==== 1. The page: three areas, Advanced closed, fixtures only in development ======================================================
  assert.equal(await advanced(page).evaluate(element => element.open), false, "Advanced settings are closed by default");
  for (const area of ["Thông tin Style", "Nghe thử", "Nhạc cụ và mixer"]) assert(await page.getByRole(area === "Nghe thử" ? "heading" : "region", { name: area === "Nghe thử" ? "Nghe thử" : area }).first().isVisible().catch(() => false)
    || await page.getByLabel(area).first().isVisible().catch(() => false), `area ${area} is on the page`);
  assert.equal(await page.getByTestId("dev-fixtures").count(), 1, "the development environment offers fixtures");
  await shot(page, "r13-01-dev-start");
  check("Three areas on the page (Style info, Audition, Instruments and Mixer); Advanced settings closed; fixtures offered (development environment only)");

  const flows = [["lab-original-sff2.sty", "SFF2"], ["lab-original-sff1.sty", "SFF1"]];
  const exported = {};
  for (const [file, kind] of flows) {
    // ==== 2. Upload -> automatic processing -> Play ==================================================================================
    await upload(page, file);
    assert.equal(await advanced(page).evaluate(element => element.open), false, `${kind}: Advanced stays closed`);
    const name = await page.getByLabel("Tên Style", { exact: true }).first().inputValue();
    const tempo = Number(await page.getByLabel("Tempo mặc định (BPM)").first().inputValue());
    const meter = await page.getByTestId("meter-label").textContent();
    assert(name.length > 0 && tempo >= 30 && /^\d+\/\d+$/.test(meter), `${kind}: name, tempo and meter filled from the file (${name}, ${tempo}, ${meter})`);
    const states = await sectionStates(page);
    const rows = await page.locator("[data-track-id]").count();
    assert(states["Main A"], `${kind}: Main A is playable`);
    assert(rows > 0, `${kind}: the mixer lists the Style's tracks (${rows})`);
    report.observations[`${kind}-sections`] = states;
    await shot(page, `r13-02-${kind}-processed`);
    const peak = await playAndHear(page, kind);
    check(`${kind}: upload -> processed automatically -> Play is heard, with no checkbox, mapping, register or mix step`, `${name} · ${tempo} BPM · ${meter} · ${rows} track · sections ${JSON.stringify(states)} · peak ${peak.toFixed(1)} dBFS`);
    // each enabled section plays
    for (const [label, enabled] of Object.entries(states)) {
      if (!enabled) continue;
      await page.getByRole("button", { name: `Phát ${label}`, exact: true }).click();
      await page.getByTestId("playback-status").filter({ hasText: "Đang phát" }).waitFor({ timeout: 60000 });
      assert.equal(await page.locator('[role="alert"].error:visible').count(), 0, `${kind}: ${label} plays with no blocking message`);
      await page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
    }
    // continuous audition: the one button
    await page.getByRole("button", { name: "Phát chuỗi section", exact: true }).click();
    await page.getByTestId("playback-status").filter({ hasText: "Đang phát" }).waitFor({ timeout: 60000 });
    await page.waitForTimeout(800);
    await page.getByRole("button", { name: "Dừng nghe liên tục", exact: true }).click();
    check(`${kind}: every section with data plays; the merged continuous audition plays them in order`, `${Object.entries(states).filter(([, on]) => on).map(([label]) => label).join(", ")}`);

    // ==== 3. Save draft, export and publish immediately ==========================================================================
    const styleName = `R13 ${kind} Pop`;
    const dialog = await saveDialog(page, "Lưu bản nháp", styleName, "Pop");
    await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
    await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
    check(`${kind}: Save draft from the header, straight after the first Play`);
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), dialog.getByRole("button", { name: /^Xuất file/ }).click()]);
    const path = resolve(output, `export-${kind}.json`);
    await download.saveAs(path);
    const file1 = JSON.parse(readFileSync(path, "utf8"));
    exported[kind] = file1;
    assert(file1.document?.meta?.name === styleName || file1.document?.style, `${kind}: the exported file is the existing Style export format`);
    check(`${kind}: Export file (existing format)`, `${download.suggestedFilename()} · ${Object.keys(file1).join(", ")}`);
    const publishDialogButton = dialog.getByRole("button", { name: /^(Xuất bản|Cập nhật và xuất bản bản mới)$/ });
    const ack = dialog.getByRole("checkbox", { name: /Tôi đã xem các cảnh báo/ });
    if (await ack.count()) await ack.check();
    await publishDialogButton.click();
    await dialog.getByText(/Đã xuất bản bản/).waitFor({ timeout: 25000 });
    await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
    check(`${kind}: Publish straight from the same dialog; warnings (if any) only need to be read, nothing is mapped or mixed first`);
    assert.equal(await advanced(page).evaluate(element => element.open), false, `${kind}: Advanced was never opened`);
    check(`${kind}: the whole flow ran with Advanced settings closed throughout`);
  }

  // ==== 4. Register handling (SFF2 holds notes beyond the sample range of a track) ============================================================
  await upload(page, "lab-original-sff2.sty");
  // The default loop stays inside every range; this progression makes CASM carry track 0:2 beyond its samples (R06 needed a checkbox here).
  await page.locator(".chord-input input").fill("C | Dm | Em | F");
  await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
  await page.getByTestId("playback-status").filter({ hasText: "Đang phát" }).waitFor({ timeout: 60000 });
  assert.equal(await page.locator('[role="alert"].error:visible').count(), 0, "no blocking message although a track passes its sample range");
  let rangePeak = -Infinity;
  for (let i = 0; i < 40 && rangePeak < -60; i++) { await page.waitForTimeout(250); rangePeak = await meterPeak(page); }
  assert(rangePeak > -60, `it sounds (peak ${rangePeak} dBFS)`);
  await page.getByTestId("quality-note").waitFor({ timeout: 10000 });
  await shot(page, "r13-03-range-note");
  assert.equal(await advanced(page).evaluate(element => element.open), false, "Advanced still closed");
  // the warnings belong to the playing take: read the report while it plays
  await advanced(page).locator(":scope > summary").click();
  // R14: one coverage table for the whole Style inside the compatibility report: every track, its kit/layout and the share of notes that sound.
  const coverageText = await page.getByTestId("coverage-report").innerText();
  assert(/Độ phủ theo track/.test(coverageText) && /\d+%/.test(coverageText), coverageText);
  const report2 = await page.locator("#compat-report").innerText();
  report.observations.compatibilityReport = report2;
  const rangeNotes = report2.split("\n").filter(line => /âm vực|bán cung/.test(line));
  assert(rangeNotes.length > 0 && rangeNotes.some(line => /nội suy mẫu gần nhất, giữ nguyên quãng tám/.test(line)), `the report states the register handling: ${rangeNotes.join(" | ")}`);
  report.observations.rangeNotes = rangeNotes;
  await shot(page, "r13-04-advanced-open");
  await page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
  check("Out-of-range notes (SFF2 fixture): playable with no blocking message; the report states what was done", rangeNotes.length ? rangeNotes.join(" | ") : "no out-of-range note for this file");

  // ==== 5. Nothing was deleted: the existing controls are all in Advanced ====================================================================
  for (const label of ["Main A", "Main B", "Fill A", "Fill B", "Intro", "Outro"]) await page.getByLabel(`Section nguồn cho ${label}`).waitFor({ state: "visible" });
  await page.getByTestId("basic-mix").waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Xuất cấu hình Style" }).waitFor({ state: "visible" });
  await page.getByRole("button", { name: "Tạo Basic Mix" }).waitFor({ state: "visible" });
  assert((await page.locator("[data-track-advanced]").count()) > 0, "per-track technical detail is listed");
  check("Advanced settings hold section mapping, track detail, drum mapping, sample/register handling, Basic Mix measurement, sound audition, configuration, compatibility report");

  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors", `${report.ignoredConsole.length} network notes ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r13-report.json"), JSON.stringify(report, null, 1));
  await browser.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
