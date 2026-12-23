/**
 * MT-05V2-R20B · finding 02: the Factory backup did not hold the five R20 tables. These tests show
 *  - the Admin (Factory) backup still leaves members' content out, as the owner decided, and says so by its counts;
 *  - the operator's full backup restores Factory AND Personal Styles, favourites, limits and submissions into an empty database,
 *    record for record, and the restored Worker serves each member their own Style and nobody else.
 */
import { describe, expect, it } from "vitest";
// @ts-expect-error The Worker is plain JavaScript outside the TypeScript project.
import { handleStyles } from "../../../../../../worker/styles.js";
import { testDocument } from "../test-support";
import { checkPersonalIntegrity, exportBackup, exportFullBackup, fullFingerprint, restoreBackup, restoreFullBackup, type FullBackupFile } from "./backup";
import { TestD1 } from "./test-d1";
import { migrationsFolder } from "./test-harness";

interface Person { id: string; email: string; name: string }
const admin: Person = { id: "user-admin-a", email: "a@example.test", name: "Admin A" };
const lan: Person = { id: "user-lan", email: "lan@example.test", name: "Lan" };
const mai: Person = { id: "user-mai", email: "mai@example.test", name: "Mai" };
const origin = "https://studio.example";

function fresh() {
  const db = new TestD1();
  db.migrate(migrationsFolder);
  const seed = db.sqlite.prepare("INSERT INTO member_profiles (id, display_name, role, created_at, updated_at) VALUES (?, ?, ?, 1, 1)");
  for (const [person, role] of [[admin, "admin"], [lan, "student"], [mai, "student"]] as const) seed.run(person.id, person.name, role);
  return db;
}

function app(db: TestD1) {
  return async (method: string, path: string, as: Person, body?: unknown, ifMatch?: number) => {
    const headers = new Headers({
      "oai-authenticated-user-id": as.id, "oai-authenticated-user-email": as.email,
      "oai-authenticated-user-full-name": encodeURIComponent(as.name), "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8",
    });
    if (method !== "GET") { headers.set("X-Member-Account", as.id); headers.set("content-type", "application/json"); headers.set("origin", origin); }
    if (ifMatch !== undefined) headers.set("If-Match", `"${ifMatch}"`);
    const response = await handleStyles(new Request(origin + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { DB: db }) as Response;
    const text = await response.text();
    return { status: response.status, data: text ? JSON.parse(text) : null, text };
  };
}

/** A library with one published Factory Style and real R20 data from two members, made through the API. */
async function populated() {
  const db = fresh();
  const call = app(db);
  const draft = await call("POST", "/api/admin/styles", admin, { categoryId: "cat_pop", document: testDocument({ name: "Factory Pop" }) });
  expect(draft.status, draft.text).toBe(201);
  const published = await call("POST", `/api/admin/styles/${draft.data.styleId}/revisions/1/publish`, admin, { acknowledgedWarnings: true }, draft.data.styleVersion);
  expect(published.status, published.text).toBe(200);
  const create = (who: Person, name: string) => call("POST", "/api/styles/personal", who, { action: "create", id: draft.data.styleId, revision: 1, name, categoryId: "cat_pop", tempo: 101, description: "" });
  const lanStyle = await create(lan, "Lan Ballad");
  expect(lanStyle.status, lanStyle.text).toBe(200);
  const lanId = lanStyle.data.styleId as string;
  expect((await call("POST", "/api/styles/personal", lan, { action: "submit", id: lanId, revision: 1, consent: "publish-v1" })).status).toBe(200);
  expect((await call("POST", "/api/styles/personal", lan, { action: "favorite", id: draft.data.styleId, value: true })).status).toBe(200);
  expect((await call("POST", "/api/styles/personal", lan, { action: "update", id: lanId, revision: 1, name: "Lan Ballad", categoryId: "cat_pop", tempo: 92, description: "" })).status).toBe(200);
  const maiStyle = await create(mai, "Mai Funk");
  expect(maiStyle.status).toBe(200);
  expect((await call("POST", "/api/styles/personal", mai, { action: "delete", id: maiStyle.data.styleId, revision: 1 })).status).toBe(200);
  db.sqlite.prepare("INSERT INTO style_limits (owner, slots) VALUES (?, ?)").run(lan.id, 8);
  return { db, call, factoryId: draft.data.styleId as string, lanId, maiId: maiStyle.data.styleId as string };
}

const count = (db: TestD1, table: string) => (db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
const admin_ = { id: "operator", name: "Operator" };

describe("R20B · 02 backups of the Style Library", () => {
  it("the Admin page's backup is Factory only: it holds no member content, and a restore from it has no Personal Styles", async () => {
    const source = await populated();
    const download = await source.call("GET", "/api/admin/styles/backup", admin);
    expect(download.status).toBe(200);
    expect(Object.keys(download.data.tables).sort()).toEqual(["audit", "categories", "meta", "revisions", "soundRefs", "styles"]);
    expect(download.text).not.toContain("Lan Ballad");
    expect(download.text).not.toContain(source.lanId);
    const target = fresh();
    await restoreBackup(target, download.data, admin_);
    expect(count(target, "style_personal")).toBe(0);
    expect(count(source.db, "style_personal")).toBe(2);
  });

  it("cleans other expired receipts on write without changing the business fingerprint", async () => {
    const { db, call, factoryId } = await populated();
    const hash = await fullFingerprint(db);
    db.sqlite.prepare("INSERT INTO style_limits(owner,slots) VALUES (?,1)").run("!r22b/other/expired");
    expect(await fullFingerprint(db)).toBe(hash);
    expect(await checkPersonalIntegrity(db)).toEqual([]);
    await call("POST", "/api/styles/personal", lan, { action:"favorite", id:factoryId, value:true });
    expect(db.sqlite.prepare("SELECT slots FROM style_limits WHERE owner=?").get("!r22b/other/expired")).toBeUndefined();
    expect(db.sqlite.prepare("SELECT slots FROM style_limits WHERE owner=?").get(lan.id)?.slots).toBe(8);
  });

  it("the full backup restores all eleven tables into an empty database, record for record", async () => {
    const source = await populated();
    expect(await checkPersonalIntegrity(source.db)).toEqual([]);
    const file = JSON.parse(JSON.stringify(await exportFullBackup(source.db))) as FullBackupFile;
    // R22B: one explicit slot grant plus the six rolling-window write receipts.
    expect(source.db.sqlite.prepare("SELECT count(*) n FROM style_limits WHERE owner LIKE '!r22b/%'").get()?.n).toBe(6);
    expect(file.counts).toMatchObject({ personal: 2, versions: 3, limits: 1, stars: 1, submissions: 1 });
    const target = fresh();
    const report = await restoreFullBackup(target, file, admin_);
    expect(report.problems).toEqual([]);
    expect(report.personalProblems).toEqual([]);
    expect(await fullFingerprint(target)).toBe(await fullFingerprint(source.db));
    expect(count(target,"style_limits")).toBe(1);
    for (const table of ["style_personal", "style_versions", "style_stars", "style_submissions", "styles", "style_revisions"]) expect(count(target, table), table).toBe(count(source.db, table));

    const restored = app(target);
    const own = await restored("GET", "/api/styles/personal", lan);
    expect(own.data.styles.map((style: { name: string }) => style.name)).toEqual(["Lan Ballad"]);
    expect(own.data.favorites).toEqual([source.factoryId]);
    expect(own.data.limit).toBe(8);
    expect((await restored("GET", `/api/styles/${source.lanId}/revisions/1`, lan)).data.document.meta.defaultTempoBpm).toBe(101);
    expect((await restored("GET", `/api/styles/${source.lanId}`, lan)).data.document.meta.defaultTempoBpm).toBe(92);
    expect((await restored("GET", `/api/styles/${source.lanId}`, mai)).status).toBe(404);
    expect((await restored("GET", "/api/styles/personal", mai)).data.styles).toEqual([]);
    expect((await restored("GET", "/api/styles/submissions", admin)).data).toHaveLength(1);
  });

  it("refuses a tampered or truncated file, and a database that already holds anything, Personal Styles included", async () => {
    const source = await populated();
    const file = await exportFullBackup(source.db);
    const edited = JSON.parse(JSON.stringify(file)) as { tables: { versions: { summary: string }[] } };
    edited.tables.versions[0].summary = "changed";
    await expect(restoreFullBackup(fresh(), edited as unknown as FullBackupFile, admin_)).rejects.toMatchObject({ code: "invalid" });
    const truncated = JSON.parse(JSON.stringify(file)) as { tables: { personal: unknown[] } };
    truncated.tables.personal.pop();
    await expect(restoreFullBackup(fresh(), truncated as unknown as FullBackupFile, admin_)).rejects.toMatchObject({ code: "invalid" });
    await expect(restoreFullBackup(fresh(), (await exportBackup(source.db)) as unknown as FullBackupFile, admin_)).rejects.toMatchObject({ code: "invalid" });
    const occupied = fresh();
    occupied.sqlite.prepare("INSERT INTO style_stars (owner, id) VALUES ('x', 'y')").run();
    await expect(restoreFullBackup(occupied, file, admin_)).rejects.toMatchObject({ code: "blocked" });
  });

  it("finds a broken Personal Style: a head that points at no version", async () => {
    const source = await populated();
    source.db.sqlite.prepare("UPDATE style_personal SET head = 9 WHERE id = ?").run(source.lanId);
    expect((await checkPersonalIntegrity(source.db)).join("\n")).toMatch(/head/);
  });
});
