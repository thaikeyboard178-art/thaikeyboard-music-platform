import type { CatalogBackend } from "./backends";
import {
  CatalogError, canonicalJson, initialCategories, publicationStatus, revisionKey, sha256Hex,
  type Actor, type AuditEntry, type CatalogState, type CategoryCount, type PublishedSummary, type StyleCategory, type StyleDocument,
  type StyleExport, type StyleRecord, type StyleRevision, type StyleSummary,
} from "./model";
import type { AdminFilter, PinnedStyle, PublishedFilter, PublishOptions, SaveAsNewInput, SaveDraftInput, StoreEnvironment, StyleCatalogStore, StyleDetail } from "./store";
import { makeExport } from "./document";
import { blocking, validateDraft, validatePublish, type Issue, type SoundLibraryView } from "./validate";

interface Working {
  seeded: boolean;
  categories: StyleCategory[];
  styles: Record<string, StyleRecord>;
  revisions: Record<string, StyleRevision>;
  audit: AuditEntry[];
}

export interface CatalogOptions {
  readonly now?: () => string;
  readonly newId?: (prefix: string) => string;
  readonly environment?: StoreEnvironment;
}

const defaultId = (prefix: string) => `${prefix}_${globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
// Đ/đ has no decomposition, so it is mapped by hand. Without it "dem" would not find "Đêm".
const fold = (text: string) => text.toLowerCase().replaceAll("đ", "d").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();
const byOrder = (left: StyleCategory, right: StyleCategory) => left.order - right.order || left.name.localeCompare(right.name);

/** The document stored under a revision always carries the Style ID, revision and title of its place in the catalog. */
function align(document: StyleDocument, styleId: string, revision: number): StyleDocument {
  const name = document.meta.name.trim();
  return { ...document, meta: { ...document.meta, name }, style: { ...document.style, id: styleId, revision: String(revision), title: name } };
}

/**
 * Catalog rules, independent of where the snapshot lives. Every mutation reads the newest snapshot,
 * applies the change and writes it back only if nobody else wrote in between.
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
    return { ...state, seeded: true, categories: initialCategories.map((item, order) => ({ ...item, order, archived: false })) };
  }

  private read(): Promise<CatalogState> {
    return this.backend.load().then(state => this.seed(state));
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

  // ---- categories ----------------------------------------------------------------------------------------------

  async listCategories(options: { includeArchived?: boolean } = {}): Promise<readonly StyleCategory[]> {
    const { categories } = await this.read();
    return categories.filter(category => options.includeArchived || !category.archived).sort(byOrder);
  }

  saveCategory(input: { id?: string; name: string; description?: string }, actor: Actor): Promise<StyleCategory> {
    return this.mutate(draft => {
      const name = input.name.trim();
      if (!name || name.length > 40) throw new CatalogError("invalid", "Tên danh mục cần 1–40 ký tự.");
      const clash = draft.categories.find(category => category.id !== input.id && fold(category.name) === fold(name));
      if (clash) throw new CatalogError("invalid", `Danh mục “${clash.name}” đã tồn tại.`);
      const description = input.description?.trim() || undefined;
      if (input.id) {
        const index = draft.categories.findIndex(category => category.id === input.id);
        if (index < 0) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
        const updated = { ...draft.categories[index]!, name, ...(description ? { description } : {}) };
        draft.categories[index] = updated;
        this.log(draft, actor, "category.update", updated.id);
        return updated;
      }
      const created: StyleCategory = { id: this.newId("cat"), name, ...(description ? { description } : {}),
        order: Math.max(-1, ...draft.categories.map(category => category.order)) + 1, archived: false };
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
      draft.categories = draft.categories.map(category => ({ ...category, order: order.get(category.id)! }));
      this.log(draft, actor, "category.reorder", ids.join(","));
      return [...draft.categories].sort(byOrder);
    });
  }

  archiveCategory(id: string, archived: boolean, actor: Actor): Promise<StyleCategory> {
    return this.mutate(draft => {
      const index = draft.categories.findIndex(category => category.id === id);
      if (index < 0) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
      if (archived && Object.values(draft.styles).some(style => style.categoryId === id && style.publishedRevision !== undefined)) {
        throw new CatalogError("blocked", "Danh mục còn Style đang xuất bản. Gỡ xuất bản hoặc chuyển Style trước khi lưu trữ.");
      }
      const updated = { ...draft.categories[index]!, archived };
      draft.categories[index] = updated;
      this.log(draft, actor, "category.archive", id);
      return updated;
    });
  }

  // ---- admin reads ---------------------------------------------------------------------------------------------

  private summarize(state: CatalogState, record: StyleRecord): StyleSummary {
    const latest = state.revisions[revisionKey(record.id, record.latestRevision)]!;
    const shown = record.publishedRevision !== undefined ? state.revisions[revisionKey(record.id, record.publishedRevision)]! : latest;
    return { styleId: record.id, name: latest.document.meta.name, categoryId: record.categoryId, status: publicationStatus(record),
      latestRevision: record.latestRevision, latestState: latest.state, ...(record.publishedRevision !== undefined ? { publishedRevision: record.publishedRevision } : {}),
      defaultTempoBpm: shown.document.meta.defaultTempoBpm, meter: shown.document.meta.meter, tags: latest.document.meta.tags, updatedAt: record.updatedAt };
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
    const revisions = Array.from({ length: record.latestRevision }, (_, index) => state.revisions[revisionKey(styleId, index + 1)]!).reverse();
    return { record, status: publicationStatus(record), revisions };
  }

  async getRevision(styleId: string, revision: number): Promise<StyleRevision> {
    const found = (await this.read()).revisions[revisionKey(styleId, revision)];
    if (!found) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
    return found;
  }

  async checkPublish(styleId: string, revision: number): Promise<readonly Issue[]> {
    const state = await this.read();
    const found = state.revisions[revisionKey(styleId, revision)];
    const record = state.styles[styleId];
    if (!found || !record) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
    return validatePublish(found.document, record.categoryId, state.categories, this.library);
  }

  /** Validates a document that is not stored yet, so the Save dialog can show every blocker before anything is written. */
  async preflight(categoryId: string, document: StyleDocument): Promise<{ readonly draft: readonly Issue[]; readonly publish: readonly Issue[] }> {
    const { categories } = await this.read();
    return { draft: validateDraft(document, categoryId, categories), publish: validatePublish(document, categoryId, categories, this.library) };
  }

  // ---- admin writes --------------------------------------------------------------------------------------------

  saveDraft(input: SaveDraftInput, actor: Actor): Promise<StyleRevision> {
    return this.mutate(draft => this.writeDraft(draft, input, actor));
  }

  private writeDraft(draft: Working, input: SaveDraftInput, actor: Actor, derivedFrom?: StyleRecord["derivedFrom"]): StyleRevision {
    const problems = blocking(validateDraft(input.document, input.categoryId, draft.categories));
    if (problems.length) throw new CatalogError("invalid", "Style chưa hợp lệ để lưu bản nháp.", problems.map(issue => issue.message));
    const at = this.now();
    const existing = input.styleId ? draft.styles[input.styleId] : undefined;
    if (input.styleId && !existing) throw new CatalogError("not-found", "Không tìm thấy Style để lưu.");
    if (existing && input.expectedRevision !== undefined && input.expectedRevision !== existing.latestRevision) {
      throw new CatalogError("conflict", `Style đã có phiên bản ${existing.latestRevision} mới hơn bản đang mở (${input.expectedRevision}). Mở lại phiên bản mới nhất trước khi lưu.`);
    }
    const styleId = existing?.id ?? this.newId("sty");
    const latest = existing ? draft.revisions[revisionKey(styleId, existing.latestRevision)]! : undefined;
    // A draft is edited in place. Anything else (published, superseded, withdrawn) is frozen: edits open the next revision.
    const revision = latest && latest.state === "draft" ? latest.revision : (existing?.latestRevision ?? 0) + 1;
    const document = align(input.document, styleId, revision);
    const stored: StyleRevision = latest && latest.state === "draft"
      ? { ...latest, document, updatedAt: at, updatedBy: actor.id }
      : { styleId, revision, state: "draft", document, createdAt: at, createdBy: actor.id, updatedAt: at, updatedBy: actor.id };
    draft.revisions[revisionKey(styleId, revision)] = stored;
    draft.styles[styleId] = existing
      ? { ...existing, categoryId: input.categoryId, latestRevision: revision, updatedAt: at, updatedBy: actor.id }
      : { id: styleId, categoryId: input.categoryId, createdAt: at, createdBy: actor.id, updatedAt: at, updatedBy: actor.id,
        ...(derivedFrom ? { derivedFrom } : {}), latestRevision: revision, everPublished: false };
    this.log(draft, actor, "style.draft", revisionKey(styleId, revision));
    return stored;
  }

  saveAsNew(input: SaveAsNewInput, actor: Actor): Promise<StyleRevision> {
    return this.mutate(draft => {
      // A copy starts unconfirmed: the administrator states the rights for the new Style again.
      const document: StyleDocument = { ...input.document, rights: { ...input.document.rights, confirmed: false } };
      const { confirmedBy: _by, confirmedAt: _at, ...rights } = document.rights;
      const stored = this.writeDraft(draft, { categoryId: input.categoryId, document: { ...document, rights } }, actor, input.derivedFrom);
      this.log(draft, actor, "style.save-as", `${revisionKey(stored.styleId, stored.revision)}<-${input.derivedFrom ? revisionKey(input.derivedFrom.styleId, input.derivedFrom.revision) : "new"}`);
      return stored;
    });
  }

  publish(styleId: string, revision: number, actor: Actor, options: PublishOptions = {}): Promise<StyleRevision> {
    return this.mutate(async draft => {
      const record = draft.styles[styleId];
      const found = draft.revisions[revisionKey(styleId, revision)];
      if (!record || !found) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
      if (found.state === "published") throw new CatalogError("invalid", "Phiên bản này đã được xuất bản.");
      if (found.state === "superseded") throw new CatalogError("immutable", "Phiên bản đã bị thay thế. Lưu thành bản nháp mới để xuất bản lại.");
      const issues = validatePublish(found.document, record.categoryId, draft.categories, this.library);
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
      const published: StyleRevision = { ...rest, state: "published", contentHash: hash, publishedAt: at, publishedBy: actor.id, updatedAt: at, updatedBy: actor.id };
      draft.revisions[revisionKey(styleId, revision)] = published;
      draft.styles[styleId] = { ...record, publishedRevision: revision, everPublished: true, updatedAt: at, updatedBy: actor.id };
      this.log(draft, actor, "style.publish", revisionKey(styleId, revision));
      return published;
    });
  }

  unpublish(styleId: string, actor: Actor): Promise<StyleRecord> {
    return this.mutate(draft => {
      const record = draft.styles[styleId];
      if (!record) throw new CatalogError("not-found", "Không tìm thấy Style.");
      if (record.publishedRevision === undefined) throw new CatalogError("invalid", "Style này chưa được xuất bản.");
      const at = this.now();
      const current = draft.revisions[revisionKey(styleId, record.publishedRevision)]!;
      draft.revisions[revisionKey(styleId, current.revision)] = { ...current, state: "withdrawn", withdrawnAt: at, withdrawnBy: actor.id, updatedAt: at, updatedBy: actor.id };
      const { publishedRevision: _removed, ...rest } = record;
      const updated: StyleRecord = { ...rest, updatedAt: at, updatedBy: actor.id };
      draft.styles[styleId] = updated;
      this.log(draft, actor, "style.unpublish", revisionKey(styleId, current.revision));
      return updated;
    });
  }

  async exportRevision(styleId: string, revision: number): Promise<StyleExport> {
    const found = await this.getRevision(styleId, revision);
    return makeExport(found.document, this.now(), { styleId, revision, state: found.state });
  }

  // ---- user library --------------------------------------------------------------------------------------------

  private publishedList(state: CatalogState): PublishedSummary[] {
    const names = new Map(state.categories.map(category => [category.id, category]));
    return Object.values(state.styles).flatMap(record => {
      const category = names.get(record.categoryId);
      const found = record.publishedRevision === undefined ? undefined : state.revisions[revisionKey(record.id, record.publishedRevision)];
      if (!category || category.archived || !found || found.state !== "published" || !found.contentHash) return [];
      const { meta } = found.document;
      return [{ styleId: record.id, revision: found.revision, name: meta.name, description: meta.description, categoryId: category.id, categoryName: category.name,
        tags: meta.tags, defaultTempoBpm: meta.defaultTempoBpm, meter: meta.meter, contentHash: found.contentHash }];
    });
  }

  async listPublishedCategories(): Promise<readonly CategoryCount[]> {
    const state = await this.read();
    const published = this.publishedList(state);
    return state.categories.filter(category => !category.archived).sort(byOrder)
      .map(category => ({ category, styles: published.filter(item => item.categoryId === category.id).length })).filter(item => item.styles > 0);
  }

  async listPublished(filter: PublishedFilter = {}): Promise<readonly PublishedSummary[]> {
    const query = filter.query ? fold(filter.query) : "";
    return this.publishedList(await this.read())
      .filter(item => (!filter.categoryId || item.categoryId === filter.categoryId) && (!query || fold(`${item.name} ${item.description} ${item.tags.join(" ")}`).includes(query)))
      .sort((left, right) => left.name.localeCompare(right.name) || left.styleId.localeCompare(right.styleId));
  }

  async getPublished(styleId: string): Promise<StyleRevision> {
    const state = await this.read();
    const record = state.styles[styleId];
    const found = record?.publishedRevision === undefined ? undefined : state.revisions[revisionKey(styleId, record.publishedRevision)];
    const category = record && state.categories.find(item => item.id === record.categoryId);
    if (!found || found.state !== "published" || category?.archived) throw new CatalogError("not-found", "Style này không còn trong thư viện.");
    return found;
  }

  /** A project keeps `styleId@revision`. A revision that was published once keeps playing after it is replaced or withdrawn. */
  async resolvePinned(styleId: string, revision: number): Promise<PinnedStyle> {
    const found = (await this.read()).revisions[revisionKey(styleId, revision)];
    if (!found || found.state === "draft") throw new CatalogError("not-found", "Phiên bản Style này chưa từng được xuất bản.");
    return { revision: found, availability: found.state === "published" ? "current" : found.state };
  }
}
