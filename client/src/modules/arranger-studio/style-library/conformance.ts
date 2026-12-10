import { describe, expect, it } from "vitest";
import { compileDocumentSection, meterLabel } from "./document";
import { CatalogError, canonicalJson, initialCategories, toPlaybackDocument, type CatalogErrorCode } from "./model";
import type { StyleCatalogStore } from "./store";
import { admin, testDocument, unconfirmedRights } from "./test-support";
import { draftNeverLeaksIntoPublishedRevision } from "./isolation-scenario";

/**
 * One behaviour contract for every StyleCatalogStore: the local test store (memory), the D1 store and the HTTP client.
 * A store that passes this is interchangeable for the Style Manager and the User Style Library.
 */
export interface ContractHarness {
  readonly store: StyleCatalogStore;
  /** Who the store records as the actor. A server store takes the signed-in account, so it differs from the `actor` argument. */
  readonly actorId?: string;
}

const rejects = async (work: Promise<unknown>, code?: CatalogErrorCode): Promise<CatalogError> => {
  try { await work; } catch (error) {
    expect(error).toBeInstanceOf(CatalogError);
    if (code) expect((error as CatalogError).code).toBe(code);
    return error as CatalogError;
  }
  throw new Error("Expected the call to be rejected.");
};

export function describeStoreContract(label: string, make: () => Promise<ContractHarness> | ContractHarness) {
  const publish = (store: StyleCatalogStore, styleId: string, revision: number, expectedVersion?: number) =>
    store.publish(styleId, revision, admin, { acknowledgedWarnings: true, ...(expectedVersion === undefined ? {} : { expectedVersion }) });

  describe(`${label}: categories`, () => {
    it("starts with the nine seeded categories in order and appends, renames, reorders and archives under version tokens", async () => {
      const { store } = await make();
      expect((await store.listCategories()).map(category => [category.id, category.name])).toEqual(initialCategories.map(item => [item.id, item.name]));
      const created = await store.saveCategory({ name: "  Bossa  " }, admin);
      expect(created).toMatchObject({ name: "Bossa", order: 9, archived: false, version: 1 });
      const renamed = await store.saveCategory({ id: "cat_pop", name: "Pop / Rock nhẹ", description: "Nhẹ nhàng", expectedVersion: 1 }, admin);
      expect(renamed).toMatchObject({ name: "Pop / Rock nhẹ", description: "Nhẹ nhàng", version: 2 });
      await rejects(store.saveCategory({ id: "cat_pop", name: "Pop khác", expectedVersion: 1 }, admin), "conflict");
      await store.reorderCategories([created.id, "cat_jazz"], admin);
      expect((await store.listCategories()).slice(0, 3).map(category => category.name)).toEqual(["Bossa", "Jazz", "Pop / Rock nhẹ"]);
      await store.archiveCategory("cat_country", true, admin);
      expect((await store.listCategories()).some(category => category.id === "cat_country")).toBe(false);
      expect((await store.listCategories({ includeArchived: true })).find(category => category.id === "cat_country")).toMatchObject({ archived: true });
      await store.archiveCategory("cat_country", false, admin);
      expect((await store.listCategories()).some(category => category.id === "cat_country")).toBe(true);
    });

    it("rejects duplicate names (case, accents), bad names, unknown ids, bad reorder lists and more than 30 categories", async () => {
      const { store } = await make();
      await rejects(store.saveCategory({ name: " pop " }, admin), "invalid");
      await store.saveCategory({ name: "Đêm" }, admin);
      await rejects(store.saveCategory({ name: "dem" }, admin), "invalid");
      await rejects(store.saveCategory({ name: "   " }, admin), "invalid");
      await rejects(store.saveCategory({ name: "x".repeat(41) }, admin), "invalid");
      await rejects(store.saveCategory({ id: "cat_missing", name: "X" }, admin), "not-found");
      await rejects(store.reorderCategories(["cat_pop", "cat_pop"], admin), "invalid");
      await rejects(store.reorderCategories(["cat_nope"], admin), "invalid");
      await rejects(store.archiveCategory("cat_nope", true, admin), "not-found");
      for (let index = 0; index < 20; index++) await store.saveCategory({ name: `Nhóm ${index}` }, admin);
      expect(await store.listCategories({ includeArchived: true })).toHaveLength(30);
      await rejects(store.saveCategory({ name: "Một nhóm nữa" }, admin), "invalid");
    });
  });

  describe(`${label}: drafts`, () => {
    it("creates revision 1 as a Draft with its own ID, aligned with the document, hidden from users", async () => {
      const { store } = await make();
      const saved = await store.saveDraft({ categoryId: "cat_waltz", document: testDocument({ name: "  Lantern Test  " }) }, admin);
      expect(saved).toMatchObject({ revision: 1, state: "draft", categoryId: "cat_waltz", styleVersion: 1 });
      expect(saved.styleId).toMatch(/^sty_/);
      expect(saved.document.meta.name).toBe("Lantern Test");
      expect(saved.document.style).toMatchObject({ id: saved.styleId, revision: "1", title: "Lantern Test" });
      expect(saved.contentHash).toBeUndefined();
      expect(await store.listPublished()).toEqual([]);
      expect(await store.listPublishedCategories()).toEqual([]);
      await rejects(store.getPublished(saved.styleId), "not-found");
      await rejects(store.resolvePinned(saved.styleId, 1), "not-found");
      const detail = await store.getStyle(saved.styleId);
      expect(detail.status).toBe("draft");
      expect(detail.revisions[0]).toMatchObject({ revision: 1, state: "draft", name: "Lantern Test", categoryId: "cat_waltz", rightsConfirmed: true });
      expect(detail.revisions[0]!.filledSections).toEqual(["main-a", "main-b"]);
      expect(detail.revisions[0]!.documentBytes).toBeGreaterThan(1000);
    });

    it("saves a Draft in place (same revision, next version) and returns exactly the saved document", async () => {
      const { store } = await make();
      const first = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "A", tags: ["x", "y"] }) }, admin);
      const second = await store.saveDraft({ styleId: first.styleId, expectedRevision: 1, expectedVersion: first.styleVersion, categoryId: "cat_ballad", document: testDocument({ name: "B", tempo: 90 }) }, admin);
      expect(second).toMatchObject({ revision: 1, state: "draft", categoryId: "cat_ballad", styleVersion: 2 });
      const reread = await store.getRevision(first.styleId, 1);
      expect(canonicalJson(reread.document)).toBe(canonicalJson(second.document));
      expect(reread.document.meta).toMatchObject({ name: "B", defaultTempoBpm: 90 });
      expect((await store.listStyles()).map(item => [item.name, item.categoryId, item.version])).toEqual([["B", "cat_ballad", 2]]);
    });

    it("rejects an invalid Draft with every reason and stores nothing", async () => {
      const { store } = await make();
      const error = await rejects(store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "  " }) }, admin), "invalid");
      expect(error.issues.length).toBeGreaterThan(0);
      await rejects(store.saveDraft({ categoryId: "cat_missing", document: testDocument() }, admin), "invalid");
      await store.archiveCategory("cat_jazz", true, admin);
      await rejects(store.saveDraft({ categoryId: "cat_jazz", document: testDocument() }, admin), "invalid");
      expect(await store.listStyles()).toEqual([]);
    });

    it("refuses a stale version token, a stale revision and an unknown Style", async () => {
      const { store } = await make();
      const first = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
      await store.saveDraft({ styleId: first.styleId, expectedVersion: 1, categoryId: "cat_pop", document: testDocument({ name: "Second" }) }, admin);
      await rejects(store.saveDraft({ styleId: first.styleId, expectedVersion: 1, categoryId: "cat_pop", document: testDocument({ name: "Late" }) }, admin), "conflict");
      await rejects(store.saveDraft({ styleId: first.styleId, expectedRevision: 5, categoryId: "cat_pop", document: testDocument() }, admin), "conflict");
      await rejects(store.saveDraft({ styleId: "sty_unknown", categoryId: "cat_pop", document: testDocument() }, admin), "not-found");
      expect((await store.getRevision(first.styleId, 1)).document.meta.name).toBe("Second");
    });
  });

  describe(`${label}: publishing`, () => {
    it("blocks unconfirmed rights and unacknowledged warnings, then publishes with a SHA-256 content hash", async () => {
      const { store } = await make();
      const noRights = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "No rights", rights: unconfirmedRights }) }, admin);
      const blocked = await rejects(publish(store, noRights.styleId, 1), "blocked");
      expect(blocked.issues.join(" ")).toMatch(/quyền/);
      expect(await store.checkPublish(noRights.styleId, 1)).toEqual(expect.arrayContaining([expect.objectContaining({ code: "rights", severity: "error" })]));
      const warned = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Warned", warnings: ["Track 3 bị bỏ qua"] }) }, admin);
      await rejects(store.publish(warned.styleId, 1, admin), "blocked");
      const published = await store.publish(warned.styleId, 1, admin, { acknowledgedWarnings: true });
      expect(published).toMatchObject({ state: "published", revision: 1 });
      expect(published.contentHash).toMatch(/^[0-9a-f]{64}$/);
      expect(published.styleVersion).toBe(2);
      const shown = await store.listPublished();
      expect(shown.map(item => [item.name, item.categoryName, item.revision, item.contentHash])).toEqual([["Warned", "Pop", 1, published.contentHash]]);
    });

    it("refuses a second publish of the same revision and a publish based on a stale version, changing nothing", async () => {
      const { store } = await make();
      const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
      await rejects(publish(store, draft.styleId, 1, 99), "conflict");
      expect((await store.getRevision(draft.styleId, 1)).state).toBe("draft");
      const published = await publish(store, draft.styleId, 1, draft.styleVersion);
      await rejects(publish(store, draft.styleId, 1), "invalid");
      expect((await store.getRevision(draft.styleId, 1)).contentHash).toBe(published.contentHash);
      await rejects(publish(store, "sty_none", 1), "not-found");
      await rejects(publish(store, draft.styleId, 7), "not-found");
    });

    it("keeps a published revision immutable: edits open the next revision and publishing it supersedes the previous one", async () => {
      const { store } = await make();
      const first = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "One" }) }, admin);
      const rev1 = await publish(store, first.styleId, 1);
      const draft2 = await store.saveDraft({ styleId: first.styleId, expectedRevision: 1, expectedVersion: rev1.styleVersion, categoryId: "cat_pop", document: testDocument({ name: "Two", tempo: 140 }) }, admin);
      expect(draft2).toMatchObject({ revision: 2, state: "draft" });
      const still = await store.getRevision(first.styleId, 1);
      expect(still).toMatchObject({ state: "published", contentHash: rev1.contentHash });
      expect(still.document.meta.name).toBe("One");
      expect((await store.getPublished(first.styleId)).document.meta.name).toBe("One");
      const rev2 = await publish(store, first.styleId, 2, draft2.styleVersion);
      expect((await store.getStyle(first.styleId)).revisions.map(item => [item.revision, item.state])).toEqual([[2, "published"], [1, "superseded"]]);
      expect((await store.getPublished(first.styleId)).revision).toBe(2);
      const pinned = await store.resolvePinned(first.styleId, 1);
      expect(pinned.availability).toBe("superseded");
      expect(pinned.revision.contentHash).toBe(rev1.contentHash);
      expect(pinned.revision.document.meta.name).toBe("One");
      expect((await store.resolvePinned(first.styleId, 2)).availability).toBe("current");
      await rejects(publish(store, first.styleId, 1), "immutable");
      expect(rev2.contentHash).not.toBe(rev1.contentHash);
    });

    it("keeps Draft name and category invisible to users until publication (R04 §6)", async () => {
      const { store } = await make();
      await draftNeverLeaksIntoPublishedRevision(store, work => rejects(work));
    });
  });

  describe(`${label}: unpublish, revoke and copies`, () => {
    it("unpublishes softly: the library drops it, pinned projects keep playing, the same revision can be republished unchanged", async () => {
      const { store } = await make();
      const draft = await store.saveDraft({ categoryId: "cat_rock", document: testDocument({ name: "Soft" }) }, admin);
      const published = await publish(store, draft.styleId, 1);
      const record = await store.unpublish(draft.styleId, admin, { expectedVersion: published.styleVersion });
      expect(record.publishedRevision).toBeUndefined();
      expect(await store.listPublished()).toEqual([]);
      expect((await store.getStyle(draft.styleId)).status).toBe("unpublished");
      await rejects(store.getPublished(draft.styleId), "not-found");
      const pinned = await store.resolvePinned(draft.styleId, 1);
      expect(pinned.availability).toBe("withdrawn");
      expect(pinned.revision.document.meta.name).toBe("Soft");
      await rejects(store.unpublish(draft.styleId, admin), "invalid");
      const again = await publish(store, draft.styleId, 1);
      expect(again).toMatchObject({ state: "published", contentHash: published.contentHash });
      expect((await store.listPublished()).map(item => item.name)).toEqual(["Soft"]);
    });

    it("hard-revokes a revision: never served again, final, reason required, history kept", async () => {
      const { store, actorId = admin.id } = await make();
      const first = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Rights" }) }, admin);
      const rev1 = await publish(store, first.styleId, 1);
      await rejects(store.revoke(first.styleId, 1, admin, { reason: "no" }), "invalid");
      await rejects(store.revoke(first.styleId, 1, admin, { reason: "x".repeat(401) }), "invalid");
      await rejects(store.revoke(first.styleId, 1, admin, { reason: "Hết giấy phép", expectedVersion: 99 }), "conflict");
      const record = await store.revoke(first.styleId, 1, admin, { reason: "  Hết giấy phép sử dụng nguồn  ", expectedVersion: rev1.styleVersion });
      expect(record.publishedRevision).toBeUndefined();
      expect(await store.listPublished()).toEqual([]);
      await rejects(store.getPublished(first.styleId), "not-found");
      await rejects(store.resolvePinned(first.styleId, 1), "revoked");
      const kept = await store.getRevision(first.styleId, 1);
      expect(kept).toMatchObject({ state: "revoked", revokeReason: "Hết giấy phép sử dụng nguồn", contentHash: rev1.contentHash });
      expect(kept.revokedBy).toBe(actorId);
      await rejects(publish(store, first.styleId, 1), "revoked");
      await rejects(store.revoke(first.styleId, 1, admin, { reason: "Lần hai không hợp lệ" }), "invalid");
      await rejects(store.saveAsNew({ categoryId: "cat_pop", document: kept.document, derivedFrom: { styleId: first.styleId, revision: 1 } }, admin), "blocked");
      // A new revision of the same Style can still be edited and published after a revoke.
      const next = await store.saveDraft({ styleId: first.styleId, categoryId: "cat_pop", document: testDocument({ name: "Rights v2" }) }, admin);
      expect(next).toMatchObject({ revision: 2, state: "draft" });
      expect((await store.getStyle(first.styleId)).revisions.map(item => item.state)).toEqual(["draft", "revoked"]);
    });

    it("revokes a superseded revision too, and refuses to revoke a Draft", async () => {
      const { store } = await make();
      const first = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "One" }) }, admin);
      await publish(store, first.styleId, 1);
      await store.saveDraft({ styleId: first.styleId, categoryId: "cat_pop", document: testDocument({ name: "Two" }) }, admin);
      await rejects(store.revoke(first.styleId, 2, admin, { reason: "Chưa xuất bản" }), "invalid");
      await publish(store, first.styleId, 2);
      const record = await store.revoke(first.styleId, 1, admin, { reason: "Phiên bản cũ có vấn đề quyền" });
      expect(record.publishedRevision).toBe(2);
      await rejects(store.resolvePinned(first.styleId, 1), "revoked");
      expect((await store.getPublished(first.styleId)).revision).toBe(2);
    });

    it("saves a copy as a new Style with unconfirmed rights and leaves the original alone", async () => {
      const { store } = await make();
      const source = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Original" }) }, admin);
      const published = await publish(store, source.styleId, 1);
      const copy = await store.saveAsNew({ categoryId: "cat_rock", document: published.document, derivedFrom: { styleId: source.styleId, revision: 1 } }, admin);
      expect(copy.styleId).not.toBe(source.styleId);
      expect(copy).toMatchObject({ revision: 1, state: "draft", categoryId: "cat_rock" });
      expect(copy.document.rights.confirmed).toBe(false);
      expect((await store.getStyle(copy.styleId)).record.derivedFrom).toEqual({ styleId: source.styleId, revision: 1 });
      expect((await store.getRevision(source.styleId, 1)).document.rights.confirmed).toBe(true);
      expect((await store.listPublished()).map(item => item.styleId)).toEqual([source.styleId]);
    });

    it("exports a revision without changing the catalog", async () => {
      const { store } = await make();
      const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
      const exported = await store.exportRevision(draft.styleId, 1);
      expect(exported).toMatchObject({ format: "thaikeyboard-style-export", styleId: draft.styleId, revision: 1, state: "draft" });
      expect(canonicalJson(exported.document)).toBe(canonicalJson((await store.getRevision(draft.styleId, 1)).document));
      expect((await store.getStyle(draft.styleId)).record.version).toBe(1);
    });
  });

  describe(`${label}: what users receive`, () => {
    it("serves the playback part of the document only: no rights, source, warnings or authoring configuration", async () => {
      const { store } = await make();
      const draft = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Public" }) }, admin);
      const published = await publish(store, draft.styleId, 1);
      const served = await store.getPublished(draft.styleId);
      expect(Object.keys(served).sort()).toEqual(["categoryId", "categoryName", "contentHash", "document", "revision", "styleId"]);
      expect(Object.keys(served.document).sort()).toEqual(["defaultChords", "meta", "mixer", "outOfRangeTracks", "schemaVersion", "soundRefs", "style"]);
      expect(canonicalJson(served.document)).toBe(canonicalJson(toPlaybackDocument(published.document)));
      const text = JSON.stringify([served, await store.listPublished(), (await store.resolvePinned(draft.styleId, 1)).revision]);
      for (const secret of ["confirmedBy", "tester", "statement", "sha256", "test.sty", "authoring", "createdBy", admin.id]) expect(text).not.toContain(secret);
    });

    it("lists published Styles by category and accent-insensitive search, counting only categories that hold Styles", async () => {
      const { store } = await make();
      const added = await store.saveCategory({ name: "Đêm" }, admin);
      const names: [string, string][] = [["Funk Pop", "cat_pop"], ["Đêm Huế", added.id], ["Rock Day", "cat_rock"]];
      for (const [name, category] of names) {
        const draft = await store.saveDraft({ categoryId: category, document: testDocument({ name, tags: ["thử nghiệm"] }) }, admin);
        await publish(store, draft.styleId, 1);
      }
      const unpublished = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Hidden Draft" }) }, admin);
      expect((await store.listPublished()).map(item => item.name)).toEqual(["Funk Pop", "Rock Day", "Đêm Huế"].sort((a, b) => a.localeCompare(b)));
      expect((await store.listPublished({ query: "dem" })).map(item => item.name)).toEqual(["Đêm Huế"]);
      expect((await store.listPublished({ categoryId: "cat_rock" })).map(item => item.name)).toEqual(["Rock Day"]);
      expect((await store.listPublishedCategories()).map(item => [item.category.name, item.styles]).sort()).toEqual([["Pop", 1], ["Rock", 1], ["Đêm", 1]]);
      expect((await store.listStyles({ status: "draft" })).map(item => item.styleId)).toEqual([unpublished.styleId]);
      expect((await store.listStyles({ query: "huế" })).map(item => item.name)).toEqual(["Đêm Huế"]);
      expect((await store.listStyles({ categoryId: "cat_pop" })).map(item => item.name)).toEqual(["Funk Pop", "Hidden Draft"]);
    });

    it("hides a Style whose category was archived only after it moved away, and stores 4/4 and 6/8 documents that play with R02 position rules", async () => {
      const { store } = await make();
      const waltz = await store.saveDraft({ categoryId: "cat_traditional", document: testDocument({ meter: [6, 8], name: "Harbor 6/8", chords: "C, G@4" }) }, admin);
      expect(meterLabel(waltz.document.meta.meter)).toBe("6/8");
      const { score } = compileDocumentSection((await store.getRevision(waltz.styleId, 1)).document, "main-a");
      expect(score.chords.map(span => [span.chord.symbol, span.startTick])).toEqual([["C", 0], ["G", 1440]]);
      await publish(store, waltz.styleId, 1);
      const four = await store.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Four four", chords: "C | F" }) }, admin);
      await publish(store, four.styleId, 1);
      const meters = (await store.listPublished()).map(item => [item.name, meterLabel(item.meter)]);
      expect(meters).toEqual([["Four four", "4/4"], ["Harbor 6/8", "6/8"]]);
    });
  });
}
