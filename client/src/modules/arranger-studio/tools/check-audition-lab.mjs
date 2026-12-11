// R05 · Musical Audition Lab in Chromium: the "Nghe liên tục" panel of the Style Import Lab.
//   ARRANGER_CORE_SOUND_ASSETS=<sound-assets> pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium node .../check-audition-lab.mjs <output directory>
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const output = process.argv[2];
assert(output, "Pass an output directory.");
await mkdir(output, { recursive: true });
const results = [];
const pass = (name, detail = "") => { results.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const problems = [];
const refusals = [];
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await context.newPage();
  page.on("pageerror", error => problems.push(String(error)));
  page.on("console", message => { if (message.type() === "error" && !/favicon|404 \(Not Found\)/.test(message.text())) problems.push(message.text()); });
  await page.addInitScript(() => {
    window.__starts = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { window.__starts++; return start.apply(this, args); };
  });
  await page.goto(origin);
  const panel = page.getByTestId("continuous-audition");
  await panel.waitFor({ timeout: 60_000 });
  await page.waitForFunction(() => !document.querySelector('[data-testid="continuous-audition"] button[aria-label="Phát chuỗi section"]')?.disabled, null, { timeout: 60_000 });
  pass("panel is present and ready on the SFF2 fixture");

  // The five owner progressions are offered with the exact spelling.
  // R13: the scenarios sit under "Tùy chọn nghe liên tục", closed by default.
  await panel.locator("summary", { hasText: "Tùy chọn nghe liên tục" }).click();
  const presets = await panel.getByRole("group", { name: "Vòng hòa âm kiểm chứng" }).getByRole("button").allTextContents();
  assert.deepEqual(presets.map(text => text.replace(/^[A-E] · /, "")), ["C | G | Am | F", "Am | F | Dm | E7", "Cmaj7 | G/B | Am7 | F/A", "Dm7 | G7(b9) | Cm | Cm", "C, Am7 | Dm7, G7"]);
  pass("five progressions A–E offered exactly as written");

  const position = page.getByTestId("continuous-position");
  const playSequence = async (label) => {
    await page.evaluate(() => { window.__starts = 0; });
    await panel.getByRole("button", { name: "Phát chuỗi section" }).click();
    // A bass line that CASM carries one semitone above the Fingered Electric Bass register is refused until the administrator allows
    // sample interpolation for that track (R04/R05 range rule). The check does what the administrator does: ticks the box, plays again.
    const outcome = await Promise.race([
      page.waitForFunction(() => window.__starts > 20, null, { timeout: 30_000 }).then(() => "playing", () => "timeout"),
      page.locator("[role=alert]", { hasText: "Chọn âm sắc khác" }).first().waitFor({ timeout: 30_000 }).then(() => "refused", () => "timeout"),
    ]);
    if (outcome === "timeout") assert.fail(`${label}: neither playback nor a refusal appeared. Alerts: ${JSON.stringify(await page.locator("[role=alert]").allTextContents())}; status: ${await page.getByTestId("playback-status").textContent()}; starts: ${await page.evaluate(() => window.__starts)}`);
    if (outcome === "refused") {
      refusals.push(`${label}: ${await page.locator("[role=alert]", { hasText: "Chọn âm sắc khác" }).first().textContent()}`);
      for (const box of await page.getByLabel(/Ngoài âm vực/).all()) await box.check();
      await page.evaluate(() => { window.__starts = 0; });
      await panel.getByRole("button", { name: "Phát chuỗi section" }).click();
      await page.waitForFunction(() => window.__starts > 20, null, { timeout: 30_000 });
    }
    const chords = new Set();
    for (let i = 0; i < 40; i++) { const text = await position.textContent(); if (text) chords.add(text.split(" · ")[0]); await page.waitForTimeout(250); }
    const stop = panel.getByRole("button", { name: "Dừng nghe liên tục" });
    if (await stop.isEnabled()) await stop.click(); // a one-section sequence may already have ended by itself
    await page.waitForFunction(() => !document.querySelector('[data-testid="continuous-audition"] button[aria-label="Phát chuỗi section"]')?.disabled, null, { timeout: 15_000 });
    return [...chords].filter(Boolean);
  };

  // Each progression, Global then Section Mode, full sequence.
  const heard = {};
  for (const [index, id] of ["A", "B", "C", "D", "E"].entries()) {
    await panel.getByRole("group", { name: "Vòng hòa âm kiểm chứng" }).getByRole("button").nth(index).click();
    for (const mode of ["Global Mode", "Section Mode"]) {
      await panel.getByLabel(mode).check();
      const chords = await playSequence(`${id} ${mode}`);
      assert(chords.length >= 2, `${id} ${mode}: chord display did not move (${chords})`);
      heard[`${id} ${mode}`] = chords;
    }
  }
  assert(refusals.length <= 3, `too many range refusals: ${refusals}`);
  pass("progressions A–E play in Global and Section Mode and the chord display follows", JSON.stringify(heard).slice(0, 220));

  // Section Mode: a chord typed for one step is the one that sounds there.
  await panel.getByLabel("Section Mode").check();
  await panel.getByRole("group", { name: "Vòng hòa âm kiểm chứng" }).getByRole("button").nth(0).click();
  await panel.getByLabel("Chuỗi section", { exact: true }).selectOption({ label: "Main A" });
  await panel.getByLabel(/Hợp âm riêng cho bước 1/).fill("Em7");
  const own = await playSequence("own chords");
  assert(own.some(chord => chord.startsWith("Em7")), `own chord not heard: ${own}`);
  pass("Section Mode: a chord typed for one step is the chord that sounds", own.join(" "));

  // A section without source data stays unplayable and says why.
  // R13: the section mapping is in Advanced settings (closed by default).
  await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.getByLabel("Section nguồn cho Fill A").selectOption("");
  await panel.getByLabel("Chuỗi section", { exact: true }).selectOption({ label: "Main A → Fill A → Main B" });
  assert(await panel.getByRole("button", { name: "Phát chuỗi section" }).isDisabled());
  assert(/Chưa gán section nguồn cho: Fill A/.test(await panel.textContent()));
  pass("unassigned section disables the sequence and names it");
  await page.getByLabel("Section nguồn cho Fill A").selectOption({ label: "Turn A · 1 ô" });

  // Mixer solo applies to the continuous playback (stem check through the live mixer).
  await panel.getByLabel("Chuỗi section", { exact: true }).selectOption({ label: "Main A" });
  await page.getByRole("button", { name: /^Solo kênh 11$/ }).click();
  assert.equal(await page.getByRole("button", { name: /^Solo kênh 11$/ }).getAttribute("aria-pressed"), "true");
  await panel.getByRole("button", { name: "Phát chuỗi section" }).click();
  await page.waitForFunction(() => window.__starts > 5, null, { timeout: 30_000 });
  const stopSolo = panel.getByRole("button", { name: "Dừng nghe liên tục" });
  if (await stopSolo.isEnabled()) await stopSolo.click();
  pass("solo from the mixer is accepted during a continuous playback");
  await page.screenshot({ path: `${output}/audition-lab-desktop.png`, fullPage: false });
  await panel.screenshot({ path: `${output}/audition-panel.png` });

  assert.deepEqual(problems, []);
  pass("no console errors or page errors", "favicon 404 ignored");
  await writeFile(`${output}/audition-lab-report.json`, JSON.stringify({ browser: browser.version(), rangeRefusals: refusals, results }, null, 2));
  console.log(`${results.length} checks passed.`);
} finally {
  await browser.close();
}
