import { describe, expect, it } from "vitest";
import { MemoryBackend } from "./backends";
import { StyleCatalog } from "./catalog";
import { compileDocumentSection, describeSections, meterLabel } from "./document";
import { CatalogError, canonicalJson, initialCategories, sha256Hex, toPlaybackDocument } from "./model";
import { admin, confirmedRights, testDocument, testLibrary, unconfirmedRights } from "./test-support";
import { validateDraft, validatePublish } from "./validate";

function setup(library = testLibrary) {
  const backend = new MemoryBackend();
  let tick = 0;
  const catalog = new StyleCatalog(backend, library, { now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString() });
  return { backend, catalog };
}

const rejection = async (work: Promise<unknown>) => {
  try { await work; } catch (error) { return error as CatalogError; }
  throw new Error("Expected the call to be rejected.");
};

describe("Style categories are data, not constants", () => {
  it("seeds the initial categories once and lets an administrator add, rename, reorder and archive them", async () => {
    const { catalog } = setup();
    expect((await catalog.listCategories()).map(category => category.name)).toEqual(initialCategories.map(category => category.name));
    const created = await catalog.saveCategory({ name: "Bossa" }, admin);
    expect((await catalog.listCategories()).at(-1)).toMatchObject({ id: created.id, name: "Bossa", order: 9 });
    await catalog.saveCategory({ id: "cat_pop", name: "Pop / Rock nhẹ" }, admin);
    const names = (await catalog.listCategories()).map(category => category.name);
    expect(names[0]).toBe("Pop / Rock nhẹ");
    await catalog.reorderCategories([created.id, "cat_jazz"], admin);
    expect((await catalog.listCategories()).slice(0, 3).map(category => category.name)).toEqual(["Bossa", "Jazz", "Pop / Rock nhẹ"]);
    await catalog.archiveCategory("cat_country", true, admin);
    expect((await catalog.listCategories()).some(category => category.id === "cat_country")).toBe(false);
    expect((await catalog.listCategories({ includeArchived: true })).some(category => category.id === "cat_country")).toBe(true);
  });

  it("does not seed again after an administrator removed or renamed a category", async () => {
    const { catalog, backend } = setup();
    await catalog.saveCategory({ id: "cat_pop", name: "Pop mới" }, admin);
    const second = new StyleCatalog(backend, testLibrary);
    expect((await second.listCategories()).find(category => category.id === "cat_pop")?.name).toBe("Pop mới");
    expect((await second.listCategories())).toHaveLength(initialCategories.length);
  });

  it("rejects duplicate names, unknown categories and archiving a category that still has a published Style", async () => {
    const { catalog } = setup();
    expect((await rejection(catalog.saveCategory({ name: " pop " }, admin))).code).toBe("invalid");
    expect((await rejection(catalog.saveCategory({ id: "cat_missing", name: "X" }, admin))).code).toBe("not-found");
    const draft = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    await catalog.publish(draft.styleId, 1, admin, { acknowledgedWarnings: true });
    expect((await rejection(catalog.archiveCategory("cat_pop", true, admin))).code).toBe("blocked");
    await catalog.unpublish(draft.styleId, admin);
    await expect(catalog.archiveCategory("cat_pop", true, admin)).resolves.toMatchObject({ archived: true });
  });
});

describe("Draft: create, save, reload and reopen", () => {
  it("creates a Style with its own ID and revision 1, aligned with the engine Style, and keeps it hidden from users", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_waltz", document: testDocument({ name: "  Lantern Test  " }) }, admin);
    expect(saved).toMatchObject({ revision: 1, state: "draft", createdBy: admin.id });
    expect(saved.styleId).toMatch(/^sty_[0-9a-f]{12}$/);
    expect(saved.document.style).toMatchObject({ id: saved.styleId, revision: "1", title: "Lantern Test", schemaVersion: 2 });
    expect(saved.document.meta.name).toBe("Lantern Test");
    expect(saved.document.schemaVersion).toBe(1);
    expect(await catalog.listPublished()).toEqual([]);
    expect(await catalog.listPublishedCategories()).toEqual([]);
    expect((await rejection(catalog.getPublished(saved.styleId))).code).toBe("not-found");
    expect(await catalog.listStyles()).toEqual([expect.objectContaining({ styleId: saved.styleId, status: "draft", categoryId: "cat_waltz" })]);
  });

  it("reopens from a fresh catalog on the same storage and plays without the source file", async () => {
    const { catalog, backend } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ chords: "C | F | G | C" }) }, admin);
    const reopened = await new StyleCatalog(backend, testLibrary).getRevision(saved.styleId, 1);
    expect(reopened.document).toEqual(saved.document);
    const sections = describeSections(reopened.document.style);
    expect(sections.filter(section => !section.empty).map(section => section.id)).toEqual(["main-a", "main-b"]);
    expect(sections.filter(section => section.empty).map(section => section.id)).toEqual(["intro", "fill-a", "fill-b", "outro"]);
    const { score } = compileDocumentSection(reopened.document, "main-a");
    expect(score.events.length).toBeGreaterThan(0);
    expect(score.tempoBpm).toBe(100);
    expect(reopened.document.authoring).toBeUndefined();
  });

  it("overwrites an open draft in place and opens revision 2 only after the previous revision is frozen", async () => {
    const { catalog } = setup();
    const first = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "A" }) }, admin);
    const again = await catalog.saveDraft({ styleId: first.styleId, expectedRevision: 1, categoryId: "cat_rock", document: testDocument({ name: "A2" }) }, admin);
    expect(again).toMatchObject({ revision: 1, state: "draft", createdAt: first.createdAt });
    expect((await catalog.getStyle(first.styleId)).revisions).toHaveLength(1);
    expect((await catalog.listStyles())[0]).toMatchObject({ name: "A2", categoryId: "cat_rock" });
  });

  it("rejects an invalid draft with every problem listed and stores nothing", async () => {
    const { catalog, backend } = setup();
    const document = testDocument();
    const broken = { ...document, meta: { ...document.meta, name: " ", defaultTempoBpm: 900, meter: { numerator: 3, denominator: 4 } } };
    const error = await rejection(catalog.saveDraft({ categoryId: "cat_missing", document: broken }, admin));
    expect(error.code).toBe("invalid");
    expect(error.issues).toHaveLength(4);
    expect((await backend.load()).version).toBe(0);
    expect(validateDraft(document, "cat_pop", (await catalog.listCategories())).filter(issue => issue.severity === "error")).toEqual([]);
  });

  it("detects a save based on an older revision", async () => {
    const { catalog } = setup();
    const first = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    await catalog.publish(first.styleId, 1, admin, { acknowledgedWarnings: true });
    await catalog.saveDraft({ styleId: first.styleId, expectedRevision: 1, categoryId: "cat_pop", document: testDocument({ name: "Next" }) }, admin);
    const stale = await rejection(catalog.saveDraft({ styleId: first.styleId, expectedRevision: 1, categoryId: "cat_pop", document: testDocument({ name: "Stale" }) }, admin));
    expect(stale.code).toBe("conflict");
  });

  it("rejects a snapshot write that is based on an older version of the storage", async () => {
    const { catalog, backend } = setup();
    await catalog.saveCategory({ name: "Một" }, admin);
    const loaded = await backend.load();
    await catalog.saveCategory({ name: "Hai" }, admin);
    await expect(backend.save(loaded, loaded.version)).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("Publish gate", () => {
  it("blocks publishing when rights are unconfirmed, and lists every blocking reason", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ rights: unconfirmedRights }) }, admin);
    const issues = await catalog.checkPublish(saved.styleId, 1);
    expect(issues.filter(issue => issue.code === "rights")).toHaveLength(2);
    const error = await rejection(catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true }));
    expect(error).toMatchObject({ code: "blocked" });
    expect(error.issues.join(" ")).toContain("căn cứ quyền");
    expect(await catalog.listPublished()).toEqual([]);
    expect((await catalog.getStyle(saved.styleId)).revisions[0]).toMatchObject({ state: "draft" });
  });

  it("blocks a Style with no playable Main section and flags empty sections as warnings", async () => {
    const { catalog } = setup();
    const onlyFill = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ sections: { "fill-a": "Main A" } }) }, admin);
    expect((await catalog.checkPublish(onlyFill.styleId, 1)).filter(issue => issue.severity === "error").map(issue => issue.code)).toContain("sections");
    const ok = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Hai section" }) }, admin);
    const warnings = (await catalog.checkPublish(ok.styleId, 1)).filter(issue => issue.code === "empty-section").map(issue => issue.message);
    expect(warnings).toEqual(["Intro chưa có dữ liệu.", "Fill A chưa có dữ liệu.", "Fill B chưa có dữ liệu.", "Outro chưa có dữ liệu."]);
  });

  it("requires acknowledgement of import warnings before publishing; nothing is dropped silently", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ warnings: ["Main A · 0:10: chưa phát CC74."] }) }, admin);
    expect(saved.document.warnings).toEqual(["Main A · 0:10: chưa phát CC74."]);
    const error = await rejection(catalog.publish(saved.styleId, 1, admin));
    expect(error.code).toBe("blocked");
    expect(error.issues).toEqual(["1 cảnh báo chưa được xác nhận."]);
    const published = await catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true });
    expect(published.document.warnings).toEqual(["Main A · 0:10: chưa phát CC74."]);
  });

  it("blocks an instrument whose Sound Library revision changed, and an instrument the library does not have", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    const bumped = { ...testLibrary, instruments: testLibrary.instruments.map(item => ({ ...item, revision: `${item.revision}-next` })) };
    const stale = validatePublish((await catalog.getRevision(saved.styleId, 1)).document, "cat_pop", await catalog.listCategories(), bumped);
    expect(stale.some(issue => issue.code === "instrument" && issue.message.includes("đã đổi phiên bản"))).toBe(true);
    const missing = { ...testLibrary, instruments: testLibrary.instruments.filter(item => item.id !== "guitar") };
    expect(validatePublish((await catalog.getRevision(saved.styleId, 1)).document, "cat_pop", await catalog.listCategories(), missing)
      .some(issue => issue.code === "instrument" && issue.message.includes("không có trong Sound Library"))).toBe(true);
    const otherPack = { ...testLibrary, ref: { id: "core-sound-library", revision: "2" } };
    expect(validatePublish((await catalog.getRevision(saved.styleId, 1)).document, "cat_pop", await catalog.listCategories(), otherPack)
      .some(issue => issue.code === "sound-pack")).toBe(true);
  });

  it("publishes a valid Style, freezes it with a content hash and shows it to users", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_ballad", document: testDocument({ name: "Ballad Test", tags: ["slow"] }) }, admin);
    const published = await catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true });
    expect(published).toMatchObject({ state: "published", publishedBy: admin.id });
    expect(published.contentHash).toBe(await sha256Hex(canonicalJson(published.document)));
    expect(await catalog.listPublished()).toEqual([expect.objectContaining({ styleId: saved.styleId, revision: 1, name: "Ballad Test", categoryName: "Ballad", defaultTempoBpm: 100, tags: ["slow"] })]);
    expect((await catalog.listPublishedCategories()).map(item => [item.category.name, item.styles])).toEqual([["Ballad", 1]]);
    expect((await catalog.getPublished(saved.styleId)).revision).toBe(1);
    expect((await catalog.getStyle(saved.styleId)).status).toBe("published");
  });
});

describe("Revisions never change under users", () => {
  it("keeps the published revision intact while a newer draft is edited, then supersedes it on publish", async () => {
    const { catalog, backend } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Funk" }) }, admin);
    const v1 = await catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true });
    const before = canonicalJson((await backend.load()).revisions[`${saved.styleId}@1`]);
    const draft2 = await catalog.saveDraft({ styleId: saved.styleId, expectedRevision: 1, categoryId: "cat_pop", document: testDocument({ name: "Funk v2", tempo: 120, chords: "Am | G" }) }, admin);
    expect(draft2).toMatchObject({ revision: 2, state: "draft" });
    expect(draft2.document.style).toMatchObject({ id: saved.styleId, revision: "2" });
    await catalog.saveDraft({ styleId: saved.styleId, expectedRevision: 2, categoryId: "cat_pop", document: testDocument({ name: "Funk v2b", tempo: 121 }) }, admin);
    expect(canonicalJson((await backend.load()).revisions[`${saved.styleId}@1`])).toBe(before);
    expect((await catalog.listPublished())[0]).toMatchObject({ name: "Funk", revision: 1, defaultTempoBpm: 100, contentHash: v1.contentHash });
    expect((await catalog.getPublished(saved.styleId)).document.meta.name).toBe("Funk");
    expect((await catalog.getStyle(saved.styleId)).revisions.map(item => [item.revision, item.state])).toEqual([[2, "draft"], [1, "published"]]);

    await catalog.publish(saved.styleId, 2, admin, { acknowledgedWarnings: true });
    expect((await catalog.listPublished())[0]).toMatchObject({ name: "Funk v2b", revision: 2, defaultTempoBpm: 121 });
    expect((await catalog.getStyle(saved.styleId)).revisions.map(item => [item.revision, item.state])).toEqual([[2, "published"], [1, "superseded"]]);
    const pinned = await catalog.resolvePinned(saved.styleId, 1);
    expect(pinned.availability).toBe("superseded");
    expect(pinned.revision.contentHash).toBe(v1.contentHash);
    // R04 §8: members receive the playback document, not the administrator's (rights, source file, warnings, authoring are internal).
    expect(canonicalJson(pinned.revision.document)).toBe(canonicalJson(toPlaybackDocument(v1.document)));
    expect((await rejection(catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true }))).code).toBe("immutable");
  });

  it("never resolves a draft revision for a project pin", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    expect((await rejection(catalog.resolvePinned(saved.styleId, 1))).code).toBe("not-found");
  });
});

describe("Unpublish", () => {
  it("removes the Style from the user catalog but keeps data, history and pinned playback", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    const published = await catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true });
    const record = await catalog.unpublish(saved.styleId, admin);
    expect(record.publishedRevision).toBeUndefined();
    expect(await catalog.listPublished()).toEqual([]);
    expect(await catalog.listPublishedCategories()).toEqual([]);
    expect((await rejection(catalog.getPublished(saved.styleId))).code).toBe("not-found");
    const detail = await catalog.getStyle(saved.styleId);
    expect(detail.status).toBe("unpublished");
    expect(detail.revisions[0]).toMatchObject({ state: "withdrawn", withdrawnBy: admin.id, contentHash: published.contentHash });
    expect((await catalog.resolvePinned(saved.styleId, 1)).availability).toBe("withdrawn");
    expect((await rejection(catalog.unpublish(saved.styleId, admin))).code).toBe("invalid");
  });

  it("republishes the same withdrawn revision with an identical hash, and a newer draft is untouched by unpublish", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    const first = await catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true });
    await catalog.saveDraft({ styleId: saved.styleId, expectedRevision: 1, categoryId: "cat_pop", document: testDocument({ name: "Draft 2" }) }, admin);
    await catalog.unpublish(saved.styleId, admin);
    expect((await catalog.getStyle(saved.styleId)).revisions.map(item => item.state)).toEqual(["draft", "withdrawn"]);
    const again = await catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true });
    expect(again.contentHash).toBe(first.contentHash);
    expect(again.withdrawnAt).toBeUndefined();
    expect((await catalog.listPublished())[0]).toMatchObject({ revision: 1 });
  });
});

describe("Save As New and Export", () => {
  it("creates an independent Style with its own ID, remembers its origin and asks for rights again", async () => {
    const { catalog } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Original" }) }, admin);
    const published = await catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true });
    const copy = await catalog.saveAsNew({ categoryId: "cat_rock", document: { ...published.document, meta: { ...published.document.meta, name: "Bản sao" } }, derivedFrom: { styleId: saved.styleId, revision: 1 } }, admin);
    expect(copy.styleId).not.toBe(saved.styleId);
    expect(copy).toMatchObject({ revision: 1, state: "draft" });
    expect(copy.document.style.id).toBe(copy.styleId);
    expect(copy.document.rights.confirmed).toBe(false);
    expect(copy.document.rights.confirmedBy).toBeUndefined();
    expect((await catalog.getStyle(copy.styleId)).record.derivedFrom).toEqual({ styleId: saved.styleId, revision: 1 });
    expect((await catalog.getPublished(saved.styleId)).document.meta.name).toBe("Original");
    expect((await catalog.checkPublish(copy.styleId, 1)).filter(issue => issue.code === "rights").length).toBeGreaterThan(0);
    expect((await catalog.listPublished()).map(item => item.name)).toEqual(["Original"]);
  });

  it("exports without touching the catalog", async () => {
    const { catalog, backend } = setup();
    const saved = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument() }, admin);
    const before = canonicalJson(await backend.load());
    const exported = await catalog.exportRevision(saved.styleId, 1);
    expect(exported).toMatchObject({ format: "thaikeyboard-style-export", exportVersion: 1, styleId: saved.styleId, revision: 1, state: "draft" });
    expect(exported.document).toEqual(saved.document);
    expect(canonicalJson(await backend.load())).toBe(before);
  });
});

describe("Search and compound meters", () => {
  it("finds published Styles by name, tag or description, ignoring case and Vietnamese diacritics", async () => {
    const { catalog } = setup();
    const a = await catalog.saveDraft({ categoryId: "cat_waltz", document: testDocument({ name: "Đêm Trăng", tags: ["valse"] }) }, admin);
    const b = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Funk Pop", tags: ["groove"] }) }, admin);
    for (const item of [a, b]) await catalog.publish(item.styleId, 1, admin, { acknowledgedWarnings: true });
    expect((await catalog.listPublished({ query: "dem trang" })).map(item => item.name)).toEqual(["Đêm Trăng"]);
    expect((await catalog.listPublished({ query: "GROOVE" })).map(item => item.name)).toEqual(["Funk Pop"]);
    expect((await catalog.listPublished({ categoryId: "cat_waltz" })).map(item => item.name)).toEqual(["Đêm Trăng"]);
    expect((await catalog.listStyles({ query: "funk", status: "published" })).map(item => item.name)).toEqual(["Funk Pop"]);
  });

  it("stores a 6/8 Style and plays it with R02 position rules from the document alone", async () => {
    const { catalog } = setup();
    const document = testDocument({ meter: [6, 8], name: "Harbor 6/8", chords: "C, G@4" });
    expect(meterLabel(document.meta.meter)).toBe("6/8");
    const saved = await catalog.saveDraft({ categoryId: "cat_traditional", document }, admin);
    const { score } = compileDocumentSection((await catalog.getRevision(saved.styleId, 1)).document, "main-a");
    expect(score.chords.map(span => [span.chord.symbol, span.startTick])).toEqual([["C", 0], ["G", 1440]]);
    await expect(catalog.publish(saved.styleId, 1, admin, { acknowledgedWarnings: true })).resolves.toMatchObject({ state: "published" });
  });

  it("reports the document size advisory instead of failing silently", () => {
    const document = testDocument();
    const padding = "x".repeat(1_600_000);
    const issues = validateDraft({ ...document, warnings: [padding] }, "cat_pop", initialCategories.map((item, order) => ({ ...item, order, archived: false })));
    expect(issues).toEqual([expect.objectContaining({ severity: "warning", code: "size" })]);
    expect(confirmedRights.confirmed).toBe(true);
  });
});
