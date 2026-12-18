// MT-05V2-R20M1 acceptance in Chromium (blocker of V25): a 1,035-bar Section project opens with ONE harmony source. Copy of the R20M harness (same publish/open steps).
// (R20M header kept below for the harness:) MT-05V2-R20M acceptance in Chromium (owner decisions 19/12): ONE harmony mode; Transport frames as one centred cluster; round Record; Export label.
// Two modes, same script:
//   R20M_MODE=before  run on the code of d15360b (before R20M): opens the old Section projects, records the chord blocks and the exported MIDI bytes, takes
//                     the "before" screenshots. Writes before-artifacts.json in the output directory.
//   R20M_MODE=after   run on R20M: asserts there is no Global / Section switch, opens the same old projects (JSON file and localStorage), compares chord blocks
//                     and MIDI bytes with before-artifacts.json (R20M_BEFORE=<path>), measures the Transport at 1920, 1440, 1024 and 667x375.
//   ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=… ARRANGER_MINIFLARE_DIR=… ARRANGER_CORE_SOUND_ASSETS=… R20M_MODE=after R20M_BEFORE=… \
//     node check-r20m-harmony.mjs <output-dir-outside-the-repo>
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

const SIZE = { intro: 1, fill: 1, outro: 1 };
/** The project the independent check made on V24: Main A 64×16, Fill A, Main A 3, Fill B, Main B 6 = 1,035 bars (the published fixture Style has no Intro/Outro, so every bar has harmony). */
function longSectionProject(base) {
  const bar = (...chords) => ({ chords: chords.map(([symbol, position]) => ({ symbol, position })) });
  const loop = (...symbols) => symbols.map(symbol => bar([symbol, 1]));
  const make = (id, type, bars, repeat, progression) => ({ id, type, ...(bars ? { bars } : {}), repeat, progression });
  const sections = [
    make("s-main-a", "main-a", 64, 16, loop("F", "G", "Am", "F")),
    make("s-fill-a", "fill-a", 0, 1, loop("Bb")),
    make("s-main-a2", "main-a", 3, 1, loop("Em", "Am", "Dm")),
    make("s-fill-b", "fill-b", 0, 1, loop("G7")),
    make("s-main-b", "main-b", 6, 1, loop("C", "Am", "F", "G7")),
  ];
  // the chords the OLD Section rules play at every harmonic bar, in song order (Intro has none)
  const expected = [];
  for (const section of sections) {
    const bars = section.bars ?? SIZE.fill;
    for (let pass = 0; pass < section.repeat; pass += 1) for (let at = 0; at < bars; at += 1) expected.push(section.progression[at % section.progression.length].chords[0].symbol);
  }
  const project = { ...base, id: "r20m1-long", title: "Bài dài 1.035 ô", createdAt: "2026-12-18T00:00:00.000Z", updatedAt: "2026-12-18T00:00:00.000Z", harmonyMode: "section", transposeSemitones: 0,
    globalProgression: loop("C", "Dm", "Em", "F"), sections };
  return { project, expected };
}

const blockAt = (page, bar) => page.locator(`[data-testid="chord-block"][data-bar="${bar}"][data-beat="1"]`).first().evaluate(node => node.textContent.trim()).catch(() => undefined);
const positionOf = async page => { const text = (await page.getByTestId("now-position").textContent()) ?? ""; const m = /Bar (\d+)/.exec(text); return m ? Number(m[1]) : NaN; };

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
  await newProjectWithStyle(P, "Bài dài 1.035 ô");
  const storedKey = await savedKeyOf(P);
  const base = JSON.parse(await P.evaluate(key => localStorage.getItem(key), storedKey));
  const { project, expected } = longSectionProject(base);
  assert.equal(expected.length, 1035, "the project has 1,035 harmonic bars");
  writeFileSync(resolve(output, "long-section-project.tkarranger.json"), JSON.stringify(project, null, 1));
  await P.evaluate(([key, text]) => localStorage.setItem(key, text), [storedKey, JSON.stringify(project)]);
  await P.reload();
  await S(P).waitFor({ timeout: 60000 });
  await menuItem(P, "open-project");
  await P.getByTestId("open-dialog").waitFor();
  await P.locator('[data-testid="open-dialog"] li[data-project-id]').filter({ hasText: "Bài dài 1.035 ô" }).getByRole("button", { name: /^Open/ }).first().click();
  await P.getByTestId("lane-chords").waitFor();
  await P.waitForTimeout(3000);
  const compileError = await P.getByTestId("compile-error").textContent({ timeout: 1500 }).catch(() => "");
  assert.equal(compileError, "", `the project compiles: ${compileError}`);
  const artifacts = { midi: (await exportMidi(P)).toString("base64") };
  if (mode === "before") {
    check("(before) the 1,035-bar Section project opens on the old code and exports its MIDI", `${Buffer.from(artifacts.midi, "base64").length} bytes`);
  } else {
    const before = JSON.parse(readFileSync(beforePath, "utf8"));
    assert.equal(artifacts.midi, before.midi, "MIDI of the opened project is byte-identical to the old code's");
    assert.equal(await P.getByTestId("save-state").getAttribute("data-state"), "saved", "opening it is not an edit");
    assert.equal(await P.evaluate(key => JSON.parse(localStorage.getItem(key)).harmonyMode, storedKey), "section", "opening it does not rewrite the stored copy");
    // the Chord Track shows, at every sampled bar, the chord of the old Section rules; the Transport reads the same chord, and so does the sound (MIDI above)
    const probes = [1, 2, 3, 4, 65, 66, 520, 1000, 1025, 1026, 1027, 1028, 1029, 1030, 1031, 1032, 1033, 1034, 1035];
    const seen = [];
    for (const bar of probes) {
      // the lane is long: scroll the timeline to the bar through the real Song position control, then read the readouts there
      const fraction = Math.min(1000, Math.round(((bar - 0.5) / 1035) * 1000));
      await P.getByRole("slider", { name: "Song position" }).fill(String(fraction));
      await P.waitForTimeout(250);
      const atBar = await positionOf(P);
      const transportChord = (await P.getByTestId("now-chord").textContent())?.trim();
      const want = expected[atBar - 1];
      assert.equal(transportChord, want, `Transport chord at bar ${atBar} (asked ${bar}) is ${want}`);
      seen.push(`${atBar}:${want}`);
    }
    // every harmonic bar the lane draws has the old Section rule's chord (blocks that exist in the DOM; the lane is virtual only by scroll)
    const blocks = await P.locator('[data-testid="chord-block"]').evaluateAll(nodes => nodes.map(node => [Number(node.dataset.bar), Number(node.dataset.beat), node.textContent.trim()]));
    assert.ok(blocks.length >= 1000, `the lane draws the blocks of the whole song (${blocks.length})`);
    const wrong = blocks.filter(([bar, beat, text]) => beat === 1 && text !== expected[bar - 1]);
    assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} of ${blocks.length} blocks differ from the chords that play`);
    check("1,035-bar old Section project: Chord Track blocks = Transport chord = the old Section chords at the first, middle and last bars; MIDI byte-identical to the old code", `${blocks.length} blocks, 0 wrong; Transport at ${seen.join(" ")}`);
    // Save writes the single mode with the full sequence
    await P.getByTestId("save-project").click();
    await P.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
    const stored = await P.evaluate(() => { const found = Object.keys(localStorage).filter(name => /\.project\.v1\./.test(name)).map(name => JSON.parse(localStorage.getItem(name))).filter(p => p.title === "Bài dài 1.035 ô").sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0];
      return { mode: found.harmonyMode, bars: found.globalProgression.length, perSection: found.sections.reduce((n, s) => n + s.progression.length, 0) }; });
    assert.deepEqual(stored, { mode: "global", bars: 1035, perSection: 0 });
    check("Save writes the single mode with the whole 1,035-bar sequence", JSON.stringify(stored));
    // reopen the saved copy: same chords, same Transport chord, same MIDI
    await P.reload();
    await S(P).waitFor({ timeout: 60000 });
    await menuItem(P, "open-project");
    await P.getByTestId("open-dialog").waitFor();
    await P.locator('[data-testid="open-dialog"] li[data-project-id]').filter({ hasText: "Bài dài 1.035 ô" }).getByRole("button", { name: /^Open/ }).first().click();
    await P.locator('[data-testid="chord-block"]').first().waitFor({ timeout: 30000 });
    await P.waitForTimeout(2000);
    assert.equal((await exportMidi(P)).toString("base64"), artifacts.midi, "the saved copy exports the same MIDI");
    const blocks2 = await P.locator('[data-testid="chord-block"]').evaluateAll(nodes => nodes.filter(node => node.dataset.beat === "1").map(node => [Number(node.dataset.bar), node.textContent.trim()]));
    assert.deepEqual(blocks2.filter(([bar, text]) => text !== expected[bar - 1]), []);
    check("Reopened after Save: same chords at every bar and the same MIDI bytes", `${blocks2.length} blocks`);
  }
  assert.deepEqual(report.consoleErrors, [], report.consoleErrors.join("\n"));
  check("no console errors", `${report.ignoredConsole.length} ignored`);
  writeFileSync(resolve(output, mode === "before" ? "before-artifacts.json" : "after-artifacts.json"), JSON.stringify(artifacts));
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, `r20m1-${mode}-report.json`), JSON.stringify(report, null, 2));
  await browser.close();
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`R20M1 ${mode}: ${report.checks.length} checks passed`);
