import { describe, expect, it, vi } from "vitest";
// @ts-expect-error The Worker is plain JavaScript outside the TypeScript project; its behaviour is what is under test.
import { handleStyles } from "../../../../../../worker/styles.js";
// @ts-expect-error same
import { handleAdmin } from "../../../../../../worker/admin.js";
import { testDocument } from "../test-support";
import { TestD1 } from "./test-d1";
import { migrationsFolder } from "./test-harness";
import { canonicalJson } from "../model";
import { applyLevelOne, maxEventsPerSection } from "../level-one";
import type { StudioStyle } from "../../model";

void handleAdmin;
vi.setConfig({ testTimeout: 30_000 });
interface Person { id: string; email: string; name: string }
const adminA: Person = { id: "user-admin-a", email: "a@example.test", name: "Admin A" };
const member: Person = { id: "user-member", email: "m@example.test", name: "Học viên" };
const other: Person = { id: "user-other", email: "o@example.test", name: "Học viên B" };
const origin = "https://studio.example";

function createApp() {
  const db = new TestD1();
  db.migrate(migrationsFolder);
  const seed = db.sqlite.prepare("INSERT INTO member_profiles (id, display_name, role, created_at, updated_at) VALUES (?, ?, ?, 1, 1)");
  for (const [person, role] of [[adminA, "admin"], [member, "student"], [other, "student"]] as const) seed.run(person.id, person.name, role);
  const env = { DB: db };
  async function call(method: string, path: string, options: { body?: unknown; as?: Person; ifMatch?: number } = {}) {
    const person = options.as ?? adminA;
    const headers = new Headers({ "oai-authenticated-user-id": person.id, "oai-authenticated-user-email": person.email, "oai-authenticated-user-full-name": encodeURIComponent(person.name), "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8" });
    if (method !== "GET") { headers.set("X-Member-Account", person.id); headers.set("content-type", "application/json"); headers.set("origin", origin); }
    if (options.ifMatch !== undefined) headers.set("If-Match", `"${options.ifMatch}"`);
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    const response = await handleStyles(new Request(origin + path, { method, headers, ...(body === undefined ? {} : { body }) }), env) as Response;
    const text = await response.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: response.status, data, text };
  }
  return { db, call };
}

async function published() {
  const { db, call } = createApp();
  const draft = await call("POST", "/api/admin/styles", { body: { categoryId: "cat_pop", document: testDocument({ name: "Edit Base" }) } });
  expect(draft.status).toBe(201);
  const res = await call("POST", `/api/admin/styles/${draft.data.styleId}/revisions/1/publish`, { ifMatch: draft.data.styleVersion, body: { acknowledgedWarnings: true } });
  expect(res.status, res.text).toBe(200);
  const create = await call("POST", "/api/styles/personal", { as: member, body: { action: "create", id: draft.data.styleId, revision: 1, name: "Mine", categoryId: "cat_pop", tempo: 100, description: "" } });
  expect(create.status, create.text).toBe(200);
  const id = create.data.styleId as string;
  const doc = async (as = member, rev?: number) => (await call("GET", "/api/styles/" + id + (rev ? "/revisions/" + rev : ""), { as })).data;
  const style = async (rev?: number) => (await doc(member, rev)).document.style as StudioStyle;
  const head = async () => (await doc()).revision as number;
  const form = (edited: unknown, revision: number, extra: Record<string, unknown> = {}) => ({ action: "update", id, revision, name: "Mine", categoryId: "cat_pop", tempo: 100, description: "", edited, ...extra });
  const edit = (edited: unknown, revision?: number, extra: Record<string, unknown> = {}, as = member) => head().then(h => call("POST", "/api/styles/personal/edit", { as, body: form(edited, revision ?? h, extra) }));
  return { db, call, id, doc, style, head, edit, form };
}
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const firstSection = (style: StudioStyle) => Object.entries(style.sections).find(([, s]) => s.events.length)![0] as keyof StudioStyle["sections"];
const withHit = (style: StudioStyle): StudioStyle => {
  const next = clone(style) as any;
  const key = firstSection(style);
  const track = next.sections[key].events[0].trackId;
  next.sections[key].events.push({ trackId: track, kind: "casm-note", tick: 0, durationTicks: 240, velocity: 90, sourceMidi: 60, rule: next.sections[key].events.find((e: any) => e.kind === "casm-note")?.rule });
  return next;
};

describe("R24 Level 1 · applyLevelOne (pure)", () => {
  it("refuses every structural change and accepts a note-only change", async () => {
    const { style } = await published();
    const base = await style();
    const casm = (Object.values(base.sections).flatMap(s => s.events).find(e => e.kind === "casm-note"))!;
    const ok = clone(base) as any;
    const key = firstSection(base);
    ok.sections[key].events[0] = { ...ok.sections[key].events[0], velocity: 33 };
    expect(applyLevelOne(base, ok).sections[key].events[0].velocity).toBe(33);
    const bad = (mutate: (s: any) => void, pattern: RegExp) => { const s = clone(base) as any; mutate(s); expect(() => applyLevelOne(base, s)).toThrow(pattern); };
    bad(s => s.tracks.push({ ...s.tracks[0], id: "t99" }), /thêm hoặc bớt track/);
    bad(s => s.tracks.pop(), /thêm hoặc bớt track/);
    bad(s => { s.tracks[0].role = "lead"; }, /vai trò/);
    bad(s => { s.tracks[0].instrumentId = "x"; }, /Không được đổi track/);
    bad(s => { s.sections[key].patternBars += 1; }, /số ô nhịp/);
    bad(s => { s.sections[key].trackPatternBars = { [s.tracks[0].id]: 1 }; }, /độ dài pattern/);
    bad(s => { delete s.sections["outro"]; }, /thêm hoặc bớt Section/);
    bad(s => { s.sections["bonus"] = s.sections[key]; }, /thêm hoặc bớt Section/);
    bad(s => { s.meter = { numerator: 3, denominator: 4 }; }, /đổi nhịp/);
    bad(s => { s.defaultTempoBpm = 50; }, /Chỉ được sửa nốt/);
    bad(s => { s.sections[key].events[0].velocity = 0; }, /không hợp lệ/);
    bad(s => { s.sections[key].events[0].velocity = 128; }, /không hợp lệ/);
    bad(s => { s.sections[key].events[0].tick = -1; }, /không hợp lệ|ngoài pattern/);
    bad(s => { s.sections[key].events[0].durationTicks = 0; }, /ngoài pattern/);
    bad(s => { s.sections[key].events[0].tick = 1e9; }, /ngoài pattern/);
    bad(s => { s.sections[key].events[0].trackId = "nope"; }, /track/);
    bad(s => { s.sections[key].events = Array.from({ length: maxEventsPerSection + 1 }, () => s.sections[key].events[0]); }, /quá/);
    expect(casm).toBeTruthy();
    expect(() => applyLevelOne(base, "x")).toThrow(/Thiếu/);
  });
});

describe("R24 server · POST /api/styles/personal/edit", () => {
  it("a valid edit makes revision 2 with exactly those notes; revision 1 is untouched; the pin protects what it is told to", async () => {
    const { edit, style, head, doc } = await published();
    const before = await style();
    const edited = withHit(before);
    const result = await edit(edited, 1, { protectedRevisions: [1] });
    expect(result.status, result.text).toBe(200);
    expect(result.data).toMatchObject({ revision: 2, source: "user-customized" });
    expect(await head()).toBe(2);
    const after = await style();
    expect(canonicalJson(after.sections)).toBe(canonicalJson(edited.sections));
    expect(canonicalJson(after.tracks)).toBe(canonicalJson(before.tracks));
    expect(canonicalJson((await style(1)).sections)).toBe(canonicalJson(before.sections));
    expect((await doc()).document.soundRefs.length).toBeGreaterThan(0);
  });
  it("changes of structure answer 422 with English and Vietnamese text and store nothing", async () => {
    const { edit, style, db, id } = await published();
    const base = await style();
    const key = firstSection(base);
    const count = () => (db.sqlite.prepare("SELECT count(*) n FROM style_versions WHERE id=?").get(id) as { n: number }).n;
    const cases: Record<string, (s: any) => void> = {
      "add track": s => s.tracks.push({ ...s.tracks[0], id: "t99" }),
      "remove track": s => s.tracks.pop(),
      "change role": s => { s.tracks[0].role = "lead"; },
      "change bars": s => { s.sections[key].patternBars += 1; },
      "add section": s => { s.sections.bonus = s.sections[key]; },
      "remove section": s => { delete s.sections.outro; },
      "change meter": s => { s.meter = { numerator: 6, denominator: 8 }; },
    };
    for (const [name, mutate] of Object.entries(cases)) {
      const s = clone(base) as any;
      mutate(s);
      const res = await edit(s);
      expect(res.status, name + " " + res.text).toBe(422);
      expect(res.data.error, name).toMatch(/ \/ [A-Z]/);
    }
    expect(count()).toBe(1);
  });
  it("notes out of range, over the limit or with an unknown track are refused", async () => {
    const { edit, style, db, id } = await published();
    const base = await style();
    const key = firstSection(base);
    for (const mutate of [
      (s: any) => { s.sections[key].events[0].velocity = 0; },
      (s: any) => { s.sections[key].events[0].velocity = 200; },
      (s: any) => { s.sections[key].events[0].tick = -5; },
      (s: any) => { s.sections[key].events[0].durationTicks = 0; },
      (s: any) => { s.sections[key].events[0].tick = 10_000_000; },
      (s: any) => { const e = s.sections[key].events.find((x: any) => x.kind === "casm-note"); e.sourceMidi = 128; },
      (s: any) => { s.sections[key].events[0].trackId = "ghost"; },
    ]) {
      const s = clone(base) as any;
      mutate(s);
      const res = await edit(s);
      expect(res.status, res.text).toBe(422);
    }
    expect((db.sqlite.prepare("SELECT count(*) n FROM style_versions WHERE id=?").get(id) as { n: number }).n).toBe(1);
  });
  it("the Sound Library is respected: an instrument sent inside the edit is refused", async () => {
    const { edit, style } = await published();
    const s = clone(await style()) as any;
    s.tracks[0].instrumentId = "not-in-core-library";
    expect((await edit(s)).status).toBe(422);
  });
  it("body limits: 256 KiB on every other action, the document limit on the edit route only", async () => {
    const { edit, style, call, id, form } = await published();
    const base = await style();
    const key = firstSection(base);
    const s = clone(base) as any;
    const template = s.sections[key].events[0];
    s.sections[key].events = Array.from({ length: 1900 }, (_, i) => ({ ...template, tick: i % 100, articulation: "x".repeat(110) }));
    const size = JSON.stringify(form(s, 1)).length;
    expect(size).toBeGreaterThan(262144);
    const big = await edit(s, 1);
    expect(big.status, big.text.slice(0, 200)).toBe(200);
    const small = await call("POST", "/api/styles/personal", { as: member, body: form(s, 2) });
    expect(small.status).toBe(413);
    const smallEdited = await call("POST", "/api/styles/personal", { as: member, body: form(base, 2) });
    expect(smallEdited.status).toBe(422);
    const huge = await call("POST", "/api/styles/personal", { as: member, body: { action: "rename", id, revision: 2, name: "x".repeat(300_000) } });
    expect(huge.status).toBe(413);
    const wrongAction = await call("POST", "/api/styles/personal/edit", { as: member, body: { ...form(base, 2), action: "create" } });
    expect(wrongAction.status).toBe(422);
  });
  it("another student gets 404; the Admin cannot read it; an Admin cannot use the edit route on it", async () => {
    const { edit, style, id, call, doc } = await published();
    const edited = withHit(await style());
    expect((await edit(edited, 1, {}, other)).status).toBe(404);
    expect((await call("GET", "/api/styles/" + id, { as: other })).status).toBe(404);
    expect((await call("GET", "/api/styles/" + id, { as: adminA })).status).toBe(404);
    expect((await edit(edited, 1, {}, adminA)).status).toBe(404);
    expect((await doc()).revision).toBe(1);
  });
  it("an edit after a submission creates a new revision and the ticket keeps pointing at the submitted one", async () => {
    const { edit, style, call, id, doc } = await published();
    const base = await style();
    expect((await call("POST", "/api/styles/personal", { as: member, body: { action: "submit", id, revision: 1, consent: "publish-v1" } })).status).toBe(200);
    const res = await edit(withHit(base), 1);
    expect(res.status, res.text).toBe(200);
    expect(res.data.revision).toBe(2);
    const queue = (await call("GET", "/api/styles/submissions")).data;
    expect(queue).toHaveLength(1);
    const submitted = (await call("GET", "/api/styles/submissions/" + queue[0].ticket)).data;
    expect(canonicalJson(submitted.style.sections)).toBe(canonicalJson(base.sections));
    expect(canonicalJson((await doc()).document.style.sections)).not.toBe(canonicalJson(base.sections));
  });
  it("50 revisions are kept, the 51st edit still works (oldest unprotected goes); 60 writes in 10 minutes then 429", async () => {
    const { edit, style, db, id } = await published();
    const base = await style();
    const key = firstSection(base);
    let current = clone(base) as any;
    const rows = () => (db.sqlite.prepare("SELECT count(*) n FROM style_versions WHERE id=?").get(id) as { n: number }).n;
    for (let i = 0; i < 51; i++) {
      current = clone(await style());
      current.sections[key].events[0].velocity = 1 + (i % 100);
      const res = await edit(current);
      expect(res.status, i + " " + res.text).toBe(200);
      expect(rows()).toBeLessThanOrEqual(50);
    }
    expect(rows()).toBe(50);
    // 1 create + 51 edits = 52 writes in the window; eight more are allowed, the 61st is refused.
    let refused = 0;
    for (let i = 0; i < 12; i++) { current = clone(await style()); current.sections[key].events[0].velocity = 5 + i; const res = await edit(current); if (res.status === 429) refused++; }
    expect(refused).toBeGreaterThan(0);
  });
  it("20 MiB: the edit that would pass the quota is refused with 413", async () => {
    const { edit, style, db, id, doc } = await published();
    const base = await style();
    const key = firstSection(base);
    const used = (db.sqlite.prepare("SELECT COALESCE(sum(length(payload)/4*3),0) n FROM style_versions JOIN style_personal USING(id) WHERE owner=?").get(member.id) as { n: number }).n;
    db.sqlite.prepare("INSERT INTO style_personal VALUES('my_pad',?,1,1)").run(member.id);
    const insert = db.sqlite.prepare("INSERT INTO style_versions SELECT 'my_pad',?,origin_id,origin_rev,category,summary,?,created FROM style_versions WHERE id=? AND rev=1");
    let remaining = 20 * 1024 * 1024 - used - 10;
    let rev = 0;
    while (remaining > 0) { const bytes = Math.min(900000, remaining); insert.run(++rev, Buffer.alloc(bytes).toString("base64"), id); remaining -= bytes; }
    const s = clone(base) as any;
    s.sections[key].events[0].velocity = 11;
    const res = await edit(s);
    expect(res.status, res.text).toBe(413);
    expect((await doc()).revision).toBe(1);
  });
});
