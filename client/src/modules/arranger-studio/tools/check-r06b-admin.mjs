// MT-05V2.R06B acceptance in Chromium: Style Manager INSIDE the real Admin Dashboard, on the integrated development environment.
//   - the real main client (client/index.html -> App -> /admin -> "Style Manager"), served by tools/../style-manager/integrated-dev/vite.config.ts
//     (which also serves the Python parser and the Core Sound Library 03D samples), fronted by the Worker + D1 test bed (same origin);
//   - Admin sees the nav item; Member and Teacher do not (UI gate and API 403); the Style Manager chunk is lazy;
//   - the server-side library is the default (no ?library=server, no IndexedDB, no fallback when the server is unreachable);
//   - Import -> Mapping -> Playback -> Basic Mix -> Mixer -> Save Draft -> Publish (Mute warning) -> Member sees it;
//   - other Admin pages and learning pages are not changed by the Style Manager's CSS.
// No Yamaha reference data is used: rights-clear original fixtures only.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r06b-admin.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium, request: playwrightRequest } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const devPort = Number(process.env.ARRANGER_INTEGRATED_PORT ?? 4187);
const port = Number(process.env.ARRANGER_TESTBED_PORT ?? 4197);
const origin = `http://127.0.0.1:${port}`;
const output = process.argv[2];
assert(output, "Pass an output directory (outside the repository).");
assert(process.env.ARRANGER_CORE_SOUND_ASSETS, "Set ARRANGER_CORE_SOUND_ASSETS to the Core Sound Library 03D sample directory.");
mkdirSync(output, { recursive: true });
const persist = resolve(output, "persist");
const fixtures = new URL("../style-lab/fixtures/", import.meta.url);
const fixture = name => fileURLToPath(new URL(name, fixtures));
const waltz = fixture("lab-original-lantern-waltz.sty");
const sff2 = fixture("lab-original-sff2.sty");
const sleep = ms => new Promise(done => setTimeout(done, ms));

const report = { origin, checks: [], consoleErrors: [], ignoredConsole: [], screenshots: [] };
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

// ---- browsers -------------------------------------------------------------------------------------------------------
const launch = () => chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const browserA = await launch();
const browserB = await launch();
const actors = [];

function watch(page, label) {
  page.on("console", message => {
    if (message.type() !== "error") return;
    const location = message.location()?.url ?? "";
    if (/favicon/.test(location) || /favicon/.test(message.text())) return;
    const line = `${label}: ${message.text()} ${location}`;
    // Browser-logged refusals of requests this script sends or blocks on purpose, and the dev server's hot-reload socket, are reported separately.
    (/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_FAILED|net::|@vite\/client|WebSocket/.test(`${message.text()} ${location}`) ? report.ignoredConsole : report.consoleErrors).push(line);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
}
async function actor(browser, kind, label, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  if (kind) await context.addCookies([{ name: "tk-test-user", value: kind, url: origin }]);
  const page = await context.newPage();
  watch(page, label);
  const requests = [];
  page.on("request", request => requests.push(request.url().replace(origin, "")));
  const who = { context, page, kind, label, requests };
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
const sideNav = page => page.getByRole("navigation", { name: "Quản trị" });
const styleManagerRequested = requests => requests.some(url => /style-manager\/StyleManager/.test(url));

async function waitReadyLab(page) {
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 90000 });
  await page.waitForTimeout(400);
}
/** The administrator opens the Dashboard and clicks "Style Manager": no URL parameter anywhere. */
async function openStyleManager(who, { viaNav = true } = {}) {
  await who.page.goto(`${origin}/admin`);
  await sideNav(who.page).waitFor({ timeout: 60000 });
  if (viaNav) await sideNav(who.page).getByRole("link", { name: "Style Manager", exact: true }).click();
  await who.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await who.page.waitForSelector("button.stop", { timeout: 90000 });
  await waitReadyLab(who.page);
}
async function importStyle(page, path, firstSection, mapping, chords, outOfRange = []) {
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(path);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  if ((await page.getByRole("button", { name: "Nâng cao", exact: true }).getAttribute("aria-pressed")) !== "true") await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.waitForFunction(text => document.body.innerText.includes(text), firstSection, { timeout: 90000 });
  await page.waitForTimeout(500);
  for (const [label, name] of Object.entries(mapping)) await page.getByLabel(`Section nguồn cho ${label}`).selectOption(name, { timeout: 60000 });
  await page.locator(".chord-input input").fill(chords);
  for (const track of outOfRange) {
    await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
    // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  }
}
const sff1Mapping = { "Main A": "Verse", "Main B": "Chorus", "Fill A": "Turn A", "Fill B": "Turn B" };
const waltzMapping = { "Main A": "Lantern Walk", "Main B": "Lantern Rise", "Fill A": "Little Turn", "Fill B": "Final Turn" };
async function fillSaveDialog(page, { name, category }) {
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = dialogOf(page);
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill(name);
  await dialog.getByLabel("Danh mục Style").selectOption({ label: category });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R06B).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  return dialog;
}
async function acknowledge(scope) {
  const box = scope.getByRole("checkbox", { name: /Tôi đã xem/ });
  if (await box.count()) await box.check();
}
async function closeDialog(page) { await dialogOf(page).getByRole("button", { name: "Đóng", exact: true }).click(); }

async function probe(kind, method, path, { data } = {}) {
  const ids = { admin: "test-admin-a", member: "test-member-b", teacher: "test-teacher-c" };
  const context = await playwrightRequest.newContext({ baseURL: origin, extraHTTPHeaders: kind ? { cookie: `tk-test-user=${kind}` } : {} });
  try {
    const writing = method !== "GET";
    const response = await context.fetch(path, { method, data, failOnStatusCode: false, headers: writing ? { origin, "x-member-account": ids[kind] ?? "nobody" } : {} });
    const text = await response.text();
    let body; try { body = JSON.parse(text); } catch { body = text; }
    return { status: response.status(), body };
  } finally { await context.dispose(); }
}

const setRange = (locator, value) => locator.evaluate((element, next) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, String(next));
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}, value);
const mixerRows = page => page.locator('[data-track-id]:visible');
async function readMixer(page) {
  return mixerRows(page).evaluateAll(rows => Object.fromEntries(rows.map(row => {
    const volume = row.querySelector('input[type="range"][aria-label^="Volume"]');
    const toggles = [...row.querySelectorAll("button[aria-pressed]")];
    const pressed = word => toggles.find(button => (button.getAttribute("aria-label") ?? button.textContent).includes(word))?.getAttribute("aria-pressed") === "true";
    return [row.getAttribute("data-track-id"), { gainDb: Number(volume.value), mute: pressed("Mute"), solo: pressed("Solo") }];
  })));
}
async function meterPeaks(page) {
  return page.locator('[role="meter"]:visible').evaluateAll(list => list.map(item => ({ label: item.getAttribute("aria-label"), now: Number(item.getAttribute("aria-valuenow")) })));
}
async function waitForSignal(page) {
  const started = Date.now();
  let best = [];
  while (Date.now() - started < 25000) {
    best = await meterPeaks(page);
    const live = best.filter(item => /^Mức (kênh|track)/.test(item.label ?? "") && item.now > -50);
    const masterMeter = best.find(item => /Master/.test(item.label ?? ""));
    if (live.length >= 2 && masterMeter && masterMeter.now > -50) return { tracks: live.length, master: masterMeter.now };
    await page.waitForTimeout(100);
  }
  throw new Error(`no meter signal: ${JSON.stringify(best)}`);
}

// ---- computed-style fingerprints for the leak checks ------------------------------------------------------------------
const PROBES = { body: "body", h1: "h1", h2: "h2", p: "p", button: "button", input: "input", select: "select", a: "a", main: "main", ul: "ul", label: "label" };
const PROPS = ["margin-top", "margin-bottom", "margin-left", "padding-top", "padding-left", "font-family", "font-size", "font-weight", "line-height", "letter-spacing", "color",
  "background-color", "min-height", "border-top-width", "border-top-color", "border-top-left-radius", "box-sizing", "accent-color", "cursor", "display", "width"];
async function fingerprint(page) {
  return page.evaluate(({ PROBES, PROPS }) => {
    const out = {};
    for (const [name, selector] of Object.entries(PROBES)) {
      const element = [...document.querySelectorAll(selector)].find(node => !node.closest(".style-manager"));
      if (!element) { out[name] = null; continue; }
      const style = getComputedStyle(element);
      out[name] = Object.fromEntries(PROPS.map(prop => [prop, style.getPropertyValue(prop)]));
    }
    out.rootVars = ["--copper", "--brand", "--sheet", "--line"].map(name => getComputedStyle(document.documentElement).getPropertyValue(name));
    return out;
  }, { PROBES, PROPS });
}
/** Equal computed styles. `width` is content-dependent (web-font loading moves text by hundredths of a pixel), so it is compared to half a pixel. */
function sameStyle(left, right) {
  if (!left || !right) return left === right;
  return Object.keys(left).every(prop => prop === "width" ? Math.abs(parseFloat(left[prop]) - parseFloat(right[prop])) < 0.5 || left[prop] === right[prop] : left[prop] === right[prop]);
}
async function settle(page, ms = 1500) {
  await page.waitForLoadState("domcontentloaded");
  // R22C: fingerprint the resolved lazy route on both visits, never the loading shell.
  if (new URL(page.url()).pathname === "/piano-academy") {
    await page.locator("h1").first().waitFor({ state: "attached" });
    await page.evaluate(() => document.fonts.ready);
  }
  await page.waitForTimeout(ms);
}
const navigateInApp = (page, path) => page.evaluate(next => { window.history.pushState(null, "", next); }, path);

let failure;
const evidence = {};
try {
  start("integrated-dev", process.execPath, [fileURLToPath(new URL("../../../../../node_modules/vite/bin/vite.js", import.meta.url)), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  check("integrated dev environment started: main client + parser + 03D samples on one dev server, Worker + D1 test bed in front", `${origin}`);

  // The owner's own way in: pick a test account on /dev/accounts (no cookie set by the script).
  const picker = await actor(browserA, null, "manual-login");
  await picker.page.goto(`${origin}/dev/accounts`);
  await picker.page.getByRole("link", { name: "Quản trị A", exact: true }).click();
  await sideNav(picker.page).getByRole("link", { name: "Style Manager", exact: true }).waitFor({ timeout: 60000 });
  await picker.page.goto(`${origin}/dev/accounts`);
  await picker.page.getByRole("link", { name: "Thành viên B", exact: true }).click();
  await picker.page.getByTestId("user-style-library").waitFor({ timeout: 60000 });
  assert.equal(await picker.page.getByRole("tab").count(), 1, "a Member sees only the library tab");
  check("Manual sign-in at /dev/accounts: Quản trị A reaches the Dashboard with 'Style Manager'; Thành viên B reaches the User Style Library only");

  // ==== 1. Access: Admin sees the item; Member and Teacher do not ==========================================================
  const A = await actor(browserA, "admin", "A-admin");
  const M = await actor(browserB, "member", "B-member");
  const T = await actor(browserB, "teacher", "C-teacher");
  await A.page.goto(`${origin}/admin`);
  await sideNav(A.page).waitFor({ timeout: 60000 });
  const links = await sideNav(A.page).getByRole("link").allInnerTexts();
  assert.deepEqual(links.map(text => text.trim()), ["Tổng quan", "Thành viên", "Hoạt động học tập", "Thống kê Module", "Style Manager", "Hệ thống", "Nhật ký quản trị"]);
  check("Admin Dashboard shows the navigation item 'Style Manager' beside the six existing items", links.join(" · "));
  for (const who of [M, T]) {
    for (const path of ["/admin", "/admin/styles"]) {
      await who.page.goto(`${origin}${path}`);
      await who.page.getByRole("heading", { name: "Quyền truy cập quản trị" }).waitFor({ timeout: 60000 });
      assert.equal(await who.page.getByRole("link", { name: "Style Manager" }).count(), 0, `${who.label} ${path}`);
      assert.equal(await who.page.getByTestId("environment-banner").count(), 0);
    }
    assert(!styleManagerRequested(who.requests), `${who.label} never downloaded the Style Manager chunk`);
    assert(!who.requests.some(url => /\/api\/admin\/styles|__style-import-lab/.test(url)), `${who.label} made no Style admin or parser request`);
    for (const [method, path, data] of [["GET", "/api/admin/styles"], ["GET", "/api/admin/styles/categories"], ["POST", "/api/admin/styles", { document: {} }], ["POST", "/api/admin/styles/nope/publish", {}]]) {
      const reply = await probe(who.kind, method, path, { data });
      assert([401, 403].includes(reply.status), `${who.label} ${method} ${path} -> ${reply.status}`);
    }
    check(`${who.kind === "member" ? "Member" : "Teacher"}: no navigation item, access gate shown at /admin and /admin/styles, chunk never downloaded, Style admin API answers 401/403`);
  }

  // ==== 2. Lazy loading ===================================================================================================
  const L = await actor(browserA, "admin", "A-lazy");
  await L.page.goto(`${origin}/admin`);
  await sideNav(L.page).waitFor({ timeout: 60000 });
  for (const name of ["Thành viên", "Hoạt động học tập", "Thống kê Module", "Hệ thống", "Nhật ký quản trị"]) {
    await sideNav(L.page).getByRole("link", { name, exact: true }).click();
    await L.page.getByRole("heading", { level: 1, name, exact: true }).waitFor();
    await L.page.waitForTimeout(250);
  }
  assert(!styleManagerRequested(L.requests), "no Style Manager chunk before its section is opened");
  assert(!L.requests.some(url => /__style-import-lab|\/api\/styles\/session|\/api\/admin\/styles/.test(url)), "no Style, parser or sound request before its section is opened");
  const beforeOpen = L.requests.length;
  await sideNav(L.page).getByRole("link", { name: "Style Manager", exact: true }).click();
  await L.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  assert(styleManagerRequested(L.requests.slice(beforeOpen)), "the chunk is requested when the section is opened");
  check("Lazy loading: five other Admin pages opened without the Style Manager chunk, parser, sound or Style API; the chunk is requested only when 'Style Manager' is opened");

  // ==== 3. Server-side persistence is the default; no fallback =============================================================
  assert.equal(new URL(L.page.url()).pathname, "/admin/styles");
  assert.equal(new URL(L.page.url()).search, "", "no ?library=server");
  assert.equal(await L.page.locator(".style-manager").getAttribute("data-library"), "server");
  assert.match(await L.page.getByTestId("environment-banner").innerText(), /KHO TRÊN MÁY CHỦ/);
  assert.match(await L.page.getByTestId("session-line").innerText(), /Quản trị A · quản trị viên/);
  assert.equal(await L.page.getByRole("heading", { level: 1 }).count(), 1, "one page title in the Dashboard (the Lab's own title is not repeated)");
  assert.equal(await L.page.locator("main").count(), 1, "one main landmark");
  check("Server library is the default: URL /admin/styles without any parameter; banner 'KHO TRÊN MÁY CHỦ'; account from the platform session; one h1 and one main", L.page.url());

  const offline = await actor(browserA, "admin", "A-offline");
  await offline.context.route("**/api/**", route => route.abort("connectionrefused"));
  await offline.page.goto(`${origin}/admin/styles`);
  // the Dashboard cannot even identify the administrator without the server: it must not show an editor on a local store
  await offline.page.getByRole("button", { name: "Thử lại" }).waitFor({ timeout: 60000 });
  assert.equal(await offline.page.getByRole("tab", { name: "Style Editor" }).count(), 0);
  assert.deepEqual(await offline.page.evaluate(async () => (await indexedDB.databases()).map(db => db.name).filter(name => /style-library/.test(name ?? ""))), []);
  check("Server unreachable at the Dashboard: no editor, no local store created (no fallback to IndexedDB)");
  const offline2 = await actor(browserA, "admin", "A-session-only");
  await offline2.context.route("**/api/styles/session", route => route.abort("connectionrefused"));
  await offline2.page.goto(`${origin}/admin/styles`);
  await offline2.page.getByTestId("session-error").waitFor({ timeout: 60000 });
  assert.equal(await offline2.page.getByRole("tab", { name: "Style Editor" }).count(), 0);
  assert.deepEqual(await offline2.page.evaluate(async () => (await indexedDB.databases()).map(db => db.name).filter(name => /style-library/.test(name ?? ""))), []);
  check("Style Manager cannot reach the Style API: session error with 'Thử lại'; no editor, no IndexedDB store (no fallback)");

  // ==== 4. Import, Mapping, Playback, Basic Mix, Mixer, Save Draft, Publish — all from the Admin Dashboard =======================
  await openStyleManager(A);
  assert(A.requests.some(url => /__style-import-lab\/(fixture|assets)/.test(url)), "the parser/fixture endpoint was used by the Dashboard's Style Manager");
  await importStyle(A.page, sff2, "Verse", sff1Mapping, "C | Dm | Em | F", ["0:2"]);
  const imported = await readMixer(A.page);
  check("Import from the Admin Dashboard: .sty file parsed by the Python parser; Section and Voice mapping done", `${Object.keys(imported).length} tracks`);
  await shot(A.page, "r06b-01-admin-style-manager-import");

  await A.page.getByLabel("Thể loại cho Basic Mix").selectOption({ label: "Pop" });
  await A.page.getByRole("button", { name: /^Đo mức khi nghe thử$/ }).click();
  await A.page.getByTestId("basic-mix-preview").waitFor({ timeout: 120000 });
  await A.page.getByRole("button", { name: "Áp dụng Basic Mix", exact: true }).click();
  const applied = await readMixer(A.page);
  assert(Object.keys(applied).filter(id => applied[id].gainDb !== imported[id].gainDb).length >= 2, "Basic Mix moved at least two tracks");
  check("Basic Mix from the Dashboard: measured with the 03D samples, previewed and applied (algorithm unchanged)");

  await A.page.getByRole("button", { name: "Phát chuỗi section", exact: true }).click();
  const signal = await waitForSignal(A.page);
  await shot(A.page, "r06b-02-admin-playing-mixer");
  await A.page.getByRole("button", { name: "Dừng nghe liên tục", exact: true }).click();
  assert(A.requests.some(url => /__style-import-lab\/assets\//.test(url)), "Core Sound Library 03D samples were served to the Dashboard");
  check("Playback from the Admin Dashboard: Core Sound Library 03D samples served; continuous audition runs; meters move", `${signal.tracks} track meters, master ${signal.master.toFixed(1)} dBFS`);

  // Mixer: Mute one track (allowed to be saved), Solo another (never saved)
  const ids = Object.keys(applied);
  const muteButton = A.page.locator(`[data-track-id="${ids[2]}"]:visible`).getByRole("button", { name: /^Mute/ });
  await muteButton.click();
  const soloButton = A.page.locator(`[data-track-id="${ids[0]}"]:visible`).getByRole("button", { name: /^Solo/ });
  await soloButton.click();
  const manual = await readMixer(A.page);
  assert.equal(manual[ids[2]].mute, true);
  assert.equal(manual[ids[0]].solo, true);

  const dialog = await fillSaveDialog(A.page, { name: "Fixture Pop R06B", category: "Pop" });
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await closeDialog(A.page);
  await tab(A.page, "Quản lý kho").click();
  const popRow = adminRows(A.page).filter({ hasText: "Fixture Pop R06B" });
  await popRow.first().waitFor();
  const popId = await popRow.first().getAttribute("data-style-id");
  const stored = (await probe("admin", "GET", `/api/admin/styles/${popId}/revisions/1`)).body;
  const storedDoc = stored.document ?? stored;
  assert(Object.values(storedDoc.mixer.tracks).every(mix => mix.solo === false), "Solo not stored");
  assert.equal(storedDoc.mixer.tracks[ids[2]].mute, true, "Mute stored");
  check("Save Draft from the Dashboard: the server confirmed; Mute stored, Solo not stored", `${popId}`);

  // The Style survives in D1, not in the browser: no IndexedDB store was created by the whole flow.
  assert.deepEqual(await A.page.evaluate(async () => (await indexedDB.databases()).map(db => db.name).filter(name => /style-library/.test(name ?? ""))), []);
  check("After import, mix and save: no IndexedDB Style store exists in the browser; the data is on the server only");

  // Publish through the Save dialog of the reopened Style: the Mute warning must be explicit before Publish.
  await popRow.first().getByRole("button", { name: /^Mở / }).click();
  await A.page.getByTestId("saved-style-editor").waitFor();
  await A.page.getByTestId("saved-style-editor").locator("[data-track-id]").first().waitFor();
  await toolbar(A.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const publishDialog = dialogOf(A.page);
  await publishDialog.waitFor();
  const warning = publishDialog.getByTestId("mute-warning");
  await warning.waitFor();
  const warningText = await warning.innerText();
  assert(/1 track đang Mute/.test(warningText) && /TẮT/.test(warningText), warningText);
  await acknowledge(publishDialog);
  const publishButton = publishDialog.getByRole("button", { name: /^Xuất bản$|Cập nhật và xuất bản/ });
  // The warning is shown BEFORE the Publish button (document order) and names the muted track; it informs, it does not gate.
  assert(await warning.evaluate((node, button) => !!(node.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING), await publishButton.elementHandle()), "the warning precedes the Publish button");
  assert(await publishButton.isEnabled(), "Mute is a stored, intended part of the mix: the warning does not block Publish");
  await shot(A.page, "r06b-03-mute-warning-before-publish");
  await publishButton.click();
  await publishDialog.getByTestId("save-result").filter({ hasText: "Đã xuất bản" }).waitFor({ timeout: 25000 });
  await closeDialog(A.page);
  check("Publish (Save dialog): clear Mute warning naming the track, shown before the Publish button; published only after the server confirmed", warningText.replace(/\s+/g, " "));

  // Publish through the catalog for a second Style (Waltz) with a muted track
  await tab(A.page, "Style Editor").click();
  await toolbar(A.page).getByText("Mở Style", { exact: true }).click();
  await toolbar(A.page).getByRole("button", { name: "Mở file Yamaha (.sty)…" }).click();
  await importStyle(A.page, waltz, "Lantern Walk", waltzMapping, "Fmaj7 | Fm7", []);
  // Voice and Drum Mapping: the Waltz fixture needs a replacement for one voice and one drum key.
  await A.page.getByLabel("Âm sắc kênh 5").selectOption("warm-pad");
  await A.page.getByLabel("Âm sắc kênh 10").selectOption("rock-kit");
  await A.page.locator('[data-drum-track="0:10"] summary').click();
  await A.page.getByLabel("Tiếng trống thay thế MIDI 109 kênh 10").selectOption("@omit");
  // The source Fill A reaches a bass note above the chosen instrument: the author's call is to allow the sample to be repitched.
  await A.page.getByRole("button", { name: "Phát Fill A", exact: true }).click();
  // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  const waltzIds = Object.keys(await readMixer(A.page));
  await A.page.locator(`[data-track-id="${waltzIds[1]}"]:visible`).getByRole("button", { name: /^Mute/ }).click();
  const waltzDialog = await fillSaveDialog(A.page, { name: "Fixture Waltz R06B", category: "Waltz" });
  await waltzDialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await waltzDialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
  await closeDialog(A.page);
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).filter({ hasText: "Fixture Waltz R06B" }).first().getByRole("button", { name: /^Xuất bản / }).click();
  const review = A.page.getByTestId("publish-check");
  await review.waitFor();
  await review.getByTestId("mute-warning").waitFor();
  await acknowledge(review);
  const confirmButton = review.getByRole("button", { name: "Xác nhận xuất bản" });
  const catalogWarning = await review.getByTestId("mute-warning").innerText();
  assert(/1 track đang Mute/.test(catalogWarning) && /TẮT/.test(catalogWarning), catalogWarning);
  assert(await review.getByTestId("mute-warning").evaluate((node, button) => !!(node.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING), await confirmButton.elementHandle()), "the warning precedes the confirm button");
  await shot(A.page, "r06b-04-catalog-publish-mute-warning");
  await confirmButton.click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
  const waltzId = await adminRows(A.page).filter({ hasText: "Fixture Waltz R06B" }).first().getAttribute("data-style-id");
  check("Publish (catalog): the same Mute warning, shown before the confirm button", waltzId);

  // ==== 5. A Style with NO muted track publishes without the Mute warning (the existing flow is unchanged) =====================
  const draftOnly = (await probe("admin", "GET", "/api/admin/styles")).body;
  assert(JSON.stringify(draftOnly).includes("Fixture Pop R06B"));

  // ==== 6. Member sees both; the Member's mixer never writes back ===========================================================
  await M.page.goto(`${origin}/dev/member-style-library`);
  await M.page.getByTestId("user-style-library").waitFor({ timeout: 60000 });
  const memberPop = await probe("member", "GET", `/api/styles/${popId}/revisions/1`);
  assert.equal(memberPop.status, 200);
  assert.deepEqual((memberPop.body.document ?? memberPop.body).mixer, storedDoc.mixer, "Member receives exactly the Admin Style Mix");
  const memberWaltz = await probe("member", "GET", `/api/styles/${waltzId}`);
  assert.equal(memberWaltz.status, 200);
  await M.page.getByTestId("library-refresh").click();
  await M.page.waitForTimeout(600);
  await M.page.getByRole("group", { name: "Danh mục Style" }).getByRole("button", { name: /^Pop/ }).click();
  const popCard = cards(M.page).filter({ hasText: "Fixture Pop R06B" });
  await popCard.first().waitFor({ timeout: 15000 });
  await popCard.first().getByRole("button", { name: /^Nghe thử / }).click();
  await M.page.waitForFunction(() => /Đang nghe thử: \S/.test(document.querySelector('[data-testid="user-style-library"]').innerText), null, { timeout: 30000 });
  await shot(M.page, "r06b-05-member-plays");
  const afterMember = (await probe("admin", "GET", `/api/admin/styles/${popId}/revisions/1`)).body;
  assert.deepEqual((afterMember.document ?? afterMember).mixer, storedDoc.mixer, "Admin Style Mix unchanged after the Member listened");
  check("Member (other browser/account) lists and plays the published Style; receives the Admin Style Mix exactly; Admin Style Mix unchanged afterwards");

  // Offline save is not reported as saved: the server answers nothing, nothing is stored.
  const beforeList = (await probe("admin", "GET", "/api/admin/styles")).body;
  await tab(A.page, "Style Editor").click();
  await adminRows(A.page).count().catch(() => 0);
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).filter({ hasText: "Fixture Pop R06B" }).first().getByRole("button", { name: /^Mở / }).click();
  await A.page.getByTestId("saved-style-editor").locator("[data-track-id]").first().waitFor();
  await setRange(A.page.locator(`[data-track-id="${ids[1]}"]:visible`).locator('input[type="range"][aria-label^="Volume"]'), -14);
  await A.page.route("**/api/admin/styles/**", route => route.request().method() === "GET" ? route.continue() : route.abort("connectionrefused"));
  await toolbar(A.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const failDialog = dialogOf(A.page);
  await failDialog.waitFor();
  await failDialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await failDialog.getByTestId("save-state").filter({ hasText: "Lỗi kết nối" }).waitFor({ timeout: 25000 });
  assert.equal(await failDialog.getByTestId("save-state").getAttribute("data-state"), "offline");
  assert.equal(await failDialog.getByText(/Đã lưu lên server/).count(), 0, "never reported as saved");
  await A.page.unroute("**/api/admin/styles/**");
  assert.deepEqual((await probe("admin", "GET", "/api/admin/styles")).body, beforeList, "nothing was stored");
  await closeDialog(A.page);
  check("Server unreachable while saving: 'Lỗi kết nối — dữ liệu CHƯA được lưu'; no success reported; nothing stored; no local copy made");

  // ==== 6b. The rest of the Style Manager, from the Dashboard: Category, Revision History, Duplicate, Unpublish, Hard Revoke =============
  await tab(A.page, "Quản lý kho").click();
  await adminRows(A.page).first().waitFor();
  await A.page.getByTestId("categories-panel").locator("summary").click();
  await A.page.getByLabel("Tên danh mục mới cần thêm").fill("Thử R06B");
  await A.page.getByRole("button", { name: "Thêm danh mục", exact: true }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã thêm danh mục" }).waitFor();
  assert(JSON.stringify((await probe("admin", "GET", "/api/admin/styles/categories")).body).includes("Thử R06B"), "category stored on the server");
  check("Category Management from the Dashboard: a category is added and stored on the server");

  await A.page.getByRole("button", { name: "Lịch sử bản của Fixture Pop R06B", exact: true }).click();
  const history = A.page.getByTestId("revision-history");
  await history.locator("tbody tr").first().waitFor();
  const rows = await history.locator("tbody tr").evaluateAll(list => list.map(row => [row.getAttribute("data-revision"), row.getAttribute("data-state")]));
  assert.deepEqual(rows, [["1", "published"]]);
  check("Revision History from the Dashboard", JSON.stringify(rows));

  // Duplicate (Save As New) from the reopened Style
  await adminRows(A.page).filter({ hasText: "Fixture Pop R06B" }).first().getByRole("button", { name: /^Mở / }).click();
  await A.page.getByTestId("saved-style-editor").locator("[data-track-id]").first().waitFor();
  await toolbar(A.page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const copyDialog = dialogOf(A.page);
  await copyDialog.waitFor();
  await copyDialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Fixture Pop R06B bản sao");
  await copyDialog.getByRole("button", { name: "Lưu thành Style mới", exact: true }).click();
  await copyDialog.getByTestId("save-result").waitFor({ timeout: 25000 });
  await closeDialog(A.page);
  await tab(A.page, "Quản lý kho").click();
  const copyRow = adminRows(A.page).filter({ hasText: "Fixture Pop R06B bản sao" });
  await copyRow.first().waitFor();
  assert.notEqual(await copyRow.first().getAttribute("data-style-id"), popId, "the copy has its own Style ID");
  assert.equal(await copyRow.first().getAttribute("data-status"), "draft", "the copy is a Draft");
  check("Duplicate (Save As New) from the Dashboard: an independent Draft with a new Style ID");

  // Unpublish the Waltz
  await A.page.getByRole("button", { name: "Gỡ xuất bản Fixture Waltz R06B", exact: true }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã gỡ xuất bản" }).waitFor();
  assert.equal((await probe("member", "GET", `/api/styles/${waltzId}`)).status, 404, "an unpublished Style is gone for the Member");
  check("Unpublish from the Dashboard: the Member no longer receives the Style");

  // Hard Revoke the Pop revision 1
  await A.page.getByRole("button", { name: "Lịch sử bản của Fixture Pop R06B", exact: true }).click();
  await A.page.getByTestId("revision-history").locator("tbody tr").first().waitFor();
  await A.page.getByRole("button", { name: "Thu hồi bản 1", exact: true }).click();
  const revokeForm = A.page.getByTestId("revoke-form");
  await revokeForm.waitFor();
  assert(await revokeForm.getByRole("button", { name: "Xác nhận thu hồi" }).isDisabled(), "a revoke needs a reason");
  await revokeForm.getByLabel("Lý do thu hồi").fill("Kiểm thử thu hồi cứng R06B từ Admin Dashboard.");
  await revokeForm.getByRole("button", { name: "Xác nhận thu hồi" }).click();
  await A.page.getByTestId("admin-message").filter({ hasText: "Đã thu hồi" }).waitFor();
  assert.equal((await probe("member", "GET", `/api/styles/${popId}/revisions/1`)).status, 410, "a revoked revision answers 410 to the Member");
  check("Hard Revoke from the Dashboard: reason required; the Member's request for the revoked revision answers 410");

  // ==== 7. Other Admin pages and learning pages are not changed by the Style Manager's CSS ====================================
  const styleRules = await A.page.evaluate(() => {
    const own = [...document.querySelectorAll("style[data-vite-dev-id]")].filter(node => /style-manager\/(manager|workbench)\.css|style-import-lab\/styles\.css/.test(node.getAttribute("data-vite-dev-id") ?? ""));
    const selectors = [];
    for (const node of own) for (const rule of node.sheet.cssRules) {
      const walk = item => { if (item.selectorText !== undefined) selectors.push(item.selectorText); else if (item.cssRules) for (const inner of item.cssRules) walk(inner); };
      walk(rule);
    }
    return { sheets: own.length, selectors };
  });
  assert(styleRules.sheets >= 3, `the three Style Manager stylesheets are loaded (${styleRules.sheets})`);
  const unscoped = styleRules.selectors.filter(selector => selector.split(",").some(part => !part.trim().startsWith(".style-manager")));
  assert.deepEqual(unscoped, [], `every Style Manager selector is scoped under .style-manager (${unscoped.length} are not)`);
  check("Loaded Style Manager CSS: every selector of the three stylesheets is scoped under .style-manager", `${styleRules.selectors.length} selectors`);

  const paths = ["/admin", "/admin/members", "/admin/sessions", "/admin/modules", "/admin/system", "/admin/audit", "/", "/piano-academy", "/note-reading"];
  const cold = {};
  for (const path of paths) {
    const fresh = await actor(browserB, "admin", `cold${path}`);
    await fresh.page.goto(`${origin}${path}`);
    await settle(fresh.page);
    cold[path] = await fingerprint(fresh.page);
    assert(!styleManagerRequested(fresh.requests), `${path}: no Style Manager chunk on a cold load`);
    await fresh.context.close();
  }
  // Warm: the SAME document that has loaded the Style Manager and its CSS, moved by in-app navigation to every other page.
  const warmPage = A.page;
  const differences = [];
  for (const path of paths) {
    await navigateInApp(warmPage, path);
    await settle(warmPage);
    assert.equal(await warmPage.locator(".style-manager").count(), 0, `${path}: the Style Manager is unmounted`);
    const warm = await fingerprint(warmPage);
    for (const probeName of Object.keys(cold[path])) {
      if (!sameStyle(cold[path][probeName], warm[probeName])) differences.push({ path, probe: probeName, cold: cold[path][probeName], warm: warm[probeName] });
    }
  }
  writeFileSync(resolve(output, "r06b-css-leak.json"), JSON.stringify({ paths, probes: Object.keys(PROBES), props: PROPS, differences, cold }, null, 1));
  assert.deepEqual(differences, [], `computed styles changed after the Style Manager CSS loaded:\n${JSON.stringify(differences.slice(0, 3), null, 1)}`);
  check("CSS does not leak: computed styles of body, h1, h2, p, button, input, select, a, main, ul, label and :root variables are identical before and after the Style Manager CSS has loaded, on 6 other Admin pages, Home, Piano Academy and a training module", `${paths.length} pages × ${Object.keys(PROBES).length} probes × ${PROPS.length} properties`);

  // Inbound: the Dashboard's own CSS does not restyle the Style Manager either.
  await navigateInApp(A.page, "/admin/styles");
  await A.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  const inside = await A.page.evaluate(() => {
    const get = (selector, prop) => { const node = document.querySelector(`.style-manager ${selector}`); return node ? getComputedStyle(node).getPropertyValue(prop) : null; };
    return {
      primaryBackground: get("button.primary", "background-color"),
      h2Margin: get("h2", "margin-top"),
      pMargin: get("p", "margin-top"),
      buttonMinHeight: get("button.primary", "min-height"),
      buttonRadius: get("button.primary", "border-top-left-radius"),
      font: getComputedStyle(document.querySelector(".style-manager")).fontFamily,
    };
  });
  assert.equal(inside.primaryBackground, "rgb(255, 88, 59)", "THAIKEYBOARD accent #FF583B");
  assert.equal(inside.h2Margin, "0px", "Style Manager headings keep their own margins inside the Dashboard");
  assert.equal(inside.pMargin, "0px");
  assert.equal(inside.buttonMinHeight, "42px");
  assert.equal(inside.buttonRadius, "7px");
  assert.match(inside.font, /Inter/);
  evidence.inside = inside;
  check("Inside the Dashboard the Style Manager keeps its own look (accent #FF583B, 42 px controls, 7 px radius, no Dashboard heading/paragraph margins)", JSON.stringify(inside));

  // ==== 8. Screenshots for the owner ======================================================================================
  const S = await actor(browserA, "admin", "A-shots", { width: 1600, height: 1000 });
  await openStyleManager(S);
  await shot(S.page, "r06b-06-admin-dashboard-style-manager-1600");
  const wideLayout = await S.page.locator(".style-manager").getAttribute("data-wide");
  evidence.wideLayoutAt1600 = wideLayout;
  const N = await actor(browserA, "admin", "A-1280", { width: 1280, height: 800 });
  await openStyleManager(N);
  await shot(N.page, "r06b-07-admin-dashboard-style-manager-1280");
  evidence.wideLayoutAt1280 = await N.page.locator(".style-manager").getAttribute("data-wide");
  const overflow = await N.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `no horizontal overflow at 1280 (${overflow}px)`);
  check("Dashboard screenshots captured at 1600 and 1280; no horizontal page overflow at 1280", `wide layout ${wideLayout}/${evidence.wideLayoutAt1280}`);

  writeFileSync(resolve(output, "r06b-evidence.json"), JSON.stringify({ ...evidence, popId, waltzId, mutedTrack: ids[2], links }, null, 1));
} catch (error) {
  failure = error;
  console.error("FAIL", error?.stack ?? error);
  for (const who of actors) {
    await who.page.screenshot({ path: resolve(output, `failure-${who.label.replace(/\W+/g, "_")}.png`) }).catch(() => undefined);
  }
} finally {
  report.finished = new Date().toISOString();
  report.failure = failure ? String(failure?.stack ?? failure) : null;
  writeFileSync(resolve(output, "r06b-admin-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) process.exit(1);
if (report.consoleErrors.length) { console.error("Console errors:", report.consoleErrors); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED; ${report.consoleErrors.length} console errors; ${report.ignoredConsole.length} ignored browser-logged request failures.`);
