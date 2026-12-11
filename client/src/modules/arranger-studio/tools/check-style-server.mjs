// MT-05V2.R04 acceptance in Chromium against the BUILT Worker on workerd with a persisted D1.
// Two independent browsers: A = Admin, B = Member. They share nothing but the server.
//
//   1. pnpm build:sites
//   2. ARRANGER_CORE_SOUND_ASSETS=/path/to/sound-assets pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   3. ARRANGER_MINIFLARE_DIR=<dir with node_modules/miniflare> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//        node client/src/modules/arranger-studio/tools/check-style-server.mjs <output-dir-outside-the-repo>
//
// The test bed (style-server-testbed.mjs) is started and stopped by this script, including a SIGTERM restart and a SIGKILL crash.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium, request: playwrightRequest } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const labOrigin = process.env.ARRANGER_LAB_ORIGIN ?? "http://127.0.0.1:4186";
const port = Number(process.env.ARRANGER_TESTBED_PORT ?? 4196);
const origin = `http://127.0.0.1:${port}`;
const output = process.argv[2];
assert(output, "Pass an output directory (outside the repository).");
mkdirSync(output, { recursive: true });
const persist = resolve(output, "persist");
const fixtures = new URL("../style-lab/fixtures/", import.meta.url);
const fixture = name => fileURLToPath(new URL(name, fixtures));
const waltz = fixture("lab-original-lantern-waltz.sty");
const harbor = fixture("lab-original-harbor-swing-6-8.sty");
const sff1 = fixture("lab-original-sff1.sty");
const sleep = ms => new Promise(done => setTimeout(done, ms));

const report = { origin, checks: [], consoleErrors: [], screenshots: [], ignoredConsole: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

// ---- the test bed: started and stopped here, so only processes this script owns are ever signalled --------------------
let bed;
let starts = 0;
let lastProbe;
async function startBed({ fresh = false } = {}) {
  const log = openSync(resolve(output, `testbed-${++starts}.log`), "w");
  bed = spawn(process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), labOrigin, ...(fresh ? ["--fresh"] : [])], { stdio: ["ignore", log, log], env: process.env, detached: true });
  for (let attempt = 0; attempt < 150; attempt += 1) {
    try { lastProbe = (await fetch(`${origin}/api/styles/session`, { headers: { cookie: "tk-test-user=member" } })).status; if (lastProbe === 200) return; } catch (error) { lastProbe = `${error.message} ${error.cause?.message ?? ""}`; }
    await sleep(200);
  }
  throw new Error(`the test bed did not start (last probe: ${lastProbe}); see testbed log`);
}
async function stopBed(signal) {
  const child = bed;
  bed = undefined;
  if (!child) return;
  const exited = new Promise(done => child.once("exit", done));
  // The test bed leads its own process group (detached), so a hard kill takes the workerd it started with it instead of orphaning it.
  try { process.kill(-child.pid, signal); } catch { child.kill(signal); }
  await exited;
  await sleep(300);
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
    // Two kinds of browser-logged noise are NOT application errors and are reported separately, never hidden:
    //  - a request Chromium itself logs as refused: the checks that send a forbidden request or stop the server on purpose;
    //  - the Lab dev server's hot-reload WebSocket (@vite/client), which this test bed does not proxy.
    (/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_EMPTY_RESPONSE|net::|@vite\/client/.test(`${message.text()} ${location}`) ? report.ignoredConsole : report.consoleErrors).push(line);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
}
const actors = [];
async function actor(browser, kind, label, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  await context.addCookies([{ name: "tk-test-user", value: kind, url: origin }]);
  const page = await context.newPage();
  watch(page, label);
  const who = { context, page, kind, label };
  actors.push(who);
  return who;
}
async function shot(page, name) {
  await page.screenshot({ path: resolve(output, `${name}.png`), fullPage: false });
  report.screenshots.push(`${name}.png`);
}

const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const toolbar = page => page.locator('[data-testid="editor-toolbar"]:visible');
const dialogOf = page => page.getByRole("dialog");
const adminRows = page => page.locator('[data-testid="catalog-admin"] li[data-style-id]');
const cards = page => page.locator('[data-testid="user-style-library"] li.style-card');

/** The history opens after an asynchronous read; wait for its rows before reading them. */
async function revisionRows(page) {
  const history = page.getByTestId("revision-history");
  await history.locator("tbody tr").first().waitFor();
  return history.locator("tbody tr").evaluateAll(list => list.map(row => [row.getAttribute("data-revision"), row.getAttribute("data-state")]));
}

async function waitReadyLab(page) {
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 90000 });
  await page.waitForTimeout(400);
}
async function openAdmin(who) {
  await who.page.goto(`${origin}/?library=server`);
  await who.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await who.page.waitForSelector("button.stop", { timeout: 90000 });
  await waitReadyLab(who.page);
}
async function openMember(who) {
  await who.page.goto(`${origin}/?library=server`);
  await who.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await who.page.getByTestId("user-style-library").waitFor({ timeout: 60000 });
}
/** The Lab asks for the right to build and play the file, then for the source section behind each of Main A/B and Fill A/B. */
async function importStyle(page, path, firstSection, mapping, chords, outOfRange = []) {
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(path);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  if ((await page.getByRole("button", { name: "Nâng cao", exact: true }).getAttribute("aria-pressed")) !== "true") await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.waitForFunction(text => document.body.innerText.includes(text), firstSection, { timeout: 90000 });
  await page.waitForTimeout(500);
  for (const [label, name] of Object.entries(mapping)) await page.getByLabel(`Section nguồn cho ${label}`).selectOption(name, { timeout: 60000 });
  // The publish gate checks the bass against the instrument's range for the chords the author set; the default progression is too high for it.
  await page.locator(".chord-input input").fill(chords);
  // A source bass wider than the chosen instrument is the author's call: allow the sample to be repitched, or the publish gate stays shut.
  // The Lab evaluates the range when the author plays a section; the allowance appears on the offending track after that.
  for (const track of outOfRange) {
    await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
    // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  }
}
const waltzMapping = { "Main A": "Lantern Walk", "Main B": "Lantern Rise", "Fill A": "Little Turn", "Fill B": "Final Turn" };
const harborMapping = { "Main A": "Harbor A", "Main B": "Harbor B" };
const sff1Mapping = { "Main A": "Verse", "Main B": "Chorus", "Fill A": "Turn A", "Fill B": "Turn B" };
async function refreshLibrary(page) {
  await page.getByTestId("library-refresh").click();
  await page.waitForTimeout(500); // the click starts two requests; the list re-renders when both are back
}

/** Save dialog for a style freshly imported in the editor. Returns the dialog; the caller presses the action button. */
async function fillSaveDialog(page, { name, category, basis = "Nguyên bản do dự án tự tạo", statement = "Fixture nguyên bản do dự án tự tạo (R04)." }) {
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = dialogOf(page);
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill(name);
  await dialog.getByLabel("Danh mục Style").selectOption({ label: category });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: basis });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill(statement);
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  return dialog;
}
async function acknowledge(scope) {
  // the save dialog and the catalog's publish check word this acknowledgement differently
  const box = scope.getByRole("checkbox", { name: /Tôi đã xem/ });
  if (await box.count()) await box.check();
}
async function closeDialog(page) { await dialogOf(page).getByRole("button", { name: "Đóng", exact: true }).click(); }

// ---- direct API probes (what a hostile or confused client can do) -----------------------------------------------------
async function probe(kind, method, path, { headers = {}, data, account } = {}) {
  const ids = { admin: "test-admin-a", admin2: "test-admin-b", member: "test-member-b", teacher: "test-teacher-c" };
  const context = await playwrightRequest.newContext({ baseURL: origin, extraHTTPHeaders: kind ? { cookie: `tk-test-user=${kind}` } : {} });
  try {
    const writing = method !== "GET";
    const response = await context.fetch(path, { method, data, failOnStatusCode: false,
      headers: { ...(writing ? { origin, "x-member-account": account ?? ids[kind] ?? "nobody" } : {}), ...headers } });
    const text = await response.text();
    let body; try { body = JSON.parse(text); } catch { body = text; }
    return { status: response.status(), body, headers: response.headers() };
  } finally { await context.dispose(); }
}
const adminList = async () => (await probe("admin", "GET", "/api/admin/styles")).body;

let failure;
try {
  await startBed({ fresh: true });
  check("test bed started on workerd with a fresh D1", `${origin} · migrations applied by the bed`);

  const A = await actor(browserA, "admin", "A-admin");
  const B = await actor(browserB, "member", "B-member");
  const A2 = await actor(browserA, "admin2", "A2-admin");

  // ==== 1. sessions: the server decides who is who ====================================================================
  await openAdmin(A);
  const banner = await A.page.getByTestId("environment-banner").innerText();
  assert(/KHO TRÊN MÁY CHỦ/.test(banner), banner);
  const sessionA = await A.page.getByTestId("session-line").innerText();
  assert(/Quản trị A/.test(sessionA) && /quản trị viên/.test(sessionA), sessionA);
  check("Admin A: banner says the library is on the server, session line names the administrator", sessionA);
  await openMember(B);
  const sessionB = await B.page.getByTestId("session-line").innerText();
  assert(/Thành viên B/.test(sessionB) && /chỉ xem thư viện/.test(sessionB), sessionB);
  assert.equal(await B.page.getByRole("tab").count(), 1, "a member sees one tab");
  assert.equal(await B.page.locator('[data-testid="catalog-admin"], [data-testid="editor-toolbar"]').count(), 0, "no admin UI is rendered for a member");
  assert.equal(await B.page.getByTestId("user-library-empty").count(), 1);
  check("Member B (other browser, other account): library tab only, no admin UI, empty library", sessionB);

  // ==== 2. Admin creates a Category ====================================================================================
  await tab(A.page, "Quản lý kho").click();
  await A.page.getByTestId("categories-panel").locator("summary").click();
  await A.page.getByLabel("Tên danh mục mới cần thêm").fill("Lounge R04");
  await A.page.getByRole("button", { name: "Thêm danh mục", exact: true }).click();
  await A.page.getByTestId("categories-panel").getByText("Lounge R04", { exact: true }).waitFor();
  const afterCategory = await probe("admin", "GET", "/api/admin/styles/categories");
  const loungeId = afterCategory.body.find(item => item.name === "Lounge R04")?.id;
  assert(loungeId, JSON.stringify(afterCategory.body).slice(0, 300));
  check("Admin created the Category through the UI; the server holds it", `${loungeId}`);

  // ==== 3. Admin imports a valid Style and saves a Draft ===============================================================
  await tab(A.page, "Style Editor").click();
  await importStyle(A.page, waltz, "Lantern Walk", waltzMapping, "Fmaj7 | Fm7");
  // the source names an instrument the Core Sound Library has no match for: the author chooses (as in the R03 acceptance run)
  await A.page.getByLabel("Âm sắc kênh 5").selectOption("warm-pad");
  await A.page.getByLabel("Âm sắc kênh 10").selectOption("rock-kit");
  await A.page.locator('[data-drum-track="0:10"] summary').click();
  await A.page.getByLabel("Tiếng trống thay thế MIDI 109 kênh 10").selectOption("@omit");
  const dialog1 = await fillSaveDialog(A.page, { name: "Lantern Waltz · R04", category: "Lounge R04" });
  assert.equal(await dialog1.getByTestId("library-path").innerText(), "Style Library / Lounge R04 / Lantern Waltz · R04");
  await dialog1.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog1.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 20000 });
  const saved1 = await dialog1.getByTestId("save-result").innerText();
  assert(/Đã lưu bản nháp 1/.test(saved1) && /lên server/.test(saved1) && !/CHƯA/.test(saved1), saved1);
  assert.equal(await dialog1.getByTestId("save-state").getAttribute("data-state"), "saved");
  await shot(A.page, "r04-01-admin-save-draft-confirmed-by-server");
  check("Draft saved: UI says 'Đã lưu lên server' only after the Worker confirmed", saved1.replace(/\s+/g, " "));
  await closeDialog(A.page);
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).first().waitFor();
  const styleId = await adminRows(A.page).first().getAttribute("data-style-id");
  assert.match(styleId, /^sty_/);
  const list1 = await adminList();
  assert.equal(list1.length, 1);
  assert.equal(list1[0].status, "draft");
  check("the Style exists on the server as a Draft", `${styleId}`);

  // ==== 4. A Draft is invisible to Member B =============================================================================
  await refreshLibrary(B.page);
  assert.equal(await cards(B.page).count(), 0);
  await B.page.getByTestId("user-library-empty").waitFor();
  const catalogDraft = await probe("member", "GET", "/api/styles/catalog");
  assert.equal(catalogDraft.status, 200);
  assert.deepEqual(catalogDraft.body.styles, []);
  const draftById = await probe("member", "GET", `/api/styles/${styleId}`);
  assert.equal(draftById.status, 404, JSON.stringify(draftById.body));
  const draftRevision = await probe("member", "GET", `/api/styles/${styleId}/revisions/1`);
  assert.equal(draftRevision.status, 404, JSON.stringify(draftRevision.body));
  check("Member cannot see the Draft: library empty; direct reads of the Style and of revision 1 answer 404");

  // ==== 5. Admin publishes; Member sees it in the right Category and plays it ============================================
  await adminRows(A.page).first().getByRole("button", { name: /^Xuất bản / }).click();
  const review = A.page.getByTestId("publish-check");
  await review.waitFor();
  await acknowledge(review);
  await review.getByRole("button", { name: "Xác nhận xuất bản" }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
  check("Admin published revision 1 from the catalog list");

  await refreshLibrary(B.page);
  await cards(B.page).first().waitFor();
  const cardText = await cards(B.page).first().innerText();
  assert(/Lantern Waltz · R04/.test(cardText) && /Lounge R04/.test(cardText) && /112 BPM/.test(cardText) && /3\/4/.test(cardText), cardText);
  await B.page.getByRole("group", { name: "Danh mục Style" }).getByRole("button", { name: /^Lounge R04/ }).click();
  assert.equal(await cards(B.page).count(), 1, "the Category chip lists the Style");
  await shot(B.page, "r04-02-member-sees-published-style");
  await cards(B.page).first().getByRole("button", { name: /^Nghe thử / }).click();
  await B.page.waitForFunction(() => document.querySelector('[data-testid="user-style-library"] button[aria-pressed="true"][aria-label^="Dừng nghe thử"]'), null, { timeout: 25000 });
  await B.page.waitForFunction(() => /Đang nghe thử: \S/.test(document.querySelector('[data-testid="user-style-library"]').innerText), null, { timeout: 15000 });
  const playing = (await B.page.locator('[data-testid="user-style-library"] .now-chord').innerText()).trim();
  await cards(B.page).first().getByRole("button", { name: /^Dừng nghe thử / }).click();
  check("Member B (different browser) sees the published Style in its Category and plays it with the Sound Library", `${cardText.replace(/\s+/g, " ")} · ${playing}`);
  await cards(B.page).first().getByRole("button", { name: /^Chọn / }).click();
  const chosen = await B.page.getByTestId("selected-style").innerText();
  assert(/ghim bản 1/.test(chosen), chosen);
  check("Member's project pins revision 1", chosen);

  // user DTO carries no internal metadata
  const memberCatalog = await probe("member", "GET", "/api/styles/catalog");
  const dtoText = JSON.stringify(memberCatalog.body);
  for (const secret of ["rights", "sourceHash", "createdBy", "publishedBy", "revokeReason", "confirmedBy", "audit", "warnings"]) assert(!dtoText.includes(`"${secret}"`), `the member catalog leaks ${secret}`);
  const memberStyle = await probe("member", "GET", `/api/styles/${styleId}`);
  const styleText = JSON.stringify(memberStyle.body);
  for (const secret of ["rights", "confirmedBy", "createdBy", "revokeReason", "sourceFileName", "importReport"]) assert(!styleText.includes(`"${secret}"`), `the member style leaks ${secret}`);
  assert(/private/.test(memberCatalog.headers["cache-control"]) && /no-cache|no-store/.test(memberCatalog.headers["cache-control"]), memberCatalog.headers["cache-control"]);
  assert(memberCatalog.headers.etag, "member catalog has an ETag");
  const revalidated = await probe("member", "GET", "/api/styles/catalog", { headers: { "if-none-match": memberCatalog.headers.etag } });
  assert.equal(revalidated.status, 304);
  const adminCache = await probe("admin", "GET", "/api/admin/styles");
  assert(/no-store/.test(adminCache.headers["cache-control"]), adminCache.headers["cache-control"]);
  check("User DTO has no rights, audit, actor or source metadata; member ETag revalidates (304); admin responses are no-store", `ETag ${memberCatalog.headers.etag}`);

  // ==== 6. Admin edits a Draft; the Published revision does not change ====================================================
  await adminRows(A.page).first().getByRole("button", { name: /^Mở / }).click();
  await A.page.getByTestId("saved-style-editor").waitFor();
  await toolbar(A.page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).fill("101");
  await toolbar(A.page).getByRole("textbox", { name: "Tên Style", exact: true }).fill("Lantern Waltz bản sửa R04");
  await toolbar(A.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog2 = dialogOf(A.page);
  await dialog2.waitFor();
  assert(/bản đang xuất bản không bị thay đổi/.test(await dialog2.getByTestId("dialog-revision").innerText()));
  await dialog2.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog2.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 20000 });
  assert(/Đã lưu bản nháp 2/.test(await dialog2.getByTestId("save-result").innerText()));
  await closeDialog(A.page);
  await refreshLibrary(B.page);
  const stillOne = await cards(B.page).first().innerText();
  assert(/Lantern Waltz · R04/.test(stillOne) && /112 BPM/.test(stillOne) && !/101 BPM|bản sửa/.test(stillOne), stillOne);
  const stillOneApi = await probe("member", "GET", `/api/styles/${styleId}`);
  assert.equal(stillOneApi.body.revision, 1);
  check("Draft 2 saved on the server; Member still receives published revision 1 unchanged", stillOne.replace(/\s+/g, " "));

  // ==== 7. Admin publishes revision 2; Member's pinned revision 1 still plays ================================================
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).first().getByRole("button", { name: /^Xuất bản / }).click();
  const review2 = A.page.getByTestId("publish-check");
  await review2.waitFor();
  await acknowledge(review2);
  await review2.getByRole("button", { name: "Xác nhận xuất bản" }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
  await A.page.getByRole("button", { name: /^Các bản của |^Lịch sử bản của / }).first().click();
  const rows = await revisionRows(A.page);
  assert.deepEqual(rows, [["2", "published"], ["1", "superseded"]]);
  await shot(A.page, "r04-03-admin-revisions");
  await refreshLibrary(B.page);
  const nowTwo = await cards(B.page).first().innerText();
  assert(/Lantern Waltz bản sửa R04/.test(nowTwo) && /101 BPM/.test(nowTwo), nowTwo);
  await B.page.getByTestId("play-pinned").click();
  await B.page.getByTestId("pinned-availability").waitFor({ timeout: 20000 });
  assert.equal(await B.page.getByTestId("pinned-availability").getAttribute("data-availability"), "superseded");
  await B.page.waitForFunction(() => /Đang nghe thử: \S/.test(document.querySelector('[data-testid="user-style-library"]').innerText), null, { timeout: 25000 });
  await B.page.locator('[data-testid="user-style-library"]').getByRole("button", { name: /^Dừng nghe thử / }).first().click();
  await shot(B.page, "r04-04-member-pinned-revision-still-plays");
  check("Revision 2 published; Member sees 2, and the project pinned to revision 1 still plays it (superseded)", JSON.stringify(rows));

  // ==== 8. Soft unpublish: users stop seeing it, the project that pinned revision 2 keeps playing ================================
  await cards(B.page).first().getByRole("button", { name: /^Chọn / }).click();
  assert(/ghim bản 2/.test(await B.page.getByTestId("selected-style").innerText()));
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).first().getByRole("button", { name: /^Gỡ xuất bản / }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã gỡ xuất bản" }).waitFor();
  await refreshLibrary(B.page);
  await B.page.getByTestId("user-library-empty").waitFor();
  assert.equal((await probe("member", "GET", `/api/styles/${styleId}`)).status, 404);
  await B.page.getByTestId("play-pinned").click();
  await B.page.waitForFunction(() => document.querySelector('[data-testid="pinned-availability"]')?.getAttribute("data-availability") === "withdrawn", null, { timeout: 20000 });
  await B.page.waitForFunction(() => /Đang nghe thử: \S/.test(document.querySelector('[data-testid="user-style-library"]').innerText), null, { timeout: 25000 });
  await B.page.locator('[data-testid="user-style-library"]').getByRole("button", { name: /^Dừng nghe thử / }).first().click().catch(() => undefined);
  check("Unpublish: the Style leaves the library at once; the project pinned to revision 2 still plays it (withdrawn)");

  // ==== 9. A new revision is published, then Hard Revoke of revision 2: the project pinned to it no longer receives it ================
  await adminRows(A.page).first().getByRole("button", { name: /^Mở / }).click();
  await A.page.getByTestId("saved-style-editor").waitFor();
  await toolbar(A.page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).fill("104");
  await toolbar(A.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog3 = dialogOf(A.page);
  await dialog3.waitFor();
  await dialog3.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog3.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 20000 });
  assert(/Đã lưu bản nháp 3/.test(await dialog3.getByTestId("save-result").innerText()));
  await closeDialog(A.page);
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).first().getByRole("button", { name: /^Xuất bản / }).click();
  const review3 = A.page.getByTestId("publish-check");
  await review3.waitFor();
  await acknowledge(review3);
  await review3.getByRole("button", { name: "Xác nhận xuất bản" }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
  await A.page.getByRole("button", { name: /^Các bản của |^Lịch sử bản của / }).first().click();
  await A.page.getByTestId("revision-history").locator("tbody tr").first().waitFor();
  await A.page.getByRole("button", { name: "Thu hồi bản 2", exact: true }).click();
  const revokeForm = A.page.getByTestId("revoke-form");
  await revokeForm.waitFor();
  assert(await revokeForm.getByRole("button", { name: "Xác nhận thu hồi" }).isDisabled(), "a revoke needs a reason");
  await revokeForm.getByLabel("Lý do thu hồi").fill("Kiểm thử thu hồi cứng R04: nguồn cần gỡ khỏi mọi dự án.");
  await shot(A.page, "r04-05-admin-hard-revoke-form");
  await revokeForm.getByRole("button", { name: "Xác nhận thu hồi" }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã thu hồi bản 2" }).waitFor();
  await A.page.getByRole("button", { name: /^Các bản của |^Lịch sử bản của / }).first().click();
  const historyRows = await revisionRows(A.page);
  assert.deepEqual(historyRows, [["3", "published"], ["2", "revoked"], ["1", "superseded"]]);
  const revokedApi = await probe("member", "GET", `/api/styles/${styleId}/revisions/2`);
  assert.equal(revokedApi.status, 410, JSON.stringify(revokedApi.body));
  assert.equal(revokedApi.body.code, "revoked");
  const olderApi = await probe("member", "GET", `/api/styles/${styleId}/revisions/1`);
  assert.equal(olderApi.status, 200, "a superseded revision still serves the projects that pinned it");
  await refreshLibrary(B.page);
  await B.page.getByTestId("play-pinned").click();
  await B.page.locator('[data-testid="user-style-library"] .error[role="alert"]').filter({ hasText: "thu hồi" }).waitFor({ timeout: 15000 });
  await shot(B.page, "r04-06-member-revoked-revision-refused");
  const stillCurrent = await probe("member", "GET", `/api/styles/${styleId}`);
  assert.equal(stillCurrent.status, 200);
  assert.equal(stillCurrent.body.revision, 3, "the newest published revision keeps serving");
  check("Hard Revoke of revision 2: HTTP 410 for the project pinned to it and the UI says so; revision 1 (superseded) still serves its pins; revision 3 is current", JSON.stringify(historyRows));

  // ==== 10. 4/4 and 6/8 fixtures through the same path ================================================================
  for (const [file, name, category, label, tempo, first, mapping, chords, outOfRange] of [[sff1, "SFF1 4/4 R04", "Rock", "4/4", 95, "Chorus", sff1Mapping, "C | Dm | Em | F", ["0:2"]], [harbor, "Harbor Swing 6/8 R04", "Jazz", "6/8", null, "Harbor A", harborMapping, "C, G@4 | Am, F@6"]]) {
    await tab(A.page, "Style Editor").click();
    // From a saved Style the editor returns to the import view through the "Mở Style" menu.
    if (await toolbar(A.page).count() && await A.page.getByTestId("saved-style-editor").isVisible().catch(() => false)) {
      await toolbar(A.page).getByText("Mở Style", { exact: true }).click();
      await toolbar(A.page).getByRole("button", { name: "Mở file Yamaha (.sty)…" }).click();
    }
    await importStyle(A.page, file, first, mapping, chords, outOfRange);
    const dialog = await fillSaveDialog(A.page, { name, category });
    await acknowledge(dialog);
    await dialog.getByRole("button", { name: "Xuất bản", exact: true }).click();
    await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
    await closeDialog(A.page);
    await refreshLibrary(B.page);
    // the member's page keeps its Category filter; the new Style is listed under ITS Category, not under the previous one
    assert.equal(await cards(B.page).filter({ hasText: name }).count(), 0, "a Style from another Category is not listed under the selected chip");
    await B.page.getByRole("group", { name: "Danh mục Style" }).getByRole("button", { name: new RegExp(`^${category}`) }).click();
    const card = cards(B.page).filter({ hasText: name });
    await card.first().waitFor({ timeout: 15000 });
    const text = await card.first().innerText();
    assert(text.includes(label), text);
    if (tempo) assert(text.includes(`${tempo} BPM`), text);
    await card.first().getByRole("button", { name: /^Nghe thử / }).click();
    await B.page.waitForFunction(() => /Đang nghe thử: \S/.test(document.querySelector('[data-testid="user-style-library"]').innerText), null, { timeout: 30000 });
    await card.first().getByRole("button", { name: /^Dừng nghe thử / }).click();
    check(`${label} fixture: imported, saved and published by Admin A; Member B lists and plays it`, text.replace(/\s+/g, " "));
  }
  await shot(B.page, "r04-07-member-library-44-and-68");

  // ==== 11. Unauthorized access ===================================================================================================
  const anonymous = [
    await probe(undefined, "GET", "/api/styles/catalog"),
    await probe(undefined, "GET", "/api/admin/styles"),
    await probe(undefined, "PUT", `/api/admin/styles/${styleId}/draft`, { data: {}, account: "x" }),
  ];
  assert.deepEqual(anonymous.map(item => item.status), [401, 401, 401], JSON.stringify(anonymous.map(item => item.body)));
  const memberTries = [
    await probe("member", "GET", "/api/admin/styles"),
    await probe("member", "GET", "/api/admin/styles/backup"),
    await probe("member", "POST", "/api/admin/styles/categories", { data: { name: "Không được" } }),
    await probe("member", "PUT", `/api/admin/styles/${styleId}/draft`, { data: { categoryId: loungeId, document: {} } }),
    await probe("member", "POST", `/api/admin/styles/${styleId}/revisions/2/publish`, { data: {} }),
    await probe("member", "POST", `/api/admin/styles/${styleId}/revisions/2/revoke`, { data: { reason: "kẻ lạ muốn thu hồi" } }),
    await probe("member", "POST", `/api/admin/styles/${styleId}/unpublish`, { data: {} }),
    await probe("teacher", "GET", "/api/admin/styles"),
  ];
  assert.deepEqual(memberTries.map(item => item.status), [403, 403, 403, 403, 403, 403, 403, 403], JSON.stringify(memberTries.map(item => item.body)));
  // a browser cannot talk its way into the administrator role: the sign-in headers are the platform's, not the client's
  const spoof = await probe("member", "GET", "/api/admin/styles", { headers: { "oai-authenticated-user-id": "test-admin-a", "x-member-account": "test-admin-a" } });
  assert.equal(spoof.status, 403);
  const crossSite = await probe("admin", "POST", "/api/admin/styles/categories", { data: { name: "Từ trang khác" }, headers: { "sec-fetch-site": "cross-site" } });
  assert.equal(crossSite.status, 403);
  const wrongAccount = await probe("admin", "POST", "/api/admin/styles/categories", { data: { name: "Sai tài khoản" }, account: "someone-else" });
  assert.equal(wrongAccount.status, 409);
  const notJson = await (async () => { const context = await playwrightRequest.newContext({ baseURL: origin, extraHTTPHeaders: { cookie: "tk-test-user=admin" } }); try { return (await context.fetch("/api/admin/styles/categories", { method: "POST", failOnStatusCode: false, headers: { origin, "x-member-account": "test-admin-a", "content-type": "text/plain" }, data: "name=x" })).status(); } finally { await context.dispose(); } })();
  assert.equal(notJson, 415);
  const forged = await probe("admin", "POST", "/api/admin/styles/categories", { data: { name: "Do kẻ giả mạo", actor: { id: "someone-else", name: "Kẻ giả mạo" }, createdBy: "someone-else" } });
  assert.equal(forged.status, 200, JSON.stringify(forged.body));
  const audit = (await probe("admin", "GET", "/api/admin/styles/audit")).body;
  const auditText = JSON.stringify(audit);
  assert(auditText.includes("test-admin-a") && !auditText.includes("someone-else"), "the actor of a write is the signed-in account, never what the client claims");
  check("Unauthorized access: anonymous 401 (3 routes); member and teacher 403 on every admin route; spoofed sign-in headers ignored; cross-site 403; wrong account 409; non-JSON 415; client-claimed actor ignored",
    `anonymous ${anonymous.map(i => i.status)} · member ${memberTries.map(i => i.status)} · spoof ${spoof.status} · cross-site ${crossSite.status} · account ${wrongAccount.status} · json ${notJson}`);

  // ==== 12. Concurrent writes: two administrators on the same Style =====================================================================
  await tab(A.page, "Quản lý kho").click();
  const harborId = await adminRows(A.page).filter({ hasText: "Harbor Swing 6/8 R04" }).first().getAttribute("data-style-id");
  await openAdmin(A2);
  await tab(A2.page, "Quản lý kho").click();
  await adminRows(A2.page).filter({ hasText: "Harbor Swing 6/8 R04" }).first().getByRole("button", { name: /^Mở / }).click();
  await A2.page.getByTestId("saved-style-editor").waitFor();
  await A.page.reload();
  await A.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).filter({ hasText: "Harbor Swing 6/8 R04" }).first().getByRole("button", { name: /^Mở / }).click();
  await A.page.getByTestId("saved-style-editor").waitFor();
  const beforeRace = (await probe("admin", "GET", `/api/admin/styles/${harborId}`)).body;
  await toolbar(A.page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).fill("91");
  await toolbar(A.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const winner = dialogOf(A.page);
  await winner.waitFor();
  await winner.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await winner.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 20000 });
  await closeDialog(A.page);
  await toolbar(A2.page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).fill("77");
  await toolbar(A2.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const loser = dialogOf(A2.page);
  await loser.waitFor();
  await loser.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await loser.getByTestId("save-state").filter({ hasText: "Xung đột dữ liệu" }).waitFor({ timeout: 20000 });
  assert.equal(await loser.getByTestId("save-state").getAttribute("data-state"), "conflict");
  assert(!/Đã lưu bản nháp/.test(await loser.getByTestId("save-result").innerText().catch(() => "")), "a conflicting save must not claim success");
  await shot(A2.page, "r04-08-admin-conflict-shown");
  const afterRace = (await probe("admin", "GET", `/api/admin/styles/${harborId}`)).body;
  const stored = (await probe("admin", "GET", `/api/admin/styles/${harborId}/revisions/${afterRace.record.latestRevision}`)).body;
  assert.equal(stored.document.meta.defaultTempoBpm, 91, "the stale write did not overwrite the winner");
  await loser.getByTestId("reopen-fresh").click();
  await A2.page.getByTestId("saved-style-editor").waitFor();
  // the reload is asynchronous: the field first still holds the stale edit
  let shown = "";
  for (let attempt = 0; attempt < 60 && shown !== "91"; attempt += 1) { shown = await toolbar(A2.page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).inputValue(); if (shown !== "91") await sleep(250); }
  assert.equal(shown, "91", "reopen shows the newest data");
  await toolbar(A2.page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).fill("77");
  await toolbar(A2.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const retry = dialogOf(A2.page);
  await retry.waitFor();
  await retry.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await retry.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 20000 });
  await closeDialog(A2.page);
  const auditAfterRace = JSON.stringify((await probe("admin", "GET", "/api/admin/styles/audit")).body);
  assert(/conflict/.test(auditAfterRace), "the refused write is audited");
  check("Concurrent write: two administrators edit the same Style; the stale save is refused (UI 'Xung đột dữ liệu', nothing overwritten, conflict audited); reopening shows the newest data and the retry succeeds", `server tempo 91 → 77 after retry (revisions before race ${beforeRace.revisions.length})`);

  // ==== 13. Server down: the UI must not claim a save ==============================================================================
  const downList = JSON.stringify(await adminList());
  const downCatalogEtag = (await probe("member", "GET", "/api/styles/catalog")).headers.etag;
  await stopBed("SIGTERM");
  await toolbar(A2.page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).fill("66");
  await toolbar(A2.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const offline = dialogOf(A2.page);
  await offline.waitFor();
  await offline.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await offline.getByTestId("save-state").filter({ hasText: "Lỗi kết nối" }).waitFor({ timeout: 20000 });
  assert.equal(await offline.getByTestId("save-state").getAttribute("data-state"), "offline");
  const offlineText = await offline.getByTestId("save-result").innerText();
  assert(/CHƯA được lưu/.test(offlineText) && !/Đã lưu bản nháp/.test(offlineText), offlineText);
  await shot(A2.page, "r04-09-admin-server-down-not-saved");
  await closeDialog(A2.page);
  await B.page.getByTestId("library-refresh").click();
  await B.page.getByTestId("library-error").waitFor({ timeout: 15000 });
  assert(await cards(B.page).count() > 0, "the last list stays on screen while the connection is down");
  await shot(B.page, "r04-10-member-server-down");
  check("Server stopped: Admin save shows 'Lỗi kết nối — dữ liệu CHƯA được lưu' (no success, no silent fallback); Member sees a connection error and keeps the last list", offlineText.replace(/\s+/g, " "));

  // ==== 14. Restart (SIGTERM) and crash (SIGKILL): everything persisted ===========================================================================
  await startBed();
  const upList = JSON.stringify(await adminList());
  assert.equal(upList, downList, "the library after a clean restart equals the library before it");
  assert.equal((await probe("member", "GET", "/api/styles/catalog")).headers.etag, downCatalogEtag, "the catalog version survived the restart");
  const savedAfterOutage = (await probe("admin", "GET", `/api/admin/styles/${harborId}/revisions/${(await probe("admin", "GET", `/api/admin/styles/${harborId}`)).body.record.latestRevision}`)).body;
  assert.equal(savedAfterOutage.document.meta.defaultTempoBpm, 77, "the refused offline save (66) never reached the server");
  await B.page.getByTestId("library-refresh").click();
  await B.page.getByTestId("library-error").waitFor({ state: "detached", timeout: 15000 });
  await cards(B.page).first().waitFor();
  check("Clean restart (SIGTERM): admin list and member catalog version are byte-identical; the offline save really did not reach the server", `catalog ${downCatalogEtag}`);

  await stopBed("SIGKILL");
  await startBed();
  assert.equal(JSON.stringify(await adminList()), downList, "the library after a hard kill equals the library before it");
  assert.equal((await probe("member", "GET", "/api/styles/catalog")).headers.etag, downCatalogEtag);
  await B.page.reload();
  await B.page.getByTestId("user-style-library").waitFor({ timeout: 60000 });
  await B.page.getByTestId("library-refresh").click();
  assert(await cards(B.page).count() >= 3, "after the crash Member B still lists the published Styles");
  check("Crash (SIGKILL) and restart: nothing lost; a fresh member page lists the same published Styles", `${await cards(B.page).count()} cards`);

  // ==== 15. After the restart Admin can still publish; save the backup ===========================================================================
  await A.page.reload();
  await A.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await tab(A.page, "Quản lý kho").click();
  await A.page.getByTestId("download-backup").waitFor();
  const backup = await probe("admin", "GET", "/api/admin/styles/backup");
  assert.equal(backup.status, 200);
  writeFileSync(resolve(output, "style-library-backup.json"), JSON.stringify(backup.body));
  assert(/no-store/.test(backup.headers["cache-control"]));
  assert.equal((await probe("member", "GET", "/api/admin/styles/backup")).status, 403);
  check("Backup downloaded by Admin (members get 403)", `${JSON.stringify(backup.body).length} bytes → style-library-backup.json`);
  writeFileSync(resolve(output, "final-admin-list.json"), JSON.stringify(await adminList(), null, 1));
} catch (error) {
  failure = error;
  console.error("FAIL", error?.stack ?? error);
  for (const who of actors) {
    await who.page.screenshot({ path: resolve(output, `failure-${who.label}.png`) }).catch(() => undefined);
    writeFileSync(resolve(output, `failure-${who.label}.txt`), await who.page.locator("body").innerText().catch(() => "(page gone)"));
  }
} finally {
  report.finished = new Date().toISOString();
  report.failure = failure ? String(failure?.stack ?? failure) : null;
  writeFileSync(resolve(output, "r04-server-check-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopBed("SIGTERM").catch(() => undefined);
}
if (failure) process.exit(1);
if (report.consoleErrors.length) { console.error("Console errors:", report.consoleErrors); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED; ${report.consoleErrors.length} console errors; ${report.ignoredConsole.length} expected network errors (server stopped on purpose / refused requests).`);
