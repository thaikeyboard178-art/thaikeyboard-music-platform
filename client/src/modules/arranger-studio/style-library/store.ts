import type { Actor, CategoryCount, PublicationStatus, PublishedSummary, StyleCategory, StyleDocument, StyleExport, StyleRecord, StyleRevision, StyleSummary } from "./model";
import type { Issue } from "./validate";

/**
 * The Persistence Contract. The Admin Style Manager and the User Style Library depend on this interface only.
 * R03 ships a local test implementation (`StyleCatalog` over memory or IndexedDB). The production implementation
 * (Worker + D1, see docs/arranger-studio/style-library-architecture.md) must satisfy the same behaviour.
 */
export interface StoreEnvironment {
  readonly kind: "local-test" | "production";
  /** What the user interface must say about where data lives. */
  readonly label: string;
  /** Test stores say plainly that nothing reaches a server. */
  readonly savesToServer: boolean;
}

export interface SaveDraftInput {
  /** Omit to create a new Style. */
  readonly styleId?: string;
  /** The revision the editor started from. A different latest revision means someone else saved meanwhile. */
  readonly expectedRevision?: number;
  readonly categoryId: string;
  readonly document: StyleDocument;
}

export interface SaveAsNewInput {
  readonly categoryId: string;
  readonly document: StyleDocument;
  readonly derivedFrom?: { readonly styleId: string; readonly revision: number };
}

export interface PublishOptions {
  /** Import warnings never block silently. An administrator confirms having read them. */
  readonly acknowledgedWarnings?: boolean;
}

export interface StyleDetail {
  readonly record: StyleRecord;
  readonly status: PublicationStatus;
  /** Newest first. */
  readonly revisions: readonly StyleRevision[];
}

export interface AdminFilter {
  readonly categoryId?: string;
  readonly status?: PublicationStatus;
  readonly query?: string;
}

export interface PublishedFilter {
  readonly categoryId?: string;
  readonly query?: string;
}

/** What a project that pinned `styleId@revision` receives. */
export interface PinnedStyle {
  readonly revision: StyleRevision;
  /** `current` is the revision users see now. The others still play for projects that pinned them. */
  readonly availability: "current" | "superseded" | "withdrawn";
}

export interface AdminCatalogStore {
  readonly environment: StoreEnvironment;
  listCategories(options?: { includeArchived?: boolean }): Promise<readonly StyleCategory[]>;
  saveCategory(input: { id?: string; name: string; description?: string }, actor: Actor): Promise<StyleCategory>;
  reorderCategories(ids: readonly string[], actor: Actor): Promise<readonly StyleCategory[]>;
  archiveCategory(id: string, archived: boolean, actor: Actor): Promise<StyleCategory>;

  listStyles(filter?: AdminFilter): Promise<readonly StyleSummary[]>;
  getStyle(styleId: string): Promise<StyleDetail>;
  getRevision(styleId: string, revision: number): Promise<StyleRevision>;
  /** Issues that would block publishing the stored revision. Reads only. */
  checkPublish(styleId: string, revision: number): Promise<readonly Issue[]>;
  /** Validates a document before it is stored. Reads only. */
  preflight(categoryId: string, document: StyleDocument): Promise<{ readonly draft: readonly Issue[]; readonly publish: readonly Issue[] }>;

  saveDraft(input: SaveDraftInput, actor: Actor): Promise<StyleRevision>;
  publish(styleId: string, revision: number, actor: Actor, options?: PublishOptions): Promise<StyleRevision>;
  unpublish(styleId: string, actor: Actor): Promise<StyleRecord>;
  saveAsNew(input: SaveAsNewInput, actor: Actor): Promise<StyleRevision>;
  /** Download only. It never changes the catalog and is not a save to the library. */
  exportRevision(styleId: string, revision: number): Promise<StyleExport>;
}

export interface UserCatalogStore {
  readonly environment: StoreEnvironment;
  /** Only categories that hold at least one published Style. */
  listPublishedCategories(): Promise<readonly CategoryCount[]>;
  listPublished(filter?: PublishedFilter): Promise<readonly PublishedSummary[]>;
  getPublished(styleId: string): Promise<StyleRevision>;
  resolvePinned(styleId: string, revision: number): Promise<PinnedStyle>;
}

export type StyleCatalogStore = AdminCatalogStore & UserCatalogStore;
