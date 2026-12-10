import { describe, expect, it } from "vitest";
// @ts-expect-error The Worker is plain JavaScript outside the TypeScript project.
import { handleStyles } from "../../../../../../worker/styles.js";
import { describeStoreContract } from "../conformance";
import { HttpCatalogStore } from "../http-store";
import { CatalogError } from "../model";
import type { StyleCatalogStore } from "../store";
import { admin, testDocument } from "../test-support";
import { TestD1 } from "./test-d1";
import { migrationsFolder } from "./test-harness";

const origin = "https://studio.example";
const people = {
  admin: { id: "user-admin", email: "admin@example.test", name: "Quản trị" },
  member: { id: "user-member", email: "member@example.test", name: "Học viên" },
};

function createServer() {
  const db = new TestD1();
  db.migrate(migrationsFolder);
  const seed = db.sqlite.prepare("INSERT INTO member_profiles (id, display_name, role, created_at, updated_at) VALUES (?, ?, ?, 1, 1)");
  seed.run(people.admin.id, people.admin.name, "admin");
  seed.run(people.member.id, people.member.name, "student");
  const env = { DB: db };
  const log: { method: string; path: string; headers: Headers; status: number }[] = [];
  /** A browser tab: its own fetch carrying the platform's identity headers, routed to the real Worker handler. */
  const browser = (person: typeof people.admin | null) => (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (person) {
      headers.set("oai-authenticated-user-id", person.id);
      headers.set("oai-authenticated-user-email", person.email);
      headers.set("oai-authenticated-user-full-name", encodeURIComponent(person.name));
      headers.set("oai-authenticated-user-full-name-encoding", "percent-encoded-utf-8");
    }
    if (init?.method && init.method !== "GET") headers.set("origin", origin);
    const url = origin + String(input);
    const response = await handleStyles(new Request(url, { ...init, headers }), env) as Response;
    log.push({ method: init?.method ?? "GET", path: String(input), headers, status: response.status });
    return response;
  }) as typeof fetch;
  return { db, env, log, browser };
}

/**
 * A real editor always holds the version it opened. The contract suite sometimes omits the token (the local store tolerates that),
 * so for it the adapter reads the current version first, as a reopened editor would. Missing tokens over HTTP are tested explicitly below.
 */
function withFreshTokens(store: HttpCatalogStore): StyleCatalogStore {
  const version = async (styleId: string) => (await store.getStyle(styleId)).record.version;
  return new Proxy(store, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver) as unknown;
      if (typeof value !== "function") return value;
      const method = (value as (...args: unknown[]) => unknown).bind(target);
      switch (property) {
        case "saveDraft": return async (input: Parameters<HttpCatalogStore["saveDraft"]>[0], actor: typeof admin) =>
          method(input.styleId && input.expectedVersion === undefined ? { ...input, expectedVersion: await version(input.styleId) } : input, actor);
        case "publish": return async (id: string, revision: number, actor: typeof admin, options: { expectedVersion?: number } = {}) =>
          method(id, revision, actor, options.expectedVersion === undefined ? { ...options, expectedVersion: await version(id) } : options);
        case "unpublish": return async (id: string, actor: typeof admin, options: { expectedVersion?: number } = {}) =>
          method(id, actor, options.expectedVersion === undefined ? { ...options, expectedVersion: await version(id) } : options);
        case "revoke": return async (id: string, revision: number, actor: typeof admin, input: { reason: string; expectedVersion?: number }) =>
          method(id, revision, actor, input.expectedVersion === undefined ? { ...input, expectedVersion: await version(id) } : input);
        case "saveCategory": return async (input: { id?: string; name: string; expectedVersion?: number }, actor: typeof admin) => {
          if (!input.id || input.expectedVersion !== undefined) return method(input, actor);
          const found = (await store.listCategories({ includeArchived: true })).find(category => category.id === input.id);
          if (!found) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
          return method({ ...input, expectedVersion: found.version }, actor);
        };
        default: return method;
      }
    },
  }) as StyleCatalogStore;
}

describeStoreContract("HttpCatalogStore → Worker handler → D1 (SQLite test double)", () => {
  const server = createServer();
  return { store: withFreshTokens(new HttpCatalogStore({ fetch: server.browser(people.admin) })), actorId: people.admin.id };
});

const rejects = async (work: Promise<unknown>, code: string) => {
  try { await work; } catch (error) {
    expect(error).toBeInstanceOf(CatalogError);
    expect((error as CatalogError).code).toBe(code);
    return error as CatalogError;
  }
  throw new Error("Expected the call to be rejected.");
};

describe("HttpCatalogStore never pretends (R04 §3, §13)", () => {
  it("reports a lost connection as an error and keeps nothing: there is no fallback store", async () => {
    const offline = new HttpCatalogStore({ fetch: (async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch });
    const error = await rejects(offline.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin), "unavailable");
    expect(error.message).toMatch(/CHƯA được lưu/);
    await rejects(offline.listPublished(), "unavailable");
    expect(offline.environment).toMatchObject({ kind: "server-test", savesToServer: true });
  });

  it("turns a non-JSON answer (an edge error page) into an error, never into a silent success", async () => {
    const html = new HttpCatalogStore({ fetch: (async () => new Response("<html>Bad gateway</html>", { status: 502, headers: { "content-type": "text/html" } })) as typeof fetch });
    const error = await rejects(html.listCategories(), "unavailable");
    expect(error.message).toMatch(/HTTP 502/);
    const okButHtml = new HttpCatalogStore({ fetch: (async () => new Response("<html>login</html>", { status: 200 })) as typeof fetch });
    await rejects(okButHtml.listCategories(), "unavailable");
  });

  it("maps every refusal of the server to the matching error code", async () => {
    const server = createServer();
    const asAdmin = new HttpCatalogStore({ fetch: server.browser(people.admin) });
    const asMember = new HttpCatalogStore({ fetch: server.browser(people.member) });
    const anonymous = new HttpCatalogStore({ fetch: server.browser(null) });
    await rejects(anonymous.listPublished(), "unauthenticated");
    await rejects(asMember.listStyles(), "forbidden");
    await rejects(asMember.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin), "forbidden");
    const draft = await asAdmin.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    await rejects(asAdmin.saveDraft({ styleId: draft.styleId, categoryId: "cat_pop", document: testDocument() }, admin), "precondition");
    await rejects(asAdmin.saveDraft({ styleId: draft.styleId, expectedVersion: 9, categoryId: "cat_pop", document: testDocument() }, admin), "conflict");
    await rejects(asAdmin.getStyle("sty_000000000000"), "not-found");
    await rejects(asAdmin.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "" }) }, admin), "invalid");
    const warned = await asAdmin.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Warned", warnings: ["Track 3 bị bỏ qua"] }) }, admin);
    await rejects(asAdmin.publish(warned.styleId, 1, admin, { expectedVersion: warned.styleVersion }), "blocked");
    await rejects(asMember.getPublished(draft.styleId), "not-found");
  });

  it("answers 404 before 428 for a record that does not exist", async () => {
    const server = createServer();
    const store = new HttpCatalogStore({ fetch: server.browser(people.admin) });
    await rejects(store.saveDraft({ styleId: "sty_000000000000", categoryId: "cat_pop", document: testDocument() }, admin), "not-found");
    await rejects(store.publish("sty_000000000000", 1, admin), "not-found");
    await rejects(store.saveCategory({ id: "cat_missing", name: "X" }, admin), "not-found");
  });

  it("takes the account for X-Member-Account from the server's session and sends the version as If-Match", async () => {
    const server = createServer();
    const store = new HttpCatalogStore({ fetch: server.browser(people.admin) });
    const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    await store.saveDraft({ styleId: draft.styleId, expectedVersion: draft.styleVersion, categoryId: "cat_pop", document: testDocument({ name: "Next" }) }, admin);
    const writes = server.log.filter(entry => entry.method !== "GET");
    expect(writes).toHaveLength(2);
    for (const entry of writes) expect(entry.headers.get("X-Member-Account")).toBe(people.admin.id);
    expect(writes[1]!.headers.get("If-Match")).toBe(`"${draft.styleVersion}"`);
    expect(server.log.filter(entry => entry.path.endsWith("/session"))).toHaveLength(1);
    // The actor passed in is ignored: the audit names the signed-in account.
    expect(server.db.sqlite.prepare("SELECT DISTINCT actor FROM style_audit").all()).toEqual([{ actor: people.admin.id }]);
  });

  it("revalidates with ETags: an unchanged catalog costs a 304, a publish or a revoke is seen at once", async () => {
    const server = createServer();
    const writer = new HttpCatalogStore({ fetch: server.browser(people.admin) });
    const reader = new HttpCatalogStore({ fetch: server.browser(people.member) });
    expect(await reader.listPublished()).toEqual([]);
    await reader.listPublished();
    const statuses = () => server.log.filter(entry => entry.path === "/api/styles/catalog").map(entry => entry.status);
    expect(statuses()).toEqual([200, 304]);
    const draft = await writer.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Seen" }) }, admin);
    await reader.listPublished();
    expect(statuses().at(-1)).toBe(304);
    const published = await writer.publish(draft.styleId, 1, admin, { acknowledgedWarnings: true, expectedVersion: draft.styleVersion });
    expect((await reader.listPublished()).map(item => item.name)).toEqual(["Seen"]);
    expect(statuses().at(-1)).toBe(200);
    expect((await reader.listPublishedCategories()).map(item => [item.category.name, item.styles])).toEqual([["Pop", 1]]);

    const first = await reader.resolvePinned(draft.styleId, 1);
    const again = await reader.resolvePinned(draft.styleId, 1);
    expect(again).toEqual(first);
    const pinnedStatuses = () => server.log.filter(entry => entry.path.endsWith("/revisions/1") && entry.path.startsWith("/api/styles")).map(entry => entry.status);
    expect(pinnedStatuses()).toEqual([200, 304]);
    await writer.revoke(draft.styleId, 1, admin, { reason: "Thu hồi để kiểm tra bộ nhớ đệm", expectedVersion: published.styleVersion });
    await rejects(reader.resolvePinned(draft.styleId, 1), "revoked");
    expect(await reader.listPublished()).toEqual([]);
    await rejects(reader.resolvePinned(draft.styleId, 1), "revoked");
  });

  it("does not store anything in the browser: no IndexedDB, localStorage or Cache API is touched", async () => {
    const touched: string[] = [];
    const trap = (name: string) => new Proxy({}, { get: () => { touched.push(name); throw new Error(`${name} must not be used`); } });
    Object.assign(globalThis, { indexedDB: trap("indexedDB"), localStorage: trap("localStorage"), caches: trap("caches") });
    try {
      const server = createServer();
      const store = new HttpCatalogStore({ fetch: server.browser(people.admin) });
      const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
      await store.publish(draft.styleId, 1, admin, { acknowledgedWarnings: true, expectedVersion: draft.styleVersion });
      await store.listPublished();
      expect(touched).toEqual([]);
    } finally {
      for (const name of ["indexedDB", "localStorage", "caches"]) Reflect.deleteProperty(globalThis, name);
    }
  });
});
