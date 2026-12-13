// MT-05V2.R03 acceptance in Chromium: Style Editor -> Save Style dialog -> local test store -> reload -> reopen without the source file ->
// publish / unpublish / revisions / Save As New -> User Style Library, on 4/4, 3/4 and 6/8 fixtures at desktop, tablet and 390x844.
//   ARRANGER_CORE_SOUND_ASSETS=/path/to/sound-assets pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   ARRANGER_PLAYWRIGHT_MODULE=... ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node client/src/modules/arranger-studio/tools/check-style-manager.mjs /tmp/r03-qa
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
const fixtures = new URL("../style-lab/fixtures/", import.meta.url);
const waltz = fileURLToPath(new URL("lab-original-lantern-waltz.sty", fixtures));
const harbor = fileURLToPath(new URL("lab-original-harbor-swing-6-8.sty", fixtures));
const databaseName = "thaikeyboard-arranger-style-library-test-store";
const report = { origin, flows: {}, checks: [], consoleErrors: [], screenshots: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

/** One user action counts as one operation, as in the R01 baseline: a control change, a file choice, a Play or a Stop. */
class Ledger {
  constructor(name) { this.name = name; this.steps = []; }
  async act(label, work) { this.steps.push(label); return work(); }
  done() { report.flows[this.name] = { operations: this.steps.length, steps: this.steps }; return this.steps.length; }
}

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });

const setRange = (locator, value) => locator.evaluate((element, next) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, String(next));
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}, value);

function watch(page, label) {
  page.on("console", message => {
    if (message.type() !== "error") return;
    const location = message.location()?.url ?? "";
    if (/favicon\.ico/.test(location) || /favicon/.test(message.text())) return;
    report.consoleErrors.push(`${label}: ${message.text()} ${location}`);
  });
  page.on("pageerror", error => report.consoleErrors.push(`${label}: PAGEERROR ${error.message}`));
}

async function shot(page, name) {
  const path = resolve(output, `${name}.png`);
  await page.screenshot({ path, fullPage: false });
  report.screenshots.push(`${name}.png`);
}

const tab = (page, name) => page.getByRole("tab", { name, exact: true });
const toolbar = page => page.locator('[data-testid="editor-toolbar"]:visible');
const dialogOf = page => page.getByRole("dialog");
// R13: the Lab header has no "Mở Style" menu any more (Nhập Style… + dev fixtures are always visible);
// the saved-style editor toolbar still has it. Hook adaptation only.
const openImportView = async page => {
  const menu = toolbar(page).getByText("Mở Style", { exact: true });
  if (await menu.count()) {
    await menu.click();
    await page.getByRole("button", { name: "Mở file Yamaha (.sty)…" }).click();
  }
};
const savedEditor = page => page.locator('[data-testid="saved-style-editor"]');
const dockPosition = page => page.locator('[data-testid="dock-position"]:visible');

/** The history opens after an asynchronous read; wait for its rows before reading them. */
async function revisionRows(page) {
  const history = page.getByTestId("revision-history");
  await history.locator("tbody tr").first().waitFor();
  return history.locator("tbody tr").evaluateAll(list => list.map(row => [row.getAttribute("data-revision"), row.getAttribute("data-state")]));
}

async function noOverflow(page, label) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `${label}: horizontal overflow of ${overflow}px`);
}

async function waitReadyLab(page) {
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 90000 });
  await page.waitForTimeout(400);
}

async function playUntil(page, pattern, timeout = 20000) {
  const seen = [];
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const text = (await dockPosition(page).innerText()).trim();
    if (seen.at(-1) !== text) seen.push(text);
    if (pattern.test(text)) return seen;
    await page.waitForTimeout(60);
  }
  throw new Error(`Playback did not reach ${pattern}: ${JSON.stringify(seen)}`);
}

async function saveInDialog(page, { name, category, basis, statement, confirm = true, action }) {
  const dialog = dialogOf(page);
  await dialog.waitFor();
  if (name !== undefined) await dialog.getByRole("textbox", { name: "Tên Style", exact: true }).fill(name);
  if (category) await dialog.getByLabel("Danh mục Style").selectOption({ label: category });
  if (basis) await dialog.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: basis });
  if (statement !== undefined) await dialog.getByLabel("Ghi chú về quyền sử dụng").fill(statement);
  if (confirm) await dialog.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check();
  return dialog;
}

try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  watch(page, "desktop");
  await page.goto(origin);
  await page.evaluate(name => new Promise(resolveDelete => { const request = indexedDB.deleteDatabase(name); request.onsuccess = request.onerror = request.onblocked = () => resolveDelete(); }), databaseName);
  await page.reload();
  await page.waitForSelector("button.stop", { timeout: 90000 });
  await waitReadyLab(page);

  // ---- the environment must say it is a test store --------------------------------------------------------------
  const banner = await page.getByTestId("environment-banner").innerText();
  assert(/KHO THỬ NGHIỆM CỤC BỘ/.test(banner) && /chưa lưu lên server/.test(banner), banner);
  check("test environment is labelled", banner);

  // ---- Flow 1: R01 baseline scenario (Lantern Waltz, 23 operations to JSON) on the new surface ------------------
  const author = new Ledger("lantern-waltz-edit-listen-save");
  await author.act("Mở file style", () => page.locator('input[aria-label="Tải lên file style"]').evaluate(() => undefined));
  await author.act("Chọn file", () => page.locator('input[aria-label="Tải lên file style"]').setInputFiles(waltz));
  await author.act("Xác nhận quyền phát", () => page.getByLabel("Tôi có quyền dựng và phát thử file này.").check());
  // R13: the section mapping now lives in Advanced settings (closed by default); the file is auto-mapped, this flow maps by hand.
  await page.getByRole("button", { name: "Nâng cao", exact: true }).click(); // not one of the counted operations
  await page.waitForFunction(() => document.body.innerText.includes("Lantern Walk"), null, { timeout: 60000 });
  for (const [label, name] of [["Main A", "Lantern Walk"], ["Main B", "Lantern Rise"], ["Fill A", "Little Turn"], ["Fill B", "Final Turn"]]) {
    await author.act(`Map ${label} → ${name}`, () => page.getByLabel(`Section nguồn cho ${label}`).selectOption(name));
  }
  const intro = page.getByTestId("empty-intro");
  assert(await intro.isVisible(), "Intro must be flagged as empty");
  assert(await page.getByTestId("empty-outro").isVisible(), "Outro must be flagged as empty");
  check("unassigned Intro and Outro are flagged empty in the section selector");
  await author.act("Chọn Warm Pad kênh 5", () => page.getByLabel("Âm sắc kênh 5").selectOption("warm-pad"));
  await author.act("Đổi Rock Kit kênh 10", () => page.getByLabel("Âm sắc kênh 10").selectOption("rock-kit"));
  await author.act("Mở ánh xạ phím trống", () => page.locator('[data-drum-track="0:10"] summary').click());
  await author.act("Bỏ qua MIDI 109", () => page.getByLabel("Tiếng trống thay thế MIDI 109 kênh 10").selectOption("@omit"));
  await author.act("Chỉnh volume kênh 5", () => setRange(page.getByLabel("Volume kênh 5"), -12));
  for (const [label, name] of [["Bật Solo kênh 5", "Solo kênh 5"], ["Tắt Solo kênh 5", "Solo kênh 5"], ["Bật Mute kênh 5", "Mute kênh 5"], ["Tắt Mute kênh 5", "Mute kênh 5"]]) {
    await author.act(label, () => page.getByRole("button", { name, exact: true }).click());
  }
  await author.act("Nhập Fmaj7 | Fm7", () => page.locator(".chord-input input").fill("Fmaj7 | Fm7"));
  await author.act("Phát Main A", () => page.getByRole("button", { name: "Phát Main A", exact: true }).click());
  const seenA = await playUntil(page, /Ô \d/);
  await author.act("Dừng", () => page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click());
  await author.act("Phát Main B", () => page.getByRole("button", { name: "Phát Main B", exact: true }).click());
  await playUntil(page, /Ô \d/);
  await author.act("Dừng", () => page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click());
  const baselineSteps = author.steps.length;
  assert.equal(baselineSteps, 21, "the 21 shared steps of the R01 scenario");
  check("R01 scenario steps reproduced on the new surface", `${baselineSteps} shared operations; Main A showed ${seenA.at(-1)}`);

  await shot(page, "01-editor-desktop-lantern-waltz");
  await author.act("Lưu Style…", () => toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click());
  const dialogSave = dialogOf(page);
  await dialogSave.waitFor();
  assert(await dialogSave.getByText(/CHƯA lưu lên server|chưa lưu lên server/).first().isVisible());
  await author.act("Đặt tên Style", () => dialogSave.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Lantern Waltz · fixture 3/4"));
  await author.act("Chọn danh mục Waltz", () => dialogSave.getByLabel("Danh mục Style").selectOption({ label: "Waltz" }));
  const path = await dialogSave.getByTestId("library-path").innerText();
  assert.equal(path, "Style Library / Waltz / Lantern Waltz · fixture 3/4", path);
  check("logical library path is shown", path);
  await author.act("Chọn căn cứ quyền", () => dialogSave.getByLabel("Căn cứ quyền sử dụng").selectOption({ label: "Nguyên bản do dự án tự tạo" }));
  await author.act("Ghi chú quyền", () => dialogSave.getByLabel("Ghi chú về quyền sử dụng").fill("Fixture nguyên bản do dự án tự tạo."));
  // Rights are mandatory for Publish. Without the confirmation the dialog must say so.
  await dialogSave.getByTestId("publish-blockers").waitFor();
  assert(/xác nhận quyền/.test(await dialogSave.getByTestId("publish-blockers").innerText()));
  assert(await dialogSave.getByRole("button", { name: "Xuất bản", exact: true }).isDisabled(), "Publish must be disabled until rights are confirmed");
  check("Publish is blocked until the administrator confirms rights");
  await author.act("Xác nhận quyền", () => dialogSave.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check());
  await shot(page, "02-save-dialog-desktop");
  await author.act("Lưu bản nháp", () => dialogSave.getByRole("button", { name: "Lưu bản nháp", exact: true }).click());
  const saved = await dialogSave.getByTestId("save-result").innerText();
  assert(/Đã lưu bản nháp 1/.test(saved) && /CHƯA lưu lên server/.test(saved), saved);
  check("Save Draft says where it saved", saved.replace(/\s+/g, " "));
  const authoringOps = author.done();
  await dialogSave.getByRole("button", { name: "Đóng", exact: true }).click();
  const status = await toolbar(page).getByTestId("library-status").innerText();
  assert(/Bản nháp · đang sửa bản 1/.test(status), status);
  check("toolbar shows the library status", status);

  // ---- a Draft must stay invisible to users -----------------------------------------------------------------------
  await tab(page, "Thư viện người dùng").click();
  await page.getByTestId("user-library-empty").waitFor({ timeout: 5000 }); // the library loads asynchronously after the tab opens
  check("User Style Library shows no Draft");
  await tab(page, "Quản lý kho").click();
  const adminRow = page.locator('[data-testid="catalog-admin"] li[data-style-id]');
  assert.equal(await adminRow.count(), 1);
  assert.equal(await adminRow.getAttribute("data-status"), "draft");
  await shot(page, "03-admin-draft");

  // ---- Flow 2: reload -> reopen -> listen, without the source file -----------------------------------------------
  const reopen = new Ledger("reload-reopen-listen-saved-style");
  await reopen.act("Reload", () => page.reload());
  await page.waitForSelector('[data-testid="environment-banner"]');
  await reopen.act("Mở tab Quản lý kho", () => tab(page, "Quản lý kho").click());
  await page.locator('[data-testid="catalog-admin"] li[data-style-id]').waitFor();
  assert.equal(await page.locator('[data-testid="catalog-admin"] li[data-style-id]').count(), 1, "the Style survived the reload");
  await reopen.act("Mở Style", () => page.getByRole("button", { name: /^Mở .* trong editor$/ }).click());
  await savedEditor(page).waitFor();
  const reopenedName = await toolbar(page).getByRole("textbox", { name: "Tên Style", exact: true }).inputValue();
  assert.equal(reopenedName, "Lantern Waltz · fixture 3/4");
  assert.equal((await toolbar(page).getByTestId("meter-label").innerText()).trim(), "3/4");
  assert.equal(await toolbar(page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).inputValue(), "112");
  check("reopened from the library with no file chosen", `name "${reopenedName}", 3/4, 112 BPM`);
  // Everything the author set must be back.
  const pad = savedEditor(page).locator('[data-track-id="0:5"]');
  assert.equal(await pad.locator("select").inputValue(), "warm-pad");
  assert.equal(await savedEditor(page).locator('[data-track-id="0:10"] select').inputValue(), "rock-kit");
  assert.equal(await pad.getByRole("slider", { name: /^Volume track/ }).inputValue(), "-12");
  assert.equal(await pad.getByRole("button", { name: /^Mute track/ }).getAttribute("aria-pressed"), "false");
  assert.equal(await savedEditor(page).getByLabel("Chuỗi hợp âm của Style").inputValue(), "Fmaj7 | Fm7");
  check("instrument choice, kit, volume and chords persisted", "Warm Pad, Rock Kit, -12 dB, Fmaj7 | Fm7");
  assert(await savedEditor(page).getByRole("button", { name: "Intro (trống)" }).isDisabled());
  assert(await savedEditor(page).getByRole("button", { name: "Outro (trống)" }).isDisabled());
  assert(await savedEditor(page).getByRole("button", { name: "Phát Main B từ kho" }).isEnabled());
  check("saved Style flags Intro and Outro as empty and plays Main A/B");
  await reopen.act("Phát Main B", () => savedEditor(page).getByRole("button", { name: "Phát Main B từ kho" }).click());
  const seenSaved = await playUntil(page, /Ô \d/);
  const shownChord = (await page.getByTestId("current-chord").innerText()).trim();
  await shot(page, "04-saved-editor-playing-desktop");
  await reopen.act("Dừng", () => page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click());
  const reopenOps = reopen.done();
  check("saved Style plays without its source file", `${seenSaved.at(-1)} · ${shownChord}`);

  // ---- publish ---------------------------------------------------------------------------------------------------
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialogPublish = dialogOf(page);
  await dialogPublish.waitFor();
  const needsAck = await dialogPublish.getByLabel("Tôi đã xem các cảnh báo trên trước khi xuất bản.").count();
  if (needsAck) await dialogPublish.getByLabel("Tôi đã xem các cảnh báo trên trước khi xuất bản.").check();
  await dialogPublish.getByRole("button", { name: "Xuất bản", exact: true }).click();
  assert(/Đã xuất bản bản 1/.test(await dialogPublish.getByTestId("save-result").innerText()));
  await dialogPublish.getByRole("button", { name: "Đóng", exact: true }).click();
  check("Publish succeeds after validation", needsAck ? "import warnings acknowledged" : "no warnings");

  await tab(page, "Thư viện người dùng").click();
  await page.locator('[data-testid="user-style-library"] li.style-card').first().waitFor();
  const card = page.locator('[data-testid="user-style-library"] li.style-card');
  assert.equal(await card.count(), 1);
  assert(/Waltz · 112 BPM · 3\/4/.test(await card.innerText()), await card.innerText());
  await page.getByRole("button", { name: /^Waltz/ }).first().waitFor({ timeout: 5000 }); // the category chip Waltz is listed
  await shot(page, "05-user-library-desktop");
  await card.getByRole("button", { name: /^Nghe thử / }).click();
  await page.waitForFunction(() => document.querySelector('[data-testid="user-style-library"] button[aria-pressed="true"][aria-label^="Dừng nghe thử"]'), null, { timeout: 20000 });
  await page.waitForTimeout(800);
  await card.getByRole("button", { name: /^Dừng nghe thử / }).click();
  await card.getByRole("button", { name: /^Chọn / }).click();
  const chosen = await page.getByTestId("selected-style").innerText();
  assert(/Đã chọn: Lantern Waltz · fixture 3\/4 · ghim bản 1/.test(chosen), chosen);
  check("User Style Library lists the published Style, auditions it and selects revision 1", chosen);

  // ---- editing must never change the published revision ---------------------------------------------------------
  await tab(page, "Style Editor").click();
  await savedEditor(page).waitFor();
  await toolbar(page).getByRole("spinbutton", { name: "Tempo mặc định (BPM)" }).fill("101");
  await toolbar(page).getByRole("textbox", { name: "Tên Style", exact: true }).fill("Lantern Waltz bản sửa");
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialogEdit = dialogOf(page);
  await dialogEdit.waitFor();
  assert(/bản đang xuất bản không bị thay đổi/.test(await dialogEdit.getByTestId("dialog-revision").innerText()));
  await dialogEdit.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  const editResult = await dialogEdit.getByTestId("save-result").innerText();
  assert(/Đã lưu bản nháp 2/.test(editResult), editResult);
  await dialogEdit.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Thư viện người dùng").click();
  const stillV1 = await page.locator('[data-testid="user-style-library"] li.style-card').innerText();
  assert(/Lantern Waltz · fixture 3\/4/.test(stillV1) && /112 BPM/.test(stillV1) && !/101 BPM/.test(stillV1), stillV1);
  check("editing a draft leaves the published revision untouched for users", "still revision 1, 112 BPM");
  await tab(page, "Quản lý kho").click();
  await page.getByRole("button", { name: /^Lịch sử bản của / }).click();
  const rows = await revisionRows(page);
  assert.deepEqual(rows, [["2", "draft"], ["1", "published"]]);
  check("revision history shows draft 2 above published 1", JSON.stringify(rows));
  await shot(page, "06-admin-revisions");
  await page.getByRole("button", { name: /^Xuất bản / }).first().click();
  const publishCheck = page.getByTestId("publish-check");
  await publishCheck.waitFor();
  const publishAck = publishCheck.getByRole("checkbox");
  if (await publishAck.count()) await publishAck.check();
  await publishCheck.getByRole("button", { name: "Xác nhận xuất bản" }).click();
  await page.getByTestId("admin-message").filter({ hasText: "Đã xuất bản" }).waitFor();
  await page.getByRole("button", { name: /^Lịch sử bản của / }).click();
  const after = await revisionRows(page);
  assert.deepEqual(after, [["2", "published"], ["1", "superseded"]]);
  await tab(page, "Thư viện người dùng").click();
  const nowV2 = await page.locator('[data-testid="user-style-library"] li.style-card').innerText();
  assert(/Lantern Waltz bản sửa/.test(nowV2) && /101 BPM/.test(nowV2), nowV2);
  check("publishing revision 2 supersedes revision 1; users now see revision 2", JSON.stringify(after));

  // ---- Save As New ------------------------------------------------------------------------------------------------
  await tab(page, "Style Editor").click();
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialogCopy = dialogOf(page);
  await dialogCopy.waitFor();
  await dialogCopy.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Lantern Waltz bản sao");
  await dialogCopy.getByLabel("Danh mục Style").selectOption({ label: "Ballad" });
  await dialogCopy.getByRole("button", { name: "Lưu thành Style mới", exact: true }).click();
  assert(/Đã tạo Style mới “Lantern Waltz bản sao”/.test(await dialogCopy.getByTestId("save-result").innerText()));
  await dialogCopy.getByTestId("publish-blockers").waitFor();
  assert(/xác nhận quyền/.test(await dialogCopy.getByTestId("publish-blockers").innerText()), "a copy asks for rights again");
  await dialogCopy.getByRole("button", { name: "Đóng", exact: true }).click();
  await tab(page, "Quản lý kho").click();
  assert.equal(await page.locator('[data-testid="catalog-admin"] li[data-style-id]').count(), 2);
  assert.equal(await page.locator('[data-testid="catalog-admin"] li[data-status="draft"]').count(), 1);
  await tab(page, "Thư viện người dùng").click();
  assert.equal(await page.locator('[data-testid="user-style-library"] li.style-card').count(), 1, "the copy is a Draft and invisible to users");
  check("Save As New creates an independent Draft with a new Style ID that asks for rights again");

  // ---- Unpublish --------------------------------------------------------------------------------------------------
  await tab(page, "Quản lý kho").click();
  await page.getByRole("button", { name: /^Gỡ xuất bản Lantern Waltz bản sửa$/ }).click();
  await page.getByTestId("admin-message").filter({ hasText: "Đã gỡ xuất bản" }).waitFor();
  await tab(page, "Thư viện người dùng").click();
  await page.getByTestId("user-library-empty").waitFor({ timeout: 5000 }); // the library loads asynchronously after the tab opens
  await tab(page, "Quản lý kho").click();
  // R06B: the catalog list is mounted anew and loads asynchronously; wait for its first row before counting (this wait is the only change; found in R06).
  await page.locator('[data-testid="catalog-admin"] li[data-style-id]').first().waitFor();
  assert.equal(await page.locator('[data-testid="catalog-admin"] li[data-status="unpublished"]').count(), 1);
  await page.reload();
  await tab(page, "Quản lý kho").click();
  await page.locator('[data-testid="catalog-admin"] li[data-style-id]').first().waitFor();
  assert.equal(await page.locator('[data-testid="catalog-admin"] li[data-style-id]').count(), 2);
  assert.equal(await page.locator('[data-testid="catalog-admin"] li[data-status="unpublished"]').count(), 1);
  await page.getByRole("button", { name: /^Lịch sử bản của Lantern Waltz bản sửa$/ }).click();
  const withdrawn = await revisionRows(page);
  assert.deepEqual(withdrawn, [["2", "withdrawn"], ["1", "superseded"]]);
  check("Unpublish removes the Style from users, keeps both revisions and survives a reload", JSON.stringify(withdrawn));

  // ---- categories are data: add, rename, reorder, archive; they persist ------------------------------------------
  const categoryNames = () => page.locator('[data-testid="categories-panel"] li[data-category-id] > strong').allInnerTexts();
  await tab(page, "Quản lý kho").click();
  await page.getByTestId("categories-panel").locator("summary").click();
  const initialNames = await categoryNames();
  assert.deepEqual(initialNames, ["Pop", "Ballad", "Rock", "Latin", "Jazz", "Dance", "Country", "Waltz", "Traditional"]);
  await page.getByLabel("Tên danh mục mới cần thêm", { exact: true }).fill("Bossa");
  await page.getByRole("button", { name: "Thêm danh mục", exact: true }).click();
  await page.getByTestId("admin-message").filter({ hasText: "Đã thêm danh mục" }).waitFor();
  await page.getByRole("button", { name: "Đổi tên Bossa", exact: true }).click();
  await page.getByLabel("Tên danh mục mới", { exact: true }).fill("Bossa Nova");
  await page.getByRole("button", { name: "Lưu tên", exact: true }).click();
  await page.getByTestId("admin-message").filter({ hasText: "Đã đổi tên danh mục" }).waitFor();
  await page.getByRole("button", { name: "Đưa Bossa Nova lên", exact: true }).click();
  await page.getByTestId("admin-message").filter({ hasText: "Đã đổi thứ tự" }).waitFor();
  await page.reload();
  await tab(page, "Quản lý kho").click();
  await page.getByTestId("categories-panel").locator("summary").click();
  await page.locator('[data-testid="categories-panel"] li[data-category-id]').first().waitFor();
  const renamedNames = await categoryNames();
  assert.deepEqual(renamedNames, ["Pop", "Ballad", "Rock", "Latin", "Jazz", "Dance", "Country", "Waltz", "Bossa Nova", "Traditional"]);
  check("categories can be added, renamed and reordered, and persist after reload", renamedNames.join(" · "));
  await page.getByRole("button", { name: "Lưu trữ Bossa Nova", exact: true }).click();
  await page.getByTestId("admin-message").filter({ hasText: "Đã lưu trữ danh mục" }).waitFor();
  await tab(page, "Style Editor").click();
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const categoryOptions = await dialogOf(page).getByLabel("Danh mục Style").locator("option").allInnerTexts();
  assert(!categoryOptions.includes("Bossa Nova") && categoryOptions.includes("Traditional"), categoryOptions.join(","));
  await dialogOf(page).getByRole("button", { name: "Đóng", exact: true }).click();
  check("an archived category can no longer receive Styles", categoryOptions.join(" · "));

  // ---- Flow 3: 4/4 fixture and 6/8 file, saved, reloaded, reopened -----------------------------------------------
  await tab(page, "Style Editor").click();
  // Back to the import view through the toolbar menu of the saved editor.
  await openImportView(page);
  await page.getByRole("button", { name: "Fixture SFF2" }).click();
  await waitReadyLab(page);
  const funk = new Ledger("fixture-4-4-edit-save");
  const firstInstrument = page.locator("[data-track-id]").first().locator("select").first();
  const chosenInstrument = await firstInstrument.evaluate(select => [...select.options].filter(option => !option.disabled && option.value && option.value !== select.value).at(0)?.value);
  assert(chosenInstrument, "an alternative instrument exists");
  await funk.act("Đổi âm sắc track đầu", () => firstInstrument.selectOption(chosenInstrument));
  await funk.act("Chỉnh volume", () => setRange(page.locator('input[aria-label^="Volume kênh"]').first(), -15));
  await funk.act("Mute track thứ hai", () => page.locator('button[aria-label^="Mute kênh"]').nth(1).click());
  await funk.act("Phát Main A", () => page.getByRole("button", { name: "Phát Main A", exact: true }).click());
  await playUntil(page, /Ô \d/);
  await funk.act("Dừng", () => page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click());
  await funk.act("Lưu Style…", () => toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click());
  const dialogFunk = dialogOf(page);
  await dialogFunk.waitFor();
  await funk.act("Đổi tên Style", () => dialogFunk.getByRole("textbox", { name: "Tên Style", exact: true }).fill("Funk Pop 4/4 thử nghiệm"));
  await funk.act("Xác nhận quyền", () => dialogFunk.getByLabel("Tôi xác nhận có quyền đưa Style này vào thư viện người dùng.").check());
  const funkAck = dialogFunk.getByLabel("Tôi đã xem các cảnh báo trên trước khi xuất bản.");
  if (await funkAck.count()) await funk.act("Xác nhận đã xem cảnh báo", () => funkAck.check());
  await funk.act("Xuất bản", () => dialogFunk.getByRole("button", { name: "Xuất bản", exact: true }).click());
  assert(/Đã xuất bản bản 1/.test(await dialogFunk.getByTestId("save-result").innerText()));
  await dialogFunk.getByRole("button", { name: "Đóng", exact: true }).click();
  funk.done();
  await tab(page, "Quản lý kho").click();
  await page.getByTestId("categories-panel").locator("summary").click();
  await page.getByRole("button", { name: "Lưu trữ Pop", exact: true }).click();
  const blockedArchive = await page.getByTestId("admin-message").filter({ hasText: "còn Style đang xuất bản" }).innerText();
  check("a category that still has a published Style cannot be archived", blockedArchive.replace(/\s+/g, " "));
  await page.reload();
  await tab(page, "Quản lý kho").click();
  await page.getByRole("button", { name: /^Mở Funk Pop 4\/4 thử nghiệm trong editor$/ }).click();
  await savedEditor(page).waitFor();
  assert.equal((await toolbar(page).getByTestId("meter-label").innerText()).trim(), "4/4");
  const firstTrack = savedEditor(page).locator("[data-track-id]").first();
  assert.equal(await firstTrack.locator("select").inputValue(), chosenInstrument);
  assert.equal(await savedEditor(page).locator("[data-track-id]").nth(1).getByRole("button", { name: /^Mute track/ }).getAttribute("aria-pressed"), "true");
  await savedEditor(page).getByRole("button", { name: "Phát Main B từ kho" }).click();
  await playUntil(page, /Ô \d/);
  await page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
  check("4/4 Style: instrument change and mute persisted across reload and play from the library", `instrument ${chosenInstrument}`);

  await openImportView(page);
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(harbor);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  // R13: the section selects live in the (closed by default) Advanced area; hook adaptation only.
  const advancedToggle = page.getByRole("button", { name: "Nâng cao", exact: true });
  if ((await advancedToggle.getAttribute("aria-pressed")) !== "true") await advancedToggle.click();
  await page.waitForFunction(() => document.body.innerText.includes("Harbor A"), null, { timeout: 90000 });
  await page.waitForTimeout(500);
  await page.getByLabel("Section nguồn cho Main A").selectOption("Harbor A");
  await page.getByLabel("Section nguồn cho Main B").selectOption("Harbor B");
  await page.locator(".chord-input input").fill("C, G@7");
  const rangeError = await page.getByTestId("chord-error").innerText();
  assert(/hợp lệ từ @1 đến @6/.test(rangeError), rangeError);
  check("6/8 chord timeline reports an out-of-range @n before playback", rangeError);
  await page.locator(".chord-input input").fill("C, G@4 | Am, F@6");
  const timeline = (await page.locator('[data-testid="chord-timeline"]:visible').innerText()).replace(/\s+/g, " ");
  assert(/Ô 1 C G @4/.test(timeline) && /Ô 2 Am F @6/.test(timeline), timeline);
  await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
  const harborSeen = await playUntil(page, /^G · Ô 1 · Vị trí 4$/, 25000);
  const soundingChip = await page.locator('[data-testid="chord-timeline"]:visible .chord-chip.sounding').innerText();
  assert(/^G/.test(soundingChip), soundingChip);
  check("chord timeline shows positions per bar and highlights the sounding chord", `${timeline} · sounding ${soundingChip.replace(/\s+/g, " ")}`);
  await page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
  check("6/8: chord G@4 sounds at position 4 (R02 rule) in the editor", harborSeen.at(-1));
  await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
  const dialogHarbor = await saveInDialog(page, { name: "Harbor Swing 6/8 thử nghiệm", category: "Jazz", basis: "Nguyên bản do dự án tự tạo", statement: "Fixture nguyên bản 6/8 do dự án tự tạo." });
  const harborAck = dialogHarbor.getByLabel("Tôi đã xem các cảnh báo trên trước khi xuất bản.");
  if (await harborAck.count()) await harborAck.check();
  await dialogHarbor.getByRole("button", { name: "Lưu bản nháp", exact: true }).click();
  assert(/Đã lưu bản nháp 1/.test(await dialogHarbor.getByTestId("save-result").innerText()));
  await dialogHarbor.getByRole("button", { name: "Đóng", exact: true }).click();
  await page.reload();
  await tab(page, "Quản lý kho").click();
  await page.getByRole("button", { name: /^Mở Harbor Swing 6\/8 thử nghiệm trong editor$/ }).click();
  await savedEditor(page).waitFor();
  assert.equal((await toolbar(page).getByTestId("meter-label").innerText()).trim(), "6/8");
  assert.equal(await savedEditor(page).getByLabel("Chuỗi hợp âm của Style").inputValue(), "C, G@4 | Am, F@6");
  await savedEditor(page).getByRole("button", { name: "Phát Main A từ kho" }).click();
  const harborSaved = await playUntil(page, /^G · Ô 1 · Vị trí 4$/, 25000);
  await page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
  check("6/8 Style reopened from the library without its file: meter 6/8 and G@4 at position 4", harborSaved.at(-1));

  // ---- layout on desktop, tablet and 390x844 ----------------------------------------------------------------------
  const sizes = [["desktop", 1280, 900], ["tablet", 820, 1180], ["mobile", 390, 844]];
  report.layout = {};
  for (const [name, width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    await tab(page, "Style Editor").click();
    await noOverflow(page, `${name} editor`);
    const dock = page.locator('[data-testid="transport-dock"]:visible');
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const box = await dock.boundingBox();
    assert(box && box.y >= 0 && box.y + box.height <= height + 1, `${name}: dock outside the viewport ${JSON.stringify(box)}`);
    assert(await dock.getByRole("button", { name: "Dừng phát nhanh" }).isVisible() && await dock.getByRole("button", { name: "Phát lại từ đầu" }).isVisible());
    assert(await dock.getByRole("spinbutton", { name: "Tempo phát (BPM)" }).isVisible() && await dock.getByLabel("Loop").isVisible());
    const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    report.layout[name] = { viewport: [width, height], dock: box, pageHeight };
    await shot(page, `07-editor-${name}-scrolled-bottom`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await toolbar(page).getByRole("button", { name: /^(Lưu Style…|Lưu bản nháp)$/ }).click();
    const dialog = dialogOf(page);
    await dialog.waitFor();
    const dialogBox = await dialog.boundingBox();
    assert(dialogBox && dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= width + 1, `${name}: dialog outside viewport`);
    assert(await dialog.getByRole("button", { name: "Lưu bản nháp", exact: true }).isVisible());
    await shot(page, `08-save-dialog-${name}`);
    await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
    for (const [tabName, id] of [["Quản lý kho", "08-admin"], ["Thư viện người dùng", "09-library"]]) {
      await tab(page, tabName).click();
      await noOverflow(page, `${name} ${tabName}`);
      await shot(page, `${id}-${name}`);
    }
    check(`${name} ${width}x${height}: no horizontal overflow, dock and Save dialog fit, transport reachable at page bottom`, `page ${pageHeight}px`);
  }

  // ---- real touch emulation on 390x844 -----------------------------------------------------------------------------
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const mobile = await mobileContext.newPage();
  watch(mobile, "mobile-touch");
  await mobile.goto(origin);
  await mobile.waitForSelector("button.stop", { timeout: 90000 });
  await waitReadyLab(mobile);
  const touch = new Ledger("mobile-390x844-fixture-save-reopen");
  await touch.act("Phát Main A", () => mobile.getByRole("button", { name: "Phát Main A", exact: true }).tap());
  await playUntil(mobile, /Ô \d/);
  await touch.act("Dừng (thanh điều khiển)", () => mobile.getByRole("button", { name: "Dừng phát nhanh", exact: true }).tap());
  await mobile.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const mobileDock = await mobile.locator('[data-testid="transport-dock"]:visible').boundingBox();
  assert(mobileDock && mobileDock.y + mobileDock.height <= 844 + 1);
  await touch.act("Phát từ thanh điều khiển ở cuối trang", () => mobile.getByRole("button", { name: /từ thanh điều khiển$/ }).tap());
  await playUntil(mobile, /Ô \d/);
  await touch.act("Dừng nhanh ở cuối trang", () => mobile.getByRole("button", { name: "Dừng phát nhanh", exact: true }).tap());
  await shot(mobile, "10-mobile-touch-bottom-transport");
  touch.done();
  check("390x844 touch: Play and Stop stay reachable at the bottom of a long page", `dock bottom ${Math.round(mobileDock.y + mobileDock.height)}px`);
  await mobileContext.close();

  assert.deepEqual(report.consoleErrors, [], `console errors: ${report.consoleErrors.join(" | ")}`);
  check("no console errors or page errors", "favicon 404 ignored");
  report.operations = { authoringWithR01Steps: authoringOps, reopenAfterReload: reopenOps, r01Baseline: { authoring: 23, reopen: 8 } };
  await writeFile(resolve(output, "style-manager-report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(`${report.checks.length} checks passed. Operations: authoring ${authoringOps} (R01: 23), reopen ${reopenOps} (R01: 8).`);
} finally {
  await browser.close();
}
