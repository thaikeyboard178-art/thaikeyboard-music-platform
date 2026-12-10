import { expect } from "vitest";
import type { CatalogError } from "./model";
import { admin, testDocument } from "./test-support";
import type { StyleCatalogStore } from "./store";

/**
 * R04 §6. A Draft belongs to the next revision. Its name, category and every other field must stay invisible to users until it is
 * published, and a published revision must never change. The scenario takes any StyleCatalogStore, so the same text runs against the
 * memory backend, the IndexedDB test store (in Chromium) and the server store.
 */
export async function draftNeverLeaksIntoPublishedRevision(catalog: StyleCatalogStore, expectedRejection: (work: Promise<unknown>) => Promise<CatalogError>) {
  // 1. Publish revision 1 in Pop.
  const first = await catalog.saveDraft({ categoryId: "cat_pop", document: testDocument({ name: "Funk Pop" }) }, admin);
  const styleId = first.styleId;
  await catalog.publish(styleId, 1, admin, { acknowledgedWarnings: true });
  // 2-3. Open revision 2 as a Draft and rename it, moving it to Rock.
  await catalog.saveDraft({ styleId, expectedRevision: 1, categoryId: "cat_rock", document: testDocument({ name: "Funk Rock" }) }, admin);

  // 4. The user library still shows revision 1 with its own name and category.
  const shown = await catalog.listPublished();
  expect(shown).toHaveLength(1);
  expect(shown[0]).toMatchObject({ styleId, revision: 1, name: "Funk Pop", categoryId: "cat_pop", categoryName: "Pop" });
  expect(await catalog.listPublished({ categoryId: "cat_rock" })).toHaveLength(0);
  expect(await catalog.listPublished({ categoryId: "cat_pop" })).toHaveLength(1);
  expect(await catalog.listPublished({ query: "Funk Rock" })).toHaveLength(0);
  expect((await catalog.listPublishedCategories()).map(item => [item.category.id, item.styles])).toEqual([["cat_pop", 1]]);
  expect((await catalog.getPublished(styleId)).document.meta.name).toBe("Funk Pop");
  // The category that users see for the published revision is protected from archiving; the Draft's category is not.
  expect((await expectedRejection(catalog.archiveCategory("cat_pop", true, admin))).code).toBe("blocked");
  await expect(catalog.archiveCategory("cat_rock", true, admin)).resolves.toMatchObject({ archived: true });
  await catalog.archiveCategory("cat_rock", false, admin);

  // 5-6. Publishing revision 2 moves the Style to Rock under its new name; revision 1 stays reachable for pinned projects.
  await catalog.publish(styleId, 2, admin, { acknowledgedWarnings: true });
  const after = await catalog.listPublished();
  expect(after).toHaveLength(1);
  expect(after[0]).toMatchObject({ styleId, revision: 2, name: "Funk Rock", categoryId: "cat_rock", categoryName: "Rock" });
  expect((await catalog.listPublishedCategories()).map(item => [item.category.id, item.styles])).toEqual([["cat_rock", 1]]);
  const pinned = await catalog.resolvePinned(styleId, 1);
  expect(pinned.availability).toBe("superseded");
  expect(pinned.revision.document.meta.name).toBe("Funk Pop");
  await expect(catalog.archiveCategory("cat_pop", true, admin)).resolves.toMatchObject({ archived: true });
}
