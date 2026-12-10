// R04 §6 in a real browser. Runs the shared "Draft never leaks into the published revision" scenario against the IndexedDB test
// store inside Chromium, then opens the same database again from a second catalog instance to prove the outcome is what was stored.
// The scenario file is the same one the memory, D1 and HTTP backends run under Vitest; only `expect` is replaced by a small shim
// because Vitest cannot run in a page. No server, no Lab dev server and no network are needed.
//
//   ARRANGER_PLAYWRIGHT_MODULE=<playwright> ARRANGER_CHROMIUM=/opt/pw-browsers/chromium \
//     node client/src/modules/arranger-studio/tools/check-style-isolation.mjs <output directory>
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ARRANGER_PLAYWRIGHT_MODULE ?? "playwright-core");
const { build } = require("esbuild");
const output = process.argv[2];
assert(output, "Pass a directory for the isolation check report.");
await mkdir(output, { recursive: true });
const library = fileURLToPath(new URL("../style-library/", import.meta.url));

const shim = `
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const subset = (actual, expected) => actual !== null && typeof actual === "object"
  ? Object.entries(expected).every(([key, value]) => value !== null && typeof value === "object" ? subset(actual[key], value) : actual[key] === value)
  : actual === expected;
const fail = (message, a, b) => { throw new Error(message + " actual=" + JSON.stringify(a) + " expected=" + JSON.stringify(b)); };
const matchers = actual => ({
  toBe: expected => Object.is(actual, expected) || fail("toBe", actual, expected),
  toEqual: expected => same(actual, expected) || fail("toEqual", actual, expected),
  toHaveLength: expected => actual?.length === expected || fail("toHaveLength", actual?.length, expected),
  toMatchObject: expected => subset(actual, expected) || fail("toMatchObject", actual, expected),
});
export const expect = actual => ({ ...matchers(actual), resolves: new Proxy({}, { get: (_, name) => async expected => matchers(await actual)[name](expected) }) });
`;

const entry = `
import { IndexedDbBackend } from "./backends";
import { StyleCatalog } from "./catalog";
import { draftNeverLeaksIntoPublishedRevision } from "./isolation-scenario";
import { testLibrary } from "./test-support";
import { expect } from "vitest";
// The shim must be able to fail, or a pass would prove nothing.
window.__shimFails = () => [() => expect(1).toBe(2), () => expect([1]).toHaveLength(2), () => expect({ a: 1 }).toMatchObject({ a: 2 }), () => expect([1]).toEqual([2])]
  .every(check => { try { check(); return false; } catch { return true; } });
window.__isolation = async name => {
  const rejection = async work => { try { await work; } catch (error) { return error; } throw new Error("Expected the call to be rejected."); };
  const catalog = new StyleCatalog(new IndexedDbBackend(name), testLibrary);
  await draftNeverLeaksIntoPublishedRevision(catalog, rejection);
  // A second instance on the same database sees exactly what was stored.
  const reopened = new StyleCatalog(new IndexedDbBackend(name), testLibrary);
  const shown = await reopened.listPublished();
  return { shown: shown.map(item => ({ revision: item.revision, name: item.name, category: item.categoryName })),
    pinnedOne: (await reopened.resolvePinned(shown[0].styleId, 1)).availability, label: new IndexedDbBackend(name).label };
};
`;

const bundle = await build({
  stdin: { contents: entry, resolveDir: library, loader: "ts", sourcefile: "isolation-entry.ts" },
  bundle: true, write: false, format: "iife", platform: "browser", target: "es2022", logLevel: "silent",
  plugins: [{ name: "vitest-shim", setup(b) {
    b.onResolve({ filter: /^vitest$/ }, () => ({ path: "vitest", namespace: "shim" }));
    b.onLoad({ filter: /.*/, namespace: "shim" }, () => ({ contents: shim, loader: "js" }));
  } }],
});

const browser = await chromium.launch({ executablePath: process.env.ARRANGER_CHROMIUM, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const problems = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", error => problems.push(String(error)));
  page.on("console", message => { if (message.type() === "error") problems.push(message.text()); });
  // IndexedDB and crypto.randomUUID need a secure origin. 127.0.0.1 is one; the request is answered here, so no server listens.
  await page.route("http://127.0.0.1:4197/**", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>isolation</title>" }));
  await page.goto("http://127.0.0.1:4197/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  assert.equal(await page.evaluate(() => window.__shimFails()), true, "the expect shim must reject wrong values");
  const result = await page.evaluate(name => window.__isolation(name), `isolation-${Date.now()}`);
  assert.deepEqual(result.shown, [{ revision: 2, name: "Funk Rock", category: "Rock" }]);
  assert.equal(result.pinnedOne, "superseded");
  assert.deepEqual(problems, []);
  await writeFile(`${output}/isolation-indexeddb.json`, JSON.stringify({ browser: browser.version(), ...result }, null, 2));
  console.log(`PASS IndexedDB (${result.label}): Draft name and category stayed invisible until publication; revision 1 stayed Funk Pop/Pop and pinned after revision 2; reopened database agrees.`);
} finally {
  await browser.close();
}
