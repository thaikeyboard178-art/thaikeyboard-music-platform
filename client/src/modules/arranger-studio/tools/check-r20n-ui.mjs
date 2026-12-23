// MT-05V2-R20N acceptance in Chromium (owner decisions 19–21/12): the two tool rows, the View menu views, the Arranger Track name, the Transport left frame, Quantize,
// Count-in on resume and the Admin screens without native titles. R20N_MODE=before takes screenshots and measurements on the code before R20N; after asserts everything.
//   ARRANGER_PLAYWRIGHT_MODULE=… ARRANGER_CHROMIUM=… ARRANGER_MINIFLARE_DIR=… ARRANGER_CORE_SOUND_ASSETS=… R20N_MODE=after node check-r20n-ui.mjs <output-dir-outside-the-repo>
// (the lines below were the R20M header)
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



// ================================================= R20N =================================================
const mode = process.env.R20N_MODE ?? "after";
assert(["before", "after"].includes(mode), "R20N_MODE is before or after");
const S = page => page.getByTestId("arranger-studio");
const savedKeyOf = page => page.evaluate(() => Object.keys(localStorage).find(name => /^thaikeyboard\.arranger-studio\.a\.[0-9a-f]{16}\.project\.v1\./.test(name)));
const pngs = [];
async function snap(page, locator, name) { const path = resolve(output, `${mode}-${name}.png`); await locator.screenshot({ path }); pngs.push(`${mode}-${name}.png`); report.screenshots.push(`${mode}-${name}.png`); }
const measure = async (page, width, height, label) => {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(output, `${mode}-transport-${label}.png`) }); report.screenshots.push(`${mode}-transport-${label}.png`);
  return page.evaluate(({ width, height }) => {
    const box = element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, cx: r.x + r.width / 2 }; };
    const q = id => document.querySelector(`[data-testid="${id}"]`);
    const frames = ["frame-left", "frame-mid", "frame-right"].map(id => box(q(id)));
    const left = Math.min(...frames.map(f => f.x)), right = Math.max(...frames.map(f => f.right));
    const gapsOf = nodes => { const boxes = nodes.map(box).sort((a, b) => a.x - b.x); return boxes.slice(1).map((b, i) => +(b.x - boxes[i].right).toFixed(1)); };
    const leftNodes = [...q("frame-left").querySelectorAll(".as-settings > .as-tgroup, .as-readout > .as-tgroup")];
    const midNodes = [...q("frame-mid").querySelectorAll(".as-buttons > button, .as-rec")];
    const rightNodes = [...q("frame-right").querySelectorAll(".as-settings > .as-tgroup")];
    return {
      width, height, clusterLeft: left, clusterRight: right, clusterWidth: right - left, centreOffset: (left + right) / 2 - width / 2, frameGaps: [frames[1].x - frames[0].right, frames[2].x - frames[1].right],
      tops: frames.map(f => f.y), oneRow: Math.max(...frames.map(f => f.y)) - Math.min(...frames.map(f => f.y)) < 6,
      pageScrollX: document.documentElement.scrollWidth - window.innerWidth,
      leftGaps: gapsOf(leftNodes), midGaps: gapsOf(midNodes), rightGaps: gapsOf(rightNodes), leftCount: leftNodes.length,
      vbox: [...q("frame-left").querySelectorAll(".as-vbox")].map(n => ({ id: n.dataset.testid ?? n.className, h: n.getBoundingClientRect().height, w: n.getBoundingClientRect().width })),
      kidsOutside: ["frame-left", "frame-mid", "frame-right"].flatMap(id => { const f = q(id).getBoundingClientRect(); return [...q(id).querySelectorAll(".as-tgroup, .as-buttons > button, .as-rec, .as-settings > *")].filter(n => n.offsetParent).filter(n => { const b = n.getBoundingClientRect(); return b.right > f.right + 0.5 || b.x < f.x - 0.5; }).map(n => `${id}:${n.className}`); }),
      overlaps: (() => { const all = ["frame-left", "frame-mid", "frame-right"].flatMap(id => [...q(id).querySelectorAll(".as-vbox, .as-adjust, .as-buttons > button, .as-rec, .as-tg-loop :is(select,button), select, .as-tg-metro button, .as-tg-export button")].filter(n => n.offsetParent).map(n => n.getBoundingClientRect())).sort((a, b) => a.x - b.x); return all.slice(1).filter((b, i) => b.x < all[i].right - 0.5 && Math.abs(b.y - all[i].y) < 10).length; })(),
      tempoH: box(q("tempo") ?? q("frame-left")).h, labels: [...q("frame-left").querySelectorAll(".as-tlabel")].map(n => n.textContent.trim()),
    };
  }, { width, height });
};
const reportLayout = {};

// R20O reuses the same real Studio, Worker, member session and published fixture.
export async function runStudioCheck(extra) {
let failure;
const browser = process.env.R22C_WEBKIT ? await require(process.env.ARRANGER_PLAYWRIGHT_MODULE).webkit.launch({ executablePath: require(process.env.ARRANGER_PLAYWRIGHT_MODULE).webkit.executablePath() }) : await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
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
  await newProjectWithStyle(P, "R20N");
  const storedKey = await savedKeyOf(P);
  await P.getByTestId("add-midi-track").click();
  await P.getByTestId("save-project").click();
  await P.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
  const base = JSON.parse(await P.evaluate(key => localStorage.getItem(key), storedKey));
  assert.equal(base.recTracks.length, 1, "one MIDI track was added through the screen");
  // A project with one MIDI track and one MIDI clip whose notes sit off every grid: 1/16 (240 ticks) and 1/4 (960 ticks) give different results.
  const withClip = (title, styleName) => ({ ...base, title, createdAt: "2026-12-20T00:00:00.000Z", updatedAt: "2026-12-20T00:00:00.000Z",
    style: styleName ? { ...base.style, name: styleName } : base.style,
    clips: [{ kind: "midi", id: "r20n-c1", trackId: base.recTracks[0].id, name: "Clip 1", startTick: 0, lengthTicks: 7680, notes: [200, 1300, 2500].map(startTick => ({ key: 60, velocity: 90, startTick, endTick: startTick + 100 })) }] });
  const forty = "Smooth Jazz Ballad Piano Strings Lounge!";
  assert.equal(forty.length, 40, "the long Style name has 40 characters");
  const openProject = async (project, title) => {
    if (project) await P.evaluate(([key, text, title]) => {
      localStorage.setItem(key, text);
      const indexKey = key.replace(/\.project\.v1\..*$/, ".projects.v1");
      localStorage.setItem(indexKey, JSON.stringify(JSON.parse(localStorage.getItem(indexKey)).map(entry => ({ ...entry, title }))));
    }, [storedKey, JSON.stringify(project), project.title]);
    await P.reload();
    await S(P).waitFor({ timeout: 60000 });
    await menuItem(P, "open-project");
    await P.getByTestId("open-dialog").waitFor();
    const row = P.locator('[data-testid="open-dialog"] li[data-project-id]').filter({ hasText: title }).getByRole("button", { name: /^Open/ }).first();
    try { await row.waitFor({ timeout: 8000 }); } catch (error) { console.error("OPEN DIALOG:", (await P.getByTestId("open-dialog").innerText()).slice(0, 800)); console.error("STORED:", JSON.stringify(await P.evaluate(() => Object.entries(localStorage).filter(([k]) => k.includes("project")).map(([k, v]) => [k, v.slice(0, 200)])))); throw error; }
    await row.click();
    await P.getByTestId("lane-chords").waitFor();
    await P.locator('[data-lane-kind="midi"]').first().waitFor({ timeout: 30000 });
  };
  await openProject(withClip("R20N MIDI", forty), "R20N MIDI");
  if (extra) {
    await extra(P, output);
    assert.deepEqual(report.consoleErrors, [], report.consoleErrors.join("\n"));
    return;
  }
  if (process.env.R20N_QUICK) {  // development aid: print the Transport's boxes at the listed widths, then stop
    for (const [w, h] of process.env.R20N_QUICK.split(",").map(x => x.split("x").map(Number))) {
      await P.setViewportSize({ width: w, height: h });
      await P.waitForTimeout(600);
      console.log("QUICK", w, JSON.stringify(await P.evaluate(() => [...document.querySelectorAll(".as-transport .as-frame")].map(f => { const r = f.getBoundingClientRect(); return { id: f.dataset.testid, x: Math.round(r.x), r: Math.round(r.right), over: f.scrollWidth - f.clientWidth, kids: [...f.querySelectorAll(".as-tgroup, .as-buttons > button, .as-rec, .as-settings > *")].filter(n => n.offsetParent).map(n => { const b = n.getBoundingClientRect(); return `${(n.dataset.testid || n.className || n.tagName).toString().slice(0, 14)}:${Math.round(b.x)}-${Math.round(b.right)}`; }) }; }))));
      await P.screenshot({ path: resolve(output, `quick-${w}x${h}.png`) });
    }
    throw new Error("QUICK done");
  }

  // ---- screenshots and measurements (both modes) ------------------------------------------------------------------------------------------------
  await P.setViewportSize({ width: 1920, height: 1000 });
  await P.waitForTimeout(500);
  await snap(P, P.getByTestId("track-area").locator("xpath=.").first(), "track-area-1920");
  await snap(P, P.getByTestId("lane-arranger"), "arranger-track-1920");
  const geometry = {};
  for (const [w, h, label] of [[1920, 1000, "1920"], [1440, 900, "1440"], [1024, 768, "1024"], [667, 375, "667x375"]]) {
    geometry[label] = await measure(P, w, h, label);
    if (mode === "after") geometry[label].textErrors = await measureTransportText(P, label);
  }
  report.layout = geometry;
  console.log(JSON.stringify(geometry));
  await P.setViewportSize({ width: 1440, height: 900 });
  await P.waitForTimeout(400);
  await snap(P, P.getByTestId("track-area"), "track-area-1440");
  if (mode === "before") {
    check("(before) screenshots of the two tool rows, the Arranger Track and the Transport at 1920, 1440, 667×375");
    report.beforeOnly = true;
  } else {
    // ---- (1) row 1 / row 2, in English and in Vietnamese ---------------------------------------------------------------------------------------
    const order = ["re-selectTool", "re-rangeTool", "re-splitTool", "re-glueTool", "re-eraseTool", "re-drawTool", "snap-toggle", "re-grid", "re-quantize", "re-quantize-grid", "re-quantize-percent",
      "re-undo", "re-redo", "zoom-out", "zoom-fit", "zoom-in", "toggle-inspector"];
    const positions = () => P.evaluate(ids => ids.map(id => { const r = document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect(); return r ? { id, x: r.x, y: r.y, right: r.right } : { id }; }), order);
    const labelsEn = { "re-splitTool": "Split", "re-glueTool": "Glue", "re-eraseTool": "Erase", "re-drawTool": "Draw" };
    const labelsVi = { "re-splitTool": "Tách", "re-glueTool": "Nối", "re-eraseTool": "Tẩy", "re-drawTool": "Vẽ" };
    for (const lang of ["en", "vi"]) {
      await P.getByTestId(`lang-${lang}`).click();
      await P.waitForTimeout(300);
      for (const [width, height] of [[1920, 1000], [1440, 900]]) {
        await P.setViewportSize({ width, height });
        await P.waitForTimeout(400);
        const pos = await positions();
        assert.ok(pos.every(p => p.x !== undefined), `${lang} ${width}: every control of row 1 exists: ${JSON.stringify(pos.filter(p => p.x === undefined))}`);
        assert.ok(pos.every((p, i) => i === 0 || p.x >= pos[i - 1].right - 1), `${lang} ${width}: row 1 order ${JSON.stringify(pos.map(p => [p.id, Math.round(p.x), Math.round(p.right), Math.round(p.y)]))}`);
        assert.ok(Math.max(...pos.map(p => p.y)) - Math.min(...pos.map(p => p.y)) < 12, `${lang} ${width}: row 1 is ONE row`);
        const sep = await P.locator('[data-testid="recording-tools"] .re-sep').count();
        assert.equal(sep, 0, `${lang}: no dividers between groups`);
        assert.equal(await P.locator('[data-testid="recording-tools"] > .re-group').count(), 6);
      }
      for (const [id, text] of Object.entries(lang === "en" ? labelsEn : labelsVi)) assert.match(await P.getByTestId(id).innerText(), new RegExp(text), `${lang}: ${id} says ${text}`);
      assert.equal(await P.getByTestId("tool-group-clip").getAttribute("aria-label"), "Clip");
      assert.doesNotMatch(await P.getByTestId("tool-group-clip").innerText(), /clip/i);
      assert.equal((await P.getByTestId("re-grid").getAttribute("aria-label")), lang === "en" ? "Grid" : "Lưới");
      assert.equal((await P.getByTestId("re-quantize").innerText()).trim(), "Quantize", `${lang}: the button says Quantize in both languages`);
      const row2 = await P.locator(".as-ta-tools").evaluate(node => [...node.querySelectorAll("[data-testid]")].map(n => n.dataset.testid));
      assert.deepEqual(row2.filter(id => !/^(add-(intro|main-a|main-b|fill-a|fill-b|outro)|section-palette|sections.*)$/.test(id)), ["add-midi-track", "add-audio-track"], `${lang}: row 2 keeps only the add-track buttons and the Sections: ${row2}`);
      for (const gone of ["snap-toggle", "toggle-inspector", "zoom-out", "zoom-fit", "zoom-in"]) assert.equal(await P.locator(`.as-ta-tools [data-testid="${gone}"]`).count(), 0, `${gone} left row 2`);
    }
    await P.getByTestId("lang-en").click();
    await P.setViewportSize({ width: 1440, height: 900 });
    check("Row 1 order Clip · Snap/Grid · Quantize · Undo/Redo · Zoom/Fit/Zoom · Inspector, one row at 1920 and 1440, EN and VI; row 2 = + MIDI, + Audio, Sections only", "labels Split/Glue/Erase/Draw");

    // narrower: scrolls within one line, groups stay whole, no page scroll
    for (const [w, h] of [[1024, 768], [667, 375]]) {
      await P.setViewportSize({ width: w, height: h });
      await P.waitForTimeout(500);
      const info = await P.evaluate(() => {
        const bar = document.querySelector('[data-testid="recording-tools"]');
        const lines = new Set([...bar.children].filter(c => c.classList.contains("re-group") || c.tagName === "BUTTON").map(c => Math.round(c.getBoundingClientRect().y / 8)));
        const split = [...bar.querySelectorAll(".re-group")].filter(group => { const ys = [...group.children].map(c => c.getBoundingClientRect().y); return Math.max(...ys) - Math.min(...ys) > 12; }).map(g => g.dataset.testid ?? g.getAttribute("aria-label"));
        return { lineBands: lines.size, split, scrollX: document.documentElement.scrollWidth - window.innerWidth, barH: bar.getBoundingClientRect().height, barScrollX: bar.scrollWidth - bar.clientWidth };
      });
      reportLayout[`row1-${w}`] = info;
      assert.deepEqual(info.split, [], `${w}: no group is split across two lines`);
      assert.ok(info.scrollX <= 0 && info.lineBands === 1, `${w}: one internally scrollable row, no page overflow ${JSON.stringify(info)}`);
      await snap(P, P.getByTestId("recording-tools"), `row1-${w}`);
    }
    await P.setViewportSize({ width: 1440, height: 900 });
    await P.waitForTimeout(300);
    check("At 1024 and 667×375 row 1 scrolls internally, groups whole, no page scroll", JSON.stringify({ r1024: reportLayout["row1-1024"], r667: reportLayout["row1-667"] }));

    // ---- (2) View menu replaces the tab row ----------------------------------------------------------------------------------------------------
    assert.equal(await P.getByTestId("work-tabs").count(), 0, "no tab row");
    await P.getByTestId("menu-view").click();
    assert.equal(await P.getByTestId("menu-view-song").getAttribute("aria-checked"), "true", "Chords & Timeline is checked by default");
    assert.equal(await P.getByTestId("menu-view-editor").getAttribute("aria-checked"), "false");
    assert.equal(await P.getByTestId("menu-view-editor").getAttribute("title"), null, "menu items carry no native title");
    await P.keyboard.press("Escape");
    await menuItem(P, "menu-view-editor");
    await P.getByTestId("editor-pane").waitFor({ timeout: 30000 });
    assert.equal(await P.getByTestId("lane-chords").count(), 0, "the timeline is hidden while the editor view shows");
    await P.getByTestId("menu-view").click();
    assert.equal(await P.getByTestId("menu-view-editor").getAttribute("aria-checked"), "true");
    await P.keyboard.press("Escape");
    await menuItem(P, "menu-view-song");
    await P.getByTestId("lane-chords").waitFor();
    check("View menu: the two views are radio items with a mark on the active one; choosing one switches the view; no tab row");

    // ---- (3) Arranger Track: the Style name only ----------------------------------------------------------------------------------------------
    const head = P.getByTestId("lane-arranger").locator(".as-arr-head");
    const headText = (await head.innerText()).replace(/\s+/g, " ");
    assert.doesNotMatch(headText, /Total|Tổng|Rev |4\/4/, `the Arranger Track says no total, revision or meter: ${headText}`);
    const nameButton = P.getByTestId("style-name");
    assert.equal(await nameButton.getAttribute("aria-label"), forty, "aria-label = the full name");
    const fit = await nameButton.evaluate(node => { const c = getComputedStyle(node); return { lines: Math.round(node.getBoundingClientRect().height / parseFloat(c.lineHeight)), clamp: c.webkitLineClamp, truncated: node.scrollHeight > node.clientHeight + 1, title: node.getAttribute("title"), text: node.innerText }; });
    assert.equal(fit.title, null, "no native tooltip on the Style name");
    assert.ok(fit.lines <= 2 && !fit.truncated, `a 40-character Style name shows in full on at most two lines: ${JSON.stringify(fit)}`);
    assert.ok(fit.text.includes(forty), "the whole name is in the button");
    await P.getByTestId("style-name").click();
    await P.getByTestId("styles-dialog").waitFor();
    await P.getByTestId("styles-dialog").getByRole("button", { name: /^(Close|Đóng)$/ }).first().click();
    await P.getByTestId("styles-dialog").waitFor({ state: "hidden" });
    check("Arranger Track column: only “♪ Style name” (opens Load Style); 40-character name readable in full on ≤2 lines", JSON.stringify(fit));
    await snap(P, P.getByTestId("lane-arranger"), "arranger-track-40chars");

    // ---- (4) Transport left frame -----------------------------------------------------------------------------------------------------------------
    await P.setViewportSize({ width: 1440, height: 900 });
    assert.equal((await P.getByTestId("meter-display").innerText()).trim(), "4/4", "Meter shows the Style's 4/4 (3/4 and 6/8 are covered by check-r07-studio)");
    assert.equal(await P.getByTestId("meter-display").evaluate(node => node.closest(".as-tgroup").querySelectorAll("input, select, button").length), 0, "Meter is display only");
    for (const lang of ["en", "vi"]) {
      await P.getByTestId(`lang-${lang}`).click();
      const labels = await P.getByTestId("frame-left").locator(".as-tlabel").allInnerTexts();
      assert.deepEqual(labels.map(x => x.trim()), lang === "en" ? ["Tempo", "Transpose", "Meter", "Chord", "Position", "Time"] : ["Tempo", "Transpose", "Nhịp", "Hợp âm", "Vị trí", "Thời gian"], `${lang} left frame order`);
    }
    await P.getByTestId("lang-en").click();
    await P.evaluate(() => { document.querySelector('[data-testid="now-position"]').textContent = "Bar 128 : Beat 4"; document.querySelector('[data-testid="now-time"]').textContent = "12:34"; });
    const g1440 = await measure(P, 1440, 900, "1440-long");
    const heights = g1440.vbox.map(v => v.h);
    assert.ok(Math.max(...heights) - Math.min(...heights) <= 1.5, `Chord / Position / Time / Meter boxes have one height: ${JSON.stringify(g1440.vbox)}`);
    assert.deepEqual(await measureTransportText(P, "1440-long"), []);
    const pad = await P.evaluate(() => ["now-position", "now-time"].map(id => { const n = document.querySelector(`[data-testid="${id}"]`); const range = document.createRange(); range.selectNodeContents(n); const t = range.getBoundingClientRect(), b = n.getBoundingClientRect(); return { id, left: t.left - b.left, right: b.right - t.right }; }));
    assert.ok(pad.every(p => p.left >= 6 && p.right >= 6), `"Bar 128 : Beat 4" and "12:34" do not touch the edge of their box: ${JSON.stringify(pad)}`);
    await snap(P, P.getByTestId("studio-transport"), "transport-1440-long");
    for (const [w, h, label] of [[1920, 1000, "1920"], [1440, 900, "1440"], [1024, 768, "1024"], [667, 375, "667x375"]]) {
      const m = geometry[label];
      assert.ok(m.oneRow, `${label}: the Transport is ONE row (tops ${m.tops})`);
      assert.ok(m.pageScrollX <= 0, `${label}: no horizontal page scroll`);
      assert.deepEqual(m.textErrors, []);
      assert.deepEqual(m.kidsOutside, [], `${label}: every function sits inside its frame`);
      assert.equal(m.overlaps, 0, `${label}: no two controls overlap`);
      assert.ok(m.frameGaps.every(gap => gap >= 11.5 && gap <= 17), `${label}: frames 12–16 px apart (all widths): ${m.frameGaps}`);
      if (w >= 1024) {
        assert.ok(Math.abs(m.centreOffset) <= 3, `${label}: the cluster is centred (offset ${m.centreOffset.toFixed(1)} px)`);
        for (const [name, gaps] of [["left", m.leftGaps], ["mid", m.midGaps], ["right", m.rightGaps]]) assert.ok(gaps.every(gap => gap >= 11.5), `${label}: gaps in the ${name} frame ≥ 12 px: ${gaps}`);
        const right = m.rightGaps; assert.ok(Math.max(...right) - Math.min(...right) <= 1.5, `${label}: right frame spaced evenly: ${right}`);
      }
    }
    check("Transport: left frame Tempo · Transpose · Meter · Chord · Position · Time in one format; Meter display only; gaps ≥12 px; one row and centred at 1920, 1440, 1024; one row at 667×375", JSON.stringify(Object.fromEntries(Object.entries(geometry).map(([k, v]) => [k, { clusterWidth: Math.round(v.clusterWidth), centreOffset: +v.centreOffset.toFixed(1), frameGaps: v.frameGaps.map(x => +x.toFixed(1)), leftGaps: v.leftGaps, midGaps: v.midGaps, rightGaps: v.rightGaps }]))));
    await P.setViewportSize({ width: 1440, height: 900 });
    await P.reload(); await S(P).waitFor({ timeout: 60000 });

    // ---- (5) Quantize ------------------------------------------------------------------------------------------------------------------------------
    await openProject(withClip("R20N MIDI", forty), "R20N MIDI");
    const states = () => P.evaluate(() => ["re-quantize", "re-quantize-grid", "re-quantize-percent"].map(id => document.querySelector(`[data-testid="${id}"]`).disabled));
    const dim = () => P.getByTestId("quantize-group").evaluate(node => getComputedStyle(node).opacity);
    assert.deepEqual(await states(), [true, true, true], "nothing selected: all three controls locked");
    assert.ok(+(await dim()) < 1, "…and dimmed together");
    assert.equal(await P.getByTestId("re-quantize-grid").inputValue(), "16", "Quantize grid starts at 1/16");
    assert.equal(await P.getByTestId("re-quantize-percent").inputValue(), "100");
    assert.equal(await P.getByTestId("re-grid").inputValue(), "4", "the clip grid starts at 1/4");
    const hoverQuiet = async label => {
      for (const id of ["re-quantize", "re-quantize-grid", "re-quantize-percent"]) {
        await P.mouse.move(2, 2); await P.waitForTimeout(100);
        await P.getByTestId(id).hover({ force: true }); await P.waitForTimeout(900);
        assert.equal(await P.getByTestId("tooltip").isVisible().catch(() => false), false, `${label}: no tooltip on ${id}`);
      }
    };
    await hoverQuiet("locked");
    await P.locator('[data-lane-kind="midi"] [data-testid="clip"]').first().click();
    assert.deepEqual(await states(), [false, false, false], "a MIDI clip with notes is selected: all three open");
    await hoverQuiet("open");
    await P.locator('[data-testid="chord-block"]').first().click();
    assert.deepEqual(await states(), [true, true, true], "a Chord Track block is selected: locked again");
    await P.keyboard.press("Escape");  // the chord popup the click opened must be closed before the next click
    await P.getByTestId("chord-popup").waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
    await P.locator('[data-lane-kind="midi"] [data-testid="clip"]').first().click();
    assert.equal(await P.getByTestId("re-grid").inputValue(), "4");
    await P.getByTestId("re-quantize").click();
    await P.getByTestId("save-project").click();
    await P.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
    const quantised = await P.evaluate(key => JSON.parse(localStorage.getItem(key)).clips[0].notes.map(n => n.startTick), await savedKeyOf(P));
    assert.deepEqual(quantised, [240, 1200, 2400], `1/16 Quantize aligns the notes while the clip grid is 1/4 (1/4 would give 0, 960, 2400): ${quantised}`);
    check("Quantize: locked/open per selection (nothing, Chord Track block, MIDI clip with notes); own grid 1/16 aligns notes while the clip grid is 1/4; no tooltip open or locked", quantised.join(","));
    await P.getByTestId("re-quantize-grid").selectOption("8");
    await P.getByTestId("re-quantize-percent").fill("50");
    await openProject(undefined, "R20N MIDI");
    await P.locator('[data-lane-kind="midi"] [data-testid="clip"]').first().click();
    assert.equal(await P.getByTestId("re-quantize-grid").inputValue(), "8", "the Quantize grid is kept on this device");
    assert.equal(await P.getByTestId("re-quantize-percent").inputValue(), "50", "the Quantize % is kept on this device");
    check("Quantize grid and % persist across a reload");

    // ---- (5b) R20N2: a MIDI clip that starts off the beat (tick 987, notes 0 / 441 / 858 → absolute 987 / 1428 / 1845); Quantize 1/16 100% must give 960 / 1440 / 1920 ------------
    const offbeat = { ...withClip("R20N2 OFFBEAT", forty), clips: [{ kind: "midi", id: "r20n2-c1", trackId: base.recTracks[0].id, name: "Offbeat", startTick: 987, lengthTicks: 7680,
      notes: [[0, 367], [441, 366], [858, 379]].map(([startTick, length]) => ({ key: 60, velocity: 90, startTick, endTick: startTick + length })) }] };
    const saveAndRead = async () => {
      await P.getByTestId("save-project").click();
      await P.getByTestId("save-state").filter({ hasText: "Saved" }).waitFor({ timeout: 10000 });
      return P.evaluate(key => { const clip = JSON.parse(localStorage.getItem(key)).clips[0]; return { start: clip.startTick, length: clip.lengthTicks, abs: clip.notes.map(n => clip.startTick + n.startTick), lengths: clip.notes.map(n => n.endTick - n.startTick) }; }, await savedKeyOf(P));
    };
    const setQuantize = async (grid, percent) => { await P.getByTestId("re-quantize-grid").selectOption(grid); await P.getByTestId("re-quantize-percent").fill(String(percent)); };
    // path 1: select the clip outside the track, press Quantize
    await openProject(offbeat, "R20N2 OFFBEAT");
    await P.locator('[data-lane-kind="midi"] [data-testid="clip"]').first().click();
    await setQuantize("16", 100);
    await P.getByTestId("re-quantize").click();
    const viaClip = await saveAndRead();
    assert.deepEqual(viaClip.abs, [960, 1440, 1920], `clip selected: absolute ticks ${viaClip.abs}`);
    assert.equal(viaClip.start, 960, "clip start pulled back to the earliest target");
    assert.deepEqual(viaClip.lengths, [367, 366, 379], "note lengths unchanged");
    await P.getByTestId("re-undo").click();
    const undone = await saveAndRead();
    assert.deepEqual([undone.start, ...undone.abs], [987, 987, 1428, 1845], "one Undo restores the clip start and every note");
    await P.getByTestId("re-redo").click();
    assert.deepEqual((await saveAndRead()).abs, [960, 1440, 1920], "Redo returns to the quantized state");
    // path 2: Piano Roll, only the first note selected
    await openProject(offbeat, "R20N2 OFFBEAT");
    await P.locator('[data-lane-kind="midi"] [data-testid="clip"]').first().dblclick();
    const roll = P.getByTestId("roll-note");
    await roll.first().waitFor({ timeout: 5000 });
    await roll.first().click();
    await setQuantize("16", 100);
    await P.getByTestId("re-quantize").click();
    const viaRoll = await saveAndRead();
    assert.deepEqual(viaRoll.abs, [960, 1428, 1845], `Piano Roll, first note only: absolute ticks ${viaRoll.abs} (the others keep their absolute position)`);
    assert.equal(viaRoll.start, 960);
    await P.getByTestId("re-undo").click();
    assert.deepEqual((await saveAndRead()).abs, [987, 1428, 1845], "Undo in the Piano Roll restores note and clip start together");
    check("R20N2 Quantize pulls the clip start back: clip at tick 987 → 960/1440/1920 via the clip, only the first note via the Piano Roll (others keep their ticks), one Undo/Redo step; read from the saved project", `${viaClip.abs} / ${viaRoll.abs}`);

    // ---- (6) Count-in on resume --------------------------------------------------------------------------------------------------------------------
    const phase = () => P.getByTestId("studio-transport").getAttribute("data-phase");
    const chordText = () => P.getByTestId("now-chord").innerText();
    for (const ui of ["studio", "simple"]) {
      await menuItem(P, ui === "studio" ? "menu-view-studio" : "menu-view-simple");
      await P.getByTestId(ui === "studio" ? "mode-studio-ui" : "mode-simple-ui").waitFor({ timeout: 30000 });
      for (const bars of ["1", "0"]) {
        await P.getByTestId("count-in").selectOption(bars);
        await P.getByTestId("play").click();
        await P.waitForFunction(() => document.querySelector('[data-testid="studio-transport"]').dataset.phase === "playing", null, { timeout: 30000 });
        await P.waitForTimeout(bars === "1" ? 2600 : 600);
        await P.getByTestId("pause").click();
        await P.waitForFunction(() => document.querySelector('[data-testid="studio-transport"]').dataset.phase === "paused", null, { timeout: 10000 });
        await P.getByTestId("play").click();
        if (bars === "1") { await P.waitForFunction(() => document.querySelector('[data-testid="now-chord"]').textContent.trim() === "Count-in", null, { timeout: 5000 }); }
        else { await P.waitForTimeout(500); assert.notEqual((await chordText()).trim(), "Count-in", `${ui}: Count-in Off resumes at once`); }
        await P.getByTestId("stop").click();
        await P.waitForTimeout(300);
      }
    }
    check("Count-in on resume: after Pause, Play counts in per the setting in Simple AND Studio; Off resumes at once");

    // ---- (7) the Admin screens have no native title -----------------------------------------------------------------------------------------------
    await adminPage.goto(`${origin}/admin`);
    await adminPage.getByRole("navigation", { name: "Quản trị" }).getByRole("link", { name: "Style Manager", exact: true }).click();
    await adminPage.getByTestId("session-line").waitFor({ timeout: 60000 });
    await adminPage.waitForSelector("button.stop", { timeout: 90000 });
    const tabNames = await adminPage.getByRole("tab").allInnerTexts();
    let titled = [];
    for (const name of tabNames) {
      await adminPage.getByRole("tab", { name: name.trim(), exact: true }).click();
      await adminPage.waitForTimeout(700);
      titled.push(...await adminPage.evaluate(label => [...document.querySelectorAll("[title]")].filter(n => !(n instanceof SVGElement)).map(n => `${label}: <${n.tagName.toLowerCase()} title="${n.getAttribute("title")}">`), name.trim()));
    }
    assert.deepEqual(titled, [], `no element on the Admin screens has a native title attribute: ${titled.join("\n")}`);
    check("Admin screens (Style Manager tabs) carry no native title attribute", tabNames.map(x => x.trim()).join(" · "));
  }
  assert.deepEqual(report.consoleErrors, [], report.consoleErrors.join("\n"));
  check("no console errors", `${report.ignoredConsole.length} ignored`);
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, `r20n-${mode}-report.json`), JSON.stringify(report, null, 2));
  await browser.close();
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`R20N ${mode}: ${report.checks.length} checks passed`);
}

if (resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runStudioCheck();
