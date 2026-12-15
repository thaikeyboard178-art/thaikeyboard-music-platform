// MT-05V2.R08 acceptance in Chromium: the Arranger Studio inside the MAIN app (route /arranger-studio, Home banner), on the
// integrated development environment (R06B: real main client + Worker + D1 test bed on one origin), plus the built site.
//   Signed out:  Home -> banner -> /arranger-studio -> the page asks for the platform sign-in, which returns to the Studio.
//   Admin:       publishes one rights-clear fixture Style (Admin Dashboard -> Style Manager), as in R07.
//   Member:      Home -> banner -> Studio (in-app, lazy) -> choose the Style -> Play -> "← Trang chủ" stops all audio;
//                a direct visit and a reload of /arranger-studio open the Studio.
//   Teacher and Admin can open the Studio too; Home keeps its four training modules; no console errors.
//   Built site:  the Worker answers /arranger-studio with the app page; the Studio is a separate lazy chunk, not in the Home entry.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r08-integration.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { menuItem } from "./studio-menu.mjs";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

async function libraryShows(page) {
  await menuItem(page, "menu-load-style");
  await page.locator('[data-testid="studio-library"] li[data-style-id]').filter({ hasText: "Fixture Pop R08" }).waitFor({ timeout: 30000 });
  await page.getByTestId("styles-close").click();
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
const studioPath = "/arranger-studio";
const bannerName = "Arranger Studio — Đệm theo Style";

const report = { origin, checks: [], consoleErrors: [], ignoredConsole: [], screenshots: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

// ---- the built site (no browser): deep link and lazy chunk ---------------------------------------------------------------
{
  const { default: worker } = await import(pathToFileURL(resolve(repo, "dist/server/index.js")).href);
  const page = async path => worker.fetch(new Request(new URL(path, "https://training.example")), {});
  const home = await (await page("/")).text();
  for (const path of [studioPath, `${studioPath}/`]) {
    const response = await page(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html/, path);
    assert.equal(await response.text(), home, `${path} is the app page`);
  }
  // The client is bundled into the Worker (scripts/build-sites.mjs): ask the Worker for each chunk, as a browser would.
  const entry = /<script[^>]+src="(\/assets\/[^"]+\.js)"/.exec(home)?.[1];
  assert(entry, "entry chunk");
  const entryText = await (await page(entry)).text();
  assert(entryText.includes("arranger-entry-title"), "the Home banner is in the entry chunk");
  assert(!entryText.includes("as-toolbar") && !entryText.includes("studio-transport"), "the Studio itself is not in the entry chunk");
  const chunks = [...new Set([...entryText.matchAll(/assets\/[\w.-]+\.js/g)].map(match => `/${match[0]}`))].filter(path => path !== entry);
  let studioChunk;
  for (const path of chunks) if ((await (await page(path)).text()).includes("studio-transport")) { studioChunk = path; break; }
  assert(studioChunk, "the Studio is a chunk of its own, loaded on demand");
  check("Built site: the Worker answers /arranger-studio (and with a trailing slash) with the app page; the Studio is a lazy chunk, not in the Home entry",
    `entry ${entry} · studio ${studioChunk}`);
}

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
const launch = () => chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const browserA = await launch();
const browserB = await launch();

function watch(page, label) {
  page.on("console", message => {
    if (message.type() !== "error") return;
    const location = message.location()?.url ?? "";
    if (/favicon/.test(location) || /favicon/.test(message.text())) return;
    const line = `${label}: ${message.text()} ${location}`;
    // A 401 from the Style API while signed out is the expected answer, and so are dev-server socket notes.
    (/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_FAILED|net::|@vite\/client|WebSocket/.test(`${message.text()} ${location}`) ? report.ignoredConsole : report.consoleErrors).push(line);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
  page.on("dialog", dialog => void dialog.accept());
}
function instrumentAudio() {
  const state = { contexts: [], sources: 0 };
  window.__r08 = state;
  const Native = window.AudioContext;
  window.AudioContext = class extends Native { constructor(...args) { super(...args); state.contexts.push(this); } };
  const startBuffer = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function patched(...args) {
    if (this.context instanceof Native) state.sources += 1;
    return startBuffer.apply(this, args);
  };
}
async function actor(browser, kind, label, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  if (kind) await context.addCookies([{ name: "tk-test-user", value: kind, url: origin }]);
  await context.addInitScript(instrumentAudio);
  // R18: the Studio is English by default; this check reads the Vietnamese sign-in gate, so it selects Tiếng Việt first.
  await context.addInitScript(() => { try { localStorage.setItem("thaikeyboard.arranger-studio.lang.v1", "vi"); } catch { /* none */ } });
  const page = await context.newPage();
  watch(page, label);
  const requests = [];
  page.on("request", request => requests.push(request.url().replace(origin, "")));
  return { context, page, kind, label, requests };
}
async function shot(page, name, fullPage = false) {
  await page.screenshot({ path: resolve(output, `${name}.png`), fullPage });
  report.screenshots.push(`${name}.png`);
}
const banner = page => page.getByRole("region", { name: bannerName });
const S = page => page.getByTestId("arranger-studio");
const studioModules = requests => requests.filter(url => /\/modules\/arranger-studio\/studio\//.test(url));
async function homeIsIntact(page, label) {
  await page.getByRole("heading", { name: "Chọn một bài học" }).waitFor({ timeout: 60000 });
  assert.equal(await page.getByRole("article").count(), 4, `${label}: four training module cards`);
  assert.equal(await page.getByRole("article").filter({ hasText: "Arranger" }).count(), 0, `${label}: the Studio is not a module card`);
  await banner(page).waitFor();
  assert.equal(await banner(page).getByRole("link").getAttribute("href"), studioPath);
  if (page.viewportSize().width < 900) return; // on a phone the menu is folded away behind its button
  const navigation = await page.getByRole("navigation", { name: "Điều hướng" }).getByRole("link").allInnerTexts();
  assert.deepEqual(navigation.map(text => text.trim()), ["Trang chủ", "Khóa học", "Đọc nốt", "Tiết tấu", "Hợp âm", "Cao độ"], `${label}: navigation unchanged`);
}
async function chords(page, text) {
  await page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  if (!(await page.getByTestId("quick-text").isVisible().catch(() => false))) await page.getByTestId("quick-open").click();
  await page.getByTestId("quick-text").fill(text);
  await page.getByTestId("quick-apply").click();
  await page.getByTestId("quick-text").waitFor({ state: "detached" });
}
async function play(page) {
  if (await page.getByTestId("play").isDisabled()) throw new Error(`Play is disabled: ${await page.getByTestId("play-blocked").innerText().catch(() => "")}`);
  await page.getByTestId("play").click();
  await page.waitForFunction(() => (document.querySelector('[data-testid="studio-transport"]')?.getAttribute("data-phase") === "playing" && /(Bar|Ô nhịp) \d+/.test(document.querySelector('[data-testid="now-position"]')?.textContent ?? "")), null, { timeout: 60000 });
}

// ---- Admin side: publish one fixture Style (same steps as R07) ---------------------------------------------------------------
const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const toolbar = page => page.locator('[data-testid="editor-toolbar"]:visible');
const dialogOf = page => page.getByRole("dialog");
const sideNav = page => page.getByRole("navigation", { name: "Quản trị" });
async function publishFixture(page) {
  await page.goto(`${origin}/admin`);
  await sideNav(page).waitFor({ timeout: 60000 });
  await sideNav(page).getByRole("link", { name: "Style Manager", exact: true }).click();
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
  const dialog = dialogOf(page);
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R08");
  await dialog.getByLabel("Danh mục Style").selectOption({ label: "Pop" });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R08).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Quản lý kho").click();
  const row = page.locator('[data-testid="catalog-admin"] li[data-style-id]').filter({ hasText: "Fixture Pop R08" }).first();
  await row.waitFor();
  await row.getByRole("button", { name: /^Xuất bản / }).click();
  const review = page.getByTestId("publish-check");
  await review.waitFor();
  const box = review.getByRole("checkbox", { name: /Tôi đã xem/ });
  if (await box.count()) await box.check();
  await review.getByRole("button", { name: "Xác nhận xuất bản" }).click();
  await page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
}

let failure;
try {
  start("integrated-dev", process.execPath, [resolve(repo, "node_modules/vite/bin/vite.js"), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  check("integrated dev environment started (main client; Worker + D1 test bed in front, fresh D1)", origin);

  // ==== 1. Signed out: Home -> banner -> Studio page asks for the platform sign-in ===========================================
  const guest = await actor(browserB, null, "guest");
  await guest.page.goto(`${origin}/`);
  await homeIsIntact(guest.page, "guest");
  await guest.page.waitForLoadState("networkidle");
  assert.deepEqual(studioModules(guest.requests), [], "Home loads none of the Studio's code");
  await shot(guest.page, "r08-home-desktop", true);
  await banner(guest.page).getByRole("link").click();
  await guest.page.waitForURL(`${origin}${studioPath}`);
  const gate = guest.page.getByTestId("studio-gate");
  await gate.getByRole("alert").waitFor({ timeout: 60000 });
  assert.equal(await gate.getByRole("alert").innerText(), "Hãy đăng nhập để dùng Thư viện Style.");
  assert.equal(await gate.getByRole("link", { name: "Đăng nhập" }).getAttribute("href"), "/signin-with-chatgpt?return_to=%2Farranger-studio");
  assert.equal(await guest.page.title(), "Arranger Studio — THAIKEYBOARD");
  assert(studioModules(guest.requests).length > 0, "the Studio's code loads when its route opens");
  await shot(guest.page, "r08-signed-out");
  await gate.getByRole("link", { name: "Về trang chủ" }).click();
  await homeIsIntact(guest.page, "guest after leaving");
  check("Signed out: Home banner opens /arranger-studio in the app (Studio code loads only then); the page asks for the platform sign-in that returns to the Studio; 'Về trang chủ' returns");

  // ==== 2. Admin publishes one fixture Style ==================================================================================
  const admin = await actor(browserA, "admin", "A-admin", { width: 1600, height: 1000 });
  await publishFixture(admin.page);
  check("Admin (Dashboard -> Style Manager): fixture Pop 4/4 imported, mapped, saved and published");

  // ==== 3. Member: Home -> banner -> Studio -> Play -> "← Trang chủ" stops all audio =========================================
  const member = await actor(browserB, "member", "B-member");
  await member.page.goto(`${origin}/`);
  await homeIsIntact(member.page, "member");
  await banner(member.page).getByRole("link").click();
  await S(member.page).waitFor({ timeout: 60000 });
  assert.equal(new URL(member.page.url()).pathname, studioPath);
  await loadStyleDialog(member.page, "Fixture Pop R08");
  await member.page.getByTestId("style-banner").filter({ hasText: "Fixture Pop R08" }).waitFor({ timeout: 30000 });
  await chords(member.page, "C | Am | F | G");
  await play(member.page);
  await member.page.waitForFunction(() => (window.__r08?.sources ?? 0) > 0, null, { timeout: 30000 });
  await member.page.waitForTimeout(800);
  await shot(member.page, "r08-studio-playing");
  assert.match(await member.page.getByTestId("save-state").innerText(), /^● (Unsaved|Chưa lưu)$/); // R18B: the chip follows the language
  await member.page.getByTestId("studio-home").click(); // the unsaved-changes question is answered "yes"
  await homeIsIntact(member.page, "member after leaving");
  const afterLeave = await member.page.evaluate(() => ({ states: window.__r08.contexts.map(context => context.state), sources: window.__r08.sources }));
  await member.page.waitForTimeout(1200);
  const later = await member.page.evaluate(() => ({ states: window.__r08.contexts.map(context => context.state), sources: window.__r08.sources }));
  assert(afterLeave.states.length > 0 && later.states.every(state => state === "closed"), `audio contexts closed: ${later.states}`);
  assert.equal(later.sources, afterLeave.sources, "no voice starts after leaving");
  check("Member: Home banner -> Studio (in-app) -> published Style -> Play -> '← Trang chủ' (asks about unsaved changes) -> Home; every AudioContext closed, no voice afterwards",
    later.states.join(","));

  // Declining the question keeps the student in the Studio.
  await banner(member.page).getByRole("link").click();
  await S(member.page).waitFor();
  await loadStyleDialog(member.page, "Fixture Pop R08");
  await member.page.getByTestId("style-banner").filter({ hasText: "Fixture Pop R08" }).waitFor({ timeout: 30000 });
  member.page.removeAllListeners("dialog");
  member.page.once("dialog", dialog => void dialog.dismiss());
  await member.page.getByTestId("studio-home").click();
  await member.page.waitForTimeout(400);
  assert.equal(new URL(member.page.url()).pathname, studioPath, "declining stays in the Studio");
  assert.match(await member.page.getByTestId("save-state").innerText(), /^● (Unsaved|Chưa lưu)$/);
  member.page.on("dialog", dialog => void dialog.accept());
  check("Member: declining the unsaved-changes question keeps the project open in the Studio");

  // Direct visit and reload of the route.
  await member.page.goto(`${origin}${studioPath}`);
  await S(member.page).waitFor({ timeout: 60000 });
  await member.page.reload();
  await S(member.page).waitFor({ timeout: 60000 });
  await libraryShows(member.page);
  await shot(member.page, "r08-studio-direct");
  check("Member: a direct visit and a reload of /arranger-studio open the Studio with the server library");

  // ==== 4. Teacher and Admin can open the Studio as well ======================================================================
  for (const [kind, browser] of [["teacher", browserB], ["admin", browserA]]) {
    const who = await actor(browser, kind, `${kind}-studio`);
    await who.page.goto(`${origin}${studioPath}`);
    await S(who.page).waitFor({ timeout: 60000 });
    await libraryShows(who.page);
    await who.context.close();
  }
  check("Teacher and Admin accounts open the Studio with the same published library");

  // ==== 5. Home on a phone: the banner fits ==================================================================================
  const phone = await actor(browserB, null, "phone", { width: 390, height: 844 });
  await phone.page.goto(`${origin}/`);
  await homeIsIntact(phone.page, "phone");
  await banner(phone.page).scrollIntoViewIfNeeded();
  const overflow = await phone.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `phone Home horizontal overflow ${overflow}px`);
  await banner(phone.page).screenshot({ path: resolve(output, "r08-home-banner-phone.png") });
  report.screenshots.push("r08-home-banner-phone.png");
  check("Home on a phone (390 px): the banner fits, no horizontal overflow");

  assert.deepEqual(report.consoleErrors, [], "no console errors");
  check("No console errors in any browser", `${report.ignoredConsole.length} network notes ignored (401 while signed out, dev socket)`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r08-integration-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED`);
