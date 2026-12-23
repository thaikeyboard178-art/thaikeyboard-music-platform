import { CatalogError, canonicalJson, sha256Hex, type Actor } from "../model";
import type { D1Like, D1Statement } from "./d1";
import { decodeDocument } from "./codec";
import { d1Limits } from "./d1";

/**
 * Backup and recovery of the Style Library. GitHub is not a backup of server data: this is.
 *
 * R20B · Two kinds of backup:
 *  - the FACTORY backup (format v1, unchanged): the six Factory tables. This is what the Admin page downloads. It does NOT contain
 *    members' Personal Styles, favourites, slot limits or submissions — by the owner's decision, members' own content is theirs
 *    and is not handed to the Admin page;
 *  - the FULL backup (`exportFullBackup`): Factory plus the five R20 tables. It is not served over HTTP; it is made by the operator
 *    tool (tools/style-full-backup.mjs) on the server side, for disaster recovery only.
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

async function readRows(db: D1Like, names: readonly string[], table: string, order: string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = (await db.prepare(`SELECT ${names.join(", ")} FROM ${table} ${table==="style_limits"?"WHERE owner NOT GLOB '!r22b/*'":""} ORDER BY ${order} LIMIT ${pageSize} OFFSET ?`).bind(offset).all<Row>()).results;
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
const readAll = (db: D1Like, table: BackupTable, order: string) => readRows(db, columns[table], tableOf[table], order);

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
  await verifyDocumentHashes(file.tables.revisions);
  await loadRows(db, file.tables, []);
  await recordRestore(db, actor, now, { counts: file.counts, exportedAt: file.exportedAt });
  return { counts: file.counts, problems: await checkIntegrity(db, { verifyHashes: true }) };
}

const insertRow = (db: D1Like, table: string, names: readonly string[], row: Row): D1Statement =>
  db.prepare(`INSERT INTO ${table} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`).bind(...names.map(name => row[name] ?? null));

/** Factory rows (and any extra statements after them) in dependency order, in batches. The caller has checked the database is empty. */
async function loadRows(db: D1Like, tables: Readonly<Record<BackupTable, readonly Row[]>>, extra: readonly D1Statement[]) {
  const insert = (table: BackupTable, row: Row) => insertRow(db, tableOf[table], columns[table], row);
  const statements: D1Statement[] = [db.prepare("DELETE FROM style_categories").bind(), ...tables.categories.map(row => insert("categories", row))];
  // Styles first (a published pointer is allowed on INSERT), then their revisions, references and audit.
  for (const table of ["styles", "revisions", "soundRefs", "audit"] as const) statements.push(...tables[table].map(row => insert(table, row)));
  const meta = tables.meta[0];
  if (!meta) throw new CatalogError("invalid", "Bản sao lưu thiếu dòng phiên bản danh mục.");
  // The catalog version moves forward so every open member library revalidates after a restore.
  statements.push(db.prepare("UPDATE style_catalog_meta SET catalog_version = ?, categories_version = ? WHERE singleton = 1").bind(Number(meta.catalog_version) + 1, Number(meta.categories_version) + 1));
  statements.push(...extra);
  try {
    for (let offset = 0; offset < statements.length; offset += statementsPerBatch) await db.batch(statements.slice(offset, offset + statementsPerBatch));
  } catch (reason) {
    throw new CatalogError("unavailable", `Khôi phục dừng giữa chừng (${reason instanceof Error ? reason.message : String(reason)}). Hủy cơ sở dữ liệu này và khôi phục lại từ đầu.`);
  }
}

async function recordRestore(db: D1Like, actor: Actor, now: () => number, detail: Record<string, unknown>) {
  const at = now();
  await db.prepare("INSERT INTO style_audit (id, occurred_at, actor, action, style_id, revision, outcome, detail_json) VALUES (?, ?, ?, 'backup.restore', NULL, NULL, 'success', ?)")
    .bind(`aud_${at.toString(16).padStart(12, "0")}restore`, at, actor.id, JSON.stringify({ actorName: actor.name, ...detail })).run();
}

async function verifyDocumentHashes(revisions: readonly Row[]) {
  for (const row of revisions) {
    if (row.state === "draft") continue;
    const document = JSON.parse(await decodeDocument(String(row.document_gzip_b64), d1Limits.maxDocumentBytes + 1024 * 1024)) as unknown;
    if (await sha256Hex(canonicalJson(document)) !== row.content_hash) throw new CatalogError("invalid", `Nội dung ${String(row.style_id)}@${String(row.revision)} không khớp mã băm. Không khôi phục.`);
  }
}

// ---- R20B · full backup (Factory + Personal Styles), for the operator only --------------------------------------------------

export const fullBackupFormat = "thaikeyboard-style-library-full-backup";
export const fullBackupFormatVersion = 1;

const personalColumns = {
  personal: ["id", "owner", "head", "deleted"],
  versions: ["id", "rev", "origin_id", "origin_rev", "category", "summary", "payload", "created"],
  limits: ["owner", "slots"],
  stars: ["owner", "id"],
  submissions: ["ticket", "id", "rev", "submitted", "consent", "decision"],
} as const;
const personalTableOf = { personal: "style_personal", versions: "style_versions", limits: "style_limits", stars: "style_stars", submissions: "style_submissions" } as const;
const personalOrder = { personal: "id", versions: "id, rev", limits: "owner", stars: "owner, id", submissions: "ticket" } as const;
export type PersonalTable = keyof typeof personalColumns;
export type FullBackupTable = BackupTable | PersonalTable;
/** Insert order: a version needs its Personal Style, a submission needs its version. */
const personalTables = ["personal", "versions", "limits", "stars", "submissions"] as const;

export interface FullBackupFile {
  readonly format: typeof fullBackupFormat;
  readonly formatVersion: typeof fullBackupFormatVersion;
  /** Holds members' private content: keep it with the database's own backups, never in Git or shared folders. */
  readonly scope: "operator";
  readonly exportedAt: string;
  readonly tables: Readonly<Record<FullBackupTable, readonly Row[]>>;
  readonly counts: Readonly<Record<FullBackupTable, number>>;
  readonly digest: string;
}

export async function exportFullBackup(db: D1Like, now: () => Date = () => new Date()): Promise<FullBackupFile> {
  const factory = await exportBackup(db, now);
  const tables: Record<string, readonly Row[]> = { ...factory.tables };
  for (const table of personalTables) tables[table] = await readRows(db, personalColumns[table], personalTableOf[table], personalOrder[table]);
  const counts = Object.fromEntries(Object.entries(tables).map(([name, rows]) => [name, rows.length])) as Record<FullBackupTable, number>;
  return { format: fullBackupFormat, formatVersion: fullBackupFormatVersion, scope: "operator", exportedAt: factory.exportedAt,
    tables: tables as Record<FullBackupTable, readonly Row[]>, counts, digest: await sha256Hex(canonicalJson(tables)) };
}

function validateFullShape(file: FullBackupFile) {
  if (file?.format !== fullBackupFormat || file.formatVersion !== fullBackupFormatVersion) throw new CatalogError("invalid", "Tệp không phải bản sao lưu toàn hệ thống hợp lệ.");
  const all: Record<string, readonly string[]> = { ...columns, ...personalColumns };
  for (const [name, names] of Object.entries(all)) {
    const rows = (file.tables as Record<string, readonly Row[] | undefined>)?.[name];
    if (!Array.isArray(rows)) throw new CatalogError("invalid", `Bản sao lưu thiếu bảng ${name}.`);
    if ((file.counts as Record<string, number> | undefined)?.[name] !== rows.length) throw new CatalogError("invalid", `Số dòng bảng ${name} không khớp bản sao lưu (có thể tệp bị cắt).`);
    const allowed = new Set(names);
    for (const row of rows) for (const key of Object.keys(row)) if (!allowed.has(key)) throw new CatalogError("invalid", `Cột lạ trong bảng ${name}: ${key}.`);
  }
}

/** Loads a full backup into an EMPTY, freshly migrated database (no Factory Style, no audit, no Personal Style). */
export async function restoreFullBackup(db: D1Like, file: FullBackupFile, actor: Actor, now: () => number = Date.now): Promise<RestoreReport & { personalProblems: readonly string[] }> {
  validateFullShape(file);
  if (await sha256Hex(canonicalJson(file.tables)) !== file.digest) throw new CatalogError("invalid", "Mã kiểm tra của bản sao lưu không khớp. Không khôi phục.");
  const existing = await db.prepare(`SELECT (SELECT COUNT(*) FROM styles) AS styles, (SELECT COUNT(*) FROM style_audit) AS audit,
    (SELECT COUNT(*) FROM style_personal) AS personal, (SELECT COUNT(*) FROM style_versions) AS versions, (SELECT COUNT(*) FROM style_submissions) AS submissions,
    (SELECT COUNT(*) FROM style_stars) AS stars, (SELECT COUNT(*) FROM style_limits WHERE owner NOT GLOB '!r22b/*') AS limits`).first<Record<string, number>>();
  if (!existing || Object.values(existing).some(count => count > 0)) throw new CatalogError("blocked", "Chỉ khôi phục vào cơ sở dữ liệu trống (vừa được migrate).");
  await verifyDocumentHashes(file.tables.revisions);
  const extra: D1Statement[] = [];
  for (const table of personalTables) extra.push(...file.tables[table].map(row => insertRow(db, personalTableOf[table], personalColumns[table], row)));
  await loadRows(db, file.tables, extra);
  await recordRestore(db, actor, now, { scope: "full", counts: file.counts, exportedAt: file.exportedAt });
  return { counts: file.counts, problems: await checkIntegrity(db, { verifyHashes: true }), personalProblems: await checkPersonalIntegrity(db) };
}

/** R20B · Facts that must hold for the R20 tables. An empty list means consistent. */
export async function checkPersonalIntegrity(db: D1Like): Promise<string[]> {
  const problems: string[] = [];
  const check = async (message: string, sql: string) => {
    const rows = (await db.prepare(sql).all<Row>()).results;
    if (rows.length) problems.push(`${message}: ${rows.slice(0, 5).map(row => JSON.stringify(row)).join(", ")}${rows.length > 5 ? ` (+${rows.length - 5})` : ""}`);
  };
  await check("Personal Style đang dùng có head không tồn tại", "SELECT p.id FROM style_personal p WHERE p.deleted = 0 AND NOT EXISTS (SELECT 1 FROM style_versions v WHERE v.id = p.id AND v.rev = p.head)");
  await check("head không phải phiên bản mới nhất", "SELECT p.id FROM style_personal p WHERE p.head <> (SELECT MAX(rev) FROM style_versions v WHERE v.id = p.id)");
  await check("Personal Style không có phiên bản nào", "SELECT p.id FROM style_personal p WHERE NOT EXISTS (SELECT 1 FROM style_versions v WHERE v.id = p.id)");
  await check("Phiên bản riêng ghim Factory không tồn tại", "SELECT v.id, v.rev FROM style_versions v WHERE v.origin_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM style_revisions r WHERE r.style_id = v.origin_id AND r.revision = v.origin_rev)");
  await check("Submission trỏ tới phiên bản không tồn tại", "SELECT s.ticket FROM style_submissions s WHERE NOT EXISTS (SELECT 1 FROM style_versions v WHERE v.id = s.id AND v.rev = s.rev)");
  await check("Submission thiếu đồng ý điều khoản", "SELECT ticket FROM style_submissions WHERE consent IS NULL OR consent = ''");
  return problems;
}

/** What a full restore must reproduce, Factory and Personal alike. */
export async function fullFingerprint(db: D1Like): Promise<string> {
  const rows = async (table: PersonalTable) => readRows(db, personalColumns[table], personalTableOf[table], personalOrder[table]);
  return sha256Hex(canonicalJson({
    factory: await libraryFingerprint(db),
    personal: await rows("personal"), versions: await rows("versions"), limits: await rows("limits"), stars: await rows("stars"), submissions: await rows("submissions"),
  }));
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
