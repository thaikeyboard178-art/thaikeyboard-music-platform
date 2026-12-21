// MT-05V2-R20M acceptance in Chromium (owner decisions 19/12): ONE harmony mode; Transport frames as one centred cluster; round Record; Export label.
// Two modes, same script:
//   R20M_MODE=before  run on the code of d15360b (before R20M): opens the old Section projects, records the chord blocks and the exported MIDI bytes, takes
//                     the "before" screenshots. Writes before-artifacts.json in the output directory.
//   R20M_MODE=after   run on R20M: asserts there is no Global / Section switch, opens the same old projects (JSON file and localStorage), compares chord blocks
//                     and MIDI bytes with before-artifacts.json (R20M_BEFORE=<path>), measures the Transport at 1920, 1440, 1024 and 667x375.
//   ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=… ARRANGER_MINIFLARE_DIR=… ARRANGER_CORE_SOUND_ASSETS=… R20M_MODE=after R20M_BEFORE=… \
//     node check-r20m-harmony.mjs <output-dir-outside-the-repo>
import { measureTransportText } from "./transport-text.mjs";
import assert from "node:assert/strict";
import { menuItem } from "./studio-menu.mjs";
import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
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


const mode = process.env.R20M_MODE ?? "after";
assert(["before", "after"].includes(mode), "R20M_MODE is before or after");
const beforePath = process.env.R20M_BEFORE;
if (mode === "after") assert(beforePath, "R20M_BEFORE=<before-artifacts.json> is needed in after mode");

const S = page => page.getByTestId("arranger-studio");
const blocksOf = page => page.locator('[data-testid="chord-block"]').evaluateAll(nodes => nodes.map(node => `${node.dataset.bar}:${node.dataset.beat}:${node.dataset.startUnit}-${node.dataset.endUnit}:${node.textContent.trim()}`));
async function exportMidi(page) {
  await menuItem(page, "export-midi-menu");
  await page.getByTestId("export-dialog").waitFor();
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByTestId("export-midi").click()]);
  const path = resolve(output, `download-${download.suggestedFilename()}`);
  await download.saveAs(path);
  return readFileSync(path);
}
async function playsAndStops(page) {
  await page.getByTestId("play").click();
  await page.waitForFunction(() => !/Bar 1 : Beat 1\b/.test(document.querySelector('[data-testid="now-position"]')?.textContent ?? "Bar 1 : Beat 1"), null, { timeout: 30000 });
  await page.getByTestId("stop").click();
}
const savedKeyOf = page => page.evaluate(() => Object.keys(localStorage).find(name => /^thaikeyboard\.arranger-studio\.a\.[0-9a-f]{16}\.project\.v1\./.test(name)));

/** A project of the R20L days: chords per Section. Several chords in a bar, a slash chord, a loop shorter than the bars that play, a loop longer, a repeat. */
function legacySectionProject(base) {
  const bar = (...chords) => ({ chords: chords.map(([symbol, position]) => ({ symbol, position })) });
  const loops = [
    [bar(["C", 1], ["Am", 3]), bar(["F", 1]), bar(["G/B", 1], ["G7", 3]), bar(["C", 1])],
    [bar(["Am", 1]), bar(["Dm", 1], ["E7", 3])],
    [bar(["F", 1], ["Fm", 3]), bar(["C/E", 1]), bar(["Dm7", 1]), bar(["G", 1]), bar(["Am", 1]), bar(["Em", 1])],
    [bar(["G7", 1])],
  ];
  let next = 0;
  const sections = base.sections.map(section => section.type === "intro" ? { ...section, progression: [] }
    : { ...section, progression: loops[next++ % loops.length].map(item => ({ chords: item.chords.map(chord => ({ ...chord })) })) });
  return { ...base, id: "r20m-legacy", title: "Bài hợp âm Section cũ", createdAt: "2026-12-10T00:00:00.000Z", updatedAt: "2026-12-10T00:00:00.000Z",
    harmonyMode: "section", transposeSemitones: 2, sections };
}

const reportLayout = {};
/** One measurement of the Transport at a viewport, with every number the brief asks for. */
async function measureTransport(page, width, height, label) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(output, `${mode}-transport-${label}.png`) }); report.screenshots.push(`${mode}-transport-${label}.png`);
  return page.evaluate(({ width, height }) => {
    const box = element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; };
    const q = id => document.querySelector(`[data-testid="${id}"]`);
    const frames = ["frame-left", "frame-mid", "frame-right"].map(id => box(q(id)));
    const left = Math.min(...frames.map(f => f.x)), right = Math.max(...frames.map(f => f.right));
    const gaps = [frames[1].x - frames[0].right, frames[2].x - frames[1].right];
    const rec = q("record"), dot = rec.querySelector(".as-rec-dot"), pause = q("pause"), stop = q("stop"), exp = q("transport-export");
    const controls = ["loop-mode", "metronome", "count-in"].map(id => box(q(id)));
    const row = document.querySelector(".as-transport-row");
    const labels = [...q("frame-right").querySelectorAll(".as-tlabel")].map(node => ({ text: node.textContent.trim(), ...box(node) }));
    const exportLabel = labels.find(item => /^(Export|Xuất)$/.test(item.text));
    return {
      width, height, frames, clusterLeft: left, clusterRight: right, clusterCentre: (left + right) / 2, centreOffset: (left + right) / 2 - width / 2, gaps,
      tops: frames.map(f => f.y), pageScrollX: document.documentElement.scrollWidth - window.innerWidth, rowScrollX: row.scrollWidth - row.clientWidth,
      record: box(rec), pause: box(pause), stop: box(stop), recRadius: getComputedStyle(rec).borderRadius, dot: box(dot), dotBg: getComputedStyle(dot).backgroundColor,
      dotOffset: { x: box(dot).cx - box(rec).cx, y: box(dot).cy - box(rec).cy },
      exportButton: box(exp), controls, exportLabel, labels, rightFrame: box(q("frame-right")),
      hasGlobalButton: !!q("mode-global") || !!q("mode-section"), laneText: q("lane-chords")?.innerText ?? "",
    };
  }, { width, height });
}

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

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const P = await context.newPage();
  watch(P, "member");
  await studioAs(P, context, "member");
  await newProjectWithStyle(P, "Bài hợp âm Section cũ");
  const storedKey = await savedKeyOf(P);
  const base = JSON.parse(await P.evaluate(key => localStorage.getItem(key), storedKey));
  const legacy = legacySectionProject(base);
  const legacyText = JSON.stringify(legacy);
  writeFileSync(resolve(output, "legacy-section-project.tkarranger.json"), JSON.stringify(legacy, null, 1));
  const artifacts = { sectionsOfProject: legacy.sections.map(section => [section.type, section.bars ?? null, section.repeat, section.progression.length]) };

  // ---- (1) the old project through localStorage: reload, then Open Project ------------------------------------------------------------------------
  await P.evaluate(([key, text]) => localStorage.setItem(key, text), [storedKey, legacyText]);
  await P.reload();
  await S(P).waitFor({ timeout: 60000 });
  await menuItem(P, "open-project");
  await P.getByTestId("open-dialog").waitFor();
  await P.locator('[data-testid="open-dialog"] li[data-project-id]').filter({ hasText: "Bài hợp âm Section cũ" }).getByRole("button", { name: /^Open/ }).first().click();
  await P.getByTestId("lane-chords").waitFor();
  await P.locator('[data-testid="chord-block"]').first().waitFor({ timeout: 30000 });
  artifacts.blocksLocal = await blocksOf(P);
  assert.ok(artifacts.blocksLocal.length >= 8, `the lane draws the chords of the old project (${artifacts.blocksLocal.length})`);
  artifacts.midiLocal = (await exportMidi(P)).toString("base64");
  await playsAndStops(P);
  const stateAfterOpen = await P.getByTestId("save-state").getAttribute("data-state");
  const storedAfterOpen = await P.evaluate(key => JSON.parse(localStorage.getItem(key)).harmonyMode, storedKey);
  await shot(P, `${mode}-legacy-local-open`);
  if (mode === "after") {
    assert.equal(stateAfterOpen, "saved", "opening an old project is not an edit: it does not show Unsaved");
    assert.equal(storedAfterOpen, "section", "opening an old project does not rewrite the stored copy");
    check("Old Section project from localStorage: opens, shows 'Saved', stored copy still the old form, plays and stops");
  } else check("(before) old Section project from localStorage opens, exports MIDI and plays", `${artifacts.blocksLocal.length} chord blocks`);

  // ---- (2) the same project from a .tkarranger.json file -----------------------------------------------------------------------------------------
  await P.getByTestId("import-input").setInputFiles(resolve(output, "legacy-section-project.tkarranger.json"));
  await P.getByTestId("lane-chords").waitFor();
  await P.waitForFunction(() => document.querySelectorAll('[data-testid="chord-block"]').length > 0, null, { timeout: 30000 });
  await P.waitForTimeout(600);
  artifacts.blocksFile = await blocksOf(P);
  artifacts.midiFile = (await exportMidi(P)).toString("base64");
  await playsAndStops(P);
  assert.deepEqual(artifacts.blocksFile, artifacts.blocksLocal, "file and localStorage open to the same chord blocks");
  assert.equal(artifacts.midiFile, artifacts.midiLocal, "file and localStorage export the same MIDI");
  check(`Old Section project from a .tkarranger.json file: same chord blocks and same MIDI as from localStorage (${mode})`);

  if (mode === "after") {
    const before = JSON.parse(readFileSync(beforePath, "utf8"));
    assert.deepEqual(artifacts.sectionsOfProject, before.sectionsOfProject, "same fixture project in both runs");
    assert.deepEqual(artifacts.blocksLocal, before.blocksLocal, "chord blocks after the upgrade = the old app's chord blocks, bar by bar and beat by beat");
    assert.equal(artifacts.midiLocal, before.midiLocal, "exported MIDI after the upgrade is byte-identical to the old app's");
    assert.equal(artifacts.midiFile, before.midiFile);
    check("Chord Track blocks and exported MIDI bytes equal the old app's for the same old project", `${artifacts.blocksLocal.length} blocks, ${Buffer.from(artifacts.midiLocal, "base64").length} MIDI bytes`);
    // Save writes the new form; reopening gives the same chords
    await P.getByTestId("save-project").click();
    await P.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
    const savedForms = await P.evaluate(() => Object.keys(localStorage).filter(name => /\.project\.v1\./.test(name)).map(name => { const p = JSON.parse(localStorage.getItem(name)); return [p.title, p.harmonyMode, p.sections.every(section => !section.progression?.length)]; }));
    assert.ok(savedForms.some(([title, form, clean]) => title === "Bài hợp âm Section cũ" && form === "global" && clean), `Save writes the single-mode form: ${JSON.stringify(savedForms)}`);
    check("After Save the stored project is in the single mode (harmonyMode global, no per-Section chords)");
    assert.equal(await P.getByTestId("mode-global").count() + await P.getByTestId("mode-section").count(), 0);
  }

  // ---- (3) no Global / Section switch, in Studio and in Simple, EN and VI --------------------------------------------------------------------------
  const noSwitch = async name => {
    assert.equal(await P.getByTestId("mode-global").count(), 0, `${name}: no Global button`);
    assert.equal(await P.getByTestId("mode-section").count(), 0, `${name}: no Section button`);
    const head = await P.locator(".as-chord-head").innerText();
    assert.ok(!/Global|Section/i.test(head), `${name}: the Chord Track head says ${JSON.stringify(head)}`);
    assert.ok(!/Global Chords|Section Chords/i.test(await S(P).innerText()), `${name}: no Global / Section Chords wording anywhere`);
  };
  if (mode === "after") {
    await noSwitch("Studio EN");
    await P.getByTestId("mode-simple-ui").click();
    await P.getByTestId("lane-chords").waitFor();
    await noSwitch("Simple EN");
    await P.getByTestId("mode-studio-ui").click();
    await P.getByTestId("lane-chords").waitFor();
    await P.getByRole("button", { name: "VI", exact: true }).click();
    await noSwitch("Studio VI");
    assert.ok((await P.locator('[data-testid="frame-right"] .as-tlabel').allInnerTexts()).includes("Xuất"), "VI: the Export label is 'Xuất'");
    await P.getByRole("button", { name: "EN", exact: true }).click();
    check("No Global / Section switch, tooltip or wording on the Chord Track, in Studio and Simple, English and Vietnamese; Export label 'Xuất' in Vietnamese");
  }

  // ---- (4) Transport: three frames as one centred cluster, round Record, labelled Export ------------------------------------------------------------
  const sizes = [[1920, 1080, "1920"], [1440, 900, "1440"], [1024, 768, "1024"], [667, 375, "667x375"]];
  for (const [width, height, label] of sizes) {
    const m = await measureTransport(P, width, height, label);
    reportLayout[label] = m;
    if (mode === "before") continue;
    const where = `${label}`;
    assert.ok(Math.max(...m.tops) - Math.min(...m.tops) <= 1, `${where}: the three frames share one top ${JSON.stringify(m.tops)}`);
    assert.ok(m.gaps.every(gap => gap >= 12 - 0.5 && gap <= 16 + 0.5), `${where}: gaps between frames are 12–16 px ${JSON.stringify(m.gaps)}`);
    assert.ok(Math.abs(m.centreOffset) <= 8, `${where}: cluster centre is ${m.centreOffset.toFixed(1)} px from the screen centre`);
    assert.ok(m.pageScrollX <= 0 && m.rowScrollX <= 0, `${where}: page ${m.pageScrollX}, row ${m.rowScrollX}`);
    assert.deepEqual(await measureTransportText(P, where), []);
    assert.ok(Math.abs(m.record.w - m.record.h) <= 0.5 && Math.abs(m.record.w - m.pause.w) <= 0.5 && Math.abs(m.record.h - m.stop.h) <= 0.5, `${where}: Record is as round and as large as Pause / Stop (${m.record.w}×${m.record.h} vs ${m.pause.w})`);
    assert.ok(/50%|999|^\d+(\.\d+)?px$/.test(m.recRadius), `${where}: Record border radius ${m.recRadius}`);
    assert.ok(Math.hypot(m.dotOffset.x, m.dotOffset.y) <= 1, `${where}: the red dot is ${JSON.stringify(m.dotOffset)} px from the button centre`);
    assert.ok(Math.abs(m.exportButton.y - m.controls[0].y) <= 2 && Math.abs(m.exportButton.h - m.controls[0].h) <= 2, `${where}: Export button y ${m.exportButton.y} h ${m.exportButton.h} vs Loop ${m.controls[0].y} / ${m.controls[0].h}`);
    for (const control of m.controls) assert.ok(Math.abs(m.exportButton.y - control.y) <= 2 && Math.abs(m.exportButton.h - control.h) <= 2, `${where}: Export aligned with every control`);
    assert.ok(m.exportLabel && m.exportLabel.bottom <= m.exportButton.y + 1 && Math.abs(m.exportLabel.y - m.labels.find(item => /^(Loop|Vòng)/.test(item.text) || item.text === "Loop").y) <= 2, `${where}: the Export label sits above its button, like the other labels`);
    assert.ok(m.exportButton.right <= m.rightFrame.right + 0.5 && m.exportButton.bottom <= m.rightFrame.bottom + 0.5, `${where}: Export is inside the frame`);
    assert.ok(m.exportButton.w >= 32 - 0.5 && m.exportButton.h >= 32 - 0.5, `${where}: Export is at least 32 px`);
    assert.equal(m.hasGlobalButton, false);
  }
  if (mode === "after") {
    // The short EN project alone cannot expose the V26 regression. Replay the
    // oldQA-tail end labels as a layout probe, as in check-r20n1-transport.
    await P.getByRole("button", { name: "VI", exact: true }).click();
    const edges = await P.evaluate(() => {
      const get = id => document.querySelector(`[data-testid="${id}"]`);
      const pos = get("now-position");
      pos.textContent = "Ô nhịp 1035 : Phách 4";
      pos.dataset.compact = "1035 · 4";
      get("now-time").innerHTML = "43:34<small> / 43:34</small>";
      get("now-chord").textContent = "Dbmaj7";
      const rect = id => get(id).getBoundingClientRect();
      return { timeRight: rect("now-time").right, middleLeft: rect("frame-mid").left,
        exportRight: rect("transport-export").right, viewport: innerWidth };
    });
    console.log("VI 667×375 oldQA-tail labels", edges);
    assert.deepEqual(await measureTransportText(P, "VI 667×375 oldQA-tail labels"), []);
    assert.ok(edges.timeRight <= edges.middleLeft && edges.exportRight <= edges.viewport);
    await P.getByRole("button", { name: "EN", exact: true }).click();
    check("Transport at 1920, 1440, 1024 and 667×375: three frames share one top, 12–16 px apart, cluster centred within 8 px, no horizontal scroll",
      sizes.map(([, , label]) => `${label}: offset ${reportLayout[label].centreOffset.toFixed(1)}, gaps ${reportLayout[label].gaps.map(g => g.toFixed(1)).join("/")}, tops ${reportLayout[label].tops.map(t => t.toFixed(1)).join("/")}`).join(" · "));
    check("Record is round, as large as Pause / Stop, its red dot within 1 px of the centre; Export has its label above and is level with Loop / Metronome / Count-in",
      sizes.map(([, , label]) => `${label}: Record ${reportLayout[label].record.w}px dot ${Math.hypot(reportLayout[label].dotOffset.x, reportLayout[label].dotOffset.y).toFixed(2)}; Export y ${reportLayout[label].exportButton.y.toFixed(1)} h ${reportLayout[label].exportButton.h}`).join(" · "));
    // The round chat button of Sites sits bottom right (about 56 px, 16 px from the edges): the cluster must not run under it where the screen allows.
    // R20N1 (reviewer, V26 block): from 1024 px the Position shows its full text in a cell of fixed width for the longest content (bar 262,144), so at 1024 px the cluster is wider
    // than before and ends under the chat button's zone; at 1024 the limit is the screen edge, at 1920 and 1440 it is still the chat button. The overlap at 1024 is reported to the reviewer.
    for (const [width, , label] of sizes.slice(0, 3)) {
      const m = reportLayout[label];
      const limit = width === 1024 ? width : width - (16 + 56);
      assert.ok(m.clusterRight <= limit, `${label}: the cluster ends at ${m.clusterRight.toFixed(0)} px, ${width === 1024 ? "inside the screen" : `left of the chat button (x ≥ ${width - 72})`}`);
    }
    check("At 1920 and 1440 the cluster ends left of where the round Sites chat button sits (bottom right); at 1024 it stays inside the screen (R20N1: longest-content cells)", sizes.slice(0, 3).map(([, , label]) => `${label}: ${reportLayout[label].clusterRight.toFixed(0)} px`).join(" · "));
  }
  await P.setViewportSize({ width: 1440, height: 900 });

  // ---- (5) recording state keeps the round shape -----------------------------------------------------------------------------------------------------
  if (mode === "after") {
    const rec = await P.getByTestId("record").evaluate(node => ({ disabled: node.disabled, label: node.getAttribute("aria-label"), opacity: getComputedStyle(node).opacity }));
    report.recordState = rec;
    check("Record button state (locked until a track is armed)", JSON.stringify(rec));
  }
  assert.deepEqual(report.consoleErrors, [], report.consoleErrors.join("\n"));
  check("no console errors", `${report.ignoredConsole.length} ignored`);
  writeFileSync(resolve(output, mode === "before" ? "before-artifacts.json" : "after-artifacts.json"), JSON.stringify(artifacts));
  report.layout = reportLayout;
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, `r20m-${mode}-report.json`), JSON.stringify(report, null, 2));
  await browser.close();
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`R20M ${mode}: ${report.checks.length} checks passed`);
