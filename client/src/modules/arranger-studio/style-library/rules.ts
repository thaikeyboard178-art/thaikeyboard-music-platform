import type { SffTrackSettings } from "../sff-style";
import { canonicalJson, toPlaybackDocument, type CategoryCount, type PlaybackDocument, type PublishedStyle, type PublishedSummary, type RevisionInfo, type RevisionState, type StoredRevision, type StyleCategory, type StyleDocument } from "./model";
import { describeSections } from "./document";
import type { PublishedFilter } from "./store";

/**
 * Catalog rules that must read the same on every store (local test store, D1 store, HTTP client). Nothing here touches storage.
 */

// Đ/đ has no decomposition, so it is mapped by hand. Without it "dem" would not find "Đêm".
export const fold = (text: string) => text.toLowerCase().replaceAll("đ", "d").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();
export const byOrder = (left: StyleCategory, right: StyleCategory) => left.order - right.order || left.name.localeCompare(right.name);

export const maxCategories = 30;
export const maxCategoryName = 40;
export const minRevokeReason = 5;
export const maxRevokeReason = 400;

/** The document stored under a revision always carries the Style ID, revision and title of its place in the catalog. */
export function align(document: StyleDocument, styleId: string, revision: number): StyleDocument {
  const name = document.meta.name.trim();
  return { ...document, meta: { ...document.meta, name }, style: { ...document.style, id: styleId, revision: String(revision), title: name } };
}

/** A copy starts unconfirmed: the administrator states the rights for the new Style again. */
export function withUnconfirmedRights(document: StyleDocument): StyleDocument {
  const { confirmedBy: _by, confirmedAt: _at, ...rights } = document.rights;
  return { ...document, rights: { ...rights, confirmed: false } };
}

/**
 * Allowed changes of a revision's state. `revoked` is final. A superseded revision never becomes current again (publish a new draft);
 * a withdrawn one may be republished only with an identical content hash.
 */
export const stateTransitions: Readonly<Record<RevisionState, readonly RevisionState[]>> = {
  draft: ["published"],
  published: ["superseded", "withdrawn", "revoked"],
  superseded: ["revoked"],
  withdrawn: ["published", "revoked"],
  revoked: [],
};

export const canTransition = (from: RevisionState, to: RevisionState) => stateTransitions[from].includes(to);

export function validateCategoryName(raw: string, others: readonly Pick<StyleCategory, "id" | "name">[], id?: string): string {
  const name = raw.trim();
  if (!name || name.length > maxCategoryName) return "Tên danh mục cần 1–40 ký tự.";
  const clash = others.find(category => category.id !== id && fold(category.name) === fold(name));
  return clash ? `Danh mục “${clash.name}” đã tồn tại.` : "";
}

/** The summary a member sees for a published revision. Name, tags, tempo and category all come from that revision. */
export function publishedSummary(revision: Pick<StoredRevision, "styleId" | "revision" | "categoryId" | "document" | "contentHash">, category: Pick<StyleCategory, "id" | "name">): PublishedSummary {
  const { meta } = revision.document;
  return { styleId: revision.styleId, revision: revision.revision, name: meta.name, description: meta.description, categoryId: category.id, categoryName: category.name,
    tags: meta.tags, defaultTempoBpm: meta.defaultTempoBpm, meter: meta.meter, contentHash: revision.contentHash ?? "" };
}

export function publishedStyle(revision: StoredRevision, category: Pick<StyleCategory, "id" | "name">): PublishedStyle {
  return { styleId: revision.styleId, revision: revision.revision, contentHash: revision.contentHash ?? "", categoryId: category.id, categoryName: category.name,
    document: toPlaybackDocument(revision.document) };
}

export function filterPublished(list: readonly PublishedSummary[], filter: PublishedFilter = {}): PublishedSummary[] {
  const query = filter.query ? fold(filter.query) : "";
  return list
    .filter(item => (!filter.categoryId || item.categoryId === filter.categoryId) && (!query || fold(`${item.name} ${item.description} ${item.tags.join(" ")}`).includes(query)))
    .sort((left, right) => left.name.localeCompare(right.name) || left.styleId.localeCompare(right.styleId));
}

export function countByCategory(categories: readonly StyleCategory[], published: readonly PublishedSummary[]): CategoryCount[] {
  return categories.filter(category => !category.archived).sort(byOrder)
    .map(category => ({ category, styles: published.filter(item => item.categoryId === category.id).length })).filter(item => item.styles > 0);
}

/** The range policy that the administrator chose when publishing, in the form the playback check expects. */
export function rangePolicy(document: PlaybackDocument): Readonly<Record<string, SffTrackSettings>> {
  return Object.fromEntries(document.outOfRangeTracks.map(id => [id, { allowOutOfRange: true }]));
}

export function revisionInfo(revision: StoredRevision): RevisionInfo {
  const { document, ...rest } = revision;
  return { ...rest, name: document.meta.name, description: document.meta.description, tags: document.meta.tags, defaultTempoBpm: document.meta.defaultTempoBpm,
    meter: document.meta.meter, filledSections: describeSections(document.style).filter(section => !section.empty).map(section => section.id),
    rightsConfirmed: document.rights.confirmed, warningCount: document.warnings.length, documentBytes: new TextEncoder().encode(canonicalJson(document)).length };
}
