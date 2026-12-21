// MT-05V2-R20N1 acceptance in Chromium: the Transport with the LONGEST content, EN and VI, from 1920x1080 down to 667x375.
// Per size x language x content (short | longest | owner-reported case): every cell inside its frame and the screen, no overlap (0 px), no cut text, one row, centred cluster,
// and cell widths do not change between short and longest content. R20N1_EXPECT_FAIL=1 = negative control (run on 3e8ed7b): exits 0 only if the matrix fails.
// (the lines below were the R20M header)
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
      vbox: [...q("frame-left").querySelectorAll(".as-vbox")].map(n => ({ id: n.dataset.testid ?? n.className, h: n.getBoundingClientRect().height, w: n.getBoundingClientRect().width, textW: n.scrollWidth, clientW: n.clientWidth })),
      frameOver: ["frame-left", "frame-mid", "frame-right"].map(id => q(id).scrollWidth - q(id).clientWidth),
      kidsOutside: ["frame-left", "frame-mid", "frame-right"].flatMap(id => { const f = q(id).getBoundingClientRect(); return [...q(id).querySelectorAll(".as-tgroup, .as-buttons > button, .as-rec, .as-settings > *")].filter(n => n.offsetParent).filter(n => { const b = n.getBoundingClientRect(); return b.right > f.right + 0.5 || b.x < f.x - 0.5; }).map(n => `${id}:${n.className}`); }),
      overlaps: (() => { const all = ["frame-left", "frame-mid", "frame-right"].flatMap(id => [...q(id).querySelectorAll(".as-vbox, .as-adjust, .as-buttons > button, .as-rec, .as-tg-loop :is(select,button), select, .as-tg-metro button, .as-tg-export button")].filter(n => n.offsetParent).map(n => n.getBoundingClientRect())).sort((a, b) => a.x - b.x); return all.slice(1).filter((b, i) => b.x < all[i].right - 0.5 && Math.abs(b.y - all[i].y) < 10).length; })(),
      tempoH: box(q("tempo") ?? q("frame-left")).h, labels: [...q("frame-left").querySelectorAll(".as-tlabel")].map(n => n.textContent.trim()),
    };
  }, { width, height });
};
const reportLayout = {};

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

  // ---- R20N1 · matrix ----------------------------------------------------------------------------------------------------------------------------
  const sizes = [[1920, 1080], [1440, 900], [1024, 768], [900, 420], [812, 375], [667, 375]].filter(([w]) => !process.env.R20N1_SIZES || process.env.R20N1_SIZES.split(",").includes(String(w)));
  const texts = {
    en: { pos: (b, k) => `Bar ${b} : Beat ${k}`, longChord: "C13(#11)/Bb" },
    vi: { pos: (b, k) => `Ô nhịp ${b} : Phách ${k}`, longChord: "C13(#11)/Bb" },
  };
  const states = {
    short: null,
    longest: { bar: 262144, beat: 12, time: "999:59:59", total: "999:59:59", chord: "C13(#11)/Bb", meter: "12/8" },
    codex: { bar: 1035, beat: 4, time: "43:34", total: "43:34", chord: "Dbmaj7", meter: "4/4" },
  };
  // Tempo with three digits and Transpose −12 are set through the real controls.
  await P.getByTestId("tempo").fill("200"); await P.getByTestId("tempo").press("Enter");
  for (let i = 0; i < 12; i += 1) await P.evaluate(() => document.querySelector('button[aria-label="Transpose down"]')?.click());
  const inject = async state => P.evaluate(({ expectFail, state, pos }) => {
    const set = (id, html) => { const n = document.querySelector(`[data-testid="${id}"]`); if (n) n.innerHTML = html; return n; };
    if (!state) return;
    { const n = set("now-position", ""); if (n) { n.textContent = pos; n.setAttribute("data-compact", `${state.bar} · ${state.beat}`); } }
    set("now-time", `${state.time}<small> / ${state.total}</small>`);
    const chord = set("now-chord", state.chord); if (chord) { const len = state.chord.length; if (len > 9) chord.setAttribute("data-size", "xs"); else if (len > 6) chord.setAttribute("data-size", "s"); else chord.removeAttribute("data-size"); }
    set("meter-display", state.meter);
  }, { expectFail: !!process.env.R20N1_EXPECT_FAIL, state, pos: state ? texts[currentLang].pos(state.bar, state.beat) : "" });
  let currentLang = "en";
  const measureCells = () => P.evaluate(() => {
    const tr = document.querySelector('[data-testid="studio-transport"]');
    const vw = window.innerWidth, vh = window.innerHeight;
    const frames = [...tr.querySelectorAll(".as-frame")];
    const cells = [...tr.querySelectorAll(".as-frame .as-vbox, .as-frame .as-adjust, .as-frame .as-tlabel, .as-frame button, .as-frame select, .as-frame input")].filter(n => n.offsetParent !== null || getComputedStyle(n).position === "fixed")
      .filter(n => !n.closest("[popover]:not(:popover-open)") && n.getBoundingClientRect().width > 0 && getComputedStyle(n).visibility !== "hidden" && !(n.classList.contains("as-sr")));
    const name = n => `${n.dataset.testid ?? n.getAttribute("aria-label") ?? n.className ?? n.tagName}`.toString().slice(0, 30);
    const rect = n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    const fr = frames.map(rect);
    const out = { vw, vh, frames: fr, cells: [], cut: [], outside: [], offscreen: [], overlap: [], widths: {} };
    for (const n of cells) {
      const r = rect(n), f = frames.find(x => x.contains(n)); const fb = f ? rect(f) : undefined; const nm = name(n);
      let textW = 0; if (n.tagName !== "SELECT" && n.tagName !== "INPUT") { const rg = document.createRange(); rg.selectNodeContents(n); textW = +rg.getBoundingClientRect().width.toFixed(1); }
      out.cells.push({ nm, ...r, textW });
      if (fb && (r.x < fb.x - 0.01 || r.r > fb.r + 0.01 || r.y < fb.y - 0.01 || r.b > fb.b + 0.01)) out.outside.push(`${nm} ${JSON.stringify(r)} frame ${JSON.stringify(fb)}`);
      if (r.x < -0.01 || r.r > vw + 0.01 || r.y < -0.01 || r.b > vh + 0.01) out.offscreen.push(`${nm} ${JSON.stringify(r)}`);
      // cut text: the text range must fit in the content box of the element (a select: the selected option text against the select width minus its arrow)
      if (n.tagName === "SELECT") {
        const s = document.createElement("span"); const cs = getComputedStyle(n); s.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${cs.font};letter-spacing:${cs.letterSpacing}`; s.textContent = n.selectedOptions[0]?.textContent ?? ""; document.body.append(s);
        const need = s.getBoundingClientRect().width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 18; s.remove(); if (need > r.w + 0.5) out.cut.push(`${nm}: text ${need.toFixed(1)} > box ${r.w.toFixed(1)}`);
      } else if (n.tagName !== "INPUT") {
        // the visible text only: a clipped screen-reader copy (position: absolute) is not drawn
        const rects = []; const walker = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) { const host = node.parentElement; if (getComputedStyle(host).position === "absolute" || host.closest("[hidden]") || getComputedStyle(host).display === "none") continue; const rg = document.createRange(); rg.selectNodeContents(node); const b = rg.getBoundingClientRect(); if (b.width) rects.push(b); }
        const t = rects.length ? { x: Math.min(...rects.map(b => b.x)), right: Math.max(...rects.map(b => b.right)), width: Math.max(...rects.map(b => b.right)) - Math.min(...rects.map(b => b.x)) } : { x: 0, right: 0, width: 0 }; const cs = getComputedStyle(n);
        const left = r.x + parseFloat(cs.borderLeftWidth), right = r.r - parseFloat(cs.borderRightWidth);
        if (t.width > 0 && (t.x < left - 0.6 || t.right > right + 0.6)) out.cut.push(`${nm}: text ${t.x.toFixed(1)}–${t.right.toFixed(1)} outside ${left.toFixed(1)}–${right.toFixed(1)}`);
        if (n.scrollWidth > n.clientWidth + 0.6 && n.clientWidth > 0 && getComputedStyle(n).overflow !== "visible") out.cut.push(`${nm}: scrollWidth ${n.scrollWidth} > clientWidth ${n.clientWidth}`);
      }
      out.widths[nm + "#" + out.cells.filter(c => c.nm === nm).length] = +r.w.toFixed(2);
    }
    // overlap: value cells (boxes) must not intersect one another; labels may sit above their own value only
    const boxes = out.cells.filter(c => !/as-tlabel/.test(c.nm));
    const all = out.cells;
    for (let i = 0; i < all.length; i += 1) for (let j = i + 1; j < all.length; j += 1) {
      const a = all[i], b = all[j]; const ix = Math.min(a.r, b.r) - Math.max(a.x, b.x), iy = Math.min(a.b, b.b) - Math.max(a.y, b.y);
      if (ix > 0.01 && iy > 0.01) out.overlap.push(`${a.nm} ∩ ${b.nm} (${ix.toFixed(1)}×${iy.toFixed(1)})`);
    }
    out.oneRow = Math.max(...fr.map(f => f.y)) - Math.min(...fr.map(f => f.y)) < 6;
    out.frameOverlap = fr.slice(1).map((f, i) => +(fr[i].r - f.x).toFixed(2)).filter(x => x > 0);
    out.cluster = { left: Math.min(...fr.map(f => f.x)), right: Math.max(...fr.map(f => f.r)) };
    out.pageScrollX = document.documentElement.scrollWidth - vw;
    return out;
  });
  const matrix = [], problems = [];
  mkdirSync(resolve(output, "shots"), { recursive: true });
  for (const lang of ["en", "vi"]) {
    currentLang = lang;
    await P.getByTestId(`lang-${lang}`).click();
    for (const [w, h] of sizes) {
      await P.setViewportSize({ width: w, height: h });
      const baseline = {};
      for (const [stateName, state] of Object.entries(states)) {
        await P.waitForTimeout(350);
        await inject(state);
        await P.waitForTimeout(150);
        const m = await measureCells();
        const key = `${lang} ${w}x${h} ${stateName}`;
        const mid = (m.cluster.left + m.cluster.right) / 2 - w / 2;
        const bad = [];
        if (m.outside.length) bad.push("outside its frame: " + m.outside.join("; "));
        if (m.offscreen.length) bad.push("beyond the screen edge: " + m.offscreen.join("; "));
        if (m.overlap.length) bad.push("overlap: " + m.overlap.join("; "));
        if (m.cut.length) bad.push("cut text: " + m.cut.join("; "));
        if (!m.oneRow) bad.push("not one row");
        if (m.frameOverlap.length) bad.push("frames overlap " + m.frameOverlap);
        if (Math.abs(mid) > 3) bad.push(`cluster off-centre by ${mid.toFixed(1)} px`);
        if (m.pageScrollX > 1) bad.push(`page scrolls sideways ${m.pageScrollX}`);
        if (stateName === "short") Object.assign(baseline, m.widths);
        else for (const [k, v] of Object.entries(m.widths)) if (k in baseline && Math.abs(baseline[k] - v) > 0.5) bad.push(`width of ${k} changed ${baseline[k]} → ${v}`);
        if (process.env.R20N1_VERBOSE && stateName === "longest") console.log("CELLS", key, JSON.stringify(m.cells.map(c => `${c.nm}:${c.w.toFixed(0)}/${c.textW}`)));
        matrix.push({ key, cluster: Math.round(m.cluster.right - m.cluster.left), right: Math.round(m.cluster.right), bad });
        if (bad.length) problems.push(`${key}: ${bad.join(" | ")}`);
        if (stateName !== "codex" && (w === 667 || w === 1024 || w === 1920) || (stateName === "codex" && w === 667)) await P.screenshot({ path: resolve(output, "shots", `${lang}-${w}x${h}-${stateName}.png`) });
      }
    }
  }
  writeFileSync(resolve(output, "r20n1-matrix.json"), JSON.stringify(matrix, null, 1));
  console.log(matrix.map(m => `${m.key}: cluster ${m.cluster}px, right edge ${m.right}px${m.bad.length ? " ✗" : ""}`).join("\n"));
  if (process.env.R20N1_EXPECT_FAIL) {
    console.log("NEGATIVE CONTROL — problems found:\n" + problems.join("\n"));
    assert.ok(problems.length > 0, "the negative control must fail");
    assert.ok(problems.some(x => x.startsWith("vi 667x375 codex")), "…and it must fail the owner-reported case (VI, 667x375, bar 1035 beat 4)");
    check("negative control: the matrix FAILS on the old code, including the owner-reported case", `${problems.length} failing combinations`);
  } else {
    assert.deepEqual(problems, [], problems.join("\n"));
    check("Transport matrix: 6 sizes × EN/VI × (short, longest, owner case): nothing overlaps, is cut, leaves the screen or changes width; one row, centred cluster", `${matrix.length} combinations, 0 problems`);
  }
  assert.deepEqual(report.consoleErrors, [], report.consoleErrors.join("\n"));
} catch (error) {
  failure = error;
} finally {
  writeFileSync(resolve(output, `r20n-${mode}-report.json`), JSON.stringify(report, null, 2));
  await browser.close();
  await stopAll();
}
if (failure) { console.error(failure); process.exit(1); }
console.log(`R20N1 transport: ${report.checks.length} checks passed`);
