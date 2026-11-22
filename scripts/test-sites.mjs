import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { createHash } from "node:crypto";
import worker from "../dist/server/index.js";

const fetchPage = (path, method = "GET") =>
  worker.fetch(new Request(new URL(path, "https://training.example"), { method }), {});

test("all training links and member deep links open the built client", async () => {
  const html = await (await fetchPage("/")).text();
  const registry = await (await fetchPage("/manus-routes.json")).json();
  for (const path of [...registry.routes.map(route => route.path), "/member", "/member/history"]) {
    const response = await fetchPage(path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type"), /^text\/html/);
    assert.equal(await response.text(), html);
  }
  for (const [, path] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
    const response = await fetchPage(path);
    assert.equal(response.status, 200, path);
    assert.notEqual(response.headers.get("content-type"), "text/html; charset=utf-8", path);
  }
  assert.equal((await fetchPage("/assets/missing.js")).status, 404);
  assert.equal((await fetchPage("/api/missing")).status, 404);
  assert.equal((await fetchPage("/", "POST")).status, 405);
  assert.equal(await (await fetchPage("/", "HEAD")).text(), "");
});

test("the build packages the production D1 binding and migration history", async () => {
  const meta = new URL("../dist/.openai/", import.meta.url);
  const config = JSON.parse(await readFile(new URL("hosting.json", meta)));
  assert.equal(config.d1, "DB");
  assert.equal(config.static, undefined);
  const sql = (await readdir(new URL("drizzle/", meta))).filter(f => f.endsWith(".sql"));
  assert.ok(sql.length);
  const journal = JSON.parse(await readFile(new URL("drizzle/meta/_journal.json", meta)));
  for (const entry of journal.entries) assert.ok(sql.includes(entry.tag + ".sql"));
});

test("the Worker returns the original recorded piano bytes", async () => {
  const source = await readFile(new URL("../dist/server/index.js", import.meta.url), "utf8");
  const [path] = source.match(/\/assets\/piano-c4-[\w-]+\.wav/) ?? [];
  assert.ok(path);
  const response = await fetchPage(path);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "audio/wav");
  const recording = JSON.parse(await readFile(new URL(
    "../client/src/modules/rhythm-training/assets/provenance.json", import.meta.url)));
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(bytes.length, recording.bundled.bytes);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), recording.bundled.sha256);
});

test("anonymous visitors cannot open the admin page or query admin endpoints", async () => {
  for (const path of ["/admin", "/admin/members", "/api/admin/overview", "/api/admin/audit"]) {
    const response = await fetchPage(path);
    assert.equal(response.status, 401, path);
    assert.match(response.headers.get("Cache-Control"), /no-store/);
  }
});

test("the admin page gates server-rendered entry by the existing member role", async () => {
  for (const [role, expected] of [["student",403],["teacher",403],["admin",200]]) {
    const request = new Request("https://training.example/admin", { headers: {
      "oai-authenticated-user-id":"test", "oai-authenticated-user-email":"test@example.invalid"
    }});
    const DB = {prepare: () => ({bind: () => ({first: async () => ({role})})})};
    const response = await worker.fetch(request, {DB});
    assert.equal(response.status, expected);
    assert.match(response.headers.get("Cache-Control"), /no-store/);
  }
});
