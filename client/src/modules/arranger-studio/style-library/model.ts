import type { StudioSectionType, StudioStyle, TrackMix } from "../model";
import type { SffTrackSettings } from "../sff-style";

/**
 * Style Library data model (R03).
 *
 * Three different version numbers exist and must never be confused:
 *  - Style ID: the stable identity of a Style across all of its revisions (`sty_…`).
 *  - Style Revision: an integer counted per Style. A published revision is immutable.
 *  - Schema Version: the format of the stored document (`StyleDocument.schemaVersion`), and, nested inside it,
 *    the engine's own Style format (`StudioStyle.schemaVersion`). Neither changes when content changes.
 */
export const styleDocumentSchemaVersion = 1;

export type RevisionState = "draft" | "published" | "superseded" | "withdrawn" | "revoked";
/** The Publication Status of a Style as a whole. */
export type PublicationStatus = "draft" | "published" | "unpublished";

export interface Actor {
  readonly id: string;
  readonly name: string;
}

export interface StyleCategory {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  /** Position in the library. Lower comes first. */
  readonly order: number;
  /** Archived categories cannot receive new Styles and are hidden from the user library. */
  readonly archived: boolean;
  /** Concurrency token. Every change to the category increments it. */
  readonly version: number;
}

export const rightsBases = ["original", "licensed", "public-domain", "permission"] as const;
export type RightsBasis = (typeof rightsBases)[number];

export interface RightsInfo {
  /** `null` until an administrator states how the project may use the source. */
  readonly basis: RightsBasis | null;
  readonly statement: string;
  /** The administrator confirms the statement. Publishing needs it. */
  readonly confirmed: boolean;
  readonly confirmedBy?: string;
  readonly confirmedAt?: string;
}

export interface SourceInfo {
  readonly kind: "yamaha-sff" | "native";
  readonly format?: string;
  readonly fileName?: string;
  readonly sha256?: string;
  readonly importedAt?: string;
}

export interface SoundRef {
  readonly packId: string;
  readonly packRevision: string;
  readonly instrumentId: string;
  readonly instrumentRevision: string;
  readonly trackIds: readonly string[];
}

/** Everything the editor needs to reopen a Style when the original source file is still available. */
export interface AuthoringConfig {
  readonly sourceSha256: string;
  readonly sections: Readonly<Partial<Record<StudioSectionType, string>>>;
  readonly tracks: Readonly<Record<string, SffTrackSettings>>;
}

export interface StyleMeta {
  readonly name: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly defaultTempoBpm: number;
  readonly meter: { readonly numerator: number; readonly denominator: number };
}

/**
 * The self-contained payload of one revision. `style` is the normalized engine Style: the engine plays it
 * without the original Yamaha file, CASM, bank/program numbers or any mapping registry.
 */
export interface StyleDocument {
  readonly schemaVersion: typeof styleDocumentSchemaVersion;
  readonly meta: StyleMeta;
  readonly style: StudioStyle;
  readonly mixer: { readonly masterGainDb: number; readonly tracks: Readonly<Record<string, TrackMix>> };
  /** Progression text written in the unit of the Style's own time signature. */
  readonly defaultChords: string;
  readonly soundRefs: readonly SoundRef[];
  readonly source: SourceInfo;
  readonly rights: RightsInfo;
  /** Importer and compiler messages. Nothing is dropped silently: unsupported tracks and rules stay listed here. */
  readonly warnings: readonly string[];
  readonly authoring?: AuthoringConfig;
}

export interface StyleRecord {
  readonly id: string;
  readonly createdAt: string;
  readonly createdBy: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
  readonly derivedFrom?: { readonly styleId: string; readonly revision: number };
  readonly latestRevision: number;
  /** The revision users see. Absent when the Style is a draft, unpublished or revoked. */
  readonly publishedRevision?: number;
  readonly everPublished: boolean;
  /**
   * Concurrency token of the whole Style. Every change (draft edit, publish, unpublish, revoke) increments it, so two editors that
   * both started from the same version cannot both write, even when they stay inside the same revision.
   * The category is deliberately NOT stored here: it belongs to each revision (see StoredRevision.categoryId).
   */
  readonly version: number;
}

/** What a store persists for one revision. The category, name and every other field belong to the revision, never to the Style. */
export interface StoredRevision {
  readonly styleId: string;
  readonly revision: number;
  readonly state: RevisionState;
  /** The category this revision is (or will be) listed under. A draft may differ from the published revision before it is published. */
  readonly categoryId: string;
  readonly document: StyleDocument;
  readonly createdAt: string;
  readonly createdBy: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
  /** SHA-256 of the canonical document. Present once the revision has been published. */
  readonly contentHash?: string;
  readonly publishedAt?: string;
  readonly publishedBy?: string;
  readonly withdrawnAt?: string;
  readonly withdrawnBy?: string;
  /** Hard Revoke: the server never serves this revision again. Data and history are kept. */
  readonly revokedAt?: string;
  readonly revokedBy?: string;
  readonly revokeReason?: string;
}

/** A revision as an administrator receives it: the stored fields plus the concurrency token of its Style at the time of reading. */
export interface StyleRevision extends StoredRevision {
  readonly styleVersion: number;
}

/** Revision metadata without the document. Lists and histories use it so they do not carry every document. */
export interface RevisionInfo {
  readonly styleId: string;
  readonly revision: number;
  readonly state: RevisionState;
  readonly categoryId: string;
  readonly name: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly defaultTempoBpm: number;
  readonly meter: StyleMeta["meter"];
  /** Sections that hold data, in playing order. */
  readonly filledSections: readonly StudioSectionType[];
  readonly rightsConfirmed: boolean;
  readonly warningCount: number;
  readonly documentBytes: number;
  readonly createdAt: string;
  readonly createdBy: string;
  readonly updatedAt: string;
  readonly updatedBy: string;
  readonly contentHash?: string;
  readonly publishedAt?: string;
  readonly publishedBy?: string;
  readonly withdrawnAt?: string;
  readonly withdrawnBy?: string;
  readonly revokedAt?: string;
  readonly revokedBy?: string;
  readonly revokeReason?: string;
}

/**
 * The part of a document that a user's Arranger Studio needs to play a Style. Source file names and hashes, rights statements, who
 * confirmed them, importer warnings and the authoring configuration are internal and never leave the administrator API.
 */
export interface PlaybackDocument {
  readonly schemaVersion: StyleDocument["schemaVersion"];
  readonly meta: StyleMeta;
  readonly style: StudioStyle;
  readonly mixer: StyleDocument["mixer"];
  readonly defaultChords: string;
  readonly soundRefs: readonly SoundRef[];
  /** Track IDs for which the administrator allowed sample interpolation outside the instrument's range. The player applies the same policy. */
  readonly outOfRangeTracks: readonly string[];
}

export function toPlaybackDocument(document: StyleDocument): PlaybackDocument {
  const { schemaVersion, meta, style, mixer, defaultChords, soundRefs, authoring } = document;
  const outOfRangeTracks = Object.entries(authoring?.tracks ?? {}).filter(([, track]) => track.allowOutOfRange === true).map(([id]) => id).sort();
  return { schemaVersion, meta, style, mixer, defaultChords, soundRefs, outOfRangeTracks };
}

/** What a member receives for one published (or pinned) revision. No creator, no timestamps of editing, no rights text. */
export interface PublishedStyle {
  readonly styleId: string;
  readonly revision: number;
  readonly contentHash: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly document: PlaybackDocument;
}

export interface AuditEntry {
  readonly at: string;
  readonly actor: string;
  readonly action: "category.create" | "category.update" | "category.reorder" | "category.archive" | "style.draft" | "style.publish" |
    "style.unpublish" | "style.revoke" | "style.save-as" | "style.export" | "backup.export" | "backup.restore";
  readonly target: string;
}

export interface CatalogState {
  /** Counter for optimistic concurrency of the whole snapshot. */
  readonly version: number;
  readonly seeded: boolean;
  readonly categories: readonly StyleCategory[];
  readonly styles: Readonly<Record<string, StyleRecord>>;
  readonly revisions: Readonly<Record<string, StoredRevision>>;
  readonly audit: readonly AuditEntry[];
}

export const emptyCatalog: CatalogState = { version: 0, seeded: false, categories: [], styles: {}, revisions: {}, audit: [] };

export const revisionKey = (styleId: string, revision: number) => `${styleId}@${revision}`;

/** Initial categories. They are stored data: administrators can add, rename, reorder or archive them. */
export const initialCategories: readonly Pick<StyleCategory, "id" | "name">[] = [
  { id: "cat_pop", name: "Pop" }, { id: "cat_ballad", name: "Ballad" }, { id: "cat_rock", name: "Rock" },
  { id: "cat_latin", name: "Latin" }, { id: "cat_jazz", name: "Jazz" }, { id: "cat_dance", name: "Dance" },
  { id: "cat_country", name: "Country" }, { id: "cat_waltz", name: "Waltz" }, { id: "cat_traditional", name: "Traditional" },
];

export interface StyleSummary {
  readonly styleId: string;
  /** Name and category of the LATEST revision: what the administrator is working on. */
  readonly name: string;
  readonly categoryId: string;
  /** The category users see for the published revision. Absent when nothing is published. */
  readonly publishedCategoryId?: string;
  readonly status: PublicationStatus;
  readonly latestRevision: number;
  readonly latestState: RevisionState;
  readonly publishedRevision?: number;
  readonly defaultTempoBpm: number;
  readonly meter: StyleMeta["meter"];
  readonly tags: readonly string[];
  readonly updatedAt: string;
  readonly version: number;
}

export interface PublishedSummary {
  readonly styleId: string;
  readonly revision: number;
  readonly name: string;
  readonly description: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly tags: readonly string[];
  readonly defaultTempoBpm: number;
  readonly meter: StyleMeta["meter"];
  readonly contentHash: string;
}

export interface CategoryCount {
  readonly category: StyleCategory;
  readonly styles: number;
}

export interface StyleExport {
  readonly format: "thaikeyboard-style-export";
  readonly exportVersion: 1;
  /** `null` while the Style has never been saved to the library. */
  readonly styleId: string | null;
  readonly revision: number | null;
  readonly state: RevisionState | "unsaved";
  readonly exportedAt: string;
  readonly document: StyleDocument;
}

export function publicationStatus(record: StyleRecord): PublicationStatus {
  return record.publishedRevision !== undefined ? "published" : record.everPublished ? "unpublished" : "draft";
}

export type CatalogErrorCode = "not-found" | "conflict" | "invalid" | "immutable" | "blocked" | "revoked" | "unauthenticated" | "forbidden" |
  "precondition" | "rate" | "too-large" | "unavailable";

export class CatalogError extends Error {
  constructor(readonly code: CatalogErrorCode, message: string, readonly issues: readonly string[] = []) {
    super(message);
    this.name = "CatalogError";
  }
}

/** A stable text form for hashing and equality. Object keys are sorted; arrays keep their order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0);
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
