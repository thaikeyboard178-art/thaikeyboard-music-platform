import type { Actor, CategoryCount, PublicationStatus, PublishedStyle, PublishedSummary, RevisionInfo, StyleCategory, StyleDocument, StyleExport, StyleRecord, StyleRevision, StyleSummary } from "./model";
import type { Issue } from "./validate";

/**
 * The Persistence Contract. The Admin Style Manager and the User Style Library depend on this interface only.
 * Three implementations satisfy the same behaviour (see `conformance.ts`):
 *  - `StyleCatalog` over memory or IndexedDB: the local test store of R03 (never an official store);
 *  - `D1StyleStore` behind the Worker API: the official store (R04);
 *  - `HttpCatalogStore`: the browser side of the Worker API.
 */
export interface StoreEnvironment {
  readonly kind: "local-test" | "server-test" | "production";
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
  /**
   * The Style version token the editor received when it opened or last saved the Style. It changes on EVERY write, so it also detects
   * a second editor that changed the same Draft. The server API refuses to update an existing Style without it.
   */
  readonly expectedVersion?: number;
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
  /** Publishing exactly what the administrator reviewed: a Draft that changed since is refused. */
  readonly expectedVersion?: number;
}

export interface VersionGuard {
  readonly expectedVersion?: number;
}

export interface RevokeInput extends VersionGuard {
  /** Why the revision may no longer be served. Kept in the audit. */
  readonly reason: string;
}

export interface CategoryInput extends VersionGuard {
  readonly id?: string;
  readonly name: string;
  readonly description?: string;
}

export interface StyleDetail {
  readonly record: StyleRecord;
  readonly status: PublicationStatus;
  /** Newest first. Metadata only: open one revision with `getRevision` to read its document. */
  readonly revisions: readonly RevisionInfo[];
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
  readonly revision: PublishedStyle;
  /** `current` is the revision users see now. The others still play for projects that pinned them. A revoked revision is never returned. */
  readonly availability: "current" | "superseded" | "withdrawn";
}

export interface AdminCatalogStore {
  readonly environment: StoreEnvironment;
  listCategories(options?: { includeArchived?: boolean }): Promise<readonly StyleCategory[]>;
  saveCategory(input: CategoryInput, actor: Actor): Promise<StyleCategory>;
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
  /** Soft withdrawal: the Style leaves the library, projects that pinned the revision keep playing. NOT a rights measure. */
  unpublish(styleId: string, actor: Actor, options?: VersionGuard): Promise<StyleRecord>;
  /**
   * Hard Revoke, for rights or security incidents. The server never serves the revision again, not even to a project that pinned it.
   * Data, history and audit stay. It does not and cannot recall copies already downloaded to a user's device.
   */
  revoke(styleId: string, revision: number, actor: Actor, input: RevokeInput): Promise<StyleRecord>;
  saveAsNew(input: SaveAsNewInput, actor: Actor): Promise<StyleRevision>;
  /** Download only. It never changes the catalog and is not a save to the library. */
  exportRevision(styleId: string, revision: number): Promise<StyleExport>;
}

export interface UserCatalogStore {
  readonly environment: StoreEnvironment;
  /** Only categories that hold at least one published Style. */
  listPublishedCategories(): Promise<readonly CategoryCount[]>;
  listPublished(filter?: PublishedFilter): Promise<readonly PublishedSummary[]>;
  getPublished(styleId: string): Promise<PublishedStyle>;
  resolvePinned(styleId: string, revision: number): Promise<PinnedStyle>;
}

export type StyleCatalogStore = AdminCatalogStore & UserCatalogStore;
