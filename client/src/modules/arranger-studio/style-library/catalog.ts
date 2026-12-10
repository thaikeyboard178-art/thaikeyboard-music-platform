import type { CatalogBackend } from "./backends";
import {
  CatalogError, canonicalJson, initialCategories, publicationStatus, revisionKey, sha256Hex,
  type Actor, type AuditEntry, type CatalogState, type CategoryCount, type PublishedStyle, type PublishedSummary, type StoredRevision, type StyleCategory,
  type StyleDocument, type StyleExport, type StyleRecord, type StyleRevision, type StyleSummary,
} from "./model";
import type { AdminFilter, CategoryInput, PinnedStyle, PublishedFilter, PublishOptions, RevokeInput, SaveAsNewInput, SaveDraftInput, StoreEnvironment, StyleCatalogStore, StyleDetail, VersionGuard } from "./store";
import { makeExport } from "./document";
import {
  align, byOrder, canTransition, countByCategory, filterPublished, fold, maxCategories, maxRevokeReason, minRevokeReason, publishedStyle, publishedSummary, revisionInfo,
  validateCategoryName, withUnconfirmedRights,
} from "./rules";
import { blocking, validateDraft, validatePublish, type Issue, type SoundLibraryView } from "./validate";

interface Working {
  seeded: boolean;
  categories: StyleCategory[];
  styles: Record<string, StyleRecord>;
  revisions: Record<string, StoredRevision>;
  audit: AuditEntry[];
}

export interface CatalogOptions {
  readonly now?: () => string;
  readonly newId?: (prefix: string) => string;
  readonly environment?: StoreEnvironment;
}

const defaultId = (prefix: string) => `${prefix}_${globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;

const staleMessage = (current: number, expected: number) =>
  `Style đã được thay đổi ở một phiên khác (phiên bản ${current}, bản đang mở dựa trên ${expected}). Mở lại dữ liệu mới trước khi lưu.`;

function requireVersion(record: { readonly version: number }, expected: number | undefined) {
  if (expected !== undefined && expected !== record.version) throw new CatalogError("conflict", staleMessage(record.version, expected));
}

/**
 * Snapshots written before R04 kept the category on the Style record, so a Draft moved the category of the published revision too.
 * Reading such a snapshot copies the category onto each revision and drops it from the record. It cannot undo a leak that already happened.
 */
export function migrateSnapshot(state: CatalogState): CatalogState {
  const legacy = Object.values(state.styles) as unknown as { id: string; categoryId?: string; version?: number }[];
  const needsRevisionCategory = Object.values(state.revisions).some(revision => (revision as { categoryId?: string }).categoryId === undefined);
  const needsVersion = legacy.some(record => record.version === undefined) || state.categories.some(category => (category as { version?: number }).version === undefined);
  if (!needsRevisionCategory && !needsVersion) return state;
  const styles = Object.fromEntries(Object.entries(state.styles).map(([id, record]) => {
    const { categoryId: _category, ...rest } = record as StyleRecord & { categoryId?: string };
    return [id, { ...rest, version: (record as { version?: number }).version ?? 1 }];
  }));
  const revisions = Object.fromEntries(Object.entries(state.revisions).map(([key, revision]) => {
    const category = (revision as { categoryId?: string }).categoryId ?? (state.styles[revision.styleId] as { categoryId?: string } | undefined)?.categoryId ?? "";
    return [key, { ...revision, categoryId: category }];
  }));
  return { ...state, styles, revisions, categories: state.categories.map(category => ({ ...category, version: (category as { version?: number }).version ?? 1 })) };
}

/**
 * Catalog rules, independent of where the snapshot lives. Every mutation reads the newest snapshot,
 * applies the change and writes it back only if nobody else wrote in between.
 * This is the LOCAL TEST store: it is not an official store and it never claims to save to a server.
 */
export class StyleCatalog implements StyleCatalogStore {
  readonly environment: StoreEnvironment;
  private readonly now: () => string;
  private readonly newId: (prefix: string) => string;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly backend: CatalogBackend, private readonly library: SoundLibraryView, options: CatalogOptions = {}) {
    this.now = options.now ?? (() => new Date().toISOString());
    this.newId = options.newId ?? defaultId;
    this.environment = options.environment ?? { kind: "local-test", label: `Kho thử nghiệm cục bộ · ${backend.label} · chưa lưu lên server`, savesToServer: false };
  }

  /** Removes the whole local test store. Production stores do not offer this. */
  reset(): Promise<void> { return this.backend.reset(); }

  private seed(state: CatalogState): CatalogState {
    if (state.seeded) return state;
    return { ...state, seeded: true, categories: initialCategories.map((item, order) => ({ ...item, order, archived: false, version: 1 })) };
  }

  private read(): Promise<CatalogState> {
    return this.backend.load().then(state => this.seed(migrateSnapshot(state)));
  }

  private mutate<T>(work: (draft: Working) => Promise<T> | T): Promise<T> {
    const run = async () => {
      const loaded = await this.read();
      const draft: Working = { seeded: true, categories: [...loaded.categories], styles: { ...loaded.styles }, revisions: { ...loaded.revisions }, audit: [...loaded.audit] };
      const result = await work(draft);
      const next: CatalogState = { version: loaded.version + 1, seeded: true, categories: draft.categories, styles: draft.styles, revisions: draft.revisions, audit: draft.audit.slice(-500) };
      await this.backend.save(next, loaded.version);
      return result;
    };
    const next = this.queue.then(run, run) as Promise<T>;
    this.queue = next.catch(() => undefined);
    return next;
  }

  private log(draft: Working, actor: Actor, action: AuditEntry["action"], target: string) {
    draft.audit.push({ at: this.now(), actor: actor.id, action, target });
  }

  private view(styles: Readonly<Record<string, StyleRecord>>, revision: StoredRevision): StyleRevision {
    return { ...revision, styleVersion: styles[revision.styleId]!.version };
  }

  // ---- categories ----------------------------------------------------------------------------------------------

  async listCategories(options: { includeArchived?: boolean } = {}): Promise<readonly StyleCategory[]> {
    const { categories } = await this.read();
    return categories.filter(category => options.includeArchived || !category.archived).sort(byOrder);
  }

  saveCategory(input: CategoryInput, actor: Actor): Promise<StyleCategory> {
    return this.mutate(draft => {
      const problem = validateCategoryName(input.name, draft.categories, input.id);
      if (problem) throw new CatalogError("invalid", problem);
      const name = input.name.trim();
      const description = input.description?.trim() || undefined;
      if (input.id) {
        const index = draft.categories.findIndex(category => category.id === input.id);
        if (index < 0) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
        const current = draft.categories[index]!;
        if (input.expectedVersion !== undefined && input.expectedVersion !== current.version) throw new CatalogError("conflict", "Danh mục đã được thay đổi ở một phiên khác. Mở lại dữ liệu mới trước khi lưu.");
        const { description: _old, ...rest } = current;
        const updated: StyleCategory = { ...rest, name, ...(description ? { description } : {}), version: current.version + 1 };
        draft.categories[index] = updated;
        this.log(draft, actor, "category.update", updated.id);
        return updated;
      }
      if (draft.categories.length >= maxCategories) throw new CatalogError("invalid", `Tối đa ${maxCategories} danh mục.`);
      const created: StyleCategory = { id: this.newId("cat"), name, ...(description ? { description } : {}),
        order: Math.max(-1, ...draft.categories.map(category => category.order)) + 1, archived: false, version: 1 };
      draft.categories.push(created);
      this.log(draft, actor, "category.create", created.id);
      return created;
    });
  }

  reorderCategories(ids: readonly string[], actor: Actor): Promise<readonly StyleCategory[]> {
    return this.mutate(draft => {
      const known = new Set(draft.categories.map(category => category.id));
      if (new Set(ids).size !== ids.length || ids.some(id => !known.has(id))) throw new CatalogError("invalid", "Danh sách danh mục không hợp lệ.");
      const rest = draft.categories.filter(category => !ids.includes(category.id)).sort(byOrder).map(category => category.id);
      const order = new Map([...ids, ...rest].map((id, index) => [id, index]));
      draft.categories = draft.categories.map(category => category.order === order.get(category.id)! ? category : { ...category, order: order.get(category.id)!, version: category.version + 1 });
      this.log(draft, actor, "category.reorder", ids.join(","));
      return [...draft.categories].sort(byOrder);
    });
  }

  archiveCategory(id: string, archived: boolean, actor: Actor): Promise<StyleCategory> {
    return this.mutate(draft => {
      const index = draft.categories.findIndex(category => category.id === id);
      if (index < 0) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
      // What counts is the category users see: the one stored on the PUBLISHED revision, not the one a Draft is heading to.
      const shown = Object.values(draft.styles).some(record =>
        record.publishedRevision !== undefined && draft.revisions[revisionKey(record.id, record.publishedRevision)]?.categoryId === id);
      if (archived && shown) throw new CatalogError("blocked", "Danh mục còn Style đang xuất bản. Gỡ xuất bản hoặc chuyển Style trước khi lưu trữ.");
      const current = draft.categories[index]!;
      const updated = { ...current, archived, version: current.version + 1 };
      draft.categories[index] = updated;
      this.log(draft, actor, "category.archive", id);
      return updated;
    });
  }

  // ---- admin reads ---------------------------------------------------------------------------------------------

  private summarize(state: CatalogState, record: StyleRecord): StyleSummary {
    const latest = state.revisions[revisionKey(record.id, record.latestRevision)]!;
    const published = record.publishedRevision !== undefined ? state.revisions[revisionKey(record.id, record.publishedRevision)]! : undefined;
    const shown = published ?? latest;
    return { styleId: record.id, name: latest.document.meta.name, categoryId: latest.categoryId, ...(published ? { publishedCategoryId: published.categoryId } : {}),
      status: publicationStatus(record), latestRevision: record.latestRevision, latestState: latest.state,
      ...(record.publishedRevision !== undefined ? { publishedRevision: record.publishedRevision } : {}),
      defaultTempoBpm: shown.document.meta.defaultTempoBpm, meter: shown.document.meta.meter, tags: latest.document.meta.tags, updatedAt: record.updatedAt, version: record.version };
  }

  async listStyles(filter: AdminFilter = {}): Promise<readonly StyleSummary[]> {
    const state = await this.read();
    const query = filter.query ? fold(filter.query) : "";
    return Object.values(state.styles).map(record => this.summarize(state, record))
      .filter(item => (!filter.categoryId || item.categoryId === filter.categoryId) && (!filter.status || item.status === filter.status) &&
        (!query || fold(`${item.name} ${item.tags.join(" ")}`).includes(query)))
      .sort((left, right) => left.name.localeCompare(right.name) || left.styleId.localeCompare(right.styleId));
  }

  async getStyle(styleId: string): Promise<StyleDetail> {
    const state = await this.read();
    const record = state.styles[styleId];
    if (!record) throw new CatalogError("not-found", "Không tìm thấy Style.");
    const revisions = Array.from({ length: record.latestRevision }, (_, index) => revisionInfo(state.revisions[revisionKey(styleId, index + 1)]!)).reverse();
    return { record, status: publicationStatus(record), revisions };
  }

  async getRevision(styleId: string, revision: number): Promise<StyleRevision> {
    const state = await this.read();
    const found = state.revisions[revisionKey(styleId, revision)];
    if (!found) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
    return this.view(state.styles, found);
  }

  async checkPublish(styleId: string, revision: number): Promise<readonly Issue[]> {
    const state = await this.read();
    const found = state.revisions[revisionKey(styleId, revision)];
    if (!found) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
    return validatePublish(found.document, found.categoryId, state.categories, this.library);
  }

  /** Validates a document that is not stored yet, so the Save dialog can show every blocker before anything is written. */
  async preflight(categoryId: string, document: StyleDocument): Promise<{ readonly draft: readonly Issue[]; readonly publish: readonly Issue[] }> {
    const { categories } = await this.read();
    return { draft: validateDraft(document, categoryId, categories), publish: validatePublish(document, categoryId, categories, this.library) };
  }

  // ---- admin writes --------------------------------------------------------------------------------------------

  saveDraft(input: SaveDraftInput, actor: Actor): Promise<StyleRevision> {
    return this.mutate(draft => this.view(draft.styles, this.writeDraft(draft, input, actor)));
  }

  private writeDraft(draft: Working, input: SaveDraftInput, actor: Actor, derivedFrom?: StyleRecord["derivedFrom"]): StoredRevision {
    const problems = blocking(validateDraft(input.document, input.categoryId, draft.categories));
    if (problems.length) throw new CatalogError("invalid", "Style chưa hợp lệ để lưu bản nháp.", problems.map(issue => issue.message));
    const at = this.now();
    const existing = input.styleId ? draft.styles[input.styleId] : undefined;
    if (input.styleId && !existing) throw new CatalogError("not-found", "Không tìm thấy Style để lưu.");
    if (existing) requireVersion(existing, input.expectedVersion);
    if (existing && input.expectedRevision !== undefined && input.expectedRevision !== existing.latestRevision) {
      throw new CatalogError("conflict", `Style đã có phiên bản ${existing.latestRevision} mới hơn bản đang mở (${input.expectedRevision}). Mở lại phiên bản mới nhất trước khi lưu.`);
    }
    const styleId = existing?.id ?? this.newId("sty");
    const latest = existing ? draft.revisions[revisionKey(styleId, existing.latestRevision)]! : undefined;
    // A draft is edited in place. Anything else (published, superseded, withdrawn, revoked) is frozen: edits open the next revision.
    const revision = latest && latest.state === "draft" ? latest.revision : (existing?.latestRevision ?? 0) + 1;
    const document = align(input.document, styleId, revision);
    const stored: StoredRevision = latest && latest.state === "draft"
      ? { ...latest, categoryId: input.categoryId, document, updatedAt: at, updatedBy: actor.id }
      : { styleId, revision, state: "draft", categoryId: input.categoryId, document, createdAt: at, createdBy: actor.id, updatedAt: at, updatedBy: actor.id };
    draft.revisions[revisionKey(styleId, revision)] = stored;
    draft.styles[styleId] = existing
      ? { ...existing, latestRevision: revision, updatedAt: at, updatedBy: actor.id, version: existing.version + 1 }
      : { id: styleId, createdAt: at, createdBy: actor.id, updatedAt: at, updatedBy: actor.id, ...(derivedFrom ? { derivedFrom } : {}),
        latestRevision: revision, everPublished: false, version: 1 };
    this.log(draft, actor, "style.draft", revisionKey(styleId, revision));
    return stored;
  }

  saveAsNew(input: SaveAsNewInput, actor: Actor): Promise<StyleRevision> {
    return this.mutate(draft => {
      if (input.derivedFrom && draft.revisions[revisionKey(input.derivedFrom.styleId, input.derivedFrom.revision)]?.state === "revoked") {
        throw new CatalogError("blocked", "Phiên bản nguồn đã bị thu hồi vì lý do quyền sử dụng. Không tạo bản sao từ phiên bản này.");
      }
      const stored = this.writeDraft(draft, { categoryId: input.categoryId, document: withUnconfirmedRights(input.document) }, actor, input.derivedFrom);
      this.log(draft, actor, "style.save-as", `${revisionKey(stored.styleId, stored.revision)}<-${input.derivedFrom ? revisionKey(input.derivedFrom.styleId, input.derivedFrom.revision) : "new"}`);
      return this.view(draft.styles, stored);
    });
  }

  publish(styleId: string, revision: number, actor: Actor, options: PublishOptions = {}): Promise<StyleRevision> {
    return this.mutate(async draft => {
      const record = draft.styles[styleId];
      const found = draft.revisions[revisionKey(styleId, revision)];
      if (!record || !found) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
      requireVersion(record, options.expectedVersion);
      if (found.state === "published") throw new CatalogError("invalid", "Phiên bản này đã được xuất bản.");
      if (found.state === "revoked") throw new CatalogError("revoked", "Phiên bản đã bị thu hồi và không thể xuất bản lại.");
      if (found.state === "superseded") throw new CatalogError("immutable", "Phiên bản đã bị thay thế. Lưu thành bản nháp mới để xuất bản lại.");
      if (!canTransition(found.state, "published")) throw new CatalogError("immutable", "Phiên bản này không thể xuất bản.");
      const issues = validatePublish(found.document, found.categoryId, draft.categories, this.library);
      const problems = blocking(issues);
      if (problems.length) throw new CatalogError("blocked", "Chưa thể xuất bản Style.", problems.map(issue => issue.message));
      if (found.document.warnings.length && !options.acknowledgedWarnings) {
        throw new CatalogError("blocked", "Cần xác nhận đã xem các cảnh báo nhập Style trước khi xuất bản.", [`${found.document.warnings.length} cảnh báo chưa được xác nhận.`]);
      }
      const hash = await sha256Hex(canonicalJson(found.document));
      if (found.contentHash && found.contentHash !== hash) throw new CatalogError("immutable", "Nội dung phiên bản đã xuất bản trước đây không còn khớp mã băm. Dừng để kiểm tra dữ liệu.");
      const at = this.now();
      if (record.publishedRevision !== undefined && record.publishedRevision !== revision) {
        const previous = draft.revisions[revisionKey(styleId, record.publishedRevision)]!;
        draft.revisions[revisionKey(styleId, previous.revision)] = { ...previous, state: "superseded", updatedAt: at, updatedBy: actor.id };
      }
      const { withdrawnAt: _at, withdrawnBy: _by, ...rest } = found;
      const published: StoredRevision = { ...rest, state: "published", contentHash: hash, publishedAt: at, publishedBy: actor.id, updatedAt: at, updatedBy: actor.id };
      draft.revisions[revisionKey(styleId, revision)] = published;
      draft.styles[styleId] = { ...record, publishedRevision: revision, everPublished: true, updatedAt: at, updatedBy: actor.id, version: record.version + 1 };
      this.log(draft, actor, "style.publish", revisionKey(styleId, revision));
      return this.view(draft.styles, published);
    });
  }

  unpublish(styleId: string, actor: Actor, options: VersionGuard = {}): Promise<StyleRecord> {
    return this.mutate(draft => {
      const record = draft.styles[styleId];
      if (!record) throw new CatalogError("not-found", "Không tìm thấy Style.");
      requireVersion(record, options.expectedVersion);
      if (record.publishedRevision === undefined) throw new CatalogError("invalid", "Style này chưa được xuất bản.");
      const at = this.now();
      const current = draft.revisions[revisionKey(styleId, record.publishedRevision)]!;
      draft.revisions[revisionKey(styleId, current.revision)] = { ...current, state: "withdrawn", withdrawnAt: at, withdrawnBy: actor.id, updatedAt: at, updatedBy: actor.id };
      const { publishedRevision: _removed, ...rest } = record;
      const updated: StyleRecord = { ...rest, updatedAt: at, updatedBy: actor.id, version: record.version + 1 };
      draft.styles[styleId] = updated;
      this.log(draft, actor, "style.unpublish", revisionKey(styleId, current.revision));
      return updated;
    });
  }

  revoke(styleId: string, revision: number, actor: Actor, input: RevokeInput): Promise<StyleRecord> {
    return this.mutate(draft => {
      const record = draft.styles[styleId];
      const found = draft.revisions[revisionKey(styleId, revision)];
      if (!record || !found) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
      requireVersion(record, input.expectedVersion);
      const reason = input.reason.trim();
      if (reason.length < minRevokeReason || reason.length > maxRevokeReason) throw new CatalogError("invalid", `Ghi lý do thu hồi (${minRevokeReason}–${maxRevokeReason} ký tự).`);
      if (found.state === "revoked") throw new CatalogError("invalid", "Phiên bản này đã bị thu hồi.");
      if (!canTransition(found.state, "revoked")) throw new CatalogError("invalid", "Chỉ thu hồi được phiên bản đã từng xuất bản.");
      const at = this.now();
      draft.revisions[revisionKey(styleId, revision)] = { ...found, state: "revoked", revokedAt: at, revokedBy: actor.id, revokeReason: reason, updatedAt: at, updatedBy: actor.id };
      const { publishedRevision, ...rest } = record;
      const updated: StyleRecord = { ...(publishedRevision === revision ? rest : record), updatedAt: at, updatedBy: actor.id, version: record.version + 1 };
      draft.styles[styleId] = updated;
      this.log(draft, actor, "style.revoke", revisionKey(styleId, revision));
      return updated;
    });
  }

  async exportRevision(styleId: string, revision: number): Promise<StyleExport> {
    const found = await this.getRevision(styleId, revision);
    return makeExport(found.document, this.now(), { styleId, revision, state: found.state });
  }

  // ---- user library --------------------------------------------------------------------------------------------

  /** Everything a member sees comes from the PUBLISHED revision (its own name, category, tags, tempo). The Style record contributes nothing. */
  private publishedList(state: CatalogState): PublishedSummary[] {
    const names = new Map(state.categories.map(category => [category.id, category]));
    return Object.values(state.styles).flatMap(record => {
      const found = record.publishedRevision === undefined ? undefined : state.revisions[revisionKey(record.id, record.publishedRevision)];
      const category = found && names.get(found.categoryId);
      if (!category || category.archived || !found || found.state !== "published" || !found.contentHash) return [];
      return [publishedSummary(found, category)];
    });
  }

  async listPublishedCategories(): Promise<readonly CategoryCount[]> {
    const state = await this.read();
    return countByCategory(state.categories, this.publishedList(state));
  }

  async listPublished(filter: PublishedFilter = {}): Promise<readonly PublishedSummary[]> {
    return filterPublished(this.publishedList(await this.read()), filter);
  }

  async getPublished(styleId: string): Promise<PublishedStyle> {
    const state = await this.read();
    const record = state.styles[styleId];
    const found = record?.publishedRevision === undefined ? undefined : state.revisions[revisionKey(styleId, record.publishedRevision)];
    const category = found && state.categories.find(item => item.id === found.categoryId);
    if (!found || !category || found.state !== "published" || category.archived) throw new CatalogError("not-found", "Style này không còn trong thư viện.");
    return publishedStyle(found, category);
  }

  /** A project keeps `styleId@revision`. A revision that was published once keeps playing after it is replaced or withdrawn, unless it was revoked. */
  async resolvePinned(styleId: string, revision: number): Promise<PinnedStyle> {
    const state = await this.read();
    const found = state.revisions[revisionKey(styleId, revision)];
    if (!found || found.state === "draft") throw new CatalogError("not-found", "Phiên bản Style này chưa từng được xuất bản.");
    if (found.state === "revoked") throw new CatalogError("revoked", "Phiên bản Style này đã bị thu hồi và không còn được cung cấp.");
    const category = state.categories.find(item => item.id === found.categoryId) ?? { id: found.categoryId, name: found.categoryId };
    return { revision: publishedStyle(found, category), availability: found.state === "published" ? "current" : found.state };
  }
}
