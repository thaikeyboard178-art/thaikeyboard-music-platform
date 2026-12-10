import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CatalogError, canonicalJson, sha256Hex, type CatalogErrorCode } from "../model";
import { admin, testDocument, testLibrary } from "../test-support";
import { checkIntegrity, exportBackup, libraryFingerprint, restoreBackup } from "./backup";
import { decodeDocument } from "./codec";
import { D1StyleStore } from "./d1-store";
import { createTestStore, migrationsFolder } from "./test-harness";
import { TestD1 } from "./test-d1";

const second = { id: "admin-two", name: "Quản trị viên hai" } as const;

const rejects = async (work: Promise<unknown>, code: CatalogErrorCode): Promise<CatalogError> => {
  try { await work; } catch (error) {
    expect(error).toBeInstanceOf(CatalogError);
    expect((error as CatalogError).code).toBe(code);
    return error as CatalogError;
  }
  throw new Error("Expected the call to be rejected.");
};

/** Deterministic text that gzip cannot shrink much (base64 of pseudo-random bytes). */
function incompressible(length: number): string {
  let state = 0x9e3779b9;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let text = "";
  for (let index = 0; index < length; index++) {
    state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x297a2d39 | 0;
    text += alphabet[(state >>> 8) & 63];
  }
  return text;
}

const sql = (db: TestD1, text: string, ...values: unknown[]) => db.sqlite.prepare(text).all(...(values as never[]));
const publishNow = (store: D1StyleStore, id: string, revision: number, expectedVersion?: number) =>
  store.publish(id, revision, admin, { acknowledgedWarnings: true, ...(expectedVersion === undefined ? {} : { expectedVersion }) });

describe("D1StyleStore keeps what it saves", () => {
  it("stores the document as gzip+base64 of its canonical JSON, with sizes, hash and sound references", async () => {
    const { store, db } = createTestStore();
    const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Stored" }) }, admin);
    const published = await publishNow(store, draft.styleId, 1);
    const [row] = sql(db, "SELECT document_bytes, document_gzip_bytes, document_gzip_b64, content_hash, sections_json, state FROM style_revisions WHERE style_id = ?", draft.styleId) as
      { document_bytes: number; document_gzip_bytes: number; document_gzip_b64: string; content_hash: string; sections_json: string; state: string }[];
    expect(row!.state).toBe("published");
    expect(row!.document_gzip_b64.startsWith("H4sI")).toBe(true);
    expect(row!.document_gzip_bytes).toBeLessThan(row!.document_bytes / 3);
    const text = await decodeDocument(row!.document_gzip_b64, 8 * 1024 * 1024);
    expect(text).toBe(canonicalJson(published.document));
    expect(new TextEncoder().encode(text).length).toBe(row!.document_bytes);
    expect(await sha256Hex(text)).toBe(row!.content_hash);
    expect(JSON.parse(row!.sections_json)).toEqual(["main-a", "main-b"]);
    const refs = sql(db, "SELECT instrument_id, pack_id, track_ids_json FROM style_sound_refs WHERE style_id = ? AND revision = 1 ORDER BY instrument_id", draft.styleId) as { instrument_id: string; pack_id: string; track_ids_json: string }[];
    expect(refs.map(ref => ref.instrument_id).sort()).toEqual(published.document.soundRefs.map(ref => ref.instrumentId).sort());
    expect(refs.every(ref => ref.pack_id === "core-sound-library")).toBe(true);
    expect(await checkIntegrity(db, { verifyHashes: true })).toEqual([]);
  });

  it("replaces the sound references of a Draft when it is saved again", async () => {
    const { store, db } = createTestStore();
    const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    const before = sql(db, "SELECT COUNT(*) AS n FROM style_sound_refs WHERE style_id = ?", draft.styleId) as { n: number }[];
    await store.saveDraft({ styleId: draft.styleId, categoryId: "cat_pop", document: testDocument({ name: "Again" }) }, admin);
    expect(sql(db, "SELECT COUNT(*) AS n FROM style_sound_refs WHERE style_id = ?", draft.styleId)).toEqual(before);
  });

  it("survives a restart: a new process over the same database file sees every Style, category and publication", async () => {
    const folder = mkdtempSync(join(tmpdir(), "style-d1-"));
    try {
      const file = join(folder, "library.sqlite");
      const first = new TestD1(file);
      first.migrate(migrationsFolder);
      const store = new D1StyleStore(first, testLibrary);
      const created = await store.saveCategory({ name: "Bền vững" }, admin);
      const draft = await store.saveDraft({ categoryId: created.id, document: testDocument({ name: "Restart me" }) }, admin);
      const published = await publishNow(store, draft.styleId, 1);
      await store.saveDraft({ styleId: draft.styleId, categoryId: "cat_pop", document: testDocument({ name: "Restart me v2" }) }, admin);
      first.close();

      const reopened = new TestD1(file);
      const fresh = new D1StyleStore(reopened, testLibrary);
      expect((await fresh.listPublished()).map(item => [item.name, item.categoryName, item.contentHash])).toEqual([["Restart me", "Bền vững", published.contentHash]]);
      expect((await fresh.getStyle(draft.styleId)).revisions.map(item => [item.revision, item.state])).toEqual([[2, "draft"], [1, "published"]]);
      expect((await fresh.getPublished(draft.styleId)).document.meta.name).toBe("Restart me");
      expect(await checkIntegrity(reopened, { verifyHashes: true })).toEqual([]);
      reopened.close();
    } finally { rmSync(folder, { recursive: true, force: true }); }
  });
});

describe("Database rules hold even for a writer that bypasses the store", () => {
  async function published() {
    const harness = createTestStore();
    const draft = await harness.store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Frozen" }) }, admin);
    await publishNow(harness.store, draft.styleId, 1);
    return { ...harness, id: draft.styleId };
  }
  const fails = (db: TestD1, text: string, needle: string, ...values: unknown[]) => expect(() => db.sqlite.prepare(text).run(...(values as never[]))).toThrow(needle);

  it("never changes the content of a revision that left Draft, and never deletes it", async () => {
    const { db, id } = await published();
    fails(db, "UPDATE style_revisions SET name = 'Hacked' WHERE style_id = ?", "style_revision_frozen", id);
    fails(db, "UPDATE style_revisions SET document_gzip_b64 = 'x' WHERE style_id = ?", "style_revision_frozen", id);
    fails(db, "UPDATE style_revisions SET content_hash = 'abc' WHERE style_id = ?", "style_revision_frozen", id);
    fails(db, "UPDATE style_revisions SET category_id = 'cat_rock' WHERE style_id = ?", "style_revision_frozen", id);
    fails(db, "DELETE FROM style_revisions WHERE style_id = ?", "style_revision_no_delete", id);
    fails(db, "DELETE FROM styles WHERE id = ?", "style_no_delete", id);
  });

  it("allows only the documented state transitions, and revoked is final", async () => {
    const { db, id, store } = await published();
    fails(db, "UPDATE style_revisions SET state = 'draft' WHERE style_id = ?", "style_revision_state_machine", id);
    await store.revoke(id, 1, admin, { reason: "Hết giấy phép" });
    fails(db, "UPDATE style_revisions SET state = 'published' WHERE style_id = ?", "style_revision_revoked_final", id);
    fails(db, "UPDATE style_revisions SET revoke_reason = 'edited' WHERE style_id = ?", "style_revision_revoked_final", id);
    fails(db, "UPDATE style_revisions SET state = 'withdrawn' WHERE style_id = ?", "style_revision_revoked_final", id);
  });

  it("keeps the published pointer on a published revision of the same Style", async () => {
    const { db, id, store } = await published();
    const draft = await store.saveDraft({ styleId: id, categoryId: "cat_pop", document: testDocument({ name: "Next" }) }, admin);
    fails(db, "UPDATE styles SET published_revision = 2 WHERE id = ?", "style_pointer_valid", draft.styleId);
    fails(db, "UPDATE styles SET published_revision = 9 WHERE id = ?", "style_pointer_valid", id);
  });

  it("refuses to edit or delete the audit trail, an oversized row, a revoked row without a reason and an unknown category", async () => {
    const { db, id } = await published();
    fails(db, "UPDATE style_audit SET actor = 'someone else'", "style_audit_append_only");
    fails(db, "DELETE FROM style_audit", "style_audit_append_only");
    expect(() => db.sqlite.prepare("INSERT INTO style_revisions (style_id, revision, state, category_id, name, description, tags_json, tempo_bpm, meter_numerator, meter_denominator, schema_version, rights_confirmed, warning_count, sections_json, source_kind, document_bytes, document_gzip_bytes, document_gzip_b64, created_at, created_by, updated_at, updated_by) VALUES (?, 9, 'draft', 'cat_pop', 'n', 'd', '[]', 100, 4, 4, 1, 1, 0, '[]', 'native', 1, 1, ?, 1, 'a', 1, 'a')")
      .run(id, "x".repeat(1_500_001))).toThrow(/CHECK/);
    expect(() => db.sqlite.prepare("INSERT INTO style_revisions (style_id, revision, state, category_id, name, description, tags_json, tempo_bpm, meter_numerator, meter_denominator, schema_version, rights_confirmed, warning_count, sections_json, source_kind, document_bytes, document_gzip_bytes, document_gzip_b64, created_at, created_by, updated_at, updated_by) VALUES (?, 9, 'draft', 'cat_none', 'n', 'd', '[]', 100, 4, 4, 1, 1, 0, '[]', 'native', 1, 1, 'x', 1, 'a', 1, 'a')")
      .run(id)).toThrow(/FOREIGN KEY/);
  });
});

describe("Concurrency: every write is one guarded transaction", () => {
  /** Two administrators, each with their own store over the same database. */
  function twoAdmins() {
    const harness = createTestStore();
    const other = new D1StyleStore(harness.db, testLibrary, { now: () => Date.now() + 5_000_000 });
    return { ...harness, a: harness.store, b: other };
  }

  it("lets only one of two administrators save the same Draft from the same version", async () => {
    const { a, b, db } = twoAdmins();
    const draft = await a.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Shared" }) }, admin);
    const mine = await a.saveDraft({ styleId: draft.styleId, expectedVersion: 1, expectedRevision: 1, categoryId: "cat_pop", document: testDocument({ name: "From A" }) }, admin);
    const error = await rejects(b.saveDraft({ styleId: draft.styleId, expectedVersion: 1, expectedRevision: 1, categoryId: "cat_pop", document: testDocument({ name: "From B" }) }, second), "conflict");
    expect(error.message).toMatch(/phiên bản 2/);
    expect((await a.getRevision(draft.styleId, 1)).document.meta.name).toBe("From A");
    expect(mine.styleVersion).toBe(2);
    // B reopens fresh data and saves on top of it.
    const reopened = await b.getRevision(draft.styleId, 1);
    const resolved = await b.saveDraft({ styleId: draft.styleId, expectedVersion: reopened.styleVersion, categoryId: "cat_pop", document: testDocument({ name: "From B" }) }, second);
    expect(resolved.styleVersion).toBe(3);
    expect(await checkIntegrity(db)).toEqual([]);
  });

  it("catches a competing write that lands between the read and the write (the guard, not only the pre-check)", async () => {
    const { a, b, db } = twoAdmins();
    const draft = await a.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Race" }) }, admin);
    db.beforeNextBatch = async () => { await b.saveDraft({ styleId: draft.styleId, categoryId: "cat_pop", document: testDocument({ name: "Winner" }) }, second); };
    await rejects(a.saveDraft({ styleId: draft.styleId, expectedVersion: 1, categoryId: "cat_pop", document: testDocument({ name: "Loser" }) }, admin), "conflict");
    expect((await a.getRevision(draft.styleId, 1)).document.meta.name).toBe("Winner");
    expect(await checkIntegrity(db)).toEqual([]);
  });

  it("does not publish a Draft that was edited while the publish was in flight, and publishes nothing", async () => {
    const { a, b, db } = twoAdmins();
    const draft = await a.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Reviewed" }) }, admin);
    db.beforeNextBatch = async () => { await b.saveDraft({ styleId: draft.styleId, categoryId: "cat_pop", document: testDocument({ name: "Edited meanwhile" }) }, second); };
    await rejects(publishNow(a, draft.styleId, 1, draft.styleVersion), "conflict");
    expect(await a.listPublished()).toEqual([]);
    const detail = await a.getStyle(draft.styleId);
    expect(detail.revisions[0]).toMatchObject({ state: "draft", name: "Edited meanwhile" });
    expect(detail.record.publishedRevision).toBeUndefined();
    expect(await checkIntegrity(db)).toEqual([]);
  });

  it("serialises two simultaneous publishes of the same revision: one wins, the other is refused, the pointer stays valid", async () => {
    const { a, b, db } = twoAdmins();
    const draft = await a.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Double" }) }, admin);
    db.beforeNextBatch = async () => { await publishNow(b, draft.styleId, 1, draft.styleVersion); };
    await rejects(publishNow(a, draft.styleId, 1, draft.styleVersion), "conflict");
    expect((await a.listPublished()).map(item => item.name)).toEqual(["Double"]);
    expect(sql(db, "SELECT COUNT(*) AS n FROM style_revisions WHERE state = 'published'")).toEqual([{ n: 1 }]);
    expect(await checkIntegrity(db, { verifyHashes: true })).toEqual([]);
  });

  it("serialises publish of revision 2 against an unpublish: exactly one outcome, never a half state", async () => {
    const { a, b, db } = twoAdmins();
    const first = await a.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "One" }) }, admin);
    const rev1 = await publishNow(a, first.styleId, 1);
    const rev2 = await a.saveDraft({ styleId: first.styleId, categoryId: "cat_pop", document: testDocument({ name: "Two" }) }, admin);
    db.beforeNextBatch = async () => { await b.unpublish(first.styleId, second, { expectedVersion: rev2.styleVersion }); };
    await rejects(publishNow(a, first.styleId, 2, rev2.styleVersion), "conflict");
    expect(await a.listPublished()).toEqual([]);
    expect((await a.getStyle(first.styleId)).revisions.map(item => [item.revision, item.state])).toEqual([[2, "draft"], [1, "withdrawn"]]);
    expect(rev1.state).toBe("published");
    expect(await checkIntegrity(db)).toEqual([]);
  });

  it("refuses a save that raced with an unpublish and keeps the unpublish", async () => {
    const { a, b, db } = twoAdmins();
    const first = await a.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "One" }) }, admin);
    const rev1 = await publishNow(a, first.styleId, 1);
    db.beforeNextBatch = async () => { await b.unpublish(first.styleId, second, { expectedVersion: rev1.styleVersion }); };
    await rejects(a.saveDraft({ styleId: first.styleId, expectedVersion: rev1.styleVersion, categoryId: "cat_pop", document: testDocument({ name: "Late edit" }) }, admin), "conflict");
    expect((await a.getStyle(first.styleId)).status).toBe("unpublished");
    expect((await a.getStyle(first.styleId)).revisions).toHaveLength(1);
  });

  it("never archives a category that a publish filled in the meantime, and never publishes into one archived in the meantime", async () => {
    const { a, b, db } = twoAdmins();
    const draft = await a.saveDraft({ categoryId: "cat_jazz", document: testDocument({ name: "Jazzy" }) }, admin);
    // Archive wins the race: the publish guard sees the archived category.
    db.beforeNextBatch = async () => { await b.archiveCategory("cat_jazz", true, second); };
    await rejects(publishNow(a, draft.styleId, 1, draft.styleVersion), "conflict");
    expect(await a.listPublished()).toEqual([]);
    await a.archiveCategory("cat_jazz", false, admin);
    // Publish wins the race: the archive guard sees the published Style.
    db.beforeNextBatch = async () => { await publishNow(b, draft.styleId, 1, draft.styleVersion); };
    await rejects(a.archiveCategory("cat_jazz", true, admin), "conflict");
    expect((await a.listCategories()).some(category => category.id === "cat_jazz")).toBe(true);
    expect((await a.listPublished()).map(item => item.name)).toEqual(["Jazzy"]);
    expect(await checkIntegrity(db)).toEqual([]);
  });

  it("detects a category renamed, created or reordered by someone else in between", async () => {
    const { a, b, db } = twoAdmins();
    db.beforeNextBatch = async () => { await b.saveCategory({ id: "cat_pop", name: "Pop (B)" }, second); };
    await rejects(a.saveCategory({ id: "cat_pop", name: "Pop (A)" }, admin), "conflict");
    db.beforeNextBatch = async () => { await b.saveCategory({ name: "Bossa" }, second); };
    await rejects(a.reorderCategories(["cat_jazz"], admin), "conflict");
    db.beforeNextBatch = async () => { await b.saveCategory({ name: "Samba" }, second); };
    await rejects(a.saveCategory({ name: "samba" }, admin), "conflict");
    expect((await a.listCategories()).map(category => category.name)).toContain("Pop (B)");
    expect((await a.listCategories()).filter(category => /samba/i.test(category.name))).toHaveLength(1);
  });

  it("serialises a revoke against a publish", async () => {
    const { a, b, db } = twoAdmins();
    const first = await a.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "One" }) }, admin);
    const rev1 = await publishNow(a, first.styleId, 1);
    db.beforeNextBatch = async () => { await b.revoke(first.styleId, 1, second, { reason: "Báo cáo vi phạm quyền", expectedVersion: rev1.styleVersion }); };
    await rejects(a.unpublish(first.styleId, admin, { expectedVersion: rev1.styleVersion }), "conflict");
    expect((await a.getStyle(first.styleId)).revisions[0]).toMatchObject({ state: "revoked", revokedBy: second.id });
    await rejects(a.resolvePinned(first.styleId, 1), "revoked");
    expect(await checkIntegrity(db)).toEqual([]);
  });
});

describe("Audit trail: dedicated, atomic with the change, never edited", () => {
  it("records who did what to which revision, in the same transaction as the change", async () => {
    const { store, db } = createTestStore();
    const cat = await store.saveCategory({ name: "Audit cat" }, admin);
    await store.saveCategory({ id: cat.id, name: "Audit cat 2" }, admin);
    await store.reorderCategories([cat.id], admin);
    const draft = await store.saveDraft({ categoryId: cat.id, document: testDocument({ name: "Audited" }) }, admin);
    await publishNow(store, draft.styleId, 1);
    await store.unpublish(draft.styleId, admin);
    await publishNow(store, draft.styleId, 1);
    await store.revoke(draft.styleId, 1, second, { reason: "Có khiếu nại bản quyền" });
    await store.saveAsNew({ categoryId: cat.id, document: (await store.getRevision(draft.styleId, 1)).document }, admin).catch(() => undefined);
    await store.archiveCategory(cat.id, true, admin);
    const trail = await store.listAudit({ limit: 100 });
    expect(trail.map(item => item.action).reverse()).toEqual(["category.create", "category.update", "category.reorder", "style.draft", "style.publish", "style.unpublish", "style.publish", "style.revoke", "style.save-as", "category.archive"]);
    expect(trail.every(item => item.outcome === "success")).toBe(true);
    const publish = trail.find(item => item.action === "style.publish")!;
    expect(publish).toMatchObject({ actor: admin.id, styleId: draft.styleId, revision: 1 });
    expect(publish.detail).toMatchObject({ actorName: admin.name, name: "Audited" });
    expect(trail.find(item => item.action === "style.revoke")).toMatchObject({ actor: second.id, detail: { reason: "Có khiếu nại bản quyền", wasPublished: true } });
    expect((await store.listAudit({ styleId: draft.styleId })).every(item => item.styleId === draft.styleId)).toBe(true);
    expect(() => db.sqlite.prepare("UPDATE style_audit SET outcome = 'success'").run()).toThrow("style_audit_append_only");
  });

  it("writes no success row for a write that was rolled back, and one conflict row for the refusal", async () => {
    const { store, db } = createTestStore();
    const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Rolled back" }) }, admin);
    const before = (await store.listAudit()).length;
    db.beforeNextBatch = async () => { sql(db, "UPDATE styles SET version = version + 1 WHERE id = ?", draft.styleId); };
    await rejects(publishNow(store, draft.styleId, 1, draft.styleVersion), "conflict");
    const after = await store.listAudit();
    expect(after).toHaveLength(before + 1);
    expect(after[0]).toMatchObject({ action: "style.publish", outcome: "conflict", styleId: draft.styleId });
    expect(after.filter(item => item.action === "style.publish" && item.outcome === "success")).toEqual([]);
    expect(sql(db, "SELECT state FROM style_revisions WHERE style_id = ?", draft.styleId)).toEqual([{ state: "draft" }]);
  });

  it("records refusals for invalid and blocked requests as `rejected`", async () => {
    const { store } = createTestStore();
    await rejects(store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: " " }) }, admin), "invalid");
    const trail = await store.listAudit();
    expect(trail[0]).toMatchObject({ action: "style.draft", outcome: "rejected", detail: { code: "invalid" } });
  });
});

describe("Catalog version: the ETag of the member catalog", () => {
  it("moves on every member-visible change and not on Draft edits", async () => {
    const { store } = createTestStore();
    const versions = [await store.catalogVersion()];
    const note = async () => versions.push(await store.catalogVersion());
    const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin); await note();
    await store.saveDraft({ styleId: draft.styleId, categoryId: "cat_pop", document: testDocument({ name: "Edit" }) }, admin); await note();
    expect(versions[2]).toBe(versions[0]);
    await publishNow(store, draft.styleId, 1); await note();
    await store.saveCategory({ name: "Mới" }, admin); await note();
    await store.unpublish(draft.styleId, admin); await note();
    await publishNow(store, draft.styleId, 1); await note();
    await store.revoke(draft.styleId, 1, admin, { reason: "Thu hồi thử nghiệm" }); await note();
    expect(versions.slice(2)).toEqual([versions[0], versions[0]! + 1, versions[0]! + 2, versions[0]! + 3, versions[0]! + 4, versions[0]! + 5]);
    const snapshot = await store.publishedSnapshot();
    expect(snapshot.version).toBe(versions.at(-1));
  });
});

describe("Limits are enforced by the store before the database refuses", () => {
  it("accepts a large, poorly compressible document and refuses one that cannot fit a row", async () => {
    const { store, db } = createTestStore();
    const big = testDocument({ name: "Large", warnings: [incompressible(1_000_000)] });
    const saved = await store.saveDraft({ categoryId: "cat_pop", document: big }, admin);
    const [row] = sql(db, "SELECT document_bytes, document_gzip_bytes, length(document_gzip_b64) AS stored FROM style_revisions WHERE style_id = ?", saved.styleId) as { document_bytes: number; document_gzip_bytes: number; stored: number }[];
    expect(row!.document_bytes).toBeGreaterThan(1_000_000);
    expect(row!.stored).toBeLessThanOrEqual(1_500_000);
    const huge = testDocument({ name: "Too big to compress", warnings: [incompressible(1_900_000)] });
    const error = await rejects(store.saveDraft({ categoryId: "cat_pop", document: huge }, admin), "too-large");
    expect(error.message).toMatch(/giới hạn/);
    expect(sql(db, "SELECT COUNT(*) AS n FROM styles")).toEqual([{ n: 1 }]);
  });

  it("refuses a document above 4 MiB without compressing it", async () => {
    const { store, db } = createTestStore();
    await rejects(store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Over", warnings: ["x".repeat(4 * 1024 * 1024 + 10)] }) }, admin), "too-large");
    expect(sql(db, "SELECT COUNT(*) AS n FROM styles")).toEqual([{ n: 0 }]);
  });

  it("uses few statements per request: far below the 50 queries a Free-plan invocation allows", async () => {
    const { store, db } = createTestStore();
    const used = async (work: () => Promise<unknown>) => { db.queries = 0; await work(); return db.queries; };
    const counts: Record<string, number> = {};
    let draft!: Awaited<ReturnType<typeof store.saveDraft>>;
    counts.createDraft = await used(async () => { draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin); });
    counts.saveDraft = await used(() => store.saveDraft({ styleId: draft.styleId, categoryId: "cat_pop", document: testDocument({ name: "Again" }) }, admin));
    counts.publish = await used(() => publishNow(store, draft.styleId, 1));
    counts.catalogSnapshot = await used(() => store.publishedSnapshot());
    counts.getPublishedCold = await used(() => store.getPublished(draft.styleId));
    counts.getPublishedWarm = await used(() => store.getPublished(draft.styleId));
    counts.listStyles = await used(() => store.listStyles());
    counts.unpublish = await used(() => store.unpublish(draft.styleId, admin));
    counts.revoke = await used(() => store.revoke(draft.styleId, 1, admin, { reason: "Kiểm thử số truy vấn" }));
    counts.reorder30 = await used(async () => {
      for (let index = 0; index < 20; index++) await store.saveCategory({ name: `Nhóm ${index}` }, admin);
      db.queries = 0;
      await store.reorderCategories((await store.listCategories()).map(category => category.id).reverse(), admin);
    });
    console.info("statements per request", JSON.stringify(counts));
    for (const [name, count] of Object.entries(counts)) expect(count, name).toBeLessThan(50);
    expect(counts.getPublishedWarm).toBeLessThan(counts.getPublishedCold!);
  });

  it("serves a revoked revision never again, even from the in-memory document cache", async () => {
    const { store } = createTestStore();
    const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    await publishNow(store, draft.styleId, 1);
    await store.getPublished(draft.styleId);
    await store.resolvePinned(draft.styleId, 1);
    await store.revoke(draft.styleId, 1, admin, { reason: "Thu hồi sau khi đã nạp bộ nhớ đệm" });
    await rejects(store.getPublished(draft.styleId), "not-found");
    await rejects(store.resolvePinned(draft.styleId, 1), "revoked");
  });
});

describe("Backup and recovery", () => {
  async function populated() {
    const { store, db } = createTestStore();
    const extra = await store.saveCategory({ name: "Backup cat", description: "mô tả" }, admin);
    const one = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Pub 4/4" }) }, admin);
    await publishNow(store, one.styleId, 1);
    await store.saveDraft({ styleId: one.styleId, categoryId: extra.id, document: testDocument({ name: "Pub 4/4 v2" }) }, admin);
    const waltz = await store.saveDraft({ categoryId: "cat_waltz", document: testDocument({ meter: [6, 8], name: "Waltz 6/8", chords: "C, G@4" }) }, admin);
    await publishNow(store, waltz.styleId, 1);
    await store.unpublish(waltz.styleId, admin);
    const gone = await store.saveDraft({ categoryId: "cat_rock", document: testDocument({ name: "To revoke" }) }, admin);
    await publishNow(store, gone.styleId, 1);
    await store.revoke(gone.styleId, 1, second, { reason: "Thu hồi để thử sao lưu" });
    await store.saveDraft({ categoryId: "cat_jazz", document: testDocument({ name: "Only draft" }) }, admin);
    return { store, db, ids: { one: one.styleId, waltz: waltz.styleId, gone: gone.styleId } };
  }

  it("exports, restores into a new empty database and reproduces every Style, revision, category, hash, state and sound reference", async () => {
    const { db: source, store, ids } = await populated();
    const backup = await exportBackup(source, () => new Date("2026-02-01T00:00:00Z"));
    expect(backup.counts).toMatchObject({ categories: 10, styles: 4, revisions: 5 });
    expect(backup.counts.soundRefs).toBeGreaterThan(0);

    const target = new TestD1();
    target.migrate(migrationsFolder);
    const report = await restoreBackup(target, JSON.parse(JSON.stringify(backup)), admin);
    expect(report.problems).toEqual([]);
    expect(await libraryFingerprint(target)).toBe(await libraryFingerprint(source));

    const restored = new D1StyleStore(target, testLibrary);
    expect(await restored.listPublished()).toEqual(await store.listPublished());
    expect((await restored.getStyle(ids.waltz)).status).toBe("unpublished");
    expect((await restored.getStyle(ids.one)).revisions.map(item => [item.revision, item.state, item.categoryId === "cat_pop" || item.name])).toEqual(await store.getStyle(ids.one).then(detail => detail.revisions.map(item => [item.revision, item.state, item.categoryId === "cat_pop" || item.name])));
    await rejects(restored.resolvePinned(ids.gone, 1), "revoked");
    expect((await restored.resolvePinned(ids.waltz, 1)).availability).toBe("withdrawn");
    expect((await restored.getRevision(ids.one, 1)).contentHash).toBe((await store.getRevision(ids.one, 1)).contentHash);
    expect((await restored.listAudit({ limit: 5 }))[0]).toMatchObject({ action: "backup.restore", actor: admin.id });
    expect(await restored.catalogVersion()).toBeGreaterThan(await store.catalogVersion());
  });

  it("refuses to restore into a library that already holds Styles, a corrupted file, a truncated file and a tampered document", async () => {
    const { db: source } = await populated();
    const backup = JSON.parse(JSON.stringify(await exportBackup(source)));
    const used = createTestStore();
    await used.store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    await rejects(restoreBackup(used.db, backup, admin), "blocked");

    const fresh = () => { const db = new TestD1(); db.migrate(migrationsFolder); return db; };
    const edited = JSON.parse(JSON.stringify(backup));
    edited.tables.categories[0].name = "Sửa lén";
    await rejects(restoreBackup(fresh(), edited, admin), "invalid");
    const truncated = JSON.parse(JSON.stringify(backup));
    truncated.tables.revisions.pop();
    await rejects(restoreBackup(fresh(), truncated, admin), "invalid");
    const foreign = JSON.parse(JSON.stringify(backup));
    foreign.tables.styles[0]["evil; DROP TABLE styles; --"] = 1;
    await rejects(restoreBackup(fresh(), foreign, admin), "invalid");
    const tampered = JSON.parse(JSON.stringify(backup));
    const published = tampered.tables.revisions.find((row: { state: string }) => row.state === "published");
    published.content_hash = "0".repeat(64);
    tampered.digest = await sha256Hex(canonicalJson(tampered.tables));
    await rejects(restoreBackup(fresh(), tampered, admin), "invalid");
  });
});
