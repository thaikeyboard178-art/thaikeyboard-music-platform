import {
  CatalogError, canonicalJson, publicationStatus, sha256Hex, toPlaybackDocument,
  type Actor, type AuditEntry, type CategoryCount, type PlaybackDocument, type PublishedStyle, type PublishedSummary, type RevisionInfo, type RevisionState, type StoredRevision,
  type StyleCategory, type StyleDocument, type StyleExport, type StyleRecord, type StyleRevision, type StyleSummary,
} from "../model";
import type { AdminFilter, CategoryInput, PinnedStyle, PublishedFilter, PublishOptions, RevokeInput, SaveAsNewInput, SaveDraftInput, StoreEnvironment, StyleCatalogStore, StyleDetail, VersionGuard } from "../store";
import { describeSections, makeExport } from "../document";
import { align, byOrder, canTransition, countByCategory, filterPublished, fold, maxCategories, maxRevokeReason, minRevokeReason, validateCategoryName, withUnconfirmedRights } from "../rules";
import { blocking, validateDraft, validatePublish, type Issue, type SoundLibraryView } from "../validate";
import { d1Limits, translateD1Error, type D1Like, type D1Statement } from "./d1";
import { decodeDocument, encodeDocument } from "./codec";

/**
 * The official Style Library store: Cloudflare D1 behind the Worker.
 *
 * Every write is ONE `db.batch` (a transaction) that starts with a guard statement. The guard inserts zero rows when the facts the
 * write was based on still hold, and aborts the whole batch (CHECK precondition_failed → HTTP 409) when somebody changed them in
 * between. Publication state, the published pointer, the catalog version and the audit row therefore commit together or not at all.
 */

interface CategoryRow { id: string; name: string; description: string | null; sort_order: number; archived: number; version: number }
interface StyleRow {
  id: string; version: number; latest_revision: number; published_revision: number | null; ever_published: number;
  derived_style_id: string | null; derived_revision: number | null; created_at: number; created_by: string; updated_at: number; updated_by: string;
}
interface RevisionRow {
  style_id: string; revision: number; state: RevisionState; category_id: string; name: string; description: string; tags_json: string;
  tempo_bpm: number; meter_numerator: number; meter_denominator: number; rights_confirmed: number; warning_count: number; sections_json: string;
  document_bytes: number; content_hash: string | null; created_at: number; created_by: string; updated_at: number; updated_by: string;
  published_at: number | null; published_by: string | null; withdrawn_at: number | null; withdrawn_by: string | null;
  revoked_at: number | null; revoked_by: string | null; revoke_reason: string | null;
}
interface PublishedRow {
  style_id: string; revision: number; name: string; description: string; tags_json: string; tempo_bpm: number; meter_numerator: number;
  meter_denominator: number; content_hash: string; category_id: string; category_name: string;
}

const categoryColumns = "id, name, description, sort_order, archived, version";
const revisionColumns = `style_id, revision, state, category_id, name, description, tags_json, tempo_bpm, meter_numerator, meter_denominator, rights_confirmed,
  warning_count, sections_json, document_bytes, content_hash, created_at, created_by, updated_at, updated_by, published_at, published_by, withdrawn_at, withdrawn_by,
  revoked_at, revoked_by, revoke_reason`;
const publishedColumns = `r.style_id, r.revision, r.name, r.description, r.tags_json, r.tempo_bpm, r.meter_numerator, r.meter_denominator, r.content_hash, r.category_id, c.name AS category_name`;
const publishedFrom = `FROM styles s
  JOIN style_revisions r ON r.style_id = s.id AND r.revision = s.published_revision AND r.state = 'published' AND r.content_hash IS NOT NULL
  JOIN style_categories c ON c.id = r.category_id AND c.archived = 0`;

const iso = (ms: number) => new Date(ms).toISOString();
const optional = <K extends string, V>(key: K, value: V | null | undefined): Partial<Record<K, V>> => value === null || value === undefined ? {} : { [key]: value } as Record<K, V>;

const toCategory = (row: CategoryRow): StyleCategory => ({ id: row.id, name: row.name, ...optional("description", row.description), order: row.sort_order, archived: row.archived === 1, version: row.version });

function toRecord(row: StyleRow): StyleRecord {
  return { id: row.id, createdAt: iso(row.created_at), createdBy: row.created_by, updatedAt: iso(row.updated_at), updatedBy: row.updated_by,
    ...(row.derived_style_id ? { derivedFrom: { styleId: row.derived_style_id, revision: row.derived_revision! } } : {}),
    latestRevision: row.latest_revision, ...optional("publishedRevision", row.published_revision), everPublished: row.ever_published === 1, version: row.version };
}

function toInfo(row: RevisionRow): RevisionInfo {
  return { styleId: row.style_id, revision: row.revision, state: row.state, categoryId: row.category_id, name: row.name, description: row.description,
    tags: JSON.parse(row.tags_json) as string[], defaultTempoBpm: row.tempo_bpm, meter: { numerator: row.meter_numerator, denominator: row.meter_denominator },
    filledSections: JSON.parse(row.sections_json) as RevisionInfo["filledSections"], rightsConfirmed: row.rights_confirmed === 1, warningCount: row.warning_count,
    documentBytes: row.document_bytes, createdAt: iso(row.created_at), createdBy: row.created_by, updatedAt: iso(row.updated_at), updatedBy: row.updated_by,
    ...optional("contentHash", row.content_hash),
    ...(row.published_at !== null ? { publishedAt: iso(row.published_at) } : {}), ...optional("publishedBy", row.published_by),
    ...(row.withdrawn_at !== null ? { withdrawnAt: iso(row.withdrawn_at) } : {}), ...optional("withdrawnBy", row.withdrawn_by),
    ...(row.revoked_at !== null ? { revokedAt: iso(row.revoked_at) } : {}), ...optional("revokedBy", row.revoked_by), ...optional("revokeReason", row.revoke_reason) };
}

function toSummary(row: PublishedRow): PublishedSummary {
  return { styleId: row.style_id, revision: row.revision, name: row.name, description: row.description, categoryId: row.category_id, categoryName: row.category_name,
    tags: JSON.parse(row.tags_json) as string[], defaultTempoBpm: row.tempo_bpm, meter: { numerator: row.meter_numerator, denominator: row.meter_denominator }, contentHash: row.content_hash };
}

/** One entry of the dedicated Style audit trail. */
export interface StyleAuditRecord {
  readonly id: string;
  readonly at: string;
  readonly actor: string;
  readonly action: AuditEntry["action"];
  readonly styleId: string | null;
  readonly revision: number | null;
  readonly outcome: "success" | "conflict" | "rejected";
  readonly detail: Readonly<Record<string, unknown>>;
}

/** What the member catalog endpoint serves in one consistent read. */
export interface PublishedSnapshot {
  readonly version: number;
  readonly categories: readonly CategoryCount[];
  readonly styles: readonly PublishedSummary[];
}

export interface D1StoreOptions {
  readonly library: SoundLibraryView;
  readonly now?: () => number;
  readonly newId?: (prefix: string) => string;
  readonly environment?: StoreEnvironment;
}

const defaultId = (prefix: string) => `${prefix}_${globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
const staleMessage = (current: number, expected: number) =>
  `Style đã được thay đổi ở một phiên khác (phiên bản ${current}, bản đang mở dựa trên ${expected}). Mở lại dữ liệu mới trước khi lưu.`;

function requireVersion(record: { readonly version: number }, expected: number | undefined) {
  if (expected !== undefined && expected !== record.version) throw new CatalogError("conflict", staleMessage(record.version, expected));
}

/** Failures worth a row in the audit trail. A missing Style or an unreachable database is not an administrator action to record. */
const auditedFailures: ReadonlySet<string> = new Set(["conflict", "blocked", "invalid", "immutable", "revoked", "too-large", "precondition"]);

/** Decoded documents are immutable once published, so they can be reused between requests. The budget keeps the isolate far below 128 MB. */
class DocumentCache {
  private readonly entries = new Map<string, { document: PlaybackDocument; cost: number }>();
  private used = 0;
  constructor(private readonly budget: number) {}
  get(key: string): PlaybackDocument | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    this.entries.delete(key);
    this.entries.set(key, hit);
    return hit.document;
  }
  set(key: string, document: PlaybackDocument, cost: number) {
    if (cost > this.budget) return;
    this.entries.delete(key);
    this.entries.set(key, { document, cost });
    this.used += cost;
    for (const [oldest, entry] of this.entries) {
      if (this.used <= this.budget) break;
      this.entries.delete(oldest);
      this.used -= entry.cost;
    }
  }
}

export class D1StyleStore implements StyleCatalogStore {
  readonly environment: StoreEnvironment;
  private readonly now: () => number;
  private readonly newId: (prefix: string) => string;
  private readonly cache = new DocumentCache(8 * 1024 * 1024);
  private sequence = 0;

  constructor(private readonly db: D1Like, private readonly library: SoundLibraryView, options: Omit<D1StoreOptions, "library"> = {}) {
    this.now = options.now ?? Date.now;
    this.newId = options.newId ?? defaultId;
    this.environment = options.environment ?? { kind: "server-test", label: "Kho Style trên máy chủ (môi trường thử nghiệm)", savesToServer: true };
  }

  // ---- plumbing --------------------------------------------------------------------------------------------------

  private one<T>(sql: string, ...values: unknown[]): Promise<T | null> { return this.db.prepare(sql).bind(...values).first<T>(); }
  private async many<T>(sql: string, ...values: unknown[]): Promise<T[]> { return (await this.db.prepare(sql).bind(...values).all<T>()).results; }

  /** Inserts nothing while `condition` holds; aborts the batch when it does not. */
  private guard(condition: string, ...values: unknown[]): D1Statement {
    return this.db.prepare(`INSERT INTO style_guard (reason) SELECT 'precondition' WHERE NOT (${condition})`).bind(...values);
  }

  private async commit(statements: D1Statement[]): Promise<void> {
    try { await this.db.batch(statements); } catch (reason) { throw translateD1Error(reason); }
  }

  private auditId(at: number): string {
    this.sequence = (this.sequence + 1) % 0x10000;
    return `aud_${at.toString(16).padStart(12, "0")}${this.sequence.toString(16).padStart(4, "0")}${this.newId("x").slice(2, 8)}`;
  }

  private audit(actor: Actor, action: AuditEntry["action"], styleId: string | null, revision: number | null, detail: Record<string, unknown>, at: number,
    outcome: "success" | "conflict" | "rejected" = "success"): D1Statement {
    return this.db.prepare("INSERT INTO style_audit (id, occurred_at, actor, action, style_id, revision, outcome, detail_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(this.auditId(at), at, actor.id, action, styleId, revision, outcome, JSON.stringify({ actorName: actor.name, ...detail }));
  }

  /** The member-visible catalog changed: the ETag of the member catalog moves, so every open library revalidates. */
  private bumpCatalog(categories = false): D1Statement {
    return this.db.prepare("UPDATE style_catalog_meta SET catalog_version = catalog_version + 1, categories_version = categories_version + ? WHERE singleton = 1").bind(categories ? 1 : 0);
  }

  /** Runs one admin action. A refused action leaves a best-effort audit row; the refusal itself is never hidden by an audit failure. */
  private async attempt<T>(action: AuditEntry["action"], actor: Actor, target: { styleId?: string | undefined; revision?: number | undefined }, work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof CatalogError && auditedFailures.has(error.code)) {
        try {
          await this.audit(actor, action, target.styleId ?? null, target.revision ?? null, { code: error.code, message: error.message }, this.now(),
            error.code === "conflict" || error.code === "precondition" ? "conflict" : "rejected").run();
        } catch { /* the original error is the one that matters */ }
      }
      throw error;
    }
  }

  // ---- row access ------------------------------------------------------------------------------------------------

  private categoryRows(): Promise<CategoryRow[]> { return this.many<CategoryRow>(`SELECT ${categoryColumns} FROM style_categories`); }

  private async styleRow(styleId: string): Promise<StyleRow> {
    const row = await this.one<StyleRow>("SELECT * FROM styles WHERE id = ?", styleId);
    if (!row) throw new CatalogError("not-found", "Không tìm thấy Style.");
    return row;
  }

  private async revisionRow(styleId: string, revision: number): Promise<RevisionRow> {
    const row = await this.one<RevisionRow>(`SELECT ${revisionColumns} FROM style_revisions WHERE style_id = ? AND revision = ?`, styleId, revision);
    if (!row) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
    return row;
  }

  private async readDocument(styleId: string, revision: number): Promise<StyleDocument> {
    const row = await this.one<{ document_gzip_b64: string }>("SELECT document_gzip_b64 FROM style_revisions WHERE style_id = ? AND revision = ?", styleId, revision);
    if (!row) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
    return JSON.parse(await decodeDocument(row.document_gzip_b64, d1Limits.maxDocumentBytes + 1024 * 1024)) as StyleDocument;
  }

  private stored(row: RevisionRow, document: StyleDocument): StoredRevision {
    const info = toInfo(row);
    return { styleId: info.styleId, revision: info.revision, state: info.state, categoryId: info.categoryId, document, createdAt: info.createdAt, createdBy: info.createdBy,
      updatedAt: info.updatedAt, updatedBy: info.updatedBy, ...optional("contentHash", info.contentHash), ...optional("publishedAt", info.publishedAt), ...optional("publishedBy", info.publishedBy),
      ...optional("withdrawnAt", info.withdrawnAt), ...optional("withdrawnBy", info.withdrawnBy), ...optional("revokedAt", info.revokedAt), ...optional("revokedBy", info.revokedBy),
      ...optional("revokeReason", info.revokeReason) };
  }

  // ---- categories ------------------------------------------------------------------------------------------------

  async listCategories(options: { includeArchived?: boolean } = {}): Promise<readonly StyleCategory[]> {
    return (await this.categoryRows()).map(toCategory).filter(category => options.includeArchived || !category.archived).sort(byOrder);
  }

  saveCategory(input: CategoryInput, actor: Actor): Promise<StyleCategory> {
    return this.attempt(input.id ? "category.update" : "category.create", actor, {}, async () => {
      const rows = (await this.categoryRows()).map(toCategory);
      const problem = validateCategoryName(input.name, rows, input.id);
      if (problem) throw new CatalogError("invalid", problem);
      const name = input.name.trim();
      const description = input.description?.trim() || null;
      const at = this.now();
      if (input.id) {
        const current = rows.find(category => category.id === input.id);
        if (!current) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
        if (input.expectedVersion !== undefined && input.expectedVersion !== current.version) {
          throw new CatalogError("conflict", "Danh mục đã được thay đổi ở một phiên khác. Mở lại dữ liệu mới trước khi lưu.");
        }
        await this.commit([
          this.guard("EXISTS (SELECT 1 FROM style_categories WHERE id = ? AND version = ?)", current.id, current.version),
          this.db.prepare("UPDATE style_categories SET name = ?, name_key = ?, description = ?, version = version + 1, updated_at = ? WHERE id = ?").bind(name, fold(name), description, at, current.id),
          this.bumpCatalog(true),
          this.audit(actor, "category.update", null, null, { categoryId: current.id, name }, at),
        ]);
        return toCategory((await this.one<CategoryRow>(`SELECT ${categoryColumns} FROM style_categories WHERE id = ?`, current.id))!);
      }
      if (rows.length >= maxCategories) throw new CatalogError("invalid", `Tối đa ${maxCategories} danh mục.`);
      const id = this.newId("cat");
      await this.commit([
        this.guard("(SELECT COUNT(*) FROM style_categories) < ?", maxCategories),
        this.db.prepare(`INSERT INTO style_categories (id, name, name_key, description, sort_order, archived, version, created_at, updated_at)
          SELECT ?, ?, ?, ?, COALESCE(MAX(sort_order), -1) + 1, 0, 1, ?, ? FROM style_categories`).bind(id, name, fold(name), description, at, at),
        this.bumpCatalog(true),
        this.audit(actor, "category.create", null, null, { categoryId: id, name }, at),
      ]);
      return toCategory((await this.one<CategoryRow>(`SELECT ${categoryColumns} FROM style_categories WHERE id = ?`, id))!);
    });
  }

  reorderCategories(ids: readonly string[], actor: Actor): Promise<readonly StyleCategory[]> {
    return this.attempt("category.reorder", actor, {}, async () => {
      const [rows, meta] = await Promise.all([this.categoryRows(), this.one<{ categories_version: number }>("SELECT categories_version FROM style_catalog_meta WHERE singleton = 1")]);
      const categories = rows.map(toCategory);
      const known = new Set(categories.map(category => category.id));
      if (new Set(ids).size !== ids.length || ids.some(id => !known.has(id))) throw new CatalogError("invalid", "Danh sách danh mục không hợp lệ.");
      const rest = categories.filter(category => !ids.includes(category.id)).sort(byOrder).map(category => category.id);
      const position = new Map([...ids, ...rest].map((id, index) => [id, index]));
      const changed = categories.filter(category => category.order !== position.get(category.id));
      const at = this.now();
      const statements: D1Statement[] = [this.guard("(SELECT categories_version FROM style_catalog_meta WHERE singleton = 1) = ?", meta!.categories_version)];
      if (changed.length) {
        // One statement keeps the new order atomic. 3n + 2 bound parameters stay below D1's 100 for the 30 categories allowed.
        const cases = changed.map(() => "WHEN ? THEN ?").join(" ");
        statements.push(this.db.prepare(`UPDATE style_categories SET sort_order = CASE id ${cases} ELSE sort_order END, version = version + 1, updated_at = ? WHERE id IN (${changed.map(() => "?").join(", ")})`)
          .bind(...changed.flatMap(category => [category.id, position.get(category.id)!]), at, ...changed.map(category => category.id)));
      }
      statements.push(this.bumpCatalog(true), this.audit(actor, "category.reorder", null, null, { order: [...position.keys()] }, at));
      await this.commit(statements);
      return this.listCategories({ includeArchived: true });
    });
  }

  archiveCategory(id: string, archived: boolean, actor: Actor): Promise<StyleCategory> {
    return this.attempt("category.archive", actor, {}, async () => {
      const row = await this.one<CategoryRow>(`SELECT ${categoryColumns} FROM style_categories WHERE id = ?`, id);
      if (!row) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
      // What counts is the category users see: the one stored on the PUBLISHED revision, not the one a Draft is heading to.
      const shown = `EXISTS (SELECT 1 FROM styles s JOIN style_revisions r ON r.style_id = s.id AND r.revision = s.published_revision WHERE r.category_id = ?)`;
      if (archived && (await this.one(`SELECT 1 AS found WHERE ${shown}`, id))) {
        throw new CatalogError("blocked", "Danh mục còn Style đang xuất bản. Gỡ xuất bản hoặc chuyển Style trước khi lưu trữ.");
      }
      const at = this.now();
      await this.commit([
        this.guard(`EXISTS (SELECT 1 FROM style_categories WHERE id = ? AND version = ?)${archived ? ` AND NOT ${shown}` : ""}`, ...(archived ? [id, row.version, id] : [id, row.version])),
        this.db.prepare("UPDATE style_categories SET archived = ?, version = version + 1, updated_at = ? WHERE id = ?").bind(archived ? 1 : 0, at, id),
        this.bumpCatalog(true),
        this.audit(actor, "category.archive", null, null, { categoryId: id, archived }, at),
      ]);
      return toCategory((await this.one<CategoryRow>(`SELECT ${categoryColumns} FROM style_categories WHERE id = ?`, id))!);
    });
  }

  // ---- admin reads -----------------------------------------------------------------------------------------------

  async listStyles(filter: AdminFilter = {}): Promise<readonly StyleSummary[]> {
    const rows = await this.many<{
      id: string; version: number; latest_revision: number; published_revision: number | null; ever_published: number; updated_at: number;
      l_name: string; l_category: string; l_state: RevisionState; l_tags: string; l_tempo: number; l_num: number; l_den: number;
      p_category: string | null; p_tempo: number | null; p_num: number | null; p_den: number | null;
    }>(`SELECT s.id, s.version, s.latest_revision, s.published_revision, s.ever_published, s.updated_at,
        l.name AS l_name, l.category_id AS l_category, l.state AS l_state, l.tags_json AS l_tags, l.tempo_bpm AS l_tempo, l.meter_numerator AS l_num, l.meter_denominator AS l_den,
        p.category_id AS p_category, p.tempo_bpm AS p_tempo, p.meter_numerator AS p_num, p.meter_denominator AS p_den
      FROM styles s
      JOIN style_revisions l ON l.style_id = s.id AND l.revision = s.latest_revision
      LEFT JOIN style_revisions p ON p.style_id = s.id AND p.revision = s.published_revision`);
    const query = filter.query ? fold(filter.query) : "";
    return rows.map((row): StyleSummary => {
      const record = { publishedRevision: row.published_revision ?? undefined, everPublished: row.ever_published === 1 };
      return { styleId: row.id, name: row.l_name, categoryId: row.l_category, ...optional("publishedCategoryId", row.p_category),
        status: publicationStatus(record as StyleRecord), latestRevision: row.latest_revision, latestState: row.l_state, ...optional("publishedRevision", row.published_revision),
        defaultTempoBpm: row.p_tempo ?? row.l_tempo, meter: { numerator: row.p_num ?? row.l_num, denominator: row.p_den ?? row.l_den },
        tags: JSON.parse(row.l_tags) as string[], updatedAt: iso(row.updated_at), version: row.version };
    }).filter(item => (!filter.categoryId || item.categoryId === filter.categoryId) && (!filter.status || item.status === filter.status) &&
      (!query || fold(`${item.name} ${item.tags.join(" ")}`).includes(query)))
      .sort((left, right) => left.name.localeCompare(right.name) || left.styleId.localeCompare(right.styleId));
  }

  async getStyle(styleId: string): Promise<StyleDetail> {
    const record = toRecord(await this.styleRow(styleId));
    const rows = await this.many<RevisionRow>(`SELECT ${revisionColumns} FROM style_revisions WHERE style_id = ? ORDER BY revision DESC`, styleId);
    return { record, status: publicationStatus(record), revisions: rows.map(toInfo) };
  }

  async getRevision(styleId: string, revision: number): Promise<StyleRevision> {
    const [style, row] = await Promise.all([this.styleRow(styleId), this.revisionRow(styleId, revision)]);
    return { ...this.stored(row, await this.readDocument(styleId, revision)), styleVersion: style.version };
  }

  async checkPublish(styleId: string, revision: number): Promise<readonly Issue[]> {
    const [row, categories] = await Promise.all([this.revisionRow(styleId, revision), this.listCategories({ includeArchived: true })]);
    return validatePublish(await this.readDocument(styleId, revision), row.category_id, categories, this.library);
  }

  async preflight(categoryId: string, document: StyleDocument): Promise<{ readonly draft: readonly Issue[]; readonly publish: readonly Issue[] }> {
    const categories = await this.listCategories({ includeArchived: true });
    return { draft: validateDraft(document, categoryId, categories), publish: validatePublish(document, categoryId, categories, this.library) };
  }

  async exportRevision(styleId: string, revision: number): Promise<StyleExport> {
    const found = await this.getRevision(styleId, revision);
    return makeExport(found.document, new Date(this.now()).toISOString(), { styleId, revision, state: found.state });
  }

  async listAudit(options: { styleId?: string; limit?: number } = {}): Promise<readonly StyleAuditRecord[]> {
    const limit = Math.min(Math.max(Math.trunc(options.limit ?? 100), 1), 500);
    const rows = await this.many<{ id: string; occurred_at: number; actor: string; action: AuditEntry["action"]; style_id: string | null; revision: number | null; outcome: StyleAuditRecord["outcome"]; detail_json: string }>(
      `SELECT id, occurred_at, actor, action, style_id, revision, outcome, detail_json FROM style_audit ${options.styleId ? "WHERE style_id = ?" : ""} ORDER BY occurred_at DESC, id DESC LIMIT ?`,
      ...(options.styleId ? [options.styleId, limit] : [limit]));
    return rows.map(row => ({ id: row.id, at: iso(row.occurred_at), actor: row.actor, action: row.action, styleId: row.style_id, revision: row.revision, outcome: row.outcome,
      detail: JSON.parse(row.detail_json) as Record<string, unknown> }));
  }

  // ---- admin writes ----------------------------------------------------------------------------------------------

  /** Canonical, size-checked and compressed. Nothing is written yet. */
  private async prepare(document: StyleDocument, styleId: string, revision: number, categories: readonly StyleCategory[], categoryId: string) {
    const aligned = align(document, styleId, revision);
    const canonical = canonicalJson(aligned);
    const rawBytes = new TextEncoder().encode(canonical).length;
    if (rawBytes > d1Limits.maxDocumentBytes) {
      throw new CatalogError("too-large", `Tài liệu Style ${(rawBytes / 1048576).toFixed(1)} MiB vượt giới hạn ${d1Limits.maxDocumentBytes / 1048576} MiB.`);
    }
    const problems = blocking(validateDraft(aligned, categoryId, categories));
    if (problems.length) throw new CatalogError("invalid", "Style chưa hợp lệ để lưu bản nháp.", problems.map(issue => issue.message));
    const encoded = await encodeDocument(canonical);
    if (encoded.b64.length > d1Limits.maxCompressedChars) throw new CatalogError("too-large", "Tài liệu nén vẫn vượt giới hạn một dòng của cơ sở dữ liệu.");
    return { aligned, encoded };
  }

  private revisionValues(document: StyleDocument, encoded: { b64: string; rawBytes: number; gzipBytes: number }, categoryId: string) {
    const sections = describeSections(document.style).filter(section => !section.empty).map(section => section.id);
    return [categoryId, document.meta.name, document.meta.description, JSON.stringify(document.meta.tags), document.meta.defaultTempoBpm, document.meta.meter.numerator,
      document.meta.meter.denominator, document.schemaVersion, document.rights.basis, document.rights.confirmed ? 1 : 0, document.warnings.length, JSON.stringify(sections),
      document.source.kind, document.source.sha256 ?? null, encoded.rawBytes, encoded.gzipBytes, encoded.b64] as const;
  }

  private insertRevision(styleId: string, revision: number, document: StyleDocument, encoded: { b64: string; rawBytes: number; gzipBytes: number }, categoryId: string, actor: Actor, at: number): D1Statement {
    return this.db.prepare(`INSERT INTO style_revisions (style_id, revision, state, category_id, name, description, tags_json, tempo_bpm, meter_numerator, meter_denominator,
        schema_version, rights_basis, rights_confirmed, warning_count, sections_json, source_kind, source_sha256, document_bytes, document_gzip_bytes, document_gzip_b64,
        content_hash, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`)
      .bind(styleId, revision, ...this.revisionValues(document, encoded, categoryId), at, actor.id, at, actor.id);
  }

  private soundRefs(styleId: string, revision: number, document: StyleDocument): D1Statement[] {
    const unique = new Map(document.soundRefs.map(ref => [ref.instrumentId, ref]));
    return [...unique.values()].map(ref => this.db.prepare(`INSERT INTO style_sound_refs (style_id, revision, instrument_id, instrument_revision, pack_id, pack_revision, track_ids_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(styleId, revision, ref.instrumentId, ref.instrumentRevision, ref.packId, ref.packRevision, JSON.stringify(ref.trackIds)));
  }

  saveDraft(input: SaveDraftInput, actor: Actor): Promise<StyleRevision> {
    return this.attempt("style.draft", actor, { styleId: input.styleId }, () => this.writeDraft(input, actor, "style.draft"));
  }

  acceptSubmission(input: SaveDraftInput, actor: Actor, ticket: string, origin: {styleId:string;revision:number}) {
    return this.writeDraft(input,actor,"style.draft",origin,{ticket},ticket);
  }

  private async writeDraft(input: SaveDraftInput, actor: Actor, action: "style.draft" | "style.save-as", derivedFrom?: { styleId: string; revision: number }, extra: Record<string, unknown> = {}, ticket?:string): Promise<StyleRevision> {
    const categories = await this.listCategories({ includeArchived: true });
    const existing = input.styleId ? await this.styleRow(input.styleId) : undefined;
    if (existing) requireVersion(existing, input.expectedVersion);
    if (existing && input.expectedRevision !== undefined && input.expectedRevision !== existing.latest_revision) {
      throw new CatalogError("conflict", `Style đã có phiên bản ${existing.latest_revision} mới hơn bản đang mở (${input.expectedRevision}). Mở lại phiên bản mới nhất trước khi lưu.`);
    }
    const latest = existing ? await this.revisionRow(existing.id, existing.latest_revision) : undefined;
    const styleId = existing?.id ?? this.newId("sty");
    // A draft is edited in place. Anything else (published, superseded, withdrawn, revoked) is frozen: edits open the next revision.
    const inPlace = latest?.state === "draft";
    const revision = inPlace ? latest.revision : (existing?.latest_revision ?? 0) + 1;
    const { aligned, encoded } = await this.prepare(input.document, styleId, revision, categories, input.categoryId);
    const at = this.now();
    const notArchived = this.guard("EXISTS (SELECT 1 FROM style_categories WHERE id = ? AND archived = 0)", input.categoryId);
    const detail = { name: aligned.meta.name, categoryId: input.categoryId, documentBytes: encoded.rawBytes, gzipBytes: encoded.gzipBytes, ...extra };
    const statements: D1Statement[] = [];
    if(ticket) statements.push(this.guard("EXISTS(SELECT 1 FROM style_submissions WHERE ticket=? AND decision IS NULL)",ticket),
      this.db.prepare("UPDATE style_submissions SET decision=? WHERE ticket=?").bind(styleId,ticket));
    if (!existing) {
      statements.push(notArchived,
        this.db.prepare(`INSERT INTO styles (id, version, latest_revision, published_revision, ever_published, derived_style_id, derived_revision, created_at, created_by, updated_at, updated_by)
          VALUES (?, 1, 1, NULL, 0, ?, ?, ?, ?, ?, ?)`).bind(styleId, derivedFrom?.styleId ?? null, derivedFrom?.revision ?? null, at, actor.id, at, actor.id));
      if (derivedFrom) statements.unshift(this.guard("NOT EXISTS (SELECT 1 FROM style_revisions WHERE style_id = ? AND revision = ? AND state = 'revoked')", derivedFrom.styleId, derivedFrom.revision));
      statements.push(this.insertRevision(styleId, revision, aligned, encoded, input.categoryId, actor, at));
    } else {
      statements.push(
        this.guard(`EXISTS (SELECT 1 FROM styles WHERE id = ? AND version = ? AND latest_revision = ?) AND EXISTS (SELECT 1 FROM style_revisions WHERE style_id = ? AND revision = ? AND state ${inPlace ? "=" : "<>"} 'draft')`,
          styleId, existing.version, existing.latest_revision, styleId, existing.latest_revision), notArchived);
      if (inPlace) {
        statements.push(this.db.prepare(`UPDATE style_revisions SET category_id = ?, name = ?, description = ?, tags_json = ?, tempo_bpm = ?, meter_numerator = ?, meter_denominator = ?, schema_version = ?,
          rights_basis = ?, rights_confirmed = ?, warning_count = ?, sections_json = ?, source_kind = ?, source_sha256 = ?, document_bytes = ?, document_gzip_bytes = ?, document_gzip_b64 = ?,
          updated_at = ?, updated_by = ? WHERE style_id = ? AND revision = ? AND state = 'draft'`).bind(...this.revisionValues(aligned, encoded, input.categoryId), at, actor.id, styleId, revision),
          this.db.prepare("DELETE FROM style_sound_refs WHERE style_id = ? AND revision = ?").bind(styleId, revision));
      } else {
        statements.push(this.insertRevision(styleId, revision, aligned, encoded, input.categoryId, actor, at));
      }
      statements.push(this.db.prepare("UPDATE styles SET latest_revision = ?, version = version + 1, updated_at = ?, updated_by = ? WHERE id = ?").bind(revision, at, actor.id, styleId));
    }
    statements.push(...this.soundRefs(styleId, revision, aligned), this.audit(actor, action, styleId, revision, detail, at));
    await this.commit(statements);
    return this.getRevision(styleId, revision);
  }

  saveAsNew(input: SaveAsNewInput, actor: Actor): Promise<StyleRevision> {
    return this.attempt("style.save-as", actor, { styleId: input.derivedFrom?.styleId, revision: input.derivedFrom?.revision }, async () => {
      if (input.derivedFrom) {
        const source = await this.one<{ state: RevisionState }>("SELECT state FROM style_revisions WHERE style_id = ? AND revision = ?", input.derivedFrom.styleId, input.derivedFrom.revision);
        if (source?.state === "revoked") throw new CatalogError("blocked", "Phiên bản nguồn đã bị thu hồi vì lý do quyền sử dụng. Không tạo bản sao từ phiên bản này.");
      }
      return this.writeDraft({ categoryId: input.categoryId, document: withUnconfirmedRights(input.document) }, actor, "style.save-as", input.derivedFrom,
        input.derivedFrom ? { derivedFrom: `${input.derivedFrom.styleId}@${input.derivedFrom.revision}` } : {});
    });
  }

  publish(styleId: string, revision: number, actor: Actor, options: PublishOptions = {}): Promise<StyleRevision> {
    return this.attempt("style.publish", actor, { styleId, revision }, async () => {
      const [record, row, categories] = await Promise.all([this.styleRow(styleId), this.revisionRow(styleId, revision), this.listCategories({ includeArchived: true })]);
      requireVersion(record, options.expectedVersion);
      if (row.state === "published") throw new CatalogError("invalid", "Phiên bản này đã được xuất bản.");
      if (row.state === "revoked") throw new CatalogError("revoked", "Phiên bản đã bị thu hồi và không thể xuất bản lại.");
      if (row.state === "superseded") throw new CatalogError("immutable", "Phiên bản đã bị thay thế. Lưu thành bản nháp mới để xuất bản lại.");
      if (!canTransition(row.state, "published")) throw new CatalogError("immutable", "Phiên bản này không thể xuất bản.");
      const document = await this.readDocument(styleId, revision);
      const problems = blocking(validatePublish(document, row.category_id, categories, this.library));
      if (problems.length) throw new CatalogError("blocked", "Chưa thể xuất bản Style.", problems.map(issue => issue.message));
      if (document.warnings.length && !options.acknowledgedWarnings) {
        throw new CatalogError("blocked", "Cần xác nhận đã xem các cảnh báo nhập Style trước khi xuất bản.", [`${document.warnings.length} cảnh báo chưa được xác nhận.`]);
      }
      const hash = await sha256Hex(canonicalJson(document));
      if (row.content_hash && row.content_hash !== hash) throw new CatalogError("immutable", "Nội dung phiên bản đã xuất bản trước đây không còn khớp mã băm. Dừng để kiểm tra dữ liệu.");
      const at = this.now();
      const previous = record.published_revision;
      const statements: D1Statement[] = [
        this.guard(`EXISTS (SELECT 1 FROM styles WHERE id = ? AND version = ? AND published_revision IS ?)
          AND EXISTS (SELECT 1 FROM style_revisions WHERE style_id = ? AND revision = ? AND state = ?)
          AND EXISTS (SELECT 1 FROM style_categories WHERE id = ? AND archived = 0)`, styleId, record.version, previous, styleId, revision, row.state, row.category_id),
      ];
      if (previous !== null && previous !== revision) {
        statements.push(this.db.prepare("UPDATE style_revisions SET state = 'superseded', updated_at = ?, updated_by = ? WHERE style_id = ? AND revision = ? AND state = 'published'").bind(at, actor.id, styleId, previous));
      }
      statements.push(
        this.db.prepare(`UPDATE style_revisions SET state = 'published', content_hash = ?, published_at = ?, published_by = ?, withdrawn_at = NULL, withdrawn_by = NULL,
          updated_at = ?, updated_by = ? WHERE style_id = ? AND revision = ? AND state = ?`).bind(hash, at, actor.id, at, actor.id, styleId, revision, row.state),
        this.db.prepare("UPDATE styles SET published_revision = ?, ever_published = 1, version = version + 1, updated_at = ?, updated_by = ? WHERE id = ?").bind(revision, at, actor.id, styleId),
        this.bumpCatalog(),
        this.audit(actor, "style.publish", styleId, revision, { name: row.name, categoryId: row.category_id, contentHash: hash, superseded: previous !== null && previous !== revision ? previous : null,
          acknowledgedWarnings: options.acknowledgedWarnings === true, republished: row.state === "withdrawn" }, at));
      await this.commit(statements);
      return this.getRevision(styleId, revision);
    });
  }

  unpublish(styleId: string, actor: Actor, options: VersionGuard = {}): Promise<StyleRecord> {
    return this.attempt("style.unpublish", actor, { styleId }, async () => {
      const record = await this.styleRow(styleId);
      requireVersion(record, options.expectedVersion);
      if (record.published_revision === null) throw new CatalogError("invalid", "Style này chưa được xuất bản.");
      const revision = record.published_revision;
      const at = this.now();
      await this.commit([
        this.guard("EXISTS (SELECT 1 FROM styles WHERE id = ? AND version = ? AND published_revision = ?)", styleId, record.version, revision),
        this.db.prepare("UPDATE style_revisions SET state = 'withdrawn', withdrawn_at = ?, withdrawn_by = ?, updated_at = ?, updated_by = ? WHERE style_id = ? AND revision = ? AND state = 'published'")
          .bind(at, actor.id, at, actor.id, styleId, revision),
        this.db.prepare("UPDATE styles SET published_revision = NULL, version = version + 1, updated_at = ?, updated_by = ? WHERE id = ?").bind(at, actor.id, styleId),
        this.bumpCatalog(),
        this.audit(actor, "style.unpublish", styleId, revision, {}, at),
      ]);
      return toRecord(await this.styleRow(styleId));
    });
  }

  revoke(styleId: string, revision: number, actor: Actor, input: RevokeInput): Promise<StyleRecord> {
    return this.attempt("style.revoke", actor, { styleId, revision }, async () => {
      const [record, row] = await Promise.all([this.styleRow(styleId), this.revisionRow(styleId, revision)]);
      requireVersion(record, input.expectedVersion);
      const reason = input.reason.trim();
      if (reason.length < minRevokeReason || reason.length > maxRevokeReason) throw new CatalogError("invalid", `Ghi lý do thu hồi (${minRevokeReason}–${maxRevokeReason} ký tự).`);
      if (row.state === "revoked") throw new CatalogError("invalid", "Phiên bản này đã bị thu hồi.");
      if (!canTransition(row.state, "revoked")) throw new CatalogError("invalid", "Chỉ thu hồi được phiên bản đã từng xuất bản.");
      const at = this.now();
      const wasPublished = record.published_revision === revision;
      await this.commit([
        this.guard("EXISTS (SELECT 1 FROM styles WHERE id = ? AND version = ?) AND EXISTS (SELECT 1 FROM style_revisions WHERE style_id = ? AND revision = ? AND state = ?)",
          styleId, record.version, styleId, revision, row.state),
        this.db.prepare(`UPDATE style_revisions SET state = 'revoked', revoked_at = ?, revoked_by = ?, revoke_reason = ?, updated_at = ?, updated_by = ? WHERE style_id = ? AND revision = ? AND state = ?`)
          .bind(at, actor.id, reason, at, actor.id, styleId, revision, row.state),
        this.db.prepare(`UPDATE styles SET ${wasPublished ? "published_revision = NULL, " : ""}version = version + 1, updated_at = ?, updated_by = ? WHERE id = ?`).bind(at, actor.id, styleId),
        this.bumpCatalog(),
        this.audit(actor, "style.revoke", styleId, revision, { reason, wasPublished, previousState: row.state }, at),
      ]);
      return toRecord(await this.styleRow(styleId));
    });
  }

  /** An administrator action that changes nothing in the catalog but must be traceable (for example exporting a backup). */
  async recordEvent(actor: Actor, action: AuditEntry["action"], detail: Record<string, unknown>): Promise<void> {
    await this.commit([this.audit(actor, action, null, null, detail, this.now())]);
  }

  /** Current version token of a Style, or `not-found`. The HTTP layer uses it to answer 404 before 428. */
  async styleVersion(styleId: string): Promise<number> { return (await this.styleRow(styleId)).version; }

  async categoryVersion(id: string): Promise<number> {
    const row = await this.one<{ version: number }>("SELECT version FROM style_categories WHERE id = ?", id);
    if (!row) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
    return row.version;
  }

  // ---- member reads ----------------------------------------------------------------------------------------------

  /** A cheap read the member catalog endpoint uses to answer `If-None-Match` without building the list. */
  async catalogVersion(): Promise<number> {
    return (await this.one<{ catalog_version: number }>("SELECT catalog_version FROM style_catalog_meta WHERE singleton = 1"))!.catalog_version;
  }

  /** Version, categories and published summaries from one transaction, so the ETag never claims to be newer than the content. */
  async publishedSnapshot(): Promise<PublishedSnapshot> {
    const [meta, categories, published] = await this.db.batch([
      this.db.prepare("SELECT catalog_version FROM style_catalog_meta WHERE singleton = 1"),
      this.db.prepare(`SELECT ${categoryColumns} FROM style_categories`),
      this.db.prepare(`SELECT ${publishedColumns} ${publishedFrom}`),
    ]);
    const styles = ((published?.results ?? []) as PublishedRow[]).map(toSummary);
    const list = ((categories?.results ?? []) as CategoryRow[]).map(toCategory);
    return { version: ((meta?.results ?? []) as { catalog_version: number }[])[0]!.catalog_version, categories: countByCategory(list, styles), styles: filterPublished(styles) };
  }

  async listPublishedCategories(): Promise<readonly CategoryCount[]> { return (await this.publishedSnapshot()).categories; }

  async listPublished(filter: PublishedFilter = {}): Promise<readonly PublishedSummary[]> {
    return filterPublished((await this.publishedSnapshot()).styles, filter);
  }

  private async playback(styleId: string, revision: number, contentHash: string, documentBytes: number): Promise<PlaybackDocument> {
    const key = `${styleId}@${revision}#${contentHash}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const document = toPlaybackDocument(await this.readDocument(styleId, revision));
    this.cache.set(key, document, documentBytes);
    return document;
  }

  async getPublished(styleId: string): Promise<PublishedStyle> {
    const row = await this.one<PublishedRow & { document_bytes: number }>(`SELECT ${publishedColumns}, r.document_bytes ${publishedFrom} WHERE s.id = ?`, styleId);
    if (!row) throw new CatalogError("not-found", "Style này không còn trong thư viện.");
    return { styleId: row.style_id, revision: row.revision, contentHash: row.content_hash, categoryId: row.category_id, categoryName: row.category_name,
      document: await this.playback(row.style_id, row.revision, row.content_hash, row.document_bytes) };
  }

  /** A project keeps `styleId@revision`. A revision that was published once keeps playing after it is replaced or withdrawn, unless it was revoked. */
  async resolvePinned(styleId: string, revision: number): Promise<PinnedStyle> {
    const row = await this.one<{ state: RevisionState; content_hash: string | null; category_id: string; document_bytes: number; category_name: string | null }>(
      `SELECT r.state, r.content_hash, r.category_id, r.document_bytes, c.name AS category_name FROM style_revisions r
       LEFT JOIN style_categories c ON c.id = r.category_id WHERE r.style_id = ? AND r.revision = ?`, styleId, revision);
    if (!row || row.state === "draft" || !row.content_hash) throw new CatalogError("not-found", "Phiên bản Style này chưa từng được xuất bản.");
    if (row.state === "revoked") throw new CatalogError("revoked", "Phiên bản Style này đã bị thu hồi và không còn được cung cấp.");
    return { revision: { styleId, revision, contentHash: row.content_hash, categoryId: row.category_id, categoryName: row.category_name ?? row.category_id,
      document: await this.playback(styleId, revision, row.content_hash, row.document_bytes) }, availability: row.state === "published" ? "current" : row.state };
  }
}
