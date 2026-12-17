// MT-05V2-R20B acceptance in Chromium: the real project and take stores on the browser's REAL localStorage and IndexedDB.
// No server and no samples: the modules under test (project-storage.ts, take-storage.ts, take-registry.ts) are bundled as they are
// and driven from two pages (two tabs) of one origin.
//
//   ARRANGER_PLAYWRIGHT_MODULE=<…/playwright-core> ARRANGER_CHROMIUM=<chrome> node check-r20b-storage.mjs <output-dir-outside-the-repo>
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const output = process.argv[2];
assert(output, "Pass an output directory (outside the repository).");
mkdirSync(output, { recursive: true });
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const { build } = require(resolve(repo, "node_modules/esbuild"));

const entry = `
export * as projects from "./studio/project-storage";
export * as takes from "./studio/take-storage";
export * as registry from "./studio/take-registry";
export { readProject, projectFormat } from "./studio/project";
`;
const bundle = (await build({ stdin: { contents: entry, resolveDir: fileURLToPath(new URL("..", import.meta.url)), loader: "ts" }, bundle: true, format: "iife",
  globalName: "R20B", write: false, platform: "browser", alias: { "@": resolve(repo, "client/src") }, logLevel: "silent" })).outputFiles[0].text;

const origin = "http://r20b.test";
const report = { checks: [] };
const check = (name, detail = "") => { report.checks.push({ name, detail }); console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`); };

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext();
await context.route(`${origin}/**`, route => route.request().url().endsWith("/bundle.js")
  ? route.fulfill({ contentType: "text/javascript; charset=utf-8", body: bundle })
  : route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><meta charset="utf-8"><title>R20B</title><script src="/bundle.js"></script>` }));
const tab = async () => { const page = await context.newPage(); page.on("pageerror", e => console.error("pageerror", e.message)); page.on("console", m => { if (m.type() === "error") console.error("console", m.text()); }); await page.goto(`${origin}/`); await page.waitForFunction(() => !!window.R20B); return page; };

try {
  const A = await tab(), B = await tab();

  // ---- 1. a version-1 take database (R10–R20) is upgraded in place: samples kept, nothing deleted -----------------------------
  const upgraded = await A.evaluate(async () => {
    await new Promise((done, fail) => {
      const open = indexedDB.open("thaikeyboard-arranger-takes", 1);
      open.onupgradeneeded = () => open.result.createObjectStore("takes");
      open.onsuccess = () => {
        const tx = open.result.transaction("takes", "readwrite");
        tx.objectStore("takes").put({ sampleRate: 8000, pcm: new Int16Array([0, 1000, -1000, 32767]).buffer }, "old-take");
        tx.oncomplete = () => { open.result.close(); done(); };
        tx.onerror = () => fail(tx.error);
      };
      open.onerror = () => fail(open.error);
    });
    const legacy = new R20B.takes.DeviceTakeStore(indexedDB, R20B.takes.takeDatabaseName());
    const got = await legacy.get("old-take");
    const times = await legacy.savedAt();
    const removed = await R20B.takes.collectTakes(legacy, [], [], { now: Date.now(), graceMs: R20B.takes.takeGraceMs });
    const stamped = await legacy.savedAt();
    return { samples: got ? [...got.samples].map(v => Math.round(v * 1000) / 1000) : null, timeBefore: times.get("old-take") ?? null, removed, stamped: stamped.has("old-take"), keys: await legacy.keys() };
  });
  assert.deepEqual(upgraded.samples, [0, 0.031, -0.031, 1]);
  assert.equal(upgraded.timeBefore, null);
  assert.deepEqual(upgraded.removed, [], "a take of unknown age is never tidied on first sight");
  assert.equal(upgraded.stamped, true);
  assert.deepEqual(upgraded.keys, ["old-take"]);
  check("version-1 take database opens as version 2 with its samples intact; an unknown-age take is stamped, not deleted", JSON.stringify(upgraded));

  // ---- 2. one shared computer: each account has its own projects and its own take database ------------------------------------
  const ns = await A.evaluate(() => ({ lan: R20B.projects.localNamespace("acct-lan"), mai: R20B.projects.localNamespace("acct-mai") }));
  const separated = await A.evaluate(async ({ lan, mai }) => {
    const base = { format: R20B.projectFormat, schemaVersion: 1, createdAt: "2026-12-17T00:00:00.000Z", updatedAt: "2026-12-17T00:00:00.000Z",
      style: { styleId: "s", revision: 1, name: "Pop", categoryName: "Pop", meter: { numerator: 4, denominator: 4 } }, tempoBpm: 100, transposeSemitones: 0,
      harmonyMode: "global", globalProgression: [{ chords: [{ symbol: "C", position: 1 }] }], sections: [{ id: "main-a", type: "main-a", bars: 4, repeat: 1, progression: [] }],
      loop: { mode: "off" }, metronome: false, countInBars: 0 };
    const make = (id, title) => R20B.readProject(JSON.parse(JSON.stringify({ ...base, id, title })));
    new R20B.projects.DeviceProjectStore(localStorage).save(make("legacy-1", "Before accounts"));
    const storeLan = new R20B.projects.DeviceProjectStore(localStorage, lan), storeMai = new R20B.projects.DeviceProjectStore(localStorage, mai);
    storeLan.save(make("lan-1", "Lan song"));
    storeMai.save(make("mai-1", "Mai song"));
    const takesLan = new R20B.takes.DeviceTakeStore(indexedDB, R20B.takes.takeDatabaseName(lan));
    const takesMai = new R20B.takes.DeviceTakeStore(indexedDB, R20B.takes.takeDatabaseName(mai));
    await takesLan.put("lan-take", new Float32Array([0.5, -0.5]), 8000);
    return {
      lan: storeLan.list().map(p => p.title), mai: storeMai.list().map(p => p.title),
      legacy: new R20B.projects.DeviceProjectStore(localStorage).list().map(p => p.title),
      maiSeesLanTake: !!(await takesMai.get("lan-take")), lanTake: !!(await takesLan.get("lan-take")),
      databases: (await indexedDB.databases()).map(d => d.name).sort(),
    };
  }, ns);
  assert.deepEqual(separated.lan, ["Lan song"]);
  assert.deepEqual(separated.mai, ["Mai song"]);
  assert.deepEqual(separated.legacy, ["Before accounts"]);
  assert.equal(separated.maiSeesLanTake, false);
  assert.equal(separated.lanTake, true);
  check("two accounts on one browser profile see only their own projects and recordings; older unowned projects stay apart", JSON.stringify(separated));

  // ---- 3. two tabs: tab B's tidy keeps the take tab A recorded but has not saved -------------------------------------------------
  await A.evaluate(async ({ lan }) => {
    const takes = new R20B.takes.DeviceTakeStore(indexedDB, R20B.takes.takeDatabaseName(lan), () => Date.now() - 3 * 24 * 3600 * 1000);
    await takes.put("unsaved-in-A", new Float32Array([0.25]), 8000); // dated three days ago: only the registry protects it
    window.reg = new R20B.registry.LiveTakeRegistry(localStorage, lan, "tab-A");
    window.reg.publish(["unsaved-in-A"]);
  }, ns);
  const tidyInB = await B.evaluate(async ({ lan }) => {
    const takes = new R20B.takes.DeviceTakeStore(indexedDB, R20B.takes.takeDatabaseName(lan));
    const saved = new R20B.projects.DeviceProjectStore(localStorage, lan).referencedAssets();
    const others = new R20B.registry.LiveTakeRegistry(localStorage, lan, "tab-B").othersInUse();
    const removed = await R20B.takes.collectTakes(takes, [...saved.ids, ...others], [], { now: Date.now(), graceMs: R20B.takes.takeGraceMs });
    return { complete: saved.complete, others: [...others], removed, kept: !!(await takes.get("unsaved-in-A")) };
  }, ns);
  assert.deepEqual(tidyInB.removed, []);
  assert.equal(tidyInB.kept, true);
  check("tab B tidies while tab A holds an unsaved recording: the recording survives (audit finding 01 replayed in two real tabs)", JSON.stringify(tidyInB));
  await A.evaluate(() => window.reg.clear());
  const afterClose = await B.evaluate(async ({ lan }) => {
    const takes = new R20B.takes.DeviceTakeStore(indexedDB, R20B.takes.takeDatabaseName(lan));
    const others = new R20B.registry.LiveTakeRegistry(localStorage, lan, "tab-B").othersInUse();
    const removed = await R20B.takes.collectTakes(takes, [...others], [], { now: Date.now(), graceMs: R20B.takes.takeGraceMs });
    return { removed, lanTakeKept: !!(await takes.get("lan-take")) };
  }, ns);
  assert.deepEqual(afterClose.removed, ["unsaved-in-A"], "once tab A is closed, the old unreferenced take may go");
  assert.equal(afterClose.lanTakeKept, true, "a take written today stays (grace period)");
  check("after tab A closes, only the old unreferenced take is tidied; today's take stays for the grace period", JSON.stringify(afterClose));

  // ---- 4. a corrupt project list and a full quota on the real localStorage ----------------------------------------------------
  const quota = await A.evaluate(({ lan }) => {
    const keys = R20B.projects.projectStorageKeys(lan);
    const store = new R20B.projects.DeviceProjectStore(localStorage, lan);
    localStorage.setItem(keys.index, "{corrupt");
    const listed = store.list().map(p => p.id);
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) { if (key === keys.index) throw new DOMException("quota", "QuotaExceededError"); return original.call(this, key, value); };
    let message = "";
    const before = store.load("lan-1");
    try { store.save({ ...before, title: "Changed" }); } catch (error) { message = error.message; }
    Storage.prototype.setItem = original;
    return { listed, message, titleAfter: store.load("lan-1").title, listAfter: store.list().map(p => p.title) };
  }, ns);
  assert.deepEqual(quota.listed, ["lan-1"]);
  assert.match(quota.message, /CHƯA được lưu/);
  assert.equal(quota.titleAfter, "Lan song");
  assert.deepEqual(quota.listAfter, ["Lan song"]);
  check("corrupt list rebuilt from stored projects; a quota error on the list rolls the content back and says 'not saved'", JSON.stringify(quota));
} finally {
  writeFileSync(resolve(output, "r20b-storage-report.json"), JSON.stringify(report, null, 2));
  await browser.close();
}
console.log(`R20B storage: ${report.checks.length} checks passed`);
