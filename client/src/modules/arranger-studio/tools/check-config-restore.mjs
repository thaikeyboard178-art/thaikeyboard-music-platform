// MT-05V2.R02 closeout: restore Style configurations (schemaVersion 1 and 2) on the original Harbor Swing 6/8 fixture in Chromium.
//   ARRANGER_CORE_SOUND_ASSETS=/path/to/sound-assets pnpm exec vite --config client/src/modules/arranger-studio/style-import-lab/vite.config.ts
//   node client/src/modules/arranger-studio/tools/check-config-restore.mjs /tmp/config-restore-qa
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const origin = process.env.ARRANGER_DEV_ORIGIN ?? "http://127.0.0.1:4186";
const output = process.argv[2];
assert(output, "Pass an output directory.");
const fixture = fileURLToPath(new URL("../style-lab/fixtures/lab-original-harbor-swing-6-8.sty", import.meta.url));
const sha = createHash("sha256").update(await readFile(fixture)).digest("hex");
const config = (over = {}) => ({ schemaVersion: 1, sourceSha256: sha, sections: { "main-a": "Harbor A", "main-b": "Harbor B" }, tracks: {}, masterGainDb: -8, ...over });
const report = { fixture: "lab-original-harbor-swing-6-8.sty", sha256: sha, cases: [] };

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  await page.goto(origin);
  await page.locator('input[aria-label="Tải lên file style"]').setInputFiles(fixture);
  // R03 moved the configuration panel under Advanced settings; open it as a user would.
  await page.getByRole("button", { name: "Nâng cao", exact: true }).click();
  await page.getByLabel("Tôi có quyền dựng và phát thử file này.").check();
  await page.waitForFunction(() => /\d+ section/.test(document.body.innerText) && document.body.innerText.includes("Harbor A"), null, { timeout: 90000 });
  await page.waitForTimeout(500);
  const select = id => page.getByLabel(`Section nguồn cho ${id}`);
  const chordsInput = page.locator(".chord-input input");
  const snapshot = async () => ({
    chords: await chordsInput.inputValue(),
    sections: await page.locator('[data-testid="section-mapping"] select').evaluateAll(list => list.map(item => item.value)),
  });
  const sentinel = async () => {
    await chordsInput.fill("Em | Am");
    await select("Main A").selectOption("Harbor B");
    await select("Fill A").selectOption("Harbor Dip");
    return snapshot();
  };
  const importConfig = async value => {
    await page.locator('input[aria-label="File cấu hình Style"]').setInputFiles({ name: "config.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(value)) });
  };
  const alertText = async () => {
    await page.waitForSelector("#style-configuration .configuration-status, #style-configuration [role=alert]", { timeout: 5000 });
    return (await page.locator("#style-configuration [role=alert]").allInnerTexts()).join(" ");
  };
  const invalid = [
    ["v1 legacy @4 does not fit 6/8", config({ chords: "C, G@4" }), /không khớp nhịp 6\/8/],
    ["v1 section marker missing from source", config({ sections: { "main-a": "Nope" }, chords: "C" }), /không có trong Style này/],
    ["v1 @n text with no mapped section", config({ sections: {}, chords: "C, G@3" }), /không xác định được số chỉ nhịp/],
    ["configuration for another file (wrong SHA)", config({ sourceSha256: "0".repeat(64), chords: "C" }), /file Style khác/],
    ["v2 position beyond numerator (@7)", config({ schemaVersion: 2, chords: "C, G@7" }), /không hợp lệ cho nhịp 6\/8/],
    ["v2 position zero (@0)", config({ schemaVersion: 2, chords: "C, G@0" }), /không hợp lệ cho nhịp 6\/8/],
    ["unknown track id", config({ tracks: { "9:99": { instrumentId: "organ" } }, chords: "C" }), /không thuộc Style này/],
    ["unsupported schemaVersion 3", config({ schemaVersion: 3, chords: "C" }), /Phiên bản/],
  ];
  for (const [name, value, message] of invalid) {
    const before = await sentinel();
    await importConfig(value);
    const text = await alertText();
    const after = await snapshot();
    assert.match(text, message, `${name}: ${text}`);
    assert.deepEqual(after, before, `${name}: state changed after a rejected configuration`);
    report.cases.push({ name, expected: "rejected, state unchanged", message: text, stateUnchanged: true });
  }
  // Valid version 1: quarter-note positions are converted. old G@3 (tick 1920) -> @5, old F@2 (tick 960) -> @3.
  await sentinel();
  await importConfig(config({ chords: "C, G@3 | Am, F@2" }));
  await page.waitForSelector("#style-configuration .configuration-status");
  const status = await page.locator("#style-configuration .configuration-status").innerText();
  const restored = await snapshot();
  assert.match(status, /đã đổi sang đơn vị/);
  assert.equal(restored.chords, "C, G@5 | Am, F@3");
  assert.equal(await select("Main A").inputValue(), "Harbor A");
  assert.equal(await select("Main B").inputValue(), "Harbor B");
  assert.equal(await select("Fill A").inputValue(), "", "mapping from the configuration replaces the previous mapping");
  report.cases.push({ name: "valid v1 6/8 configuration", expected: "converted", status, restored });
  // Play it and read the displayed chord position when G arrives (tick 1920 = unit 4 -> displayed position 5).
  await page.getByRole("button", { name: "Phát Main A" }).click();
  const seen = [];
  await page.waitForFunction(() => document.querySelector('[data-testid="playback-status"]')?.textContent === "Đang phát", null, { timeout: 30000 });
  const started = Date.now();
  while (Date.now() - started < 3500) {
    const heading = await page.locator(".transport-heading p").innerText();
    if (seen.at(-1) !== heading) seen.push(heading);
    await page.waitForTimeout(40);
  }
  await page.getByRole("button", { name: "Dừng phát nhanh", exact: true }).click();
  const gFirst = seen.find(line => line.startsWith("96 BPM · G"));
  assert(gFirst, `Chord G was not displayed: ${JSON.stringify(seen)}`);
  assert.match(gFirst, /Vị trí 5$/, gFirst);
  assert(!seen.some(line => /Vị trí [1-4]$/.test(line) && line.includes(" · G · ")), "G appeared before position 5");
  report.cases.push({ name: "playback of the converted text", expected: "G first displayed at position 5 (tick 1920)", firstG: gFirst, observed: seen });
  // Valid version 2 in the new unit and a version 1 text without '@'.
  for (const [name, value, text] of [["valid v2 6/8 configuration", config({ schemaVersion: 2, chords: "C, G@4 | Am, F@6" }), "C, G@4 | Am, F@6"],
    ["valid v1 without @", config({ chords: "C | Am" }), "C | Am"]]) {
    await sentinel();
    await importConfig(value);
    await page.waitForSelector("#style-configuration .configuration-status");
    assert.equal((await snapshot()).chords, text);
    report.cases.push({ name, expected: "applied unchanged", chords: text });
  }
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: resolve(output, "config-restore.png"), fullPage: false });
  await writeFile(resolve(output, "config-restore-report.json"), JSON.stringify(report, null, 2) + "\n");
  console.log(`${report.cases.length} cases passed: ${invalid.length} rejected without state change, 3 valid, 1 playback.`);
} finally {
  await browser.close();
}
