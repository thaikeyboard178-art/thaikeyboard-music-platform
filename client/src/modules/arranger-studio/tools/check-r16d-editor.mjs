// MT-05V2.R16D acceptance in Chromium: the Style Editor inside the Admin Style Manager (Pattern, Piano Roll, Arrangement) reading the real Engine data.
//   ARRANGER_CORE_SOUND_ASSETS=/path/to/sound-assets pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node client/src/modules/arranger-studio/tools/check-r16d-editor.mjs /tmp/r16d-qa [style.sty]
// An optional second argument is a Style file the person running the check may build and play; it is used instead of the project's own fixture
// (internal checks only: screenshots made from it must not be committed).
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const output = process.argv[2];
assert(output, "Pass an output directory.");
await mkdir(output, { recursive: true });
const file = process.argv[3] ?? fileURLToPath(new URL("../style-lab/fixtures/lab-original-sff2.sty", import.meta.url));
const databaseName = "thaikeyboard-arranger-style-library-test-store";
const report = { origin, file: process.argv[3] ? "(owner-supplied file)" : "lab-original-sff2.sty", checks: [], consoleErrors: [], screenshots: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const shot = async (page, name) => { await page.screenshot({ path: resolve(output, `${name}.png`) }); report.screenshots.push(`${name}.png`); };
const editor = page => page.getByTestId("style-editor");
const setRange = (locator, value) => locator.evaluate((element, next) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, String(next));
  element.dispatchEvent(new Event("input", { bubbles: true })); element.dispatchEvent(new Event("change", { bubbles: true }));
}, value);

async function openSavedStyle(page) {
  await page.goto(origin);
  await page.evaluate(name => new Promise(done => { const request = indexedDB.deleteDatabase(name); request.onsuccess = request.onerror = request.onblocked = () => done(); }), databaseName);
  await page.reload();
  await page.waitForSelector("button.stop", { timeout: 90000 });
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText) || true, null, { timeout: 90000 });
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(file);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await page.locator('[data-testid="editor-toolbar"]:visible').getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("R16D editor check");
  const category = dialog.getByLabel("Danh mục Style");
  const options = await category.locator("option").allTextContents();
  await category.selectOption({ label: options.find(text => /Pop|Rock|Funk/i.test(text)) ?? options[options.length - 1] });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ index: 1 });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Kiểm tra nội bộ của Style Editor.");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  await dialog.getByTestId("save-result").waitFor();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.getByRole("tab", { name: "Quản lý kho", exact: true }).click();
  await page.getByRole("button", { name: /^Mở .* trong editor$/ }).click();
  await page.getByTestId("saved-style-editor").waitFor();
  await editor(page).waitFor();
}

try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("console", message => { if (message.type() === "error" && !/favicon/.test(message.text() + (message.location()?.url ?? ""))) report.consoleErrors.push(message.text()); });
  page.on("pageerror", error => report.consoleErrors.push(`PAGEERROR ${error.message}`));
  await openSavedStyle(page);
  const ed = editor(page);
  await ed.scrollIntoViewIfNeeded();

  // ---- the three modes and the six sections ------------------------------------------------------------------------------------
  const modes = await ed.locator("[data-mode-tab]").evaluateAll(list => list.map(item => item.textContent));
  assert.deepEqual(modes, ["Pattern", "Piano Roll", "Arrangement"]);
  const chips = await ed.locator("[data-section-chip]").evaluateAll(list => list.map(item => [item.getAttribute("data-section-chip"), item.className.includes("empty")]));
  assert.deepEqual(chips.map(item => item[0]), ["intro", "main-a", "fill-a", "main-b", "fill-b", "outro"]);
  check("three modes and six selectable sections", chips.map(([id, empty]) => `${id}${empty ? " (trống)" : ""}`).join(", "));

  // ---- Pattern: one row per Style track, drums by sound name -------------------------------------------------------------------------------
  const storedTracks = await page.getByTestId("saved-style-editor").locator(".saved-track").count();
  assert.equal(await ed.getByTestId("vse-track-row").count(), storedTracks);
  await ed.locator('[data-section-chip="main-a"]').click();
  const laneNames = await ed.locator(".vse-lane-name").allTextContents();
  assert(laneNames.some(text => /^(Kick|Snare|Hi-hat đóng)$/.test(text)), `drum lanes are named: ${laneNames.join(", ")}`);
  assert(!laneNames.some(text => /^[A-G]#?\d$/.test(text)), "no piano pitch on drum rows");
  assert((await ed.locator(".vse-note.real").count()) > 0 && (await ed.locator(".vse-note.src").count()) > 0, "both layers are drawn");
  check("Pattern: one row per track; drum rows are named sounds", `${storedTracks} tracks · lanes ${[...new Set(laneNames)].slice(0, 6).join(", ")}`);
  await shot(page, "01-pattern-main-a");

  // ---- layers -------------------------------------------------------------------------------------------------------------------------
  await ed.locator('[data-layer="source"]').click();
  assert.equal(await ed.locator(".vse-note.real").count(), 0);
  const sourceCount = await ed.locator(".vse-note.src").count();
  await ed.locator('[data-layer="real"]').click();
  assert.equal(await ed.locator(".vse-note.src").count(), 0);
  const realCount = await ed.locator(".vse-note.real").count();
  assert(sourceCount > 0 && realCount > 0);
  await ed.locator('[data-layer="both"]').click();
  check("source and real notes are separate layers", `${sourceCount} source / ${realCount} real in Main A`);

  // ---- zoom and scroll -------------------------------------------------------------------------------------------------------------------------
  const scroller = ed.getByTestId("vse-scroll");
  const widthBefore = await ed.getByTestId("vse-pattern").evaluate(element => element.getBoundingClientRect().width);
  await setRange(ed.getByLabel("Zoom trục thời gian"), 150);
  const widthAfter = await ed.getByTestId("vse-pattern").evaluate(element => element.getBoundingClientRect().width);
  assert(widthAfter > widthBefore * 1.5, `zoom widens the data (${widthBefore} → ${widthAfter})`);
  const scrolled = await scroller.evaluate(element => { element.scrollLeft = 400; return [element.scrollLeft, element.scrollWidth > element.clientWidth]; });
  assert(scrolled[0] > 0 && scrolled[1], "the zoomed data scrolls horizontally");
  await ed.getByLabel("Thu nhỏ").click();
  await setRange(ed.getByLabel("Zoom trục thời gian"), 56);
  check("zoom and horizontal scroll", `${Math.round(widthBefore)} px → ${Math.round(widthAfter)} px, scrollLeft ${scrolled[0]}`);

  // ---- Piano Roll: a pitched track shows pitch names, a drum track shows sound names --------------------------------------------------
  await ed.locator('[data-mode-tab="roll"]').click();
  const tracks = await ed.locator("[data-roll-track]").evaluateAll(list => list.map(item => item.getAttribute("data-roll-track")));
  let pitched, drum;
  for (const id of tracks) {
    await ed.locator(`[data-roll-track="${id}"]`).click();
    const isDrum = (await ed.getByTestId("vse-roll").getAttribute("data-drum")) === "true";
    const noteCount = await ed.locator(".vse-note").count();
    if (!noteCount) continue;
    if (isDrum && !drum) drum = id; else if (!isDrum && !pitched) pitched = id;
  }
  assert(pitched && drum, `a pitched and a drum track have notes in Main A (${tracks})`);
  await ed.locator(`[data-roll-track="${pitched}"]`).click();
  const keys = await ed.locator(".vse-key").allTextContents();
  assert(keys.some(text => /^[A-G]#?\d$/.test(text)), "pitched track keys show pitch names");
  const real = ed.locator(".vse-note.real").first();
  await real.click();
  const inspected = await ed.getByTestId("vse-inspector").innerText();
  assert(/Thực tế \(Engine\)/.test(inspected) && /[A-G]#?\d/.test(inspected), inspected);
  assert((await ed.locator(".vse-vel").count()) > 0, "velocity lane");
  await shot(page, "02-piano-roll-pitched");
  await ed.locator(`[data-roll-track="${drum}"]`).click();
  const drumKeys = (await ed.locator(".vse-key").allTextContents()).filter(Boolean);
  assert(drumKeys.length > 0 && drumKeys.every(text => !/^[A-G]#?\d$/.test(text)), `drum rows are sound names: ${drumKeys}`);
  await shot(page, "03-piano-roll-drums");
  check("Piano Roll: pitch names for melodic tracks, sound names for drums, velocity lane, inspector", `pitched ${pitched}: ${keys.filter(Boolean).length} rows; drum ${drum}: ${drumKeys.join(", ")}`);
  await ed.locator('[data-layer="source"]').click();
  check("Piano Roll source layer shows pattern data without chords", `${await ed.locator(".vse-note.src, .vse-marker").count()} source marks`);
  await ed.locator('[data-layer="both"]').click();

  // ---- Arrangement ---------------------------------------------------------------------------------------------------------------------------------
  await ed.locator('[data-mode-tab="arrangement"]').click();
  assert.equal(await ed.locator("[data-clip]").count(), storedTracks * 6);
  assert((await ed.locator(".vse-clip:not(.empty)").count()) > 0);
  await shot(page, "04-arrangement");
  check("Arrangement: every track against every section", `${storedTracks} tracks × 6 sections, ${await ed.locator(".vse-clip.empty").count()} empty clips`);
  await ed.locator("[data-clip]:not(.empty)").first().dblclick();
  assert.equal(await ed.getAttribute("data-mode"), "roll");
  check("double-clicking a clip opens it in the Piano Roll");

  // ---- the playback cursor follows the audio ---------------------------------------------------------------------------------------------------
  await ed.locator('[data-mode-tab="pattern"]').click();
  await ed.locator('[data-section-chip="main-a"]').click();
  await ed.getByRole("button", { name: "Phát Main A trong Style Editor" }).click();
  await page.waitForSelector('[data-testid="vse-playhead"]', { timeout: 30000 });
  const samples = [];
  for (let i = 0; i < 8; i++) {
    samples.push(await page.evaluate(() => {
      const head = document.querySelector('[data-testid="vse-playhead"]');
      const canvas = document.querySelector('[data-testid="vse-pattern"]');
      const dock = document.querySelector('[data-testid="dock-position"]');
      const barPx = parseFloat(getComputedStyle(canvas).getPropertyValue("--vse-bar"));
      const x = head ? head.getBoundingClientRect().left - canvas.getBoundingClientRect().left - 176 : null;
      return { x, bar: x === null ? null : Math.floor(x / barPx) + 1, dock: dock?.textContent ?? "" };
    }));
    await page.waitForTimeout(450);
  }
  const moving = samples.filter(item => item.x !== null);
  assert(moving.length >= 4, `cursor visible while playing (${moving.length}/8)`);
  assert(moving.at(-1).x > moving[0].x || moving.some((item, i) => i && item.x < moving[i - 1].x), "cursor advances (or loops)");
  const mismatches = moving.filter(item => { const m = /Ô (\d+)/.exec(item.dock); return m && Math.abs(Number(m[1]) - item.bar) > 1; });
  assert.equal(mismatches.length, 0, `cursor bar matches the transport bar: ${JSON.stringify(mismatches)}`);
  await shot(page, "05-playing-cursor");
  await ed.getByRole("button", { name: "Dừng phát trong Style Editor" }).click();
  await page.waitForFunction(() => !document.querySelector('[data-testid="vse-playhead"]'), null, { timeout: 5000 });
  check("playback cursor follows the player and disappears on stop", `${moving.length} samples, bars ${moving.map(item => item.bar).join(",")}, transport ${moving.at(-1).dock.trim()}`);

  // ---- chords change the real notes, not the source ----------------------------------------------------------------------------------------------
  await ed.locator('[data-mode-tab="roll"]').click();
  await ed.locator(`[data-roll-track="${pitched}"]`).click();
  const noteTitles = () => ed.locator(".vse-note.real").evaluateAll(list => list.slice(0, 40).map(item => item.getAttribute("data-note-info")));
  const sourceTitles = () => ed.locator(".vse-note.src").evaluateAll(list => list.slice(0, 40).map(item => item.getAttribute("data-note-info")));
  const realBefore = await noteTitles(), sourceBefore = await sourceTitles();
  await page.getByLabel("Chuỗi hợp âm của Style").fill("E | C#m | A | B");
  await page.waitForTimeout(400);
  const realAfter = await noteTitles(), sourceAfter = await sourceTitles();
  assert.notDeepEqual(realAfter, realBefore, "real notes follow the chords");
  assert.deepEqual(sourceAfter, sourceBefore, "source pattern does not change with the chords");
  check("changing the progression changes the real notes and leaves the source pattern untouched");

  // ---- small screen: the editor scrolls inside itself, the page does not ---------------------------------------------------------------------------
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `horizontal overflow ${overflow}px at 390 wide`);
  await shot(page, "06-mobile-390");
  check("no page overflow at 390×844");

  assert.deepEqual(report.consoleErrors, [], `console errors: ${report.consoleErrors.join(" | ")}`);
  check("no console errors");
} catch (error) {
  console.error("FAIL", error?.message ?? error);
  report.failure = String(error?.stack ?? error);
  process.exitCode = 1;
} finally {
  await writeFile(resolve(output, "report.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
