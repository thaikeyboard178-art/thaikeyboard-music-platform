import { describe, it } from "vitest";
import { MemoryBackend } from "./backends";
import { StyleCatalog } from "./catalog";
import { draftNeverLeaksIntoPublishedRevision } from "./isolation-scenario";
import type { CatalogError } from "./model";
import { testLibrary } from "./test-support";

const rejection = async (work: Promise<unknown>) => {
  try { await work; } catch (error) { return error as CatalogError; }
  throw new Error("Expected the call to be rejected.");
};

describe("Draft metadata never leaks into the published revision (R04 §6)", () => {
  it("holds on the memory backend", async () => {
    const catalog = new StyleCatalog(new MemoryBackend(), testLibrary);
    await draftNeverLeaksIntoPublishedRevision(catalog, rejection);
  });
});
