// MT-05V2.R05A: Chromium check of the Style Mixer profiles and the A/B/C listening page.
//   ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=… node client/src/modules/arranger-studio/tools/check-r05a-mix.mjs <outdir> <style.prs> <mix-dir>
// (1) Restore each profile JSON in the Lab with the real Style file, read the Volume/Master sliders back, export the
//     configuration again and compare it with the profile (the Style Mixer round-trips). Restoring B or C and then A must
//     not leave anything of B/C behind.
// (2) Open the A/B/C comparison page: switch variants, keep the playhead, blind mode shuffles and reveals.
// Needs the Style Import Lab dev server (ARRANGER_DEV_ORIGIN, default http://127.0.0.1:4186).
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [output, styleFile, mixDir] = process.argv.slice(2);
assert(output && styleFile && mixDir, "Usage: check-r05a-mix.mjs <outdir> <style.prs> <mix-dir>");
await mkdir(output, { recursive: true });
const { chromium } = createRequire(import.meta.url)(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186/";
const profileDir = fileURLToPath(new URL("../../../../../docs/arranger-studio/mix-profiles/", import.meta.url));
const profileFiles = { A: "funkpoprock-A-original.json", B: "funkpoprock-B-balanced.json", C: "funkpoprock-C-groove-focused.json" };
const profiles = Object.fromEntries(await Promise.all(Object.entries(profileFiles).map(async ([name, file]) => [name, JSON.parse(await readFile(resolve(profileDir, file), "utf8"))])));
const report = { restore: [], page: [] };
const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(styleFile);
  await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  await page.waitForFunction(() => document.querySelectorAll('input[aria-label^="Volume kênh"]').length > 5, null, { timeout: 90000 });
  const sliders = () => page.locator('input[aria-label^="Volume kênh"]').evaluateAll(list => Object.fromEntries(list.map(item => [`0:${item.getAttribute("aria-label").replace("Volume kênh ", "")}`, Number(item.value)])));
  const master = async () => Number(await page.locator('input[aria-label="Master volume"]').inputValue());
  const importProfile = async name => page.locator('input[aria-label="File cấu hình Style"]').setInputFiles({ name: `${name}.json`, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(profiles[name])) });
  const exportConfig = async () => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Xuất cấu hình Style", exact: true }).click()]);
    return JSON.parse(await readFile(await download.path(), "utf8"));
  };
  // R13: Basic Mix is applied automatically at import. "Giữ nguyên Source Mix" (Advanced settings) returns to the importer's own faders.
  await page.getByRole("button", { name: "Giữ nguyên Source Mix", exact: true }).click();
  await page.waitForTimeout(300);
  const importerGains = await sliders(); // importer defaults (Yamaha CC7 × CC11)
  const closeTo = (actual, expected, label) => assert(Math.abs(actual - expected) <= 0.051, `${label}: ${actual} vs ${expected}`);
  for (const name of ["B", "C", "A", "C", "B", "A"]) {
    await importProfile(name);
    await page.waitForFunction(async expected => Number(document.querySelector('input[aria-label="Master volume"]').value) === expected, profiles[name].masterGainDb, { timeout: 10000 });
    await page.waitForTimeout(300);
    const shown = await sliders();
    const exported = await exportConfig();
    const rows = [];
    for (const id of Object.keys(shown)) {
      const wanted = profiles[name].tracks[id]?.mix?.gainDb ?? importerGains[id];
      closeTo(shown[id], wanted, `${name} ${id} slider`);
      const saved = exported.tracks[id]?.mix?.gainDb;
      closeTo(saved ?? shown[id], wanted, `${name} ${id} exported`);
      rows.push({ id, profile: wanted, slider: shown[id], exported: saved ?? null });
    }
    assert.equal(await master(), profiles[name].masterGainDb);
    assert.equal(exported.masterGainDb, profiles[name].masterGainDb);
    assert.equal(exported.sourceSha256, profiles[name].sourceSha256);
    assert.deepEqual(exported.sections, profiles[name].sections);
    for (const id of ["0:11", "0:12", "0:14", "0:15"]) assert.equal(exported.tracks[id]?.allowOutOfRange, true, `${name} ${id} allowOutOfRange kept`);
    report.restore.push({ profile: name, master: await master(), rows });
  }
  await page.screenshot({ path: resolve(output, "r05a-mixer-restored.png") });

  const listen = await browser.newPage();
  await listen.goto("file://" + resolve(mixDir, "index.html"));
  const section = listen.locator("section.scenario").first();
  const pressed = async () => section.locator("button[aria-pressed=true]").getAttribute("data-profile");
  assert.equal(await pressed(), "A");
  await section.locator('button[data-profile="B"]').click();
  assert.equal(await pressed(), "B");
  await section.locator('button[data-profile="C"]').click();
  assert.equal(await pressed(), "C");
  report.page.push("switch A/B/C");
  // the position survives a switch
  await section.locator(".play").click();
  await listen.waitForFunction(() => [...document.querySelectorAll("section.scenario:first-of-type audio")].some(audio => !audio.paused && audio.currentTime > 0.4), null, { timeout: 15000 });
  const before = await listen.evaluate(() => [...document.querySelectorAll("section.scenario:first-of-type audio")].find(audio => !audio.paused).currentTime);
  await section.locator('button[data-profile="A"]').click();
  await listen.waitForTimeout(400);
  const after = await listen.evaluate(() => { const audio = [...document.querySelectorAll("section.scenario:first-of-type audio")].find(item => !item.hidden && item.dataset.profile === "A"); return { time: audio.currentTime, paused: audio.paused }; });
  assert(after.time >= before - 0.05 && after.time < before + 3, `playhead kept: ${before} → ${after.time}`);
  assert.equal(await listen.evaluate(() => [...document.querySelectorAll("section.scenario:first-of-type audio")].filter(audio => !audio.paused).length), 1, "exactly one variant sounds at a time");
  report.page.push(`playhead kept (${before.toFixed(2)} s → ${after.time.toFixed(2)} s), one variant at a time`);
  await section.locator(".play").click();
  // blind mode
  await listen.locator("#blind").check();
  const labels = await section.locator(".switch .label").allInnerTexts();
  assert(labels.every(text => !/Original|Balanced|Groove/.test(text)), `blind labels hide names: ${labels}`);
  await listen.locator("#reveal").click();
  const revealed = await listen.locator("#reveal-text").innerText();
  assert(/Original/.test(revealed) && /Balanced/.test(revealed) && /Groove/.test(revealed), `reveal text: ${revealed}`);
  report.page.push("blind mode hides names and reveals the mapping");
  const tables = await listen.locator("table").count();
  assert(tables >= 7, `tables present: ${tables}`);
  await listen.screenshot({ path: resolve(output, "r05a-listening-page.png"), fullPage: false });
  await writeFile(resolve(output, "r05a-check-report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(`R05A Chromium check passed: ${report.restore.length} profile restores, ${report.page.length} page checks`);
} finally {
  await browser.close();
}
