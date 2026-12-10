import { CatalogError } from "../model";
import { maxDocumentBytes } from "../validate";

/**
 * The slice of the Cloudflare D1 binding that the Style Library uses. Real `D1Database`, Miniflare's D1 and the
 * in-process test database all satisfy it, so the store runs unchanged against each.
 */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface D1Like {
  prepare(query: string): D1Statement;
  /** One transaction: every statement succeeds or none is kept. */
  batch(statements: D1Statement[]): Promise<{ results?: unknown[] }[]>;
}

/** Limits of a D1 row and request that the store enforces itself, before D1 would reject the write with an opaque error. */
export const d1Limits = {
  /** D1: a row, string or BLOB may hold at most 2,000,000 bytes. The migration also holds a CHECK on the compressed column. */
  maxCompressedChars: 1_500_000,
  /** The canonical JSON of one document. The same limit every store applies (see `validate.ts`). */
  maxDocumentBytes,
  /** D1: at most 100 bound parameters per query. Reorder updates at most 30 categories with 2 parameters each plus a list of ids. */
  maxBoundParameters: 100,
} as const;

const known: readonly [needle: string, build: () => CatalogError][] = [
  ["precondition_failed", () => new CatalogError("conflict", "Dữ liệu đã được thay đổi ở một phiên khác. Mở lại dữ liệu mới trước khi lưu.")],
  ["UNIQUE constraint failed: style_categories.name_key", () => new CatalogError("conflict", "Một danh mục trùng tên vừa được tạo ở phiên khác. Tải lại danh sách.")],
  ["UNIQUE constraint failed: styles.id", () => new CatalogError("conflict", "Style này đã được tạo ở phiên khác. Tải lại dữ liệu.")],
  ["UNIQUE constraint failed: style_revisions", () => new CatalogError("conflict", "Phiên bản này đã được tạo ở phiên khác. Tải lại dữ liệu.")],
  ["style_revision_revoked_final", () => new CatalogError("revoked", "Phiên bản đã bị thu hồi. Không thể thay đổi hay xuất bản lại.")],
  ["style_revision_frozen", () => new CatalogError("immutable", "Phiên bản đã xuất bản không thể thay đổi nội dung. Lưu thành bản nháp mới.")],
  ["style_revision_state_machine", () => new CatalogError("immutable", "Trạng thái phiên bản không cho phép thao tác này.")],
  ["style_revision_no_delete", () => new CatalogError("immutable", "Phiên bản đã xuất bản không bị xóa.")],
  ["style_no_delete", () => new CatalogError("immutable", "Style đã xuất bản không bị xóa.")],
  ["style_pointer_valid", () => new CatalogError("conflict", "Phiên bản được chọn không còn ở trạng thái xuất bản. Tải lại dữ liệu.")],
  ["style_audit_append_only", () => new CatalogError("immutable", "Nhật ký chỉ ghi thêm, không sửa hay xóa.")],
  ["too big", () => new CatalogError("too-large", "Dữ liệu vượt giới hạn một dòng của cơ sở dữ liệu.")],
];

/**
 * Turns a D1/SQLite failure into the catalog's own error. The messages of D1 and of node:sqlite both contain the constraint or
 * trigger name, so a substring match serves both. Anything unknown becomes `unavailable`: the caller must not claim "saved".
 */
export function translateD1Error(reason: unknown): CatalogError {
  if (reason instanceof CatalogError) return reason;
  const text = reason instanceof Error ? reason.message : String(reason);
  for (const [needle, build] of known) if (text.includes(needle)) return build();
  const error = new CatalogError("unavailable", "Kho dữ liệu máy chủ chưa phản hồi hoặc từ chối thao tác. Dữ liệu CHƯA được lưu.");
  (error as { cause?: unknown }).cause = reason;
  return error;
}
