import { describe, expect, it, vi } from "vitest";
// @ts-expect-error The Worker is plain JavaScript outside the TypeScript project; its behaviour is what is under test.
import { handleStyles } from "../../../../../../worker/styles.js";
// @ts-expect-error same
import { handleAdmin } from "../../../../../../worker/admin.js";
import { canonicalJson, type StyleDocument } from "../model";
import { testDocument, unconfirmedRights } from "../test-support";
import { TestD1 } from "./test-d1";
import { migrationsFolder } from "./test-harness";

interface Person { id: string; email: string; name: string }
const adminA: Person = { id: "user-admin-a", email: "a@example.test", name: "Admin A" };
const adminB: Person = { id: "user-admin-b", email: "b@example.test", name: "Admin B" };
const member: Person = { id: "user-member", email: "m@example.test", name: "Học viên" };
const teacher: Person = { id: "user-teacher", email: "t@example.test", name: "Giáo viên" };
const stranger: Person = { id: "user-stranger", email: "s@example.test", name: "Chưa có hồ sơ" };

const origin = "https://studio.example";

function createApp() {
  const db = new TestD1();
  db.migrate(migrationsFolder);
  const seed = db.sqlite.prepare("INSERT INTO member_profiles (id, display_name, role, created_at, updated_at) VALUES (?, ?, ?, 1, 1)");
  for (const [person, role] of [[adminA, "admin"], [adminB, "admin"], [member, "student"], [teacher, "teacher"]] as const) seed.run(person.id, person.name, role);
  const env = { DB: db };
  interface Options { body?: unknown; rawBody?: string; ifMatch?: number | string; headers?: Record<string, string>; ifNoneMatch?: string; as?: Person | null }
  async function call(method: string, path: string, options: Options = {}) {
    const person = options.as === undefined ? adminA : options.as;
    const headers = new Headers(options.headers);
    if (person) {
      headers.set("oai-authenticated-user-id", person.id);
      headers.set("oai-authenticated-user-email", person.email);
      headers.set("oai-authenticated-user-full-name", encodeURIComponent(person.name));
      headers.set("oai-authenticated-user-full-name-encoding", "percent-encoded-utf-8");
      if (method !== "GET" && !headers.has("X-Member-Account")) headers.set("X-Member-Account", person.id);
    }
    if (method !== "GET") { if (!headers.has("content-type")) headers.set("content-type", "application/json"); if (!headers.has("origin")) headers.set("origin", origin); }
    if (options.ifMatch !== undefined) headers.set("If-Match", typeof options.ifMatch === "number" ? `"${options.ifMatch}"` : options.ifMatch);
    if (options.ifNoneMatch) headers.set("If-None-Match", options.ifNoneMatch);
    const body = options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
    const response = await handleStyles(new Request(origin + path, { method, headers, ...(body === undefined ? {} : { body }) }), env) as Response;
    const text = await response.text();
    let data: unknown = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: response.status, headers: response.headers, data: data as any, text };
  }
  const count = (table: string) => (db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  const createDraft = async (name = "API Style", categoryId = "cat_pop", extra: Partial<Parameters<typeof testDocument>[0]> = {}) => {
    const response = await call("POST", "/api/admin/styles", { body: { categoryId, document: testDocument({ name, ...extra }) } });
    expect(response.status).toBe(201);
    return response.data as { styleId: string; styleVersion: number; revision: number };
  };
  const publish = async (id: string, revision: number, version: number) => {
    const response = await call("POST", `/api/admin/styles/${id}/revisions/${revision}/publish`, { ifMatch: version, body: { acknowledgedWarnings: true } });
    expect(response.status).toBe(200);
    return response.data as { styleVersion: number; contentHash: string };
  };
  return { db, env, call, count, createDraft, publish };
}

describe("Who may call what (R04 §8)", () => {
  const adminRoutes: [string, string][] = [["GET", "/api/admin/styles"], ["GET", "/api/admin/styles/categories"], ["GET", "/api/admin/styles/audit"], ["GET", "/api/admin/styles/backup"],
    ["GET", "/api/admin/styles/sty_abc123"], ["GET", "/api/admin/styles/sty_abc123/revisions/1"]];
  const memberRoutes = ["/api/styles/session", "/api/styles/catalog", "/api/styles/sty_abc123", "/api/styles/sty_abc123/revisions/1"];

  it("answers 401 to everyone who is not signed in, on every route, and reveals nothing", async () => {
    const app = createApp();
    for (const [method, path] of adminRoutes) expect((await app.call(method, path, { as: null })).status, path).toBe(401);
    for (const path of memberRoutes) expect((await app.call("GET", path, { as: null })).status, path).toBe(401);
    for (const path of ["/api/admin/styles", "/api/admin/styles/sty_abc123/draft"]) {
      expect((await app.call(path.endsWith("draft") ? "PUT" : "POST", path, { as: null, body: {} })).status, path).toBe(401);
    }
    expect((await app.call("GET", "/api/styles/catalog", { as: null })).data).toMatchObject({ code: "unauthenticated" });
  });

  it("answers 403 to students, teachers and signed-in strangers on every admin route, and writes nothing", async () => {
    const app = createApp();
    const before = [app.count("styles"), app.count("style_revisions"), app.count("style_audit"), app.count("style_categories")];
    for (const who of [member, teacher, stranger]) {
      for (const [method, path] of adminRoutes) expect((await app.call(method, path, { as: who })).status, `${who.id} ${path}`).toBe(403);
      for (const [method, path, body] of [
        ["POST", "/api/admin/styles", { categoryId: "cat_pop", document: testDocument() }], ["PUT", "/api/admin/styles/sty_abc123/draft", { categoryId: "cat_pop", document: testDocument() }],
        ["POST", "/api/admin/styles/sty_abc123/revisions/1/publish", {}], ["POST", "/api/admin/styles/sty_abc123/unpublish", {}], ["POST", "/api/admin/styles/sty_abc123/revisions/1/revoke", { reason: "xxxxx" }],
        ["POST", "/api/admin/styles/categories", { name: "Hack" }], ["POST", "/api/admin/styles/categories/reorder", { ids: ["cat_pop"] }], ["POST", "/api/admin/styles/categories/cat_pop/archive", { archived: true }],
        ["POST", "/api/admin/styles/preflight", { categoryId: "cat_pop", document: testDocument() }], ["POST", "/api/admin/styles/save-as", { categoryId: "cat_pop", document: testDocument() }],
      ] as const) expect((await app.call(method, path, { as: who, body, ifMatch: 1 })).status, `${who.id} ${method} ${path}`).toBe(403);
    }
    expect([app.count("styles"), app.count("style_revisions"), app.count("style_audit"), app.count("style_categories")]).toEqual(before);
  });

  it("lets any signed-in account read the published library and tells the browser who it is", async () => {
    const app = createApp();
    expect((await app.call("GET", "/api/styles/session", { as: member })).data).toEqual({ account: member.id, name: member.name, role: "member" });
    expect((await app.call("GET", "/api/styles/session", { as: adminA })).data).toEqual({ account: adminA.id, name: adminA.name, role: "admin" });
    expect((await app.call("GET", "/api/styles/session", { as: stranger })).data).toMatchObject({ role: "member" });
    expect((await app.call("GET", "/api/styles/catalog", { as: stranger })).status).toBe(200);
  });

  it("applies the same admin test as the platform's own admin API for every kind of account", async () => {
    const app = createApp();
    for (const [who, expected] of [[null, 401], [member, 403], [teacher, 403], [stranger, 403], [adminA, 200]] as const) {
      const headers = new Headers();
      if (who) { headers.set("oai-authenticated-user-id", who.id); headers.set("oai-authenticated-user-email", who.email); }
      const platform = await handleAdmin(new Request(`${origin}/api/admin/overview`, { headers }), app.env) as Response;
      const styles = await app.call("GET", "/api/admin/styles", { as: who });
      expect(platform.status, `platform ${who?.id}`).toBe(expected);
      expect(styles.status, `styles ${who?.id}`).toBe(expected);
    }
  });

  it("checks the write context exactly as the platform does", async () => {
    const app = createApp();
    const body = { name: "Ngữ cảnh" };
    const status = async (options: Parameters<typeof app.call>[2]) => (await app.call("POST", "/api/admin/styles/categories", { body, ...options })).status;
    expect(await status({})).toBe(200);
    expect(await status({ headers: { "sec-fetch-site": "cross-site" } })).toBe(403);
    expect(await status({ headers: { origin: "https://evil.example" } })).toBe(403);
    expect(await status({ headers: { "X-Member-Account": "someone-else" } })).toBe(409);
    expect(await status({ headers: { "content-type": "text/plain" } })).toBe(415);
    expect(await status({ rawBody: "not json" })).toBe(400);
    expect(await status({ rawBody: "[1,2]" })).toBe(400);
    expect(await status({ rawBody: JSON.stringify({ name: "x".repeat(20_000) }) })).toBe(413);
    expect(app.count("style_categories")).toBe(10);
  });

  it("never reads the actor, role or timestamps from the request", async () => {
    const app = createApp();
    const response = await app.call("POST", "/api/admin/styles?role=admin&actor=evil", {
      headers: { "x-role": "admin", "x-actor": "evil" },
      body: { categoryId: "cat_pop", document: testDocument(), actor: { id: "evil", name: "Evil" }, role: "admin", createdBy: "evil", updatedBy: "evil", createdAt: "2000-01-01T00:00:00.000Z" },
    });
    expect(response.status).toBe(201);
    expect(response.data).toMatchObject({ createdBy: adminA.id, updatedBy: adminA.id });
    expect(response.data.createdAt).not.toBe("2000-01-01T00:00:00.000Z");
    expect(app.db.sqlite.prepare("SELECT actor FROM style_audit").all()).toEqual([{ actor: adminA.id }]);
    // A member cannot promote themselves by sending the same fields to the admin or the member API.
    expect((await app.call("POST", "/api/admin/styles?role=admin", { as: member, headers: { "x-role": "admin" }, body: { role: "admin", categoryId: "cat_pop", document: testDocument() } })).status).toBe(403);
    expect((await app.call("GET", "/api/styles/session?role=admin", { as: member })).data.role).toBe("member");
  });

  it("answers 405 with an Allow header to methods a route does not offer", async () => {
    const app = createApp();
    for (const [method, path] of [["DELETE", "/api/admin/styles/sty_abc123"], ["PATCH", "/api/admin/styles"], ["POST", "/api/styles/catalog"], ["PUT", "/api/styles/sty_abc123"], ["DELETE", "/api/styles/catalog"]] as const) {
      const response = await app.call(method, path, { as: path.startsWith("/api/admin") ? adminA : member, body: {} });
      expect(response.status, `${method} ${path}`).toBe(405);
      expect(response.headers.get("Allow")).toBeTruthy();
    }
  });
});

describe("Drafts stay admin-only; users receive the playback document only (R04 §8)", () => {
  it("never exposes a Draft, a withdrawn or a revoked Style through the user API, and answers 404 the same for 'unknown' and 'draft'", async () => {
    const app = createApp();
    const draft = await app.createDraft("Draft only");
    const asMember = (path: string) => app.call("GET", path, { as: member });
    const unknown = await asMember("/api/styles/sty_000000000000");
    const hidden = await asMember(`/api/styles/${draft.styleId}`);
    expect(hidden.status).toBe(404);
    expect(hidden.data).toEqual(unknown.data);
    expect((await asMember(`/api/styles/${draft.styleId}/revisions/1`)).status).toBe(404);
    expect((await asMember("/api/styles/catalog")).data.styles).toEqual([]);
    expect((await asMember("/api/styles/not-an-id")).status).toBe(404);
    expect((await asMember("/api/styles/sty_abc'%20OR%201=1;--")).status).toBe(404);
    expect((await asMember(`/api/styles/${draft.styleId}/revisions/0`)).status).toBe(404);
  });

  it("returns only the allow-listed fields: no rights, source, warnings, authoring, creator, audit or e-mail", async () => {
    const app = createApp();
    const draft = await app.createDraft("Public Style", "cat_rock", { warnings: ["Track 4 bị bỏ qua"] });
    const published = await app.publish(draft.styleId, 1, draft.styleVersion);
    const catalog = (await app.call("GET", "/api/styles/catalog", { as: member })).data;
    expect(Object.keys(catalog).sort()).toEqual(["categories", "styles", "version"]);
    expect(Object.keys(catalog.categories[0]).sort()).toEqual(["id", "name", "order", "styles"]);
    expect(Object.keys(catalog.styles[0]).sort()).toEqual(["categoryId", "categoryName", "contentHash", "defaultTempoBpm", "description", "meter", "name", "revision", "styleId", "tags"]);
    const current = (await app.call("GET", `/api/styles/${draft.styleId}`, { as: member })).data;
    const pinned = (await app.call("GET", `/api/styles/${draft.styleId}/revisions/1`, { as: member })).data;
    for (const served of [current, pinned]) {
      expect(Object.keys(served).sort()).toEqual(["availability", "categoryId", "categoryName", "contentHash", "document", "revision", "styleId"]);
      expect(Object.keys(served.document).sort()).toEqual(["defaultChords", "meta", "mixer", "outOfRangeTracks", "schemaVersion", "soundRefs", "style"]);
      expect(served.contentHash).toBe(published.contentHash);
    }
    const everything = JSON.stringify([catalog, current, pinned]);
    for (const secret of ["rights", "statement", "confirmedBy", "confirmedAt", "warnings", "Track 4 bị bỏ qua", "authoring", "sourceSha", "sha256", "test.sty", "createdBy", "updatedBy",
      adminA.id, adminA.email, adminA.name, "revokeReason", "detail_json"]) expect(everything, secret).not.toContain(secret);
  });

  it("serves a withdrawn revision only by its pinned address and a revoked one never", async () => {
    const app = createApp();
    const draft = await app.createDraft("Lifecycle");
    const rev1 = await app.publish(draft.styleId, 1, draft.styleVersion);
    const unpublished = await app.call("POST", `/api/admin/styles/${draft.styleId}/unpublish`, { ifMatch: rev1.styleVersion, body: {} });
    expect(unpublished.status).toBe(200);
    expect((await app.call("GET", `/api/styles/${draft.styleId}`, { as: member })).status).toBe(404);
    expect((await app.call("GET", "/api/styles/catalog", { as: member })).data.styles).toEqual([]);
    const pinned = await app.call("GET", `/api/styles/${draft.styleId}/revisions/1`, { as: member });
    expect(pinned.status).toBe(200);
    expect(pinned.data.availability).toBe("withdrawn");
    const revoked = await app.call("POST", `/api/admin/styles/${draft.styleId}/revisions/1/revoke`, { ifMatch: unpublished.data.version, body: { reason: "Có khiếu nại quyền tác giả" } });
    expect(revoked.status).toBe(200);
    const gone = await app.call("GET", `/api/styles/${draft.styleId}/revisions/1`, { as: member, ifNoneMatch: pinned.headers.get("ETag")! });
    expect(gone.status).toBe(410);
    expect(gone.data).toMatchObject({ code: "revoked" });
    expect(gone.text).not.toContain("Có khiếu nại");
    expect((await app.call("GET", `/api/styles/${draft.styleId}`, { as: member })).status).toBe(404);
  });
});

describe("Version tokens and conflicts over HTTP (R04 §7)", () => {
  it("requires If-Match for every change to an existing record and refuses a stale one with 409", async () => {
    const app = createApp();
    const draft = await app.createDraft("Tokens");
    const put = (options: Parameters<typeof app.call>[2]) => app.call("PUT", `/api/admin/styles/${draft.styleId}/draft`, { body: { categoryId: "cat_pop", document: testDocument({ name: "Edited" }) }, ...options });
    expect((await put({})).status).toBe(428);
    expect((await put({})).data.code).toBe("precondition");
    expect((await put({ ifMatch: "garbage" })).status).toBe(422);
    expect((await put({ ifMatch: 99 })).status).toBe(409);
    const ok = await put({ ifMatch: draft.styleVersion });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("ETag")).toBe(`"${draft.styleVersion + 1}"`);
    expect((await app.call("POST", `/api/admin/styles/${draft.styleId}/revisions/1/publish`, { body: {} })).status).toBe(428);
    expect((await app.call("POST", `/api/admin/styles/${draft.styleId}/unpublish`, { body: {} })).status).toBe(428);
    expect((await app.call("POST", "/api/admin/styles/categories", { body: { id: "cat_pop", name: "Pop 2" } })).status).toBe(428);
    expect((await app.call("POST", "/api/admin/styles/categories", { ifMatch: 1, body: { id: "cat_pop", name: "Pop 2" } })).status).toBe(200);
  });

  it("lets only one of two administrators win from the same version and tells the other to reopen the data", async () => {
    const app = createApp();
    const draft = await app.createDraft("Two admins");
    const save = (as: Person, name: string) => app.call("PUT", `/api/admin/styles/${draft.styleId}/draft`, { as, ifMatch: draft.styleVersion, body: { categoryId: "cat_pop", document: testDocument({ name }) } });
    const [first, second] = [await save(adminA, "A wins"), await save(adminB, "B loses")];
    expect([first.status, second.status]).toEqual([200, 409]);
    expect(second.data).toMatchObject({ code: "conflict" });
    expect(second.data.error).toMatch(/Mở lại dữ liệu mới/);
    const reread = await app.call("GET", `/api/admin/styles/${draft.styleId}/revisions/1`);
    expect(reread.data.document.meta.name).toBe("A wins");
    expect(app.db.sqlite.prepare("SELECT outcome, actor FROM style_audit WHERE outcome <> 'success'").all()).toEqual([{ outcome: "conflict", actor: adminB.id }]);
  });

  it("refuses to publish a Draft that changed after the administrator reviewed it", async () => {
    const app = createApp();
    const draft = await app.createDraft("Reviewed");
    await app.call("PUT", `/api/admin/styles/${draft.styleId}/draft`, { as: adminB, ifMatch: draft.styleVersion, body: { categoryId: "cat_pop", document: testDocument({ name: "Changed after review" }) } });
    const stale = await app.call("POST", `/api/admin/styles/${draft.styleId}/revisions/1/publish`, { ifMatch: draft.styleVersion, body: { acknowledgedWarnings: true } });
    expect(stale.status).toBe(409);
    expect((await app.call("GET", "/api/styles/catalog", { as: member })).data.styles).toEqual([]);
  });
});

describe("Publication over HTTP", () => {
  it("rejects what the server validates itself: rights, malformed documents, unknown categories, unknown instruments", async () => {
    const app = createApp();
    const noRights = await app.createDraft("No rights", "cat_pop", { rights: unconfirmedRights });
    const blocked = await app.call("POST", `/api/admin/styles/${noRights.styleId}/revisions/1/publish`, { ifMatch: noRights.styleVersion, body: { acknowledgedWarnings: true } });
    expect(blocked.status).toBe(422);
    expect(blocked.data).toMatchObject({ code: "blocked" });
    expect(blocked.data.issues.join(" ")).toMatch(/quyền/);
    const document = testDocument() as unknown as Record<string, unknown>;
    for (const broken of [undefined, "text", { ...document, meta: null }, { ...document, soundRefs: "none" }, { ...document, rights: { basis: "stolen", statement: "", confirmed: true } }, { ...document, mixer: {} }]) {
      const response = await app.call("POST", "/api/admin/styles", { body: { categoryId: "cat_pop", document: broken } });
      expect(response.status, JSON.stringify(broken)?.slice(0, 40)).toBe(422);
      expect(response.data.code).toBe("invalid");
    }
    expect((await app.call("POST", "/api/admin/styles", { body: { categoryId: "cat_missing", document: testDocument() } })).status).toBe(422);
    expect((await app.call("POST", "/api/admin/styles", { body: { categoryId: 5, document: testDocument() } })).status).toBe(422);
    expect(app.count("styles")).toBe(1);
  });

  it("stamps the rights confirmation with the signed-in administrator and the server clock, whatever the browser sent", async () => {
    const app = createApp();
    const document = testDocument() as StyleDocument;
    const forged = { ...document, rights: { ...document.rights, confirmed: true, confirmedBy: "someone else", confirmedAt: "1999-01-01T00:00:00.000Z" }, extra: "dropped" };
    const draft = await app.call("POST", "/api/admin/styles", { as: adminB, body: { categoryId: "cat_pop", document: forged } });
    const stored = (await app.call("GET", `/api/admin/styles/${draft.data.styleId}/revisions/1`)).data;
    expect(stored.document.rights).toMatchObject({ confirmed: true, confirmedBy: adminB.id });
    expect(stored.document.rights.confirmedAt).not.toBe("1999-01-01T00:00:00.000Z");
    expect(stored.document).not.toHaveProperty("extra");
  });

  it("answers the Save-As, preflight, publish-check and export routes and records the Save-As", async () => {
    const app = createApp();
    const draft = await app.createDraft("Source");
    const published = await app.publish(draft.styleId, 1, draft.styleVersion);
    const preflight = await app.call("POST", "/api/admin/styles/preflight", { body: { categoryId: "cat_pop", document: testDocument({ name: "Pre" }) } });
    expect(preflight.data.publish).toBeInstanceOf(Array);
    const check = await app.call("GET", `/api/admin/styles/${draft.styleId}/revisions/1/publish-check`);
    expect(check.data.filter((issue: { severity: string }) => issue.severity === "error")).toEqual([]);
    const copy = await app.call("POST", "/api/admin/styles/save-as", { body: { categoryId: "cat_rock", document: testDocument({ name: "Copy" }), derivedFrom: { styleId: draft.styleId, revision: 1 } } });
    expect(copy.status).toBe(201);
    expect(copy.data.styleId).not.toBe(draft.styleId);
    expect(copy.data.document.rights.confirmed).toBe(false);
    const exported = await app.call("GET", `/api/admin/styles/${draft.styleId}/revisions/1/export`);
    expect(exported.data).toMatchObject({ format: "thaikeyboard-style-export", styleId: draft.styleId, revision: 1 });
    expect(canonicalJson(exported.data.document)).toBe(canonicalJson((await app.call("GET", `/api/admin/styles/${draft.styleId}/revisions/1`)).data.document));
    const trail = (await app.call("GET", "/api/admin/styles/audit")).data;
    expect(trail.map((item: { action: string }) => item.action)).toEqual(["style.save-as", "style.publish", "style.draft"]);
    expect(published.contentHash).toMatch(/^[0-9a-f]{64}$/);
    expect((await app.call("GET", `/api/admin/styles/audit?styleId=${draft.styleId}`)).data).toHaveLength(2);
  });

  it("manages categories with tokens and refuses to archive one that users still see", async () => {
    const app = createApp();
    const created = (await app.call("POST", "/api/admin/styles/categories", { body: { name: "Bossa", description: "Brazil" } })).data;
    expect(created).toMatchObject({ name: "Bossa", version: 1 });
    expect((await app.call("POST", "/api/admin/styles/categories", { ifMatch: 7, body: { id: created.id, name: "Bossa 2" } })).status).toBe(409);
    expect((await app.call("POST", "/api/admin/styles/categories/reorder", { body: { ids: [created.id, "cat_jazz"] } })).data.slice(0, 2).map((item: { id: string }) => item.id)).toEqual([created.id, "cat_jazz"]);
    expect((await app.call("POST", "/api/admin/styles/categories/reorder", { body: { ids: ["cat_pop", "cat_pop"] } })).status).toBe(422);
    const draft = await app.createDraft("In Pop");
    await app.publish(draft.styleId, 1, draft.styleVersion);
    const blocked = await app.call("POST", "/api/admin/styles/categories/cat_pop/archive", { body: { archived: true } });
    expect(blocked.status).toBe(422);
    expect(blocked.data.code).toBe("blocked");
    expect((await app.call("POST", "/api/admin/styles/categories/cat_country/archive", { body: { archived: true } })).data.archived).toBe(true);
    expect((await app.call("GET", "/api/admin/styles/categories")).data.some((item: { id: string }) => item.id === "cat_country")).toBe(false);
    expect((await app.call("GET", "/api/admin/styles/categories?includeArchived=1")).data.some((item: { id: string }) => item.id === "cat_country")).toBe(true);
    expect((await app.call("POST", "/api/admin/styles/categories/cat_pop/archive", { body: { archived: "yes" } })).status).toBe(422);
    expect((await app.call("POST", "/api/admin/styles/categories/..%2Fx/archive", { body: { archived: true } })).status).toBe(404);
  });

  it("lists and filters Styles for administrators", async () => {
    const app = createApp();
    const one = await app.createDraft("Alpha Pop", "cat_pop");
    await app.createDraft("Beta Rock", "cat_rock");
    await app.publish(one.styleId, 1, one.styleVersion);
    const names = async (query: string) => (await app.call("GET", `/api/admin/styles${query}`)).data.map((item: { name: string }) => item.name);
    expect(await names("")).toEqual(["Alpha Pop", "Beta Rock"]);
    expect(await names("?status=published")).toEqual(["Alpha Pop"]);
    expect(await names("?status=draft")).toEqual(["Beta Rock"]);
    expect(await names("?categoryId=cat_rock")).toEqual(["Beta Rock"]);
    expect(await names("?query=alpha")).toEqual(["Alpha Pop"]);
    expect((await app.call("GET", "/api/admin/styles?status=weird")).status).toBe(422);
  });
});

describe("Cache and revalidation (R04 §11)", () => {
  it("never caches administrator responses and makes users revalidate every time", async () => {
    const app = createApp();
    const draft = await app.createDraft("Cache");
    await app.publish(draft.styleId, 1, draft.styleVersion);
    for (const [path, as] of [["/api/admin/styles", adminA], ["/api/admin/styles/categories", adminA], [`/api/admin/styles/${draft.styleId}`, adminA], [`/api/admin/styles/${draft.styleId}/revisions/1`, adminA],
      ["/api/admin/styles/audit", adminA], ["/api/admin/styles/backup", adminA], ["/api/styles/session", member]] as const) {
      const response = await app.call("GET", path, { as });
      expect(response.headers.get("Cache-Control"), path).toBe("private, no-store");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    }
    for (const path of ["/api/styles/catalog", `/api/styles/${draft.styleId}`, `/api/styles/${draft.styleId}/revisions/1`]) {
      const response = await app.call("GET", path, { as: member });
      expect(response.headers.get("Cache-Control"), path).toBe("private, no-cache");
      expect(response.headers.get("ETag"), path).toBeTruthy();
      expect(response.headers.get("Cache-Control")).not.toMatch(/public|max-age|immutable|s-maxage/);
    }
    for (const response of [await app.call("POST", "/api/admin/styles/categories", { body: { name: "Mới" } }), await app.call("GET", "/api/admin/styles", { as: member }), await app.call("GET", "/api/styles/catalog", { as: null })]) {
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    }
  });

  it("answers 304 while the catalog is unchanged, and a new ETag with the new content after publish, unpublish and revoke", async () => {
    const app = createApp();
    const first = await app.call("GET", "/api/styles/catalog", { as: member });
    const tag0 = first.headers.get("ETag")!;
    const again = await app.call("GET", "/api/styles/catalog", { as: member, ifNoneMatch: tag0 });
    expect(again.status).toBe(304);
    expect(again.text).toBe("");
    expect(again.headers.get("ETag")).toBe(tag0);
    expect(again.headers.get("Cache-Control")).toBe("private, no-cache");

    const draft = await app.createDraft("Fresh");
    expect((await app.call("GET", "/api/styles/catalog", { as: member, ifNoneMatch: tag0 })).status).toBe(304); // a Draft is invisible, so nothing changed for users
    const published = await app.publish(draft.styleId, 1, draft.styleVersion);
    const afterPublish = await app.call("GET", "/api/styles/catalog", { as: member, ifNoneMatch: tag0 });
    expect(afterPublish.status).toBe(200);
    expect(afterPublish.data.styles.map((item: { name: string }) => item.name)).toEqual(["Fresh"]);
    const tag1 = afterPublish.headers.get("ETag")!;
    expect(tag1).not.toBe(tag0);
    const style = await app.call("GET", `/api/styles/${draft.styleId}`, { as: member });
    expect((await app.call("GET", `/api/styles/${draft.styleId}`, { as: member, ifNoneMatch: style.headers.get("ETag")! })).status).toBe(304);
    const unpublished = (await app.call("POST", `/api/admin/styles/${draft.styleId}/unpublish`, { ifMatch: published.styleVersion, body: {} })).data;
    const afterUnpublish = await app.call("GET", "/api/styles/catalog", { as: member, ifNoneMatch: tag1 });
    expect(afterUnpublish.status).toBe(200);
    expect(afterUnpublish.data.styles).toEqual([]);
    expect((await app.call("GET", `/api/styles/${draft.styleId}`, { as: member, ifNoneMatch: style.headers.get("ETag")! })).status).toBe(404);
    expect(unpublished.version).toBeGreaterThan(published.styleVersion);
  });
});

describe("Failures are reported, never hidden (R04 §3, §13)", () => {
  it("answers 503 and writes nothing when the database fails, so the browser never shows 'saved'", async () => {
    const app = createApp();
    const real = app.db.batch.bind(app.db);
    app.db.batch = async () => { throw new Error("D1_ERROR: network connection lost"); };
    const failed = await app.call("POST", "/api/admin/styles", { body: { categoryId: "cat_pop", document: testDocument() } });
    expect(failed.status).toBe(503);
    expect(failed.data).toMatchObject({ code: "unavailable" });
    expect(failed.data.error).toMatch(/CHƯA được lưu/);
    expect(failed.text).not.toContain("network connection lost");
    app.db.batch = real;
    expect(app.count("styles")).toBe(0);
    app.db.prepare = () => { throw new Error("D1 binding gone"); };
    const read = await app.call("GET", "/api/admin/styles");
    expect(read.status).toBe(503);
    expect(read.data.code).toBe("unavailable");
  });

  it("reports 503 when the Worker has no database binding", async () => {
    const response = await handleStyles(new Request(`${origin}/api/styles/catalog`, { headers: { "oai-authenticated-user-id": "u", "oai-authenticated-user-email": "u@example.test" } }), {}) as Response;
    expect(response.status).toBe(503);
    expect((await response.json() as { code: string }).code).toBe("unavailable");
  });

  it("serves the backup of the whole library to administrators only and records the export", async () => {
    const app = createApp();
    const draft = await app.createDraft("Backed up");
    await app.publish(draft.styleId, 1, draft.styleVersion);
    const backup = await app.call("GET", "/api/admin/styles/backup");
    expect(backup.status).toBe(200);
    expect(backup.headers.get("Content-Disposition")).toMatch(/attachment; filename="style-library-backup-\d{4}-\d{2}-\d{2}\.json"/);
    expect(backup.data).toMatchObject({ format: "thaikeyboard-style-library-backup", counts: { styles: 1, revisions: 1 } });
    expect((await app.call("GET", "/api/admin/styles/audit")).data[0]).toMatchObject({ action: "backup.export", actor: adminA.id, outcome: "success" });
    expect((await app.call("GET", "/api/admin/styles/backup", { as: member })).status).toBe(403);
  });
});

vi.setConfig({ testTimeout: 20_000 });

it("R20 protects account revisions, slots, consent and the original revocation boundary",async()=>{
 const {call,createDraft,publish}=createApp();
 const d=await createDraft(),pub=await publish(d.styleId,1,d.styleVersion);
 const api="/api/styles/",mine=api+"personal",queue=api+"submissions";
 const save=(body:unknown,as=member)=>call("POST",mine,{body,as});
 const create={action:"create",id:d.styleId,revision:1,name:"My Style",categoryId:"cat_pop",tempo:101,description:"",owner:teacher.id};
 const list=async(as=member)=>(await call("GET",mine,{as})).data;
 const result=await save(create);expect(result.status,result.text).toBe(200);
 const id=result.data.styleId,pin=api+id+"/revisions/1";
 expect((await list(teacher)).styles).toHaveLength(0);
 for(const url of [pin,api+id])expect((await call("GET",url,{as:teacher})).status).toBe(404);
 for(const action of ["delete","rename","update","submit","duplicate"])expect((await save({...create,id,action},teacher)).status).toBe(404);
 await save({action:"favorite",id:d.styleId,value:true});
 expect(await list()).toMatchObject({favorites:[d.styleId],limit:5});
 for(let i=0;i<3;i++)expect((await save({...create,id,action:"duplicate"})).status).toBe(200);
 const race=await Promise.all([save(create),save(create)]);
 expect(race.map(x=>x.status).sort()).toEqual([200,409]);
 expect((await list()).styles).toHaveLength(5);
 expect((await save({action:"submit",id,revision:1})).status).toBe(422);
 expect((await save({action:"submit",id,revision:1,consent:"publish-v1"})).status).toBe(200);
 const update={...create,id,action:"update",tempo:119};
 expect((await Promise.all([save(update),save(update)])).map(r=>r.status).sort()).toEqual([200,409]);
 expect((await call("GET",pin,{as:member})).data.document.meta.defaultTempoBpm).toBe(101);
 expect((await call("GET",api+id,{as:member})).data.document.meta.defaultTempoBpm).toBe(119);
 expect((await list()).styles).toHaveLength(5);
 expect((await call("GET",queue,{as:teacher})).status).toBe(403);
 const ticket=(await call("GET",queue)).data[0].ticket;
 expect((await call("GET",queue+"/"+ticket)).data.meta.defaultTempoBpm).toBe(101);
 const accept=()=>call("POST",queue,{body:{action:"accept",id:ticket}});
 const draft=await accept();expect(draft.status,draft.text).toBe(200);
 expect(draft.data.styleId).not.toBe(id);
 expect((await accept()).status).toBe(404);
 expect((await call("GET",api+draft.data.styleId,{as:teacher})).status).toBe(404);
 expect((await call("GET","/api/admin/styles/"+draft.data.styleId+"/revisions/1")).data.document.rights.confirmed).toBe(false);
 const route="/api/admin/styles/"+draft.data.styleId;
 const revision=(await call("GET",route+"/revisions/1")).data;
 const approved=await call("PUT",route+"/draft",{ifMatch:revision.styleVersion,body:{categoryId:"cat_pop",document:{...revision.document,rights:{basis:"permission",statement:"Test fixture license confirmed",confirmed:true}}}});
 expect(approved.status,approved.text).toBe(200);
 await publish(draft.data.styleId,1,approved.data.styleVersion);
 expect((await call("GET",api+draft.data.styleId,{as:teacher})).data.document.meta.defaultTempoBpm).toBe(101);
 expect((await call("GET",api+id,{as:member})).data.document.meta.defaultTempoBpm).toBe(119);
 expect((await save({action:"delete",id,revision:2})).status).toBe(200);
 expect((await save(create)).status).toBe(200);
 expect((await call("GET",api+id,{as:member})).status).toBe(404);
 const off=await call("POST","/api/admin/styles/"+d.styleId+"/unpublish",{ifMatch:pub.styleVersion,body:{}});
 expect((await call("GET",pin,{as:member})).status).toBe(200);
 await call("POST","/api/admin/styles/"+d.styleId+"/revisions/1/revoke",{ifMatch:off.data.version,body:{reason:"Rights withdrawn"}});
 expect((await call("GET",pin,{as:member})).status).toBe(410);
});

it("R20 materializes an accepted rule proposal and only the allowed Style mix and sound fields", async () => {
  const {generateVariantSync} = await import("../../ai-style/variant");
  const {coreInstrumentCatalog} = await import("../../core-sound-library");
  const app = createApp();
  const draft = await app.createDraft();
  await app.publish(draft.styleId, 1, draft.styleVersion);
  const {style, mixer, defaultChords} = (await app.call("GET","/api/styles/"+draft.styleId,{as:member})).data.document as StyleDocument;
  const {proposal,style:expected} = generateVariantSync(style,{seed:52});
  const track=style.tracks[0];
  const kind=coreInstrumentCatalog.find(s=>s.id===track.instrumentId)!.kind;
  const other=coreInstrumentCatalog.find(s=>s.kind===kind&&s.id!==track.instrumentId)!;
  const mix={gainDb:-9,pan:0.2,mute:true};
  const body={action:"create",id:draft.styleId,revision:1,name:"Rule test",categoryId:"cat_pop",tempo:90,description:"",variant:proposal,
    tracks:{[track.id]:{instrumentId:other.id,...mix,solo:true}},defaultChords:"UNTRUSTED",masterGainDb:11,recTracks:[{}]};
  const result=await app.call("POST","/api/styles/personal",{as:member,body});
  expect(result.status,result.text).toBe(200);
  expect(result.data.source).toBe("rule-based");
  const doc=(await app.call("GET","/api/styles/"+result.data.styleId,{as:member})).data.document;
  expect(doc.style.sections).toEqual(expected.sections);
  expect(doc.style.tracks[0].instrumentId).toBe(other.id);
  expect(doc.mixer.tracks[track.id]).toEqual({...mix,solo:false});
  expect(doc.mixer.masterGainDb).toBe(mixer.masterGainDb);
  expect(doc.defaultChords).toBe(defaultChords);
  expect(doc.recTracks).toBeUndefined();
});

describe("R22B Personal retention, review and storage",()=>{
 async function fixture(){
   const {db,call,createDraft,publish}=createApp();
   const d=await createDraft(); await publish(d.styleId,1,d.styleVersion);
   const path="/api/styles/personal",queue="/api/styles/submissions";
   const write=(body:unknown)=>call("POST",path,{as:member,body});
   const created=await write({action:"create",id:d.styleId,revision:1,name:"Private A",categoryId:"cat_pop",tempo:101,description:""});
   expect(created.status).toBe(200);
   return {db:db.sqlite,call,write,path,queue,id:created.data.styleId as string};
 }
 it("review grants only the submitted revision and expires on withdrawal or rejection",async()=>{
   const {id,call,queue,write}=await fixture();
   expect((await call("GET","/api/styles/"+id)).status).toBe(404);
   for(const rev of [1,2]){
     expect((await write({id,action:"submit",consent:"publish-v1",revision:rev})).status).toBe(200);
     const ticket=(await call("GET",queue)).data[0].ticket;
     const url=queue+"/"+ticket;
     expect((await call("GET",url,{as:teacher})).status).toBe(403);
     expect((await write({action:"rename",name:"Private "+rev,id,revision:rev})).status).toBe(200);
     const res=await call("GET",url);expect(res.status).toBe(200);
     expect(res.data.meta.name).toBe(rev===1?"Private A":"Private 1");
     expect((rev===1?await write({action:"withdraw",id,revision:rev}):await call("POST",queue,{body:{action:"reject",id:ticket}})).status).toBe(200);
     expect((await call("GET",url)).status).toBe(404);
   }
   expect((await call("GET","/api/admin/styles/backup")).text).not.toContain(id);
 });
 it("50 then 51: retains tickets, local references and previous head",async()=>{
   const {id,write,db}=await fixture();
   await write({id,action:"submit",consent:"publish-v1",revision:1});
   const rows=()=>db.prepare("SELECT rev FROM style_versions WHERE id=? ORDER BY rev").all(id).map(r=>r.rev);
   for(let revision=1;revision<=50;revision++){
     if(revision===50)expect(rows()).toHaveLength(50);
     expect((await write({id,action:"rename",name:"Revision "+revision,revision,protectedRevisions:[2]})).status).toBe(200);
   }
   expect(rows()).toEqual([1,2,...Array.from({length:48},(_,i)=>i+4)]);
 });
 it("60 writes, then 429, independent of another account",async()=>{
   const {id,write,path,call}=await fixture();
   const b={id,action:"favorite",value:false};
   for(let i=1;i<60;i++) expect((await write(b)).status).toBe(200);
   expect((await write(b)).status).toBe(429);
   expect((await call("POST",path,{as:teacher,body:b})).status).toBe(200);
 });
 it("20 MiB exactly then one byte over, soft deleted counts",async()=>{
   const {id,call,path,db,write}=await fixture();
   const usage=async()=>Number((await call("GET",path,{as:member})).data.usedBytes);
   // Measure a deterministic gzip result for this exact id and revision.
   const b={id,action:"rename",name:"Boundary",revision:1};
   expect((await write(b)).status).toBe(200);
   const extra=20*1024*1024-await usage();
   db.exec("DELETE FROM style_versions WHERE rev=2; UPDATE style_personal SET head=1");
   db.prepare("INSERT INTO style_personal VALUES('my_old',?,1,1)").run(member.id);
   const pad=db.prepare("INSERT INTO style_versions SELECT 'my_old',?,origin_id,origin_rev,category,summary,?,created FROM style_versions WHERE id=? AND rev=1");
   let remaining=extra+1,rev=0;
   while(remaining>0){const bytes=Math.min(900000,remaining);pad.run(++rev,Buffer.alloc(bytes).toString("base64"),id);remaining-=bytes;}
   expect((await write(b)).status).toBe(413);
   db.prepare("UPDATE style_versions SET payload=? WHERE id='my_old' AND rev=1").run(Buffer.alloc(899999).toString("base64"));
   expect((await write(b)).status).toBe(200);
   expect(await usage()).toBe(20*1024*1024);
 });
});
