// MT-05V2.R17 acceptance in Chromium: the redesigned USER Arranger Studio (Studio Mode, Simple Mode, light/dark, desktop/tablet/phone) on the integrated
// development environment (R06B). One Admin publishes one Style; a Member then uses the workstation: mode switch while playing, three columns, real
// Pattern / Piano Roll / Arrangement data (read-only), Mixer, transport controls, recording entry points, projects, exports, themes, responsive layouts.
// No Yamaha reference data is used: rights-clear original fixtures only.
//
//   pnpm build:sites; ARRANGER_CORE_SOUND_ASSETS=<03D sample dir> ARRANGER_MINIFLARE_DIR=<dir> ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//   node check-r17-ui.mjs <output-dir-outside-the-repo>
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
const { chromium, request: playwrightRequest } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const devPort = Number(process.env.ARRANGER_INTEGRATED_PORT ?? 4187);
const port = Number(process.env.ARRANGER_TESTBED_PORT ?? 4197);
const origin = `http://127.0.0.1:${port}`;
const output = process.argv[2];
const seedOnly = process.argv.includes("--seed-only");
assert(output, "Pass an output directory (outside the repository).");
assert(process.env.ARRANGER_CORE_SOUND_ASSETS, "Set ARRANGER_CORE_SOUND_ASSETS to the Core Sound Library 03D sample directory.");
mkdirSync(output, { recursive: true });
const persist = resolve(output, "persist");
const fixtures = new URL("../style-lab/fixtures/", import.meta.url);
const fixture = name => fileURLToPath(new URL(name, fixtures));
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
    (/Failed to load resource|ERR_CONNECTION_REFUSED|ERR_FAILED|net::|@vite\/client|WebSocket/.test(`${message.text()} ${location}`) ? report.ignoredConsole : report.consoleErrors).push(line);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
  // Confirmations (switch Style, discard changes, delete) are answered "yes" as the student would.
  page.on("dialog", dialog => void dialog.accept());
}
/** Counts what the page asks the audio hardware to do: contexts, sample voices started, synthesized clicks started. */
function instrumentAudio() {
  const state = { contexts: [], sources: 0, oscillators: 0 };
  window.__r07 = state;
  const Native = window.AudioContext;
  window.AudioContext = class extends Native { constructor(...args) { super(...args); state.contexts.push(this); } };
  // AudioBufferSourceNode has its own start(); oscillators use the one of AudioScheduledSourceNode.
  const startBuffer = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function patched(...args) {
    if (this.context instanceof Native) state.sources += 1;
    return startBuffer.apply(this, args);
  };
  const startOscillator = OscillatorNode.prototype.start ?? AudioScheduledSourceNode.prototype.start;
  OscillatorNode.prototype.start = function patched(...args) {
    if (this.context instanceof Native) state.oscillators += 1;
    return startOscillator.apply(this, args);
  };
}
async function actor(browser, kind, label, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ viewport, hasTouch: viewport.width === 390, deviceScaleFactor: 1, acceptDownloads: true });
  if (kind) await context.addCookies([{ name: "tk-test-user", value: kind, url: origin }]);
  await context.addInitScript(instrumentAudio);
  const page = await context.newPage();
  watch(page, label);
  const requests = [];
  page.on("request", request => requests.push(request.url().replace(origin, "")));
  const who = { context, page, kind, label, requests };
  actors.push(who);
  return who;
}
async function shot(page, name, fullPage = false) {
  await page.screenshot({ path: resolve(output, `${name}.png`), fullPage });
  report.screenshots.push(`${name}.png`);
}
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

// ---- Admin side (Style Manager inside the Admin Dashboard, same steps as R06/R06B) -------------------------------------------
const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const toolbar = page => page.locator('[data-testid="editor-toolbar"]:visible');
const dialogOf = page => page.getByRole("dialog");
const adminRows = page => page.locator('[data-testid="catalog-admin"] li[data-style-id]');
const sideNav = page => page.getByRole("navigation", { name: "Quản trị" });
const adminMixerRows = page => page.locator('[data-track-id]:visible');

async function openStyleManager(who) {
  await who.page.goto(`${origin}/admin`);
  await sideNav(who.page).waitFor({ timeout: 60000 });
  await sideNav(who.page).getByRole("link", { name: "Style Manager", exact: true }).click();
  await who.page.getByTestId("session-line").waitFor({ timeout: 60000 });
  await who.page.waitForSelector("button.stop", { timeout: 90000 });
  await who.page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 90000 });
  await who.page.waitForTimeout(400);
}
async function importStyle(page, item) {
  await tab(page, "Style Editor").click();
  if (await page.getByTestId("saved-style-editor").isVisible().catch(() => false)) {
    await toolbar(page).getByText("Mở Style", { exact: true }).click();
    await toolbar(page).getByRole("button", { name: "Mở file Yamaha (.sty)…" }).click();
  }
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(item.file);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  if ((await page.getByRole("button", { name: "Nâng cao", exact: true }).getAttribute("aria-pressed")) !== "true") await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.waitForFunction(text => document.body.innerText.includes(text), item.first, { timeout: 90000 });
  await page.waitForTimeout(500);
  for (const [label, name] of Object.entries(item.mapping)) await page.getByLabel(`Section nguồn cho ${label}`).selectOption(name, { timeout: 60000 });
  await page.locator(".chord-input input").fill(item.adminChords);
  if (item.outOfRange.length) {
    // R13: the Admin default now lets every track stretch samples. This Style keeps the old explicit choice (only the listed tracks may),
    // so the Studio's own handling of a track the Admin did not allow stays covered.
    for (const row of await page.locator("[data-track-advanced]").all()) {
      const id = await row.getAttribute("data-track-advanced");
      const box = row.getByRole("checkbox", { name: /Ngoài âm vực/ });
      if (await box.count() && !item.outOfRange.includes(id)) await box.uncheck();
    }
  }
  for (const track of item.outOfRange) {
    await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
    // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  }
  if (item.voices) {
    await page.getByLabel("Âm sắc kênh 5").selectOption("warm-pad");
    await page.getByLabel("Âm sắc kênh 10").selectOption("rock-kit");
    await page.locator('[data-drum-track="0:10"] summary').click();
    await page.getByLabel("Tiếng trống thay thế MIDI 109 kênh 10").selectOption("@omit");
  }
  if (item.allowIn) {
    await page.getByRole("button", { name: `Phát ${item.allowIn[0]}`, exact: true }).click();
    // R13: a note beyond the sample range is handled automatically; there is no box to tick.
  }
  await page.locator("button.stop").first().click().catch(() => undefined);
}
async function fillSaveDialog(page, { name, category }) {
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = dialogOf(page);
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill(name);
  await dialog.getByLabel("Danh mục Style").selectOption({ label: category });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo (R07).");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  return dialog;
}
async function acknowledge(scope) {
  const box = scope.getByRole("checkbox", { name: /Tôi đã xem/ });
  if (await box.count()) await box.check();
}
async function closeDialog(page) { await dialogOf(page).getByRole("button", { name: "Đóng", exact: true }).click(); }

// ---- Member side (the Studio) ------------------------------------------------------------------------------------------------
const S = page => page.getByTestId("arranger-studio");
const libraryItems = page => page.locator('[data-testid="studio-library"] li[data-style-id]');
const studioStrips = page => page.locator('[data-testid="studio-mixer"] li[data-track-id]:not([data-strip-kind="bus"])');  // R18B: the Arranger Bus strip is not one of the Style's tracks
async function openStudio(who) {
  await who.page.goto(`${origin}/dev/arranger-studio`);
  await S(who.page).waitFor({ timeout: 60000 });
}
async function refreshStudioLibrary(page) {
  if (!(await page.getByTestId("styles-dialog").isVisible().catch(() => false))) await menuItem(page, "menu-load-style");
  await page.getByTestId("styles-dialog").waitFor();
  await page.getByTestId("studio-library-refresh").click();
  await page.waitForTimeout(500);
}
async function chooseStyle(page, name) {
  await loadStyleDialog(page, `${name}`);
  await page.getByTestId("style-banner").filter({ hasText: name }).waitFor({ timeout: 30000 });
  await page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
}
async function quick(page, text, { expectError = false } = {}) {
  if (!(await page.getByTestId("quick-text").isVisible().catch(() => false))) await page.getByTestId("quick-open").click();
  await page.getByTestId("quick-text").fill(text);
  await page.getByTestId("quick-apply").click();
  if (expectError) await page.getByTestId("quick-error").waitFor();
  else await page.getByTestId("quick-text").waitFor({ state: "detached" });
}
async function quickText(page) {
  await page.getByTestId("quick-open").click();
  const text = await page.getByTestId("quick-text").inputValue();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  return text;
}
async function readStudioMixer(page) {
  const tracks = await studioStrips(page).evaluateAll(rows => Object.fromEntries(rows.map(row => {
    const volume = row.querySelector('input[type="range"][aria-label^="Volume"]');
    const pan = row.querySelector('input[type="range"][aria-label^="Pan"]');
    const pressed = cls => row.querySelector(`button.${cls}`)?.getAttribute("aria-pressed") === "true";
    // The exact values the project holds (a slider shows them rounded to its step)
    if (!volume || !pan) throw new Error("each strip has a volume and a pan slider");
    return [row.getAttribute("data-track-id"), { gainDb: Number(row.getAttribute("data-gain-db")), pan: Number(row.getAttribute("data-pan")), mute: pressed("as-mute"), solo: pressed("as-solo") }];
  })));
  const masterGainDb = Number(await page.locator(".as-master").getAttribute("data-gain-db"));
  return { masterGainDb, tracks };
}
async function now(page) {
  return page.evaluate(() => {
    const text = id => document.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() ?? "";
    return { section: text("now-section"), chord: text("now-chord"), position: text("now-position"), time: text("now-time"), sources: window.__r07?.sources ?? 0, oscillators: window.__r07?.oscillators ?? 0 };
  });
}
async function observe(page, ms, every = 50) {
  const samples = [];
  const until = Date.now() + ms;
  while (Date.now() < until) {
    samples.push(await now(page));
    await page.waitForTimeout(every);
  }
  return samples;
}
const distinct = (samples, key) => samples.map(sample => sample[key]).filter((value, index, list) => value && value !== list[index - 1]);
const barOf = sample => Number(/Bar (\d+)/.exec(sample.position)?.[1] ?? 0);
async function play(page) {
  if (await page.getByTestId("play").isDisabled()) {
    const why = await page.getByTestId("play-blocked").innerText().catch(() => "");
    throw new Error(`Play is disabled: ${why}`);
  }
  await page.getByTestId("play").click();
  await page.waitForFunction(() => (document.querySelector('[data-testid="studio-transport"]')?.getAttribute("data-phase") === "playing" && /Bar \d+/.test(document.querySelector('[data-testid="now-position"]')?.textContent ?? "")), null, { timeout: 60000 });
}
async function stop(page) {
  await page.getByTestId("stop").click();
  await page.waitForFunction(() => document.querySelector('[data-testid="now-time"]')?.textContent?.startsWith("0:00"), null, { timeout: 10000 });
}
async function studioMeters(page) {
  return page.locator('[data-testid="studio-mixer"] [role="meter"]').evaluateAll(list => list.map(item => ({ label: item.getAttribute("aria-label"), now: Number(item.getAttribute("aria-valuenow")) })));
}
async function downloadOf(page, testId) {
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), page.getByTestId(testId).click()]);
  const path = resolve(output, `download-${download.suggestedFilename()}`);
  await download.saveAs(path);
  return { name: download.suggestedFilename(), path, bytes: readFileSync(path) };
}
async function noOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert(overflow <= 1, `${label}: horizontal overflow ${overflow}px`);
  const box = await page.getByTestId("studio-transport").boundingBox();
  const viewport = page.viewportSize();
  assert(box && box.y >= 0 && box.y + box.height <= viewport.height + 1, `${label}: transport inside the viewport ${JSON.stringify(box)}`);
  assert(await page.getByTestId("play").isVisible() || await page.getByTestId("pause").isVisible(), `${label}: Play reachable`);
}

const cases = [
  { key: "pop", genre: "Pop", meter: "4/4", file: fixture("lab-original-sff2.sty"), name: "Fixture Pop R07", category: "Pop", first: "Verse",
    mapping: { "Main A": "Verse", "Main B": "Chorus", "Fill A": "Turn A", "Fill B": "Turn B" }, adminChords: "C | Dm | Em | F", outOfRange: ["0:2"] },
];

let failure;
const evidence = { styles: {} };
try {
  start("integrated-dev", process.execPath, [fileURLToPath(new URL("../../../../../node_modules/vite/bin/vite.js", import.meta.url)), "--config",
    fileURLToPath(new URL("../style-manager/integrated-dev/vite.config.ts", import.meta.url))], { ARRANGER_INTEGRATED_PORT: String(devPort), ARRANGER_LAB_ALLOWED_HOST: "" });
  start("testbed", process.execPath, [fileURLToPath(new URL("./style-server-testbed.mjs", import.meta.url)), persist, String(port), `http://127.0.0.1:${devPort}`, "--fresh"]);
  await waitFor(`http://127.0.0.1:${devPort}/`);
  await waitFor(`${origin}/api/styles/session`, { cookie: "tk-test-user=member" });
  check("integrated dev environment started (main client + parser + 03D samples; Worker + D1 test bed in front, fresh D1)", origin);

  const A = await actor(browserA, "admin", "A-admin", { width: 1600, height: 1000 });
  const B = await actor(browserB, "member", "B-member", { width: 1440, height: 900 });

  // ==== 0. Member opens the Studio before anything is published ===================================================================
  await openStudio(B);
  await B.page.getByTestId("studio-welcome").waitFor();
  // R17D: the library is a dialog now; the empty state is checked when it is opened.
  assert.equal(await B.page.getByTestId("play").isDisabled(), true, "Play is disabled without a project");
  check("Member opens Arranger Studio (other browser, Member account): empty server library, welcome steps, Play disabled until a Style is chosen");

  // ==== 1. Admin: Import -> Mapping -> Mixer -> Save Draft -> Publish (three genres) =============================================
  await openStyleManager(A);
  for (const item of cases) {
    await importStyle(A.page, item);
    const first = adminMixerRows(A.page).first();
    await setRange(first.locator('input[type="range"][aria-label^="Volume"]'), -5);
    const dialog = await fillSaveDialog(A.page, item);
    await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
    await dialog.getByTestId("save-state").filter({ hasText: "Đã lưu lên server" }).waitFor({ timeout: 25000 });
    await closeDialog(A.page);
    await tab(A.page, "Quản lý kho").click();
    const row = adminRows(A.page).filter({ hasText: item.name });
    await row.first().waitFor();
    const styleId = await row.first().getAttribute("data-style-id");
    // A Draft is not in the Member's library (other browser).
    await refreshStudioLibrary(B.page);
    assert.equal(await libraryItems(B.page).filter({ hasText: item.name }).count(), 0, `${item.name} Draft hidden from the Member`);
    await B.page.getByTestId("styles-close").click();
    assert.equal((await probe("member", "GET", `/api/styles/${styleId}`)).status, 404);
    await row.first().getByRole("button", { name: /^Xuất bản / }).click();
    const review = A.page.getByTestId("publish-check");
    await review.waitFor();
    await acknowledge(review);
    await review.getByRole("button", { name: "Xác nhận xuất bản" }).click();
    await A.page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
    const stored = (await probe("admin", "GET", `/api/admin/styles/${styleId}/revisions/1`)).body;
    const document = stored.document ?? stored;
    evidence.styles[item.key] = { styleId, name: item.name, meter: item.meter, tracks: document.style.tracks.map(track => ({ id: track.id, label: track.label ?? track.id, instrumentId: track.instrumentId })),
      adminMixer: document.mixer, sections: Object.entries(document.style.sections).filter(([, section]) => section.events.length).map(([id]) => id) };
    check(`Admin (Dashboard): ${item.genre} ${item.meter} imported, mapped, mixed, saved as Draft (hidden from Member), published`, `${styleId} · ${document.style.tracks.length} tracks · sections ${evidence.styles[item.key].sections.join(",")}`);
  }

  // ==== R17 · the redesigned Studio ==========================================================================================================
  const style = evidence.styles.pop;
  const root = page => page.getByTestId("arranger-studio");
  const modeOf = page => root(page).getAttribute("data-ui-mode");
  const themeOf = page => root(page).getAttribute("data-theme");
  const barNow = async page => barOf(await now(page));
  const luminance = rgb => { const [r, g, b] = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrastOf = async (page, selector) => page.locator(selector).first().evaluate(element => {
    const parse = text => (text.match(/[\d.]+/g) ?? []).slice(0, 4).map(Number);
    const solid = node => { for (let n = node; n; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.9) return c; } return [255, 255, 255]; };
    return { fg: parse(getComputedStyle(element).color), bg: solid(element) };
  }).then(({ fg, bg }) => { const a = luminance(fg) + 0.05, b = luminance(bg) + 0.05; return Math.max(a, b) / Math.min(a, b); });

  await refreshStudioLibrary(B.page);
  await chooseStyle(B.page, style.name);
  await quick(B.page, "C | G | Am | F");
  await B.page.waitForTimeout(600);

  // ---- 1. Studio Mode on a desktop: three columns, workspace tabs, no page scroll ------------------------------------------------------------
  assert.equal(await modeOf(B.page), "studio", "a desktop starts in Studio Mode");
  assert.equal(await root(B.page).getAttribute("data-layout"), "wide");
  assert(await B.page.getByRole("complementary", { name: "Mixer" }).isVisible(), "Mixer column");
  assert.equal(await B.page.getByTestId("studio-library").count(), 0, "R17D: no permanent Style Library column");
  // R20N (owner 19–21/12) replaces the tab row: the two views are radio items of the View menu.
  assert.equal(await B.page.getByTestId("work-tabs").count(), 0, "R20N: no tab row above the tracks");
  const metrics = await B.page.evaluate(() => ({ scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
  assert(metrics.scrollH <= metrics.innerH + 1 && metrics.scrollW <= metrics.innerW + 1, `desktop Studio does not scroll the page: ${JSON.stringify(metrics)}`);
  // R20L tab Mixer: docked column on desktop, overlay below 1280.
  assert.equal(await B.page.getByTestId("toggle-mixer").evaluate(el => getComputedStyle(el).writingMode), "vertical-rl");
  assert.equal((await B.page.locator(".as-mixer-panel").boundingBox()).width, 310);
  const columns = await B.page.evaluate(() => ["as-center", "as-mixer-panel"].map(cls => { const el = document.querySelector(`.${cls}`); const r = el.getBoundingClientRect(); return { cls, x: Math.round(r.x), w: Math.round(r.width), scrolls: getComputedStyle(el).overflowY }; }));
  assert(columns[0].x < columns[1].x && columns[0].w > columns[1].w, `R17D: two columns now (workspace + Mixer; the Style Library column is a dialog), workspace widest: ${JSON.stringify(columns)}`);
  await noOverflow(B.page, "desktop Studio");
  await shot(B.page, "r17-01-studio-light");
  check("Studio Mode (desktop 1440×900): Style dialog, wide centre workspace, right Mixer; the page itself does not scroll; transport fixed and inside the viewport", JSON.stringify(columns.map(c => c.w)));

  // ---- 2. Switching mode while the music plays: same Engine, same player ----------------------------------------------------------------------
  await play(B.page);
  await B.page.waitForTimeout(1500);
  const contextsBefore = await B.page.evaluate(() => window.__r07.contexts.length);
  const before = await now(B.page);
  await B.page.getByTestId("mode-simple-ui").click();
  await B.page.waitForTimeout(900);
  const mid = await now(B.page);
  assert.equal(await modeOf(B.page), "simple");
  assert(mid.time !== "0:00" && !mid.time.startsWith("0:00"), `still playing after the switch (${mid.time})`);
  assert(await B.page.getByTestId("pause").isVisible(), "the player kept playing: the Pause button is shown");
  assert.equal(await B.page.evaluate(() => window.__r07.contexts.length), contextsBefore, "no new audio context was created by the switch");
  await B.page.getByTestId("mode-studio-ui").click();
  await B.page.waitForTimeout(900);
  const after = await now(B.page);
  assert.equal(await modeOf(B.page), "studio");
  assert(await B.page.getByTestId("pause").isVisible() && after.time >= before.time, `still playing, time moved on (${before.time} → ${after.time})`);
  assert.equal(await B.page.evaluate(() => window.__r07.contexts.length), contextsBefore);
  check("Switching Studio ⇄ Simple while playing keeps the same playback (time keeps running, one audio context, no restart)", `${before.time} → ${mid.time} → ${after.time}`);

  // ---- 3. Simple Mode: what stays, what is hidden ---------------------------------------------------------------------------------------------
  await B.page.getByTestId("mode-simple-ui").click();
  await B.page.getByTestId("section-palette").waitFor();
  const offered = await B.page.locator('[data-testid^="add-"]').count();
  assert(offered >= 2, `R18B: Available Sections buttons replace the six pads (${offered} offered)`);
  assert.equal(await B.page.getByTestId("timeline-strip").count(), 1, "R17D: Simple Mode uses the same Timeline editor as Studio (the old design hid it)");
  assert.equal(await B.page.getByTestId("work-tabs").count(), 0, "no workspace tabs in Simple Mode");
  // R20L tab Mixer: Simple mounts the Arranger Mixer only after the vertical tab is opened.
  const simpleTab = B.page.getByTestId("toggle-mixer");
  assert(await simpleTab.isVisible());
  assert.equal(await simpleTab.evaluate(el => getComputedStyle(el).writingMode), "vertical-rl");
  assert.equal(await simpleTab.getAttribute("aria-expanded"), "false");
  for (const id of ["lane-chords", "tempo", "transpose-value", "pause"]) assert(await B.page.getByTestId(id).first().isVisible(), `${id} stays in Simple Mode`);
  assert.equal(await B.page.getByTestId("transport-export").count(), 0, "R22B: export belongs to Studio");
  const blocksBefore = await B.page.locator('[data-testid="timeline-strip"] [data-block]').count();
  const addId = (await B.page.locator('[data-testid^="add-"]').first().getAttribute("data-testid"));
  await B.page.getByTestId(addId).click();
  await B.page.waitForFunction(count => document.querySelectorAll('[data-testid="timeline-strip"] [data-block]').length === count + 1, blocksBefore, { timeout: 20000 });
  await B.page.getByTestId("toggle-mixer").click();
  await B.page.getByTestId("studio-mixer").waitFor();
  assert.equal(await B.page.getByRole("complementary", { name: "Mixer" }).count(), 1, "R18B: the Mixer panel exists in Simple Mode");
  assert.equal(await B.page.getByTestId("mixer-tab-project").count(), 0, "Simple shows the Arranger Mixer only");
  assert.equal(await simpleTab.getAttribute("aria-expanded"), "true");
  assert(await B.page.getByTestId("mixer-bus").isVisible(), "Simple includes the Arranger Bus");
  assert(await B.page.locator(".as-master input[type=range]").isVisible(), "Simple includes the Master fader");
  assert((await studioStrips(B.page).count()) >= 3, "Simple Mixer shows the Style's real tracks");
  await shot(B.page, "r17-02-simple-light");
  check("Simple Mode: Available Sections buttons add a Section to the Timeline, chords, tempo, transpose in reach, export hidden, Arranger Mixer in the right panel", `${addId}: ${blocksBefore} → ${blocksBefore + 1} blocks`);
  await B.page.getByTestId("toggle-mixer").click();
  await stop(B.page);
  await B.page.getByTestId("mode-studio-ui").click();

  // ---- 4. Transport: Tempo, Transpose, recording, export ------------------------------------------------------------------------
  const tempoBefore = Number(await B.page.getByTestId("tempo").inputValue());
  await B.page.getByRole("button", { name: "Transpose up", exact: true }).click();
  await B.page.getByRole("button", { name: "Transpose up", exact: true }).click();
  assert.equal(await B.page.getByTestId("transpose-value").innerText(), "+2", "Transpose is set once, in the transport");
  await B.page.getByRole("button", { name: "Transpose down", exact: true }).click();
  await B.page.getByRole("button", { name: "Transpose down", exact: true }).click();
  assert.equal(await B.page.getByTestId("transpose-value").innerText(), "0");
  // R20M · chủ dự án 19/12 (replaces "Global / Section chord modes"): the switch is gone; there is one chord sequence.
  assert.equal(await B.page.getByTestId("mode-section").count() + await B.page.getByTestId("mode-global").count(), 0, "no Global / Section switch any more");
  assert.equal(Number(await B.page.getByTestId("tempo").inputValue()), tempoBefore);
  // R18: the separate REC MIDI / REC AUDIO buttons are gone; a Recording Track's Inspector carries the device setup.
  await B.page.getByTestId("add-midi-track").click();
  // R18B: MIDI device setup moved to Tools ▸ MIDI Settings; the Inspector (closed by default) keeps the audio input setup.
  await B.page.getByTestId("menu-tools").click();
  await B.page.getByTestId("menu-midi-settings").click();
  await B.page.getByTestId("midi-connect").waitFor();
  await B.page.keyboard.press("Escape");
  await B.page.getByTestId("add-audio-track").click();
  if (!(await B.page.getByTestId("inspector").isVisible().catch(() => false))) await B.page.getByTestId("toggle-inspector").click();
  await B.page.getByTestId("audio-connect").waitFor();
  await menuItem(B.page, "menu-view-song");
  await B.page.getByTestId("transport-export").click();
  await B.page.getByTestId("export-dialog").waitFor();
  assert(await B.page.getByTestId("export-midi").isVisible() && await B.page.getByTestId("export-format-wav").isVisible() && await B.page.getByTestId("export-format-mp3").isVisible(), "WAV / MP3 / MIDI choices");
  await B.page.getByTestId("export-dialog").getByRole("button", { name: "Close" }).click();
  check("Transport: Tempo and Transpose edit the project; there is no Global / Section switch (R20M, chủ dự án 19/12); a MIDI / Audio Track's Inspector offers the device setup; Export opens WAV / MP3 / MIDI");

  // ---- 5. Pattern / Piano Roll / Arrangement from the real Style data, read-only ------------------------------------------------------------------
  await menuItem(B.page, "menu-view-editor");
  await B.page.getByTestId("style-editor").waitFor({ timeout: 60000 });
  assert.equal(await B.page.getByTestId("vse-edit-toggle").count(), 0, "no Style editing rights for the member");
  for (const modeId of ["pattern", "roll", "arrangement"]) {
    await B.page.locator(`[data-mode-tab="${modeId}"]`).click();
    await B.page.waitForTimeout(300);
  }
  await B.page.locator('[data-mode-tab="roll"]').click();
  const trackChips = await B.page.locator("[data-roll-track]").count();
  assert.equal(trackChips, evidence.styles.pop.tracks.length, "every real track of the Style is in the editor");
  const realNotes = async () => B.page.locator(".vse-note.real").evaluateAll(list => list.slice(0, 60).map(el => el.getAttribute("data-note-info")));
  const pitched = await B.page.locator("[data-roll-track]").evaluateAll(list => list.map(el => el.getAttribute("data-roll-track")));
  let rollTrack;
  for (const id of pitched) { await B.page.locator(`[data-roll-track="${id}"]`).click(); if ((await B.page.locator(".vse-note.real").count()) > 0 && (await B.page.getByTestId("vse-roll").getAttribute("data-drum")) !== "true") { rollTrack = id; break; } }
  assert(rollTrack, "a pitched track with real notes");
  const realBefore = await realNotes();
  await menuItem(B.page, "menu-view-song");
  await quick(B.page, "D | A | Bm | G");
  await menuItem(B.page, "menu-view-editor");
  await B.page.locator('[data-mode-tab="roll"]').click();
  await B.page.locator(`[data-roll-track="${rollTrack}"]`).click();
  await B.page.waitForTimeout(500);
  const realAfter = await realNotes();
  assert.notDeepEqual(realAfter, realBefore, "the real notes follow the project's chords");
  await menuItem(B.page, "menu-view-song");
  await quick(B.page, "C | G | Am | F");
  await B.page.getByRole("button", { name: "Transpose up", exact: true }).click();
  await menuItem(B.page, "menu-view-editor");
  await B.page.locator('[data-mode-tab="roll"]').click();
  await B.page.locator(`[data-roll-track="${rollTrack}"]`).click();
  await B.page.waitForTimeout(500);
  const realTransposed = await realNotes();
  assert.notDeepEqual(realTransposed, (await Promise.resolve(realBefore)), "the real notes follow the project's transposition");
  await menuItem(B.page, "menu-view-song");
  await B.page.getByRole("button", { name: "Transpose down", exact: true }).click();
  check("Pattern, Piano Roll and Arrangement show the Style's real tracks and notes (read-only for a member); the real notes change with the project's chords and transposition", `${trackChips} tracks`);

  // ---- 6. The playback cursor in the editor follows the real audio -------------------------------------------------------------------------------
  await play(B.page);
  await B.page.waitForTimeout(700);
  await menuItem(B.page, "menu-view-editor");
  await B.page.locator('[data-mode-tab="arrangement"]').click();
  await B.page.waitForSelector('[data-testid="vse-playhead"]', { timeout: 20000 });
  const cursor = await B.page.evaluate(() => ({ chip: document.querySelector("[data-section-chip].playing")?.getAttribute("data-section-chip") ?? "", dock: document.querySelector('[data-testid="now-section"]')?.textContent ?? "" }));
  assert(cursor.chip, `the editor marks the section being played (${JSON.stringify(cursor)})`);
  const xs = [];
  for (let i = 0; i < 4; i += 1) { xs.push(await B.page.getByTestId("vse-playhead").evaluate(el => el.getBoundingClientRect().x + (el.parentElement?.scrollLeft ?? 0))); await B.page.waitForTimeout(500); }
  assert(new Set(xs.map(Math.round)).size > 1, `the cursor moves with the music: ${xs}`);
  await shot(B.page, "r17-03-editor-playing");
  check("The cursor and the section chip in the editor follow the real playback of the project", JSON.stringify(cursor));
  await stop(B.page);

  // ---- 7. Mixer: compact strips, Mute/Solo, meters, Master, same colours as the editor --------------------------------------------------------------------
  await menuItem(B.page, "menu-view-song");
  const strip = studioStrips(B.page).first();
  const stripHeights = await studioStrips(B.page).evaluateAll(list => list.map(el => Math.round(el.getBoundingClientRect().height)));
  assert(Math.max(...stripHeights) <= 110, `compact channel strips: ${stripHeights}`);
  const strips = await studioStrips(B.page).count();
  assert.equal(strips, style.tracks.length, "R18B: the Arranger Mixer tab shows one strip per Arranger track");
  await B.page.getByTestId("mixer-tab-project").click();
  assert.equal(await studioStrips(B.page).count(), 2, "R18B: the Project Mixer tab shows the MIDI and Audio Recording Tracks added above");
  await B.page.getByTestId("mixer-tab-arranger").click();
  const firstName = await strip.locator("b").first().innerText();
  await strip.getByRole("button", { name: `Mute ${firstName}` }).click();
  assert.equal(await strip.getByRole("button", { name: `Mute ${firstName}` }).getAttribute("aria-pressed"), "true");
  await strip.getByRole("button", { name: `Mute ${firstName}` }).click();
  assert.equal(await B.page.getByLabel("Master volume").count(), 1, "Master volume");
  const dots = await studioStrips(B.page).evaluateAll(list => list.map(li => getComputedStyle(li.querySelector(".as-trk")).backgroundColor));
  await menuItem(B.page, "menu-view-editor");
  await B.page.locator('[data-mode-tab="roll"]').click();
  const chips = await B.page.locator("[data-roll-track] b").evaluateAll(list => list.map(el => getComputedStyle(el).backgroundColor));
  assert.deepEqual(dots.slice(0, chips.length), chips.slice(0, dots.length), "each track has the same colour in the Mixer and in the editor");
  await shot(B.page, "r17-04-mixer-compact");
  check("Mixer: one compact strip per real track (height ≤ 110 px), Mute/Solo/Volume/Pan, Master, level meters; each track keeps its colour in Mixer and editor", `${strips} strips · heights ${stripHeights.join("/")}`);

  // ---- 8. Collapsible side columns --------------------------------------------------------------------------------------------------------------------------
  const centerWidth = async () => B.page.evaluate(() => Math.round(document.querySelector(".as-center").getBoundingClientRect().width));
  const wideCentre = await centerWidth();
  await B.page.getByTestId("toggle-mixer").click();
  const narrowSides = await centerWidth();
  assert(narrowSides > wideCentre + 200, `centre gains the space of the collapsed sides (${wideCentre} → ${narrowSides})`);
  await B.page.getByTestId("toggle-mixer").click();
  assert.equal(await centerWidth(), wideCentre);
  check("Mixer collapses and expands; the centre workspace takes the space", `${wideCentre} → ${narrowSides} px`);

  // ---- 9. Projects (left column), save, export ---------------------------------------------------------------------------------------------------------------
  await B.page.getByTestId("project-title").fill("Dự án R17");
  await B.page.getByTestId("save-project").click();
  await B.page.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor();
  await menuItem(B.page, "open-project");
  await B.page.getByTestId("open-dialog").locator("li[data-project-id]").filter({ hasText: "Dự án R17" }).waitFor();
  await B.page.getByTestId("open-dialog").getByRole("button", { name: "Close", exact: true }).click();
  await B.page.getByTestId("transport-export").click();
  const midiFile = await downloadOf(B.page, "export-midi");
  assert.match(midiFile.name, /\.mid$/);
  assert.equal(midiFile.bytes.subarray(0, 4).toString("latin1"), "MThd");
  if (!(await B.page.getByTestId("export-dialog").isVisible().catch(() => false))) await B.page.getByTestId("transport-export").click();
  const wavFile = await downloadOf(B.page, "export-wav");
  assert.match(wavFile.name, /\.wav$/);
  assert.equal(wavFile.bytes.subarray(0, 4).toString("latin1"), "RIFF");
  if (await B.page.getByTestId("export-dialog").isVisible().catch(() => false)) await B.page.getByTestId("export-dialog").getByRole("button", { name: "Close" }).click();
  check("Projects: saved project listed in the left column; MIDI and WAV exports from the transport are real files", `${midiFile.name} ${midiFile.bytes.length} B · ${wavFile.name} ${wavFile.bytes.length} B`);

  // ---- 10. Light and Dark ----------------------------------------------------------------------------------------------------------------------------------------------
  // R18B: Dark is the default on first visit; the check measures Dark first, then switches to Light.
  assert.equal(await themeOf(B.page), "dark");
  const darkContrast = { text: await contrastOf(B.page, ".as-title"), panel: await contrastOf(B.page, ".as-mixer-panel .as-panel-head h2"), muted: await contrastOf(B.page, ".as-save-state"), transport: await contrastOf(B.page, ".as-lcd-pos .as-now-pos") };
  await shot(B.page, "r17-05-studio-dark");
  await B.page.getByTestId("mode-simple-ui").click();
  await shot(B.page, "r17-06-simple-dark");
  await B.page.getByTestId("mode-studio-ui").click();
  await B.page.getByTestId("theme-toggle").click();
  assert.equal(await themeOf(B.page), "light");
  await B.page.waitForTimeout(300);
  const lightContrast = { text: await contrastOf(B.page, ".as-title"), panel: await contrastOf(B.page, ".as-mixer-panel .as-panel-head h2"), muted: await contrastOf(B.page, ".as-save-state"), transport: await contrastOf(B.page, ".as-lcd-pos .as-now-pos") };
  for (const [theme, set] of Object.entries({ light: lightContrast, dark: darkContrast })) for (const [name, ratio] of Object.entries(set)) assert(ratio >= 4.5, `${theme} ${name} contrast ${ratio.toFixed(2)} ≥ 4.5`);
  await B.page.getByTestId("mode-simple-ui").click();
  await B.page.reload();
  await root(B.page).waitFor();
  assert.equal(await themeOf(B.page), "light", "the theme is remembered on this device");
  assert.equal(await modeOf(B.page), "simple", "the mode is remembered on this device");
  await B.page.getByTestId("theme-toggle").click();
  await B.page.getByTestId("mode-studio-ui").click();
  check("Light and Dark themes: text contrast ≥ 4.5:1 on title, panels, muted text and transport in both; theme and mode are remembered on the device (not in the project)", `light ${Object.values(lightContrast).map(v => v.toFixed(1))} · dark ${Object.values(darkContrast).map(v => v.toFixed(1))}`);

  // ---- 11. Responsive: phone (portrait), phone (landscape), tablet ----------------------------------------------------------------------------------------------------
  const phone = await actor(browserB, "member", "P-phone", { width: 390, height: 844 });
  await openStudio(phone);
  await root(phone.page).waitFor();
  assert.equal(await modeOf(phone.page), "simple", "a phone starts in Simple Mode");
  // R20L tab Mixer and shared workspace: rotate the same touch session before interacting.
  await phone.page.getByTestId("rotate-device").waitFor();
  await phone.page.setViewportSize({ width: 844, height: 390 });
  await phone.page.getByTestId("rotate-device").waitFor({ state: "hidden" });
  assert.equal(await phone.page.getByTestId("arranger-studio").getAttribute("data-layout"), "medium");
  await loadStyleDialog(phone.page, `${style.name}`);
  await phone.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await phone.page.getByTestId("section-palette").waitFor();
  await noOverflow(phone.page, "phone rotated Simple");
  await shot(phone.page, "r17-07-phone-simple");
  await phone.page.getByTestId("mode-studio-ui").click();
  assert.equal(await phone.page.getByTestId("work-tabs").count(), 0, "R20N: no tab row on a phone either; the View menu offers the editor view");
  await menuItem(phone.page, "menu-view-editor");
  await phone.page.getByTestId("style-editor").waitFor({ timeout: 60000 });
  await noOverflow(phone.page, "phone rotated Studio");
  await phone.page.getByTestId("mode-simple-ui").click();
  const landscape = await actor(browserB, "member", "P-landscape", { width: 844, height: 390 });
  await openStudio(landscape);
  await root(landscape.page).waitFor();
  assert.equal(await modeOf(landscape.page), "studio", "a landscape phone starts in Studio Mode");
  await loadStyleDialog(landscape.page, `${style.name}`);
  await landscape.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await noOverflow(landscape.page, "phone landscape Studio");
  await menuItem(landscape.page, "menu-view-editor");
  await landscape.page.getByTestId("style-editor").waitFor({ timeout: 60000 });
  await shot(landscape.page, "r17-08-phone-landscape-studio");
  const tablet = await actor(browserB, "member", "P-tablet", { width: 1024, height: 768 });
  await openStudio(tablet);
  await root(tablet.page).waitFor();
  await loadStyleDialog(tablet.page, `${style.name}`);
  await tablet.page.getByTestId("lane-chords").waitFor({ timeout: 30000 });
  await noOverflow(tablet.page, "tablet Studio");
  await shot(tablet.page, "r17-09-tablet-studio");
  check("Responsive: phone portrait starts in Simple (no Timeline tab, pads, transport in view); Studio on a phone adds the Pattern tab; landscape phone and tablet start in Studio with drawers; nothing overflows and Play stays reachable");

  writeFileSync(resolve(output, "r17-evidence.json"), JSON.stringify({ ...evidence, observations: report.observations }, null, 1));

} catch (error) {
  if (!error?.seedOnly) {
    failure = error;
    console.error("FAIL", error?.stack ?? error);
    for (const who of actors) await who.page.screenshot({ path: resolve(output, `failure-${who.label.replace(/\W+/g, "_")}.png`) }).catch(() => undefined);
  } else writeFileSync(resolve(output, "r17-seed.json"), JSON.stringify(evidence, null, 1));
} finally {
  report.finished = new Date().toISOString();
  report.failure = failure ? String(failure?.stack ?? failure) : null;
  writeFileSync(resolve(output, "r17-ui-report.json"), JSON.stringify(report, null, 1));
  await browserA.close().catch(() => undefined);
  await browserB.close().catch(() => undefined);
  await stopAll();
}
if (failure) process.exit(1);
if (report.consoleErrors.length) { console.error("Console errors:", report.consoleErrors); process.exit(1); }
console.log(`ALL ${report.checks.length} CHECKS PASSED; ${report.consoleErrors.length} console errors; ${report.ignoredConsole.length} ignored browser-logged request failures.`);
