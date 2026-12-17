// MT-05V2-R20B acceptance in Chromium: ONE shared classroom computer (one browser profile, one localStorage) used by two accounts in
// the real Arranger Studio of the main app, on the integrated development environment (main client + Worker + D1 test bed).
// No playback is needed: it checks Save / Open per account, the "Older projects on this device" section and its copy.
//
//   ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=… ARRANGER_MINIFLARE_DIR=… ARRANGER_CORE_SOUND_ASSETS=… \
//     node check-r20b-studio.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { menuItem } from "./studio-menu.mjs";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const devPort = Number(process.env.ARRANGER_INTEGRATED_PORT ?? 4188);
const port = Number(process.env.ARRANGER_TESTBED_PORT ?? 4198);
const origin = `http://127.0.0.1:${port}`;
const output = process.argv[2];
assert(output, "Pass an output directory (outside the repository).");
mkdirSync(output, { recursive: true });
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const fixture = name => fileURLToPath(new URL(`../style-lab/fixtures/${name}`, import.meta.url));
const sleep = ms => new Promise(done => setTimeout(done, ms));
const report = { origin, checks: [], consoleErrors: [], ignoredConsole: [], screenshots: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

const children = [];
function start(label, command, args, env = {}) {
  const log = openSync(resolve(output, `${label}.log`), "w");
  children.push(spawn(command, args, { stdio: ["ignore", log, log], env: { ...process.env, ...env }, detached: true }));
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
    try { last = (await fetch(url, { headers })).status; if (last === 200) return; } catch (error) { last = error.message; }
    await sleep(250);
  }
  throw new Error(`${url} did not come up (last: ${last})`);
}
function watch(page, label) {
  page.on("console", message => {
    if (message.type() !== "error") return;
    const line = `${label}: ${message.text()} ${message.location()?.url ?? ""}`;
    (/Failed to load resource|favicon|net::|@vite\/client|WebSocket/.test(line) ? report.ignoredConsole : report.consoleErrors).push(line);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
  page.on("dialog", dialog => void dialog.accept());
}
async function shot(page, name) { await page.screenshot({ path: resolve(output, `${name}.png`) }); report.screenshots.push(`${name}.png`); }
const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const toolbar = page => page.locator('[data-testid="editor-toolbar"]:visible');

/** Same steps as check-r18-multitrack.mjs: the Admin publishes the original SFF2 fixture as "Fixture Pop R18". */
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
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R18");
  await dialog.getByLabel("Danh mục Style").selectOption({ label: "Pop" });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R20B).");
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

const S = page => page.getByTestId("arranger-studio");
async function studioAs(page, context, who) {
  await context.clearCookies();
  await context.addCookies([{ name: "tk-test-user", value: who, url: origin }]);
  await page.goto(`${origin}/arranger-studio`);
  await S(page).waitFor({ timeout: 60000 });
}
async function newProjectWithStyle(page, title) {
  if (!(await page.getByTestId("styles-dialog").isVisible().catch(() => false))) await menuItem(page, "menu-load-style");
  await page.getByTestId("styles-dialog").waitFor();
  await page.getByRole("button", { name: "Load Style Fixture Pop R18", exact: true }).click({ timeout: 30000 });
  await page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await page.getByTestId("project-title").fill(title);
  await page.getByTestId("save-project").click();
  await page.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
}
const openTitles = async page => {
  await menuItem(page, "open-project");
  await page.getByTestId("open-dialog").waitFor();
  return page.locator('[data-testid="open-dialog"] li[data-project-id] b').allInnerTexts();
};
const legacyTitles = page => page.locator('[data-testid="legacy-projects"] li b').allInnerTexts();
const closeOpen = page => page.getByTestId("open-dialog").getByRole("button", { name: "Close" }).click();
const keysOf = page => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith("thaikeyboard.arranger-studio.")).sort());

let failure;
const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  start("integrated-dev", process.execPath, [resolve(repo, "node_modules/vite/bin/vite.js"), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), resolve(output, "persist"), String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  const adminContext = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
  await adminContext.addCookies([{ name: "tk-test-user", value: "admin", url: origin }]);
  const adminPage = await adminContext.newPage();
  watch(adminPage, "admin");
  await publishFixture(adminPage);
  check("Admin publishes the fixture Style (test bed, fresh D1)");

  // One classroom computer: ONE browser context = one localStorage and one IndexedDB for everybody.
  const shared = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const P = await shared.newPage();
  watch(P, "classroom");

  // A project from before R20B, in the old unowned keys, as an earlier version of the Studio left it.
  await studioAs(P, shared, "member");
  await newProjectWithStyle(P, "Bài của Thành viên B");
  const memberProject = await P.evaluate(() => {
    const key = Object.keys(localStorage).find(name => /^thaikeyboard\.arranger-studio\.a\.[0-9a-f]{16}\.project\.v1\./.test(name));
    return JSON.parse(localStorage.getItem(key));
  });
  assert.ok(memberProject, "the member's project is stored under the account's own prefix");
  check("Member saves: the project is stored under the account's namespace, not the shared pre-R20B keys", (await keysOf(P)).filter(key => key.includes(".a.")).join(", ").slice(0, 160));
  await P.evaluate(legacy => {
    localStorage.setItem("thaikeyboard.arranger-studio.project.v1.legacy-1", JSON.stringify(legacy));
    localStorage.setItem("thaikeyboard.arranger-studio.projects.v1", JSON.stringify([{ id: "legacy-1", title: legacy.title, styleName: legacy.style.name, styleRevision: legacy.style.revision, updatedAt: legacy.updatedAt }]));
  }, { ...memberProject, id: "legacy-1", title: "Bài cũ trên máy lớp" });

  await P.reload();
  await S(P).waitFor({ timeout: 60000 });
  assert.deepEqual(await openTitles(P), ["Bài của Thành viên B"]);
  assert.deepEqual(await legacyTitles(P), ["Bài cũ trên máy lớp"]);
  await shot(P, "r20b-open-dialog-member");
  check("Open Project lists the member's own project; the pre-R20B project is offered apart under 'Older projects on this device'");
  await P.getByTestId("legacy-projects").getByRole("button", { name: "Copy Bài cũ trên máy lớp" }).click();
  await P.locator('[data-testid="open-dialog"] li[data-project-id] b', { hasText: "Bài cũ trên máy lớp" }).waitFor({ timeout: 10000 });
  assert.equal(await P.evaluate(() => localStorage.getItem("thaikeyboard.arranger-studio.project.v1.legacy-1") !== null), true, "the original stays");
  await shot(P, "r20b-open-dialog-after-copy");
  check("'Copy to my projects' copies the older project into the member's account; the original stays in place");
  await closeOpen(P);

  // The next class: another account on the same computer.
  await studioAs(P, shared, "teacher");
  assert.deepEqual(await openTitles(P), [], "the teacher sees none of the member's projects");
  assert.deepEqual(await legacyTitles(P), ["Bài cũ trên máy lớp"], "the unowned older project is still offered to whoever signs in");
  await closeOpen(P);
  await newProjectWithStyle(P, "Bài của Giáo viên C");
  assert.deepEqual(await openTitles(P), ["Bài của Giáo viên C"]);
  await closeOpen(P);
  await shot(P, "r20b-teacher");
  check("A second account on the same browser sees only its own projects (the member's two are not listed)");

  await studioAs(P, shared, "member");
  assert.deepEqual((await openTitles(P)).sort(), ["Bài cũ trên máy lớp", "Bài của Thành viên B"]);
  await closeOpen(P);
  check("Back as the member: both of the member's projects, none of the teacher's");
  assert.deepEqual(report.consoleErrors, [], report.consoleErrors.join("\n"));
  check("no console errors (missing-sample 503s of the Admin preview are recorded separately as ignored)", `${report.ignoredConsole.length} ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, "r20b-studio-report.json"), JSON.stringify(report, null, 2));
  await browser.close();
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`R20B Studio: ${report.checks.length} checks passed`);
