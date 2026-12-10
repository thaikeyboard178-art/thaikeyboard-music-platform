import { CatalogError, canonicalJson, sha256Hex, type Actor } from "../model";
import type { D1Like, D1Statement } from "./d1";
import { decodeDocument } from "./codec";
import { d1Limits } from "./d1";

/**
 * Backup and recovery of the Style Library. GitHub is not a backup of server data: this is.
 *
 * A backup is a JSON file holding every row of the style_* tables exactly as stored (documents stay gzip+base64), plus a digest.
 * Restore is for a freshly migrated, EMPTY database: published revisions can never be deleted (database triggers), so a half-finished
 * restore is discarded together with its database and started again, never repaired in place.
 */
export const backupFormat = "thaikeyboard-style-library-backup";
export const backupFormatVersion = 1;

type Row = Record<string, unknown>;

const columns = {
  meta: ["singleton", "catalog_version", "categories_version", "schema_version"],
  categories: ["id", "name", "name_key", "description", "sort_order", "archived", "version", "created_at", "updated_at"],
  styles: ["id", "version", "latest_revision", "published_revision", "ever_published", "derived_style_id", "derived_revision", "created_at", "created_by", "updated_at", "updated_by"],
  revisions: ["style_id", "revision", "state", "category_id", "name", "description", "tags_json", "tempo_bpm", "meter_numerator", "meter_denominator", "schema_version", "rights_basis",
    "rights_confirmed", "warning_count", "sections_json", "source_kind", "source_sha256", "document_bytes", "document_gzip_bytes", "document_gzip_b64", "content_hash", "created_at",
    "created_by", "updated_at", "updated_by", "published_at", "published_by", "withdrawn_at", "withdrawn_by", "revoked_at", "revoked_by", "revoke_reason"],
  soundRefs: ["style_id", "revision", "instrument_id", "instrument_revision", "pack_id", "pack_revision", "track_ids_json"],
  audit: ["id", "occurred_at", "actor", "action", "style_id", "revision", "outcome", "detail_json"],
} as const;

const tableOf = { meta: "style_catalog_meta", categories: "style_categories", styles: "styles", revisions: "style_revisions", soundRefs: "style_sound_refs", audit: "style_audit" } as const;
export type BackupTable = keyof typeof columns;

export interface BackupFile {
  readonly format: typeof backupFormat;
  readonly formatVersion: typeof backupFormatVersion;
  readonly exportedAt: string;
  readonly tables: Readonly<Record<BackupTable, readonly Row[]>>;
  readonly counts: Readonly<Record<BackupTable, number>>;
  /** SHA-256 of the canonical JSON of `tables`. A truncated or edited file does not restore. */
  readonly digest: string;
}

const pageSize = 50;

async function readAll(db: D1Like, table: BackupTable, order: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = (await db.prepare(`SELECT ${columns[table].join(", ")} FROM ${tableOf[table]} ORDER BY ${order} LIMIT ${pageSize} OFFSET ?`).bind(offset).all<Row>()).results;
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export async function exportBackup(db: D1Like, now: () => Date = () => new Date()): Promise<BackupFile> {
  const tables = {
    meta: await readAll(db, "meta", "singleton"),
    categories: await readAll(db, "categories", "sort_order, id"),
    styles: await readAll(db, "styles", "id"),
    revisions: await readAll(db, "revisions", "style_id, revision"),
    soundRefs: await readAll(db, "soundRefs", "style_id, revision, instrument_id"),
    audit: await readAll(db, "audit", "occurred_at, id"),
  };
  const counts = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length])) as Record<BackupTable, number>;
  return { format: backupFormat, formatVersion: backupFormatVersion, exportedAt: now().toISOString(), tables, counts, digest: await sha256Hex(canonicalJson(tables)) };
}

/** Facts that must always hold. Run after a restore, after a suspected incident, or on a schedule. An empty list means consistent. */
export async function checkIntegrity(db: D1Like, options: { verifyHashes?: boolean } = {}): Promise<string[]> {
  const problems: string[] = [];
  const check = async (message: string, sql: string) => {
    const rows = (await db.prepare(sql).all<Row>()).results;
    for (const row of rows) problems.push(`${message}: ${JSON.stringify(row)}`);
  };
  await check("Con trỏ xuất bản không trỏ tới phiên bản published", `SELECT s.id AS style FROM styles s WHERE s.published_revision IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM style_revisions r WHERE r.style_id = s.id AND r.revision = s.published_revision AND r.state = 'published')`);
  await check("Phiên bản published không được Style trỏ tới", `SELECT r.style_id AS style, r.revision FROM style_revisions r WHERE r.state = 'published'
    AND NOT EXISTS (SELECT 1 FROM styles s WHERE s.id = r.style_id AND s.published_revision = r.revision)`);
  await check("Nhiều hơn một phiên bản published", `SELECT style_id AS style, COUNT(*) AS published FROM style_revisions WHERE state = 'published' GROUP BY style_id HAVING COUNT(*) > 1`);
  await check("latest_revision không khớp phiên bản lớn nhất", `SELECT s.id AS style FROM styles s WHERE s.latest_revision <> (SELECT MAX(revision) FROM style_revisions r WHERE r.style_id = s.id)`);
  await check("Style không có phiên bản nào", `SELECT s.id AS style FROM styles s WHERE NOT EXISTS (SELECT 1 FROM style_revisions r WHERE r.style_id = s.id)`);
  await check("Phiên bản đã rời Draft nhưng thiếu content hash", `SELECT style_id AS style, revision FROM style_revisions WHERE state <> 'draft' AND content_hash IS NULL`);
  await check("Phiên bản thu hồi thiếu lý do", `SELECT style_id AS style, revision FROM style_revisions WHERE state = 'revoked' AND (revoke_reason IS NULL OR revoke_reason = '')`);
  await check("Phiên bản published nằm trong danh mục đã lưu trữ", `SELECT r.style_id AS style, r.revision FROM style_revisions r JOIN style_categories c ON c.id = r.category_id WHERE r.state = 'published' AND c.archived = 1`);
  await check("Tham chiếu âm sắc không thuộc phiên bản nào", `SELECT f.style_id AS style, f.revision FROM style_sound_refs f WHERE NOT EXISTS (SELECT 1 FROM style_revisions r WHERE r.style_id = f.style_id AND r.revision = f.revision)`);
  if (options.verifyHashes) {
    let after = ["", 0] as [string, number];
    for (;;) {
      const page = (await db.prepare(`SELECT style_id, revision, content_hash, document_gzip_b64 FROM style_revisions WHERE state <> 'draft' AND (style_id > ? OR (style_id = ? AND revision > ?))
        ORDER BY style_id, revision LIMIT 20`).bind(after[0], after[0], after[1]).all<{ style_id: string; revision: number; content_hash: string; document_gzip_b64: string }>()).results;
      for (const row of page) {
        const document = JSON.parse(await decodeDocument(row.document_gzip_b64, d1Limits.maxDocumentBytes + 1024 * 1024)) as unknown;
        if (await sha256Hex(canonicalJson(document)) !== row.content_hash) problems.push(`Mã băm nội dung không khớp: ${row.style_id}@${row.revision}`);
      }
      if (page.length < 20) break;
      const last = page.at(-1)!;
      after = [last.style_id, last.revision];
    }
  }
  return problems;
}

function validateShape(file: BackupFile) {
  if (file?.format !== backupFormat || file.formatVersion !== backupFormatVersion) throw new CatalogError("invalid", "Tệp không phải bản sao lưu Style Library hợp lệ.");
  for (const name of Object.keys(columns) as BackupTable[]) {
    const rows = file.tables?.[name];
    if (!Array.isArray(rows)) throw new CatalogError("invalid", `Bản sao lưu thiếu bảng ${name}.`);
    if (file.counts?.[name] !== rows.length) throw new CatalogError("invalid", `Số dòng bảng ${name} không khớp bản sao lưu (có thể tệp bị cắt).`);
    const allowed = new Set<string>(columns[name]);
    for (const row of rows) for (const key of Object.keys(row)) if (!allowed.has(key)) throw new CatalogError("invalid", `Cột lạ trong bảng ${name}: ${key}.`);
  }
}

export interface RestoreReport {
  readonly counts: Readonly<Record<BackupTable, number>>;
  readonly problems: readonly string[];
}

const statementsPerBatch = 25;

/**
 * Loads a backup into an EMPTY library. It refuses a library that already holds Styles, a file whose digest or counts disagree, and a
 * revision whose document no longer hashes to its stored content hash. `actor` is recorded in the new audit trail.
 */
export async function restoreBackup(db: D1Like, file: BackupFile, actor: Actor, now: () => number = Date.now): Promise<RestoreReport> {
  validateShape(file);
  if (await sha256Hex(canonicalJson(file.tables)) !== file.digest) throw new CatalogError("invalid", "Mã kiểm tra của bản sao lưu không khớp. Không khôi phục.");
  const existing = await db.prepare("SELECT (SELECT COUNT(*) FROM styles) AS styles, (SELECT COUNT(*) FROM style_audit) AS audit").first<{ styles: number; audit: number }>();
  if (!existing || existing.styles > 0 || existing.audit > 0) throw new CatalogError("blocked", "Chỉ khôi phục vào kho Style trống (cơ sở dữ liệu vừa được migrate).");
  for (const row of file.tables.revisions) {
    if (row.state === "draft") continue;
    const document = JSON.parse(await decodeDocument(String(row.document_gzip_b64), d1Limits.maxDocumentBytes + 1024 * 1024)) as unknown;
    if (await sha256Hex(canonicalJson(document)) !== row.content_hash) throw new CatalogError("invalid", `Nội dung ${String(row.style_id)}@${String(row.revision)} không khớp mã băm. Không khôi phục.`);
  }
  const insert = (table: BackupTable, row: Row): D1Statement => {
    const names = columns[table];
    return db.prepare(`INSERT INTO ${tableOf[table]} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`).bind(...names.map(name => row[name] ?? null));
  };
  const statements: D1Statement[] = [db.prepare("DELETE FROM style_categories").bind(), ...file.tables.categories.map(row => insert("categories", row))];
  // Styles first (a published pointer is allowed on INSERT), then their revisions, references and audit.
  for (const table of ["styles", "revisions", "soundRefs", "audit"] as const) statements.push(...file.tables[table].map(row => insert(table, row)));
  const meta = file.tables.meta[0];
  if (!meta) throw new CatalogError("invalid", "Bản sao lưu thiếu dòng phiên bản danh mục.");
  // The catalog version moves forward so every open member library revalidates after a restore.
  statements.push(db.prepare("UPDATE style_catalog_meta SET catalog_version = ?, categories_version = ? WHERE singleton = 1").bind(Number(meta.catalog_version) + 1, Number(meta.categories_version) + 1));
  try {
    for (let offset = 0; offset < statements.length; offset += statementsPerBatch) await db.batch(statements.slice(offset, offset + statementsPerBatch));
  } catch (reason) {
    throw new CatalogError("unavailable", `Khôi phục dừng giữa chừng (${reason instanceof Error ? reason.message : String(reason)}). Hủy cơ sở dữ liệu này và khôi phục lại từ đầu.`);
  }
  const at = now();
  await db.prepare("INSERT INTO style_audit (id, occurred_at, actor, action, style_id, revision, outcome, detail_json) VALUES (?, ?, ?, 'backup.restore', NULL, NULL, 'success', ?)")
    .bind(`aud_${at.toString(16).padStart(12, "0")}restore`, at, actor.id, JSON.stringify({ actorName: actor.name, counts: file.counts, exportedAt: file.exportedAt })).run();
  return { counts: file.counts, problems: await checkIntegrity(db, { verifyHashes: true }) };
}

/** What a restore must reproduce. Compare the fingerprints of the source and the restored database. */
export async function libraryFingerprint(db: D1Like): Promise<string> {
  const rows = async (sql: string) => (await db.prepare(sql).all<Row>()).results;
  return sha256Hex(canonicalJson({
    categories: await rows("SELECT id, name, description, sort_order, archived, version FROM style_categories ORDER BY id"),
    styles: await rows("SELECT id, version, latest_revision, published_revision, ever_published, derived_style_id, derived_revision, created_by FROM styles ORDER BY id"),
    revisions: await rows("SELECT style_id, revision, state, category_id, name, content_hash, document_bytes, document_gzip_b64, revoke_reason FROM style_revisions ORDER BY style_id, revision"),
    soundRefs: await rows("SELECT * FROM style_sound_refs ORDER BY style_id, revision, instrument_id"),
  }));
}
