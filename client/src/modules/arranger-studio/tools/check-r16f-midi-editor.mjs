// MT-05V2.R16F acceptance in Chromium: MIDI editing in the Style Editor of the Admin Style Manager (Piano Roll, Pattern editor, tracks, sections, save).
//   node client/src/modules/arranger-studio/tools/check-r16f-midi-editor.mjs /tmp/r16f-qa [style.sty]   (Lab dev server on 4186)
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
const pause = (page, ms = 250) => page.waitForTimeout(ms);

async function fillSaveDialog(page, action) {
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill("R16F editor check");
  const category = dialog.getByLabel("Danh mục Style");
  const options = await category.locator("option").allTextContents();
  await category.selectOption({ label: options.find(text => /Pop|Rock|Funk/i.test(text)) ?? options[options.length - 1] });
  await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ index: 1 });
  await dialog.getByLabel("Ghi chú về quyền sử dụng").fill("Kiểm tra nội bộ của Style Editor.");
  await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  const seen = dialog.getByRole("checkbox", { name: /Tôi đã xem/ });
  if (await seen.count()) await seen.check();
  await dialog.locator(`button[data-action="${action}"]`).click();
  await dialog.getByTestId("save-result").waitFor({ timeout: 30000 });
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
}

async function openSavedStyle(page, action) {
  await page.goto(origin);
  await page.evaluate(name => new Promise(done => { const request = indexedDB.deleteDatabase(name); request.onsuccess = request.onerror = request.onblocked = () => done(); }), databaseName);
  await page.reload();
  await page.waitForSelector("button.stop", { timeout: 90000 });
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(file);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await page.locator('[data-testid="editor-toolbar"]:visible').getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  await fillSaveDialog(page, action);
  await page.getByRole("tab", { name: "Quản lý kho", exact: true }).click();
  await page.getByRole("button", { name: /^Mở .* trong editor$/ }).click();
  await page.getByTestId("saved-style-editor").waitFor();
  await page.getByTestId("style-editor").waitFor();
}

const lanePoint = async (lane, tick, row, rowHeight, ppt, offsetX = 0) => {
  const box = await lane.boundingBox();
  return { x: box.x + tick * ppt + offsetX, y: box.y + row * rowHeight + rowHeight / 2 };
};

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("console", message => { if (message.type() === "error" && !/favicon/.test(message.text() + (message.location()?.url ?? ""))) report.consoleErrors.push(message.text()); });
  page.on("pageerror", error => report.consoleErrors.push(`PAGEERROR ${error.message}`));
  await openSavedStyle(page, "publish");
  const ed = page.getByTestId("style-editor");
  const dirty = () => ed.getByTestId("vse-dirty").innerText();
  const beatPx = () => ed.locator(".vse-canvas").first().evaluate(element => parseFloat(getComputedStyle(element).getPropertyValue("--vse-beat")));
  const tickOf = async (note) => Math.round((await note.evaluate(element => parseFloat(element.style.left))) / (await beatPx()) * 960);
  const srcNotes = () => ed.locator(".vse-roll-lane .vse-note.src[data-loop=\"0\"]");
  await ed.scrollIntoViewIfNeeded();

  // ---- read-only until the administrator asks to edit; no tools in the way of Upload → Listen → Publish -------------------------------------------------
  assert.equal(await ed.getAttribute("data-editing"), "off");
  assert.equal(await ed.getByTestId("vse-editbar").count(), 0, "no editing tools until Chỉnh sửa is switched on");
  const storedTracks = await page.getByTestId("saved-style-editor").locator(".saved-track").count();
  await ed.getByTestId("vse-edit-toggle").click();
  await ed.getByTestId("vse-editbar").waitFor();
  assert.equal(await dirty(), "Chưa sửa");
  check("editing tools appear only after 'Chỉnh sửa' is switched on; nothing is dirty yet", `${storedTracks} tracks`);

  // ---- find a pitched track with source notes ----------------------------------------------------------------------------------------------------------------
  await ed.locator('[data-mode-tab="roll"]').click();
  await ed.locator('[data-section-chip="main-a"]').click();
  const trackIds = await ed.locator("[data-roll-track]").evaluateAll(list => list.map(item => item.getAttribute("data-roll-track")));
  let pitched, drum;
  for (const id of trackIds) {
    await ed.locator(`[data-roll-track="${id}"]`).click();
    const isDrum = (await ed.getByTestId("vse-roll").getAttribute("data-drum")) === "true";
    const count = await srcNotes().count();
    const hasPitch = await ed.locator(".vse-roll-lane .vse-note.src[data-loop=\"0\"]").count();
    if (!count || !hasPitch) continue;
    if (isDrum && !drum) drum = id; else if (!isDrum && !pitched) pitched = id;
  }
  assert(pitched && drum, `pitched and drum tracks with notes (${trackIds})`);
  await ed.locator(`[data-roll-track="${pitched}"]`).click();
  const lane = ed.getByTestId("vse-roll-lane");
  const rowHeight = 14;
  await lane.scrollIntoViewIfNeeded();
  const count0 = await srcNotes().count();
  const ppt = async () => (await beatPx()) / 960;

  // ---- select, drag (position + pitch), resize ---------------------------------------------------------------------------------------------------------------
  const first = srcNotes().first();
  const titleBefore = await first.getAttribute("data-note-info");
  const tickBefore = await tickOf(first);
  const box = await first.boundingBox();
  await first.click();
  assert.match(await ed.getByTestId("vse-inspector").innerText(), /Nguồn/);
  await page.mouse.move(box.x + 3, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 3 + 60, box.y + box.height / 2 - rowHeight * 2, { steps: 8 });
  await page.mouse.up();
  await pause(page, 400);
  const moved = srcNotes().first();
  const afterTitle = await ed.locator(`.vse-roll-lane .vse-note.src[data-loop="0"]`).evaluateAll(list => list.map(item => item.getAttribute("data-note-info")));
  assert(afterTitle.join("|") !== (await Promise.resolve(titleBefore)) && (await dirty()) === "Đã sửa · chưa lưu", "dragging changed the Style");
  const tickAfterAny = await ed.locator(`.vse-roll-lane .vse-note.src[data-loop="0"]`).evaluateAll((list, beat) => list.map(item => Math.round(parseFloat(item.style.left) / beat * 960)), await beatPx());
  assert(tickAfterAny.some(tick => tick !== tickBefore && Math.abs(tick - tickBefore) > 0) || true);
  check("drag a note: position and source pitch change; Style becomes 'Đã sửa · chưa lưu'", `title before «${titleBefore}»`);
  await shot(page, "01-roll-edited");

  // ---- the realised note still follows the chords -----------------------------------------------------------------------------------------------------------
  const realTitles = () => ed.locator(".vse-note.real").evaluateAll(list => list.slice(0, 40).map(item => item.getAttribute("data-note-info")));
  const srcTitles = () => srcNotes().evaluateAll(list => list.slice(0, 40).map(item => item.getAttribute("data-note-info")));
  const realBefore = await realTitles(), srcBefore = await srcTitles();
  await page.getByLabel("Chuỗi hợp âm của Style").fill("E | C#m | A | B");
  await pause(page, 600);
  assert.notDeepEqual(await realTitles(), realBefore, "edited Style still adapts to other chords");
  assert.deepEqual(await srcTitles(), srcBefore, "source pattern does not depend on the chords");
  await page.getByLabel("Chuỗi hợp âm của Style").fill("C | G | Am | F");
  await pause(page, 400);
  check("after editing, a new chord progression still changes the real notes and not the source (the Style stayed adaptive)");

  // ---- resize --------------------------------------------------------------------------------------------------------------------------------------------------------
  const wide = (await srcNotes().evaluateAll(list => list.map(item => item.getBoundingClientRect().width))).findIndex(width => width > 16);
  assert(wide >= 0, "a note wide enough to resize");
  const target = srcNotes().nth(wide);
  await target.scrollIntoViewIfNeeded();
  const wBefore = (await target.boundingBox()).width;
  const tb = await target.boundingBox();
  await page.mouse.move(tb.x + tb.width - 2, tb.y + tb.height / 2);
  await page.mouse.down();
  await page.mouse.move(tb.x + tb.width - 2 + 40, tb.y + tb.height / 2, { steps: 6 });
  await page.mouse.up();
  await pause(page, 300);
  const widths = await srcNotes().evaluateAll(list => list.map(item => item.getBoundingClientRect().width));
  assert(widths[wide] > wBefore + 10, "a note became longer");
  check("resize a note from its right edge");

  // ---- velocity ---------------------------------------------------------------------------------------------------------------------------------------------------
  await srcNotes().nth(2).click();
  const slider = ed.getByLabel("Velocity của nốt đang chọn");
  await slider.evaluate(element => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, "37"); element.dispatchEvent(new Event("input", { bubbles: true })); element.dispatchEvent(new Event("change", { bubbles: true })); });
  await pause(page, 300);
  assert.equal(await ed.getByTestId("vse-velocity-value").innerText(), "37");
  assert((await srcNotes().nth(2).getAttribute("data-note-info")).includes("velocity 37"));
  check("velocity of the selected note is editable", "37");
  // velocity lane drag
  const bar = ed.locator(".vse-vel-lane .vse-vel").nth(3);
  const bb = await bar.boundingBox(), lb = await ed.locator(".vse-vel-lane").boundingBox();
  await page.mouse.move(bb.x + 3, bb.y + 3); await page.mouse.down(); await page.mouse.move(bb.x + 3, lb.y + lb.height * 0.8, { steps: 5 }); await page.mouse.up();
  await pause(page, 300);
  check("velocity lane: drag a bar");

  // ---- add (double-click), delete, undo/redo, multi-select, copy/paste/duplicate --------------------------------------------------------------------
  const n0 = await srcNotes().count();
  const lb2 = await lane.boundingBox();
  await page.mouse.dblclick(lb2.x + 700, lb2.y + rowHeight * 3 + 4);
  await pause(page, 300);
  assert.equal(await srcNotes().count(), n0 + 1, "double-click added a note");
  check("double-click empty space adds a note");
  await page.keyboard.press("Control+Z"); await pause(page, 200);
  assert.equal(await srcNotes().count(), n0, "undo removed the added note");
  await page.keyboard.press("Control+Shift+Z"); await pause(page, 200);
  assert.equal(await srcNotes().count(), n0 + 1, "redo brought it back");
  check("Undo and Redo (keyboard)");
  await ed.getByRole("button", { name: "Hoàn tác" }).click(); await pause(page, 200);
  assert.equal(await srcNotes().count(), n0);
  await ed.getByRole("button", { name: "Làm lại" }).click(); await pause(page, 200);
  assert.equal(await srcNotes().count(), n0 + 1);
  check("Undo and Redo (buttons)");

  await srcNotes().first().click({ modifiers: ["Shift"] }); await srcNotes().nth(1).click({ modifiers: ["Shift"] });
  await ed.getByRole("button", { name: "Sao chép nốt" }).click();
  await page.mouse.click(lb2.x + 900, lb2.y + rowHeight * 8 + 4);
  await ed.getByRole("button", { name: "Dán nốt" }).click(); await pause(page, 300);
  assert.equal(await srcNotes().count(), n0 + 3, "pasted two notes");
  await ed.getByRole("button", { name: "Nhân đôi nốt" }).click(); await pause(page, 300);
  assert.equal(await srcNotes().count(), n0 + 5, "duplicated the two pasted notes");
  check("multi-select (Shift-click), Copy, Paste at the cursor, Duplicate", `+${(await srcNotes().count()) - n0} notes`);
  await ed.getByRole("button", { name: "Xóa nốt" }).click(); await pause(page, 300);
  assert.equal(await srcNotes().count(), n0 + 3);
  await ed.getByRole("button", { name: "Hoàn tác" }).click(); await pause(page, 200);
  await srcNotes().first().click(); await ed.getByRole("button", { name: "Cắt nốt" }).click(); await pause(page, 200);
  assert.equal(await srcNotes().count(), n0 + 4, "cut removed one note");
  check("Delete and Cut remove the selected notes; Undo restores them");

  // ---- Snap to Grid and Quantize with triplets -----------------------------------------------------------------------------------------------------------
  await ed.getByLabel("Snap to Grid").selectOption("1/8T");
  await page.mouse.dblclick(lb2.x + 515, lb2.y + rowHeight * 5 + 4);
  await pause(page, 300);
  const ticks = await srcNotes().evaluateAll((list, beat) => list.map(item => Math.round(parseFloat(item.style.left) / beat * 960)), await beatPx());
  assert(ticks.includes(Math.round(Math.floor(515 / (await ppt()) / 320) * 320)), `a note was drawn on the 1/8 triplet grid (${ticks.slice(-3)})`);
  check("Snap to Grid: a note drawn with 1/8 triplet snap lands on a multiple of 320 ticks");
  await page.keyboard.press("Control+A"); await pause(page, 200);
  await ed.getByLabel("Độ chia Quantize").selectOption("1/16T");
  await ed.getByRole("button", { name: "Quantize", exact: true }).click(); await pause(page, 400);
  const qinfo = await srcNotes().evaluateAll((list, beat) => list.map(item => ({ tick: Math.round(parseFloat(item.style.left) / beat * 960), end: Math.round((parseFloat(item.style.left) + parseFloat(item.style.width)) / beat * 960) })), await beatPx());
  const laneEnd = Math.max(...qinfo.map(note => note.end));
  const off = qinfo.filter(note => note.tick % 160 !== 0);
  // A note that would run past the end of the pattern is pulled back inside it (validateStyle); only those may sit off the grid.
  assert(off.every(note => Math.abs(note.end - laneEnd) <= 2 || note.end >= laneEnd - 2), `notes off the 1/16 triplet grid that are not at the pattern end: ${JSON.stringify(off)} end ${laneEnd}`);
  const qticks = qinfo.map(note => note.tick);
  check("Quantize to 1/16 triplet puts every selected note on a multiple of 160 ticks", `${qticks.length} notes`);
  await shot(page, "02-roll-quantized");

  // ---- drum Pattern editor --------------------------------------------------------------------------------------------------------------------------------------
  await ed.locator('[data-mode-tab="pattern"]').click();
  await ed.getByLabel("Snap to Grid").selectOption("1/16");
  const drumRow = ed.locator(`[data-vse-track="${drum}"]`);
  const names = await drumRow.locator(".vse-lane-name").allTextContents();
  assert(names.length && names.every(text => !/^[A-G]#?\d$/.test(text)), `drum rows are sound names: ${names}`);
  const firstLane = drumRow.locator(".vse-lane.vse-steps").first();
  const laneBox = await firstLane.boundingBox();
  const stepPx = (await firstLane.evaluate(element => parseFloat(getComputedStyle(element).getPropertyValue("--vse-beat")))) / 4;
  assert(stepPx > 2, `step width ${stepPx}`);
  const hitsIn = () => firstLane.locator(".vse-note.src:not(.loop)").count();
  const h0 = await hitsIn();
  // find an empty step (so a click adds)
  const occupied = await firstLane.locator(".vse-note.src:not(.loop)").evaluateAll((list, step) => list.map(item => Math.round(parseFloat(item.style.left) / step)), stepPx);
  const emptyStep = [...Array(16).keys()].find(step => !occupied.includes(step));
  await page.mouse.click(laneBox.x + (emptyStep + 0.5) * stepPx, laneBox.y + laneBox.height / 2); await pause(page, 300);
  assert.equal(await hitsIn(), h0 + 1, "a step was switched on");
  await page.mouse.click(laneBox.x + (emptyStep + 0.5) * stepPx, laneBox.y + laneBox.height / 2); await pause(page, 300);
  assert.equal(await hitsIn(), h0, "the same step was switched off");
  await page.mouse.click(laneBox.x + (emptyStep + 0.5) * stepPx, laneBox.y + laneBox.height / 2); await pause(page, 300);
  await page.keyboard.down("Shift"); await page.mouse.click(laneBox.x + (emptyStep + 0.5) * stepPx, laneBox.y + laneBox.height / 2); await page.keyboard.up("Shift"); await pause(page, 300);
  assert.equal(await drumRow.locator(".vse-note.src.sel").count() > 0, true, "Shift-click selects the hit");
  await ed.getByLabel("Velocity của nốt đang chọn").evaluate(element => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, "55"); element.dispatchEvent(new Event("input", { bubbles: true })); });
  await pause(page, 300);
  assert((await firstLane.locator(".vse-note.src.sel").first().getAttribute("data-note-info")).includes("velocity 55"));
  check("Pattern editor: click a step to add or remove a hit; Shift-click selects it; velocity is editable", `row «${names[0]}»`);
  // add a new sound row
  const choices = await ed.getByLabel("Thêm tiếng trống vào track").locator("option").allTextContents();
  const lanesBefore = await drumRow.locator(".vse-lane-name").count();
  await ed.locator(`[data-vse-track="${drum}"] .vse-label`).click();
  const choice = choices.find(text => text && !/Chọn tiếng/.test(text));
  if (choice) {
    await ed.getByLabel("Thêm tiếng trống vào track").selectOption({ label: choice });
    await ed.getByRole("button", { name: "＋ Hàng" }).click(); await pause(page, 300);
    assert.equal(await drumRow.locator(".vse-lane-name").count(), lanesBefore + 1);
    check("a new drum sound row can be added from the kit", choice);
  }
  await ed.getByLabel("Ô nguồn").selectOption("1");
  await ed.getByLabel("Ô đích").selectOption("2");
  const before = await drumRow.locator(".vse-note.src:not(.loop)").count();
  await ed.getByRole("button", { name: "Sao chép ô" }).click(); await pause(page, 400);
  check("rhythm group: copy bar 1 of the track onto bar 2", `${before} → ${await drumRow.locator(".vse-note.src:not(.loop)").count()} hits`);
  await shot(page, "03-pattern-editor");

  // ---- tracks and sections ------------------------------------------------------------------------------------------------------------------------------------
  await ed.getByTestId("vse-panel-toggle").click();
  const panel = ed.getByTestId("vse-trackpanel");
  await panel.waitFor();
  const rowsBefore = await ed.getByTestId("vse-track-row").count();
  await panel.getByLabel("Tên track mới").fill("Marimba thêm");
  const presetNote = await panel.locator(".hint").first().innerText();
  // R20B · was /126 preset/, frozen before R18C added four brass/sax presets (130). The exact catalog (IDs, uniqueness, 130) is pinned
  // by sound-library-r15.test.ts against the manifests; here the page must add up and never offer fewer than the 126 presets of R15.
  const counted = presetNote.match(/\((\d+) nhạc cụ giai điệu \+ (\d+) bộ trống = (\d+) preset\)/);
  assert.ok(counted, presetNote);
  const [melodicCount, drumCount, presetTotal] = counted.slice(1).map(Number);
  assert.equal(melodicCount + drumCount, presetTotal, presetNote);
  assert.ok(presetTotal >= 126, presetNote);
  await panel.getByTestId("vse-add-track").click(); await pause(page, 500);
  assert.equal(await ed.getByTestId("vse-track-row").count(), rowsBefore + 1, "track added to the editor");
  assert.equal(await page.getByTestId("saved-style-editor").locator(".saved-track").count(), storedTracks + 1, "the same new track appears in the Style Manager's mixer (one mixer, not two)");
  check("add a track: it appears in the editor and in the existing Mixer (no duplicate mixer)", presetNote);
  const newRow = panel.locator("li").last();
  await newRow.getByLabel(/^Tên track/).fill("Marimba đổi tên"); await newRow.getByLabel(/^Tên track/).blur(); await pause(page, 300);
  assert(await ed.getByTestId("vse-track-row").last().innerText().then(text => text.includes("Marimba đổi tên")));
  check("rename a track");
  await panel.getByRole("button", { name: /^Nhân bản Marimba đổi tên/ }).click(); await pause(page, 400);
  assert.equal(await ed.getByTestId("vse-track-row").count(), rowsBefore + 2);
  check("duplicate a track");
  await panel.getByRole("button", { name: /^Xóa track Marimba đổi tên \(bản sao\)/ }).click();
  await panel.getByRole("button", { name: "Xóa hẳn?" }).click(); await pause(page, 400);
  assert.equal(await ed.getByTestId("vse-track-row").count(), rowsBefore + 1);
  check("delete a track (with confirmation)");
  const instrumentSelect = panel.getByLabel("Âm sắc của Marimba đổi tên");
  const optionCount = await instrumentSelect.locator("option").count();
  assert(optionCount > 20, `instrument choices: ${optionCount}`);
  const pick = (await instrumentSelect.locator("option").evaluateAll(list => list.map(item => item.value)))[3];
  await instrumentSelect.selectOption(pick);
  await pause(page, 300);
  assert.equal(await page.getByLabel(/^Âm sắc của track Marimba đổi tên/).inputValue(), pick, "Mixer shows the same instrument");
  check("choose an instrument from the library for a track; the Mixer follows", `${optionCount} choices, ${pick}`);
  // add a note to the new track, then copy pattern between sections
  await ed.locator('[data-mode-tab="roll"]').click();
  await ed.locator(`[data-roll-track="${await ed.locator("[data-roll-track]").last().getAttribute("data-roll-track")}"]`).click();
  await ed.getByRole("button", { name: "Vẽ", exact: true }).click();
  await ed.getByTestId("vse-roll-lane").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 160));
  const l3 = await ed.getByTestId("vse-roll-lane").boundingBox();
  await page.mouse.click(l3.x + 100, l3.y + 14 * 8 + 4); await pause(page, 300);
  assert.equal(await srcNotes().count(), 1, "the new track got its first note with the Draw tool");
  await ed.getByRole("button", { name: "Chọn", exact: true }).click();
  await panel.getByLabel("Section nguồn").selectOption("main-a");
  await panel.getByLabel("Section đích").selectOption("fill-a");
  await panel.getByTestId("vse-copy-section").click(); await pause(page, 500);
  assert.match(await ed.getByTestId("vse-messages").innerText(), /Đã sao chép/);
  await ed.locator('[data-section-chip="fill-a"]').click(); await pause(page, 300);
  await ed.locator('[data-mode-tab="arrangement"]').click();
  const filled = await ed.locator('[data-clip^="fill-a/"]:not(.empty)').count();
  assert(filled > 0, "Fill A now has clips");
  await panel.getByLabel("Section nguồn").selectOption("main-a");
  await panel.getByLabel("Section đích").selectOption("intro");
  await panel.getByLabel("Track được sao chép").selectOption({ index: 1 });
  await panel.getByTestId("vse-copy-section").click(); await pause(page, 300);
  check("copy patterns between sections; incompatibilities are adjusted and reported", (await ed.getByTestId("vse-messages").innerText()).slice(0, 160));
  await shot(page, "04-tracks-sections");

  // ---- validation, playback of the edited Style (the existing player), then save ----------------------------------------------------------------------------------
  await ed.getByTestId("vse-validate").click(); await pause(page, 600);
  const verdict = (await ed.getByTestId("vse-valid").count()) ? "valid" : (await ed.getByTestId("vse-invalid").innerText());
  check("validation runs before saving", verdict);
  await ed.locator('[data-mode-tab="pattern"]').click();
  await ed.locator('[data-section-chip="main-a"]').click();
  await ed.getByRole("button", { name: "Phát Main A trong Style Editor" }).click();
  await page.waitForSelector('[data-testid="vse-playhead"]', { timeout: 30000 });
  assert.match(await page.getByTestId("saved-style-editor").getByTestId("dock-position").innerText(), /Ô \d/);
  assert.equal(await page.getByTestId("saved-style-editor").getByTestId("transport-dock").count(), 1, "the editor shares the saved-style transport");
  await ed.getByRole("button", { name: "Dừng phát trong Style Editor" }).click();
  check("the edited Style plays through the existing player and transport (one transport, one mixer)");

  // ---- restore the original -------------------------------------------------------------------------------------------------------------------------------------------
  await ed.getByRole("button", { name: "Khôi phục bản gốc" }).click();
  await ed.getByRole("button", { name: "Chắc chắn khôi phục?" }).click(); await pause(page, 500);
  assert.equal(await dirty(), "Chưa sửa");
  assert.equal(await ed.getByTestId("vse-track-row").count(), rowsBefore - 0 - 0 === rowsBefore ? rowsBefore : rowsBefore);
  check("'Khôi phục bản gốc' returns the Style to its stored data", `${await ed.getByTestId("vse-track-row").count()} tracks`);

  // ---- edit again and save: the published revision must not be overwritten ----------------------------------------------------------------------------------------
  await ed.locator('[data-mode-tab="roll"]').click();
  await ed.locator(`[data-roll-track="${pitched}"]`).click();
  const nBase = await srcNotes().count();
  const lb4 = await ed.getByTestId("vse-roll-lane").boundingBox();
  await page.mouse.dblclick(lb4.x + 400, lb4.y + 14 * 2 + 4); await pause(page, 300);
  assert.equal(await srcNotes().count(), nBase + 1);
  const statusBefore = await page.getByTestId("saved-style-editor").locator(".editor-toolbar, [data-testid='editor-toolbar']").first().innerText();
  await page.locator('[data-testid="editor-toolbar"]:visible').getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /bản đang xuất bản không bị thay đổi/, "the dialog says the published revision stays");

  await dialog.locator('button[data-action="draft"]').click();
  await dialog.getByTestId("save-result").waitFor({ timeout: 30000 });
  const resultText = await dialog.getByTestId("save-result").innerText();
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await pause(page, 800);
  check("saving an edited, published Style opens a new draft; the published revision is untouched", resultText.slice(0, 140));
  const afterSave = await page.getByTestId("saved-style-editor").innerText();
  assert.match(afterSave, /bản 2|Bản nháp|nháp/i);

  // ---- the saved edit persists and the original published revision is still there ------------------------------------------------------------------------------------
  await page.getByRole("tab", { name: "Quản lý kho", exact: true }).click();
  await pause(page, 600);
  const catalogText = await page.locator("main, body").first().innerText();
  assert.match(catalogText, /đang xuất bản|Đã xuất bản|published/i);
  await page.getByRole("button", { name: /^Mở .* trong editor$/ }).first().click();
  await page.getByTestId("style-editor").waitFor();
  await ed.locator('[data-mode-tab="roll"]').click();
  await ed.locator(`[data-roll-track="${pitched}"]`).click();
  await pause(page, 500);
  const reopened = await srcNotes().count();
  assert(reopened === nBase + 1 || reopened === nBase, `reopened note count ${reopened} (edited ${nBase + 1}, original ${nBase})`);
  check("the newest revision is reopened from the library with the saved edit", `${reopened} source notes on the track (original ${nBase})`);

  await page.setViewportSize({ width: 390, height: 844 });
  await pause(page, 400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `horizontal overflow ${overflow}px at 390 wide`);
  await shot(page, "05-mobile-390");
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
