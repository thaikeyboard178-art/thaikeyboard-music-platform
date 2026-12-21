// MT-05V2.R16E acceptance in Chromium: the Style Editor inside the Style Import Lab (the Upload → Listen → Refine screen), sharing the Lab's player.
//   node client/src/modules/arranger-studio/tools/check-r16e-lab-editor.mjs /tmp/r16e-qa [style.sty]   (Lab dev server on 4186)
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
const report = { origin, file: process.argv[3] ? "(owner-supplied file)" : "lab-original-sff2.sty", checks: [], consoleErrors: [], screenshots: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };
const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
const shot = async (page, name) => { await page.screenshot({ path: resolve(output, `${name}.png`) }); report.screenshots.push(`${name}.png`); };

try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on("console", message => { if (message.type() === "error" && !/favicon/.test(message.text() + (message.location()?.url ?? ""))) report.consoleErrors.push(message.text()); });
  page.on("pageerror", error => report.consoleErrors.push(`PAGEERROR ${error.message}`));
  await page.goto(origin);
  await page.waitForSelector("button.stop", { timeout: 90000 });
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(file);
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText), null, { timeout: 120000 });
  await page.waitForTimeout(500);

  // ---- collapsed by default; the Upload → Listen → Refine screen is not made heavier --------------------------------------------------------------------
  const panel = page.getByTestId("style-editor-panel");
  await panel.waitFor();
  assert.equal(await panel.evaluate(element => element.open), false, "collapsed by default");
  assert.equal(await page.getByTestId("style-editor").count(), 0, "nothing is built while collapsed");
  check("Style Editor panel is collapsed by default and builds nothing while closed");

  // ---- reuse: one player, one transport, one master, one mixer -----------------------------------------------------------------------------------
  await panel.locator("summary").click();
  const ed = page.getByTestId("style-editor");
  await ed.waitFor();
  assert.equal(await page.getByTestId("transport-dock").count(), 1);
  assert.equal(await page.getByLabel("Master volume").count(), 1);
  assert.equal(await page.getByLabel("Zoom trục thời gian").count(), 1);
  assert.equal(await ed.locator('input[aria-label^="Master"], [data-testid="vse-mixer"], .mixer-row').count(), 0, "the editor carries no mixer of its own");
  assert.equal(await ed.locator("audio, [data-testid=\"transport-dock\"]").count(), 0);
  const modes = await ed.locator("[data-mode-tab]").evaluateAll(list => list.map(item => item.textContent));
  assert.deepEqual(modes, ["Pattern", "Piano Roll", "Arrangement"]);
  const mixerIds = await page.locator(".workbench .mixer-row[data-track-id]").evaluateAll(list => list.map(item => item.getAttribute("data-track-id")).filter(Boolean));
  const editorIds = await ed.getByTestId("vse-track-row").evaluateAll(list => list.map(item => item.getAttribute("data-vse-track")));
  assert.deepEqual(editorIds, mixerIds, "the editor shows exactly the tracks of the Lab's mixer");
  check("Editor reuses the Lab's player, transport and mixer (no duplicates); same tracks as the mixer", `${mixerIds.length} tracks`);
  await ed.scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(output, "01-open-pattern.png") }); report.screenshots.push("01-open-pattern.png");

  // ---- section sync: the Lab's section button steers the editor ------------------------------------------------------------------------------------
  await page.getByRole("button", { name: "Phát Main B", exact: true }).click();
  await page.waitForSelector('[data-testid="vse-playhead"]', { timeout: 30000 });
  assert.equal(await ed.locator('[data-section-chip="main-b"]').getAttribute("aria-pressed"), "true", "editor shows the section that was played");
  const samples = [];
  for (let i = 0; i < 7; i++) {
    samples.push(await page.evaluate(() => {
      const head = document.querySelector('[data-testid="vse-playhead"]');
      const canvas = document.querySelector('[data-testid="vse-pattern"]');
      const dock = document.querySelector('[data-testid="dock-position"]');
      if (!head || !canvas) return { x: null, dock: dock?.textContent ?? "" };
      const barPx = parseFloat(getComputedStyle(canvas).getPropertyValue("--vse-bar"));
      const x = head.getBoundingClientRect().left - canvas.getBoundingClientRect().left - 176;
      return { x, bar: Math.floor(x / barPx) + 1, dock: dock?.textContent ?? "" };
    }));
    await page.waitForTimeout(450);
  }
  const seen = samples.filter(item => item.x !== null);
  assert(seen.length >= 4, `cursor visible while the Lab plays (${seen.length}/7)`);
  const off = seen.filter(item => { const m = /Ô (\d+)/.exec(item.dock); return m && Math.abs(Number(m[1]) - item.bar) > 1; });
  assert.equal(off.length, 0, `cursor bar matches the Lab transport: ${JSON.stringify(off)}`);
  await shot(page, "02-playing-from-lab");
  check("Lab playback drives the editor: section follows, cursor matches the transport bar", `bars ${seen.map(item => item.bar).join(",")} · ${seen.at(-1).dock.trim()}`);
  await page.getByTestId("transport-dock").getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('[data-testid="vse-playhead"]'), null, { timeout: 5000 });
  check("Stopping from the Lab's transport removes the cursor");

  // ---- the editor's own Play uses the same player ----------------------------------------------------------------------------------------------------
  await ed.locator('[data-section-chip="main-a"]').click();
  await ed.getByRole("button", { name: "Phát Main A trong Style Editor" }).click();
  await page.waitForSelector('[data-testid="vse-playhead"]', { timeout: 30000 });
  assert.match(await page.getByTestId("dock-position").innerText(), /Ô \d/, "the Lab's transport shows the position");
  assert.match(await page.getByTestId("playback-status").innerText(), /Đang phát|phát/i);
  await ed.getByRole("button", { name: "Dừng phát trong Style Editor" }).click();
  await page.waitForFunction(() => !document.querySelector('[data-testid="vse-playhead"]'), null, { timeout: 5000 });
  check("Play/Stop inside the editor go through the Lab's player (transport and status react)");

  // ---- track sync both ways --------------------------------------------------------------------------------------------------------------------------------
  const target = mixerIds.at(-1);
  await page.locator(`.workbench .mixer-row[data-track-id="${target}"] .track-identity`).click();
  await ed.locator('[data-mode-tab="roll"]').click();
  assert.equal(await ed.locator(`[data-roll-track="${target}"]`).getAttribute("aria-pressed"), "true", "mixer choice reaches the editor");
  const other = mixerIds[1];
  await ed.locator(`[data-roll-track="${other}"]`).click();
  await page.waitForFunction(id => document.querySelector(`.workbench .mixer-row[data-track-id="${id}"]`)?.classList.contains("focus"), other, { timeout: 3000 });
  check("Selected track is shared both ways between the mixer and the editor");
  await shot(page, "03-roll-synced");

  // ---- chords: the Lab's progression field drives the editor's real notes ------------------------------------------------------------------
  const titles = (layer) => ed.locator(`.vse-note.${layer}`).evaluateAll(list => list.slice(0, 40).map(item => item.getAttribute("data-note-info")));
  const roll = ed.locator(`[data-roll-track="${mixerIds[0]}"]`); // a pitched track: drums do not move with chords
  await roll.click();
  const realBefore = await titles("real"), srcBefore = await titles("src");
  await page.locator(".chord-input input").fill("E | C#m | A | B");
  await page.waitForTimeout(500);
  assert.notDeepEqual(await titles("real"), realBefore, "real notes follow the Lab's chords");
  assert.deepEqual(await titles("src"), srcBefore, "source pattern is unchanged");
  check("The Lab's chord progression drives the editor's real notes; source untouched");

  // ---- the three modes keep working inside the Lab ---------------------------------------------------------------------------------------------------
  await ed.locator('[data-mode-tab="arrangement"]').click();
  assert((await ed.locator("[data-clip]").count()) === mixerIds.length * 6);
  await ed.locator('[data-mode-tab="pattern"]').click();
  assert((await ed.getByTestId("vse-track-row").count()) === mixerIds.length);
  check("Pattern / Piano Roll / Arrangement all work on the imported Style");

  // ---- collapse again; the rest of the screen still works ---------------------------------------------------------------------------------------------------
  await panel.locator("summary").click();
  await page.waitForFunction(() => !document.querySelector('[data-testid="style-editor"]'), null, { timeout: 5000 });
  await page.getByRole("button", { name: "Phát Main A", exact: true }).click();
  await page.waitForFunction(() => /Ô \d/.test(document.querySelector('[data-testid="dock-position"]')?.textContent ?? ""), null, { timeout: 30000 });
  await page.getByTestId("transport-dock").getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
  check("Collapsed, the editor disappears and the normal Listen flow is untouched");

  await panel.locator("summary").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert(overflow <= 0, `horizontal overflow ${overflow}px at 390 wide`);
  await shot(page, "04-mobile-390");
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
