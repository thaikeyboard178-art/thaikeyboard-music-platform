import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { once } from "node:events";

const [file, evidence = "dist/arranger-evidence"] = process.argv.slice(2);
if (!file) throw new Error("Provide the standalone HTML from pack-prototype.mjs.");
const html = await readFile(file);
await mkdir(evidence, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const browser = await chromium.launch({
  executablePath: process.env.ARRANGER_CHROMIUM, headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const server = createServer((request, response) => {
  if (request.url !== "/") return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": "text/html; charset=UTF-8" }).end(html);
});

function instrument() {
  window.arrangerUiAudio = { starts: 0, oscillators: 0, recordings: new Set() };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer) {
      window.arrangerUiAudio.starts++;
      window.arrangerUiAudio.recordings.add(this.buffer);
    }
    return start.apply(this, args);
  };
  const oscillator = BaseAudioContext.prototype.createOscillator;
  BaseAudioContext.prototype.createOscillator = function (...args) {
    window.arrangerUiAudio.oscillators++;
    return oscillator.apply(this, args);
  };
}

const phase = async (page, expected) => page.locator(".player-status").filter({ hasText: expected }).waitFor();

async function openStandalone(page, url) {
  await page.addInitScript(instrument);
  let otherRequests = 0;
  await page.route("**/*", (route) => {
    if (route.request().url() === url && route.request().resourceType() === "document") {
      return route.continue();
    }
    otherRequests++;
    return route.abort();
  });
  assert.equal((await page.goto(url)).status(), 200);
  assert.equal(otherRequests, 0);
  await page.context().setOffline(true);
}

try {
  const listening = once(server, "listening");
  server.listen(0, "127.0.0.1");
  await listening;
  const ui = `http://127.0.0.1:${server.address().port}/`;
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  desktop.setDefaultTimeout(8000);
  const errors = [];
  desktop.on("pageerror", error => errors.push(error.message));
  await openStandalone(desktop, ui);
  await desktop.getByRole("heading", { name: "Arranger Studio", exact: true }).waitFor();
  assert.deepEqual(await desktop.locator(".mixer legend").allTextContents(),
    ["Trống", "Percussion", "Bass", "Piano", "Guitar nylon", "Viola"]);
  assert.equal(await desktop.locator(".bar-list button").count(), 14);
  assert.equal(await desktop.getByTestId("now-chord").innerText(), "—");
  assert.deepEqual(await desktop.getByLabel("Loại section mới").locator("option").allTextContents(),
    ["Intro", "Main A", "Main B", "Fill A", "Fill B", "Outro"]);
  await desktop.getByRole("button", { name: "Phát", exact: true }).click();
  await phase(desktop, /Đang phát/);
  await desktop.waitForFunction(() => window.arrangerUiAudio.recordings.size >= 4);
  await desktop.getByRole("button", { name: "Tạm dừng", exact: true }).click();
  await phase(desktop, /Tạm dừng/);
  await desktop.getByRole("button", { name: "Phát", exact: true }).click();
  await phase(desktop, /Đang phát/);
  await desktop.getByLabel("Tempo (BPM)").fill("132");
  await desktop.locator(".bar-list button").nth(5).click();
  assert.equal(await desktop.getByTestId("now-section").innerText(), "Fill A");
  const loopMode = desktop.getByRole("combobox", { name: /^Lặp/ });
  await loopMode.selectOption("region");
  await desktop.getByLabel("Từ ô", { exact: true }).fill("6");
  await desktop.getByLabel("Đến ô", { exact: true }).fill("6");
  await desktop.waitForFunction(() => document.querySelector('[data-testid="now-bar"]').textContent === "6");
  await desktop.waitForTimeout(2200);
  assert.equal(await desktop.getByTestId("now-bar").innerText(), "6");
  await desktop.getByRole("button", { name: "Mute Bass" }).click();
  await desktop.getByRole("button", { name: "Solo Piano" }).click();
  assert.equal(await desktop.getByRole("button", { name: "Mute Bass" }).getAttribute("aria-pressed"), "true");
  assert.equal(await desktop.getByRole("button", { name: "Solo Piano" }).getAttribute("aria-pressed"), "true");
  await desktop.getByLabel("Âm lượng Piano").press("ArrowRight");
  await desktop.getByLabel("Pan Piano").press("ArrowRight");
  assert.equal(await desktop.getByLabel("Âm lượng Piano").inputValue(), "-6");
  assert.equal(await desktop.getByLabel("Pan Piano").inputValue(), "-0.15");
  await desktop.screenshot({ path: resolve(evidence, "desktop.png"), fullPage: true });
  await desktop.getByRole("button", { name: "Dừng", exact: true }).click();
  assert.equal(await desktop.getByTestId("now-bar").innerText(), "1");
  await loopMode.selectOption("song");
  await desktop.getByLabel("Dịch giọng (bán âm)").fill("2");
  await desktop.locator(".bar-list button").nth(1).click();
  assert.equal(await desktop.getByTestId("now-chord").innerText(), "D");
  await desktop.getByLabel("Dịch giọng (bán âm)").fill("0");
  await desktop.getByLabel("Vòng hòa âm chung").fill("C | G7, Calt@3");
  assert.match(await desktop.getByRole("alert").innerText(), /ô 2 · phách 3.*Calt/);
  assert(await desktop.getByRole("button", { name: "Phát", exact: true }).isDisabled());
  await desktop.getByLabel("Bài thử").selectOption("E");
  assert.match(await desktop.getByLabel("Vòng hòa âm chung").inputValue(), /Am7@3/);
  await desktop.getByRole("radio", { name: "Section", exact: true }).check();
  assert.equal(await desktop.locator('[data-section-id="intro"] textarea').count(), 0);
  await desktop.getByLabel("Số ô Main A 2").fill("5");
  assert.match(await desktop.getByRole("alert").innerText(), /verse.*5 ô/);
  await desktop.locator('[data-section-id="verse"]').getByRole("checkbox").check();
  assert.equal(await desktop.locator(".bar-list button").count(), 15);
  await desktop.getByRole("button", { name: "Nhân bản Main A 2" }).click();
  assert.equal(await desktop.locator(".bar-list button").count(), 20);
  await desktop.getByRole("button", { name: "Đưa Main A 3 lên" }).click();
  assert.match(await desktop.locator(".sections > li").nth(1).getAttribute("data-section-id"), /^main-a-/);
  await desktop.getByRole("button", { name: "Xóa Intro 1" }).click();
  assert.equal(await desktop.locator(".bar-list button").count(), 19);
  await desktop.getByLabel("Loại section mới").selectOption("fill-b");
  await desktop.getByRole("button", { name: "Thêm", exact: true }).click();
  assert.equal(await desktop.locator(".bar-list button").count(), 20);
  assert.deepEqual(errors, []);
  assert.equal(await desktop.evaluate(() => window.arrangerUiAudio.oscillators), 0);
  await desktop.close();
  console.log("PASS standalone HTML offline, Web Audio samples, desktop controls and editable section timeline");

  for (const [width, height] of [[390, 844], [740, 360]]) {
    const mobile = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
    mobile.setDefaultTimeout(8000);
    await openStandalone(mobile, ui);
    await mobile.getByRole("button", { name: "Phát", exact: true }).tap();
    await phase(mobile, /Đang phát/);
    await mobile.waitForFunction(() => window.arrangerUiAudio.starts > 0);
    assert(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await mobile.screenshot({ path: resolve(evidence, `mobile-${width}x${height}.png`) });
    await mobile.getByRole("button", { name: "Dừng", exact: true }).tap();
    await mobile.close();
    console.log(`PASS Chromium touch viewport ${width}×${height}`);
  }
} finally {
  await browser.close();
  server.close();
}
