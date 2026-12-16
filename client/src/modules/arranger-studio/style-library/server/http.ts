import {personal} from "./personal";
import { CatalogError, sha256Hex, type Actor, type PublicationStatus } from "../model";
import {
  adminBase, codeOfStatus, maxDocumentRequestBytes, maxSmallRequestBytes, memberBase, memberCategory, parseIfMatch, statusOfCode,
  type CatalogDto, type ErrorDto, type PinnedDto, type SessionDto,
} from "../api";
import { exportBackup } from "./backup";
import type { D1Like } from "./d1";
import type { D1StyleStore } from "./d1-store";
import { parseDocument, stampRights } from "./shape";

/**
 * HTTP surface of the Style Library. Pure `Request → Response`: the Worker glue (`worker/styles.js`) hands in the platform's own
 * identity, admin check, write-context check and body reader, so authentication and authorization are the platform's, not re-invented here.
 */
export interface Identity { readonly id: string; readonly email: string; readonly name: string }

export interface StyleHttpPorts {
  identity(request: Request): Identity | null;
  /** The platform's admin test: the signed-in account has role `admin` in `member_profiles`. */
  isAdmin(userId: string): Promise<boolean>;
  /** Same-origin, `X-Member-Account` equals the signed-in account, JSON content type. Throws a RequestError. */
  assertWriteContext(request: Request, user: Identity): void;
  readBody(request: Request, limit: number): Promise<Record<string, unknown>>;
  isRequestError(error: unknown): error is Error & { status: number };
}

export interface StyleHttpDeps {
  readonly store: D1StyleStore;
  readonly db: D1Like;
  readonly ports: StyleHttpPorts;
  readonly now?: () => number;
}

const securityHeaders = { "X-Content-Type-Options": "nosniff" } as const;
const stylePath = /^sty_[A-Za-z0-9]{1,40}$/;
const categoryPath = /^cat_[A-Za-z0-9_]{1,40}$/;
const revisionPath = /^[1-9]\d{0,5}$/;
const statuses: readonly PublicationStatus[] = ["draft", "published", "unpublished"];

/** Admin responses are never cached anywhere. Member responses are private and must be revalidated on every use. */
function reply(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", ...securityHeaders, ...headers } });
}

function revalidated(data: unknown, etag: string, request: Request): Response {
  const headers = { ETag: etag, "Cache-Control": "private, no-cache", ...securityHeaders };
  const sent = request.headers.get("If-None-Match");
  if (sent && sent.split(",").some(item => item.trim() === etag || item.trim() === "*")) return new Response(null, { status: 304, headers });
  return Response.json(data, { status: 200, headers });
}

const etagOf = async (...parts: (string | number)[]) => `W/"${(await sha256Hex(parts.join("|"))).slice(0, 24)}"`;
const versionTag = (version: number) => ({ ETag: `"${version}"` });

const bad = (message: string, issues: string[] = []) => new CatalogError("invalid", message, issues);

/** A refusal that is about the HTTP request itself, not about catalog data. */
class HttpStatusError extends Error {
  constructor(readonly status: number, message: string, readonly headers: Record<string, string> = {}) { super(message); }
}
const methodNotAllowed = (allow: string) => new HttpStatusError(405, "Thao tác không được hỗ trợ.", { Allow: allow });

function text(value: unknown, field: string, options: { max?: number; optional?: boolean } = {}): string | undefined {
  if (value === undefined || value === null) { if (options.optional) return undefined; throw bad(`Thiếu trường ${field}.`); }
  if (typeof value !== "string" || value.length > (options.max ?? 200)) throw bad(`Trường ${field} không hợp lệ.`);
  return value;
}

function integer(value: unknown, field: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) throw bad(`Trường ${field} không hợp lệ.`);
  return value;
}

function styleId(value: string | undefined): string {
  if (!value || !stylePath.test(value)) throw new CatalogError("not-found", "Không tìm thấy Style.");
  return value;
}

function revisionNumber(value: string | undefined): number {
  if (!value || !revisionPath.test(value)) throw new CatalogError("not-found", "Không tìm thấy phiên bản Style.");
  return Number(value);
}

/**
 * An existing record is changed only from a version the client names. Without it a stale editor could overwrite silently.
 * A record that does not exist is reported as such (404) before the missing token (428).
 */
async function requireToken(request: Request, exists: () => Promise<unknown>): Promise<number> {
  const header = request.headers.get("If-Match");
  if (header === null) {
    await exists();
    throw new CatalogError("precondition", "Thiếu If-Match: phiên bản dữ liệu mà bạn đang dựa vào. Mở lại dữ liệu rồi thử lại.");
  }
  const version = parseIfMatch(header);
  if (version === undefined) throw bad("If-Match không hợp lệ.");
  return version;
}

function fail(error: unknown, ports: StyleHttpPorts): Response {
  if (error instanceof CatalogError) {
    const body: ErrorDto = { error: error.message, code: error.code, ...(error.issues.length ? { issues: error.issues } : {}) };
    const status = statusOfCode[error.code];
    return reply(body, status, error.code === "unauthenticated" ? { "WWW-Authenticate": "Platform" } : {});
  }
  if (error instanceof HttpStatusError) return reply({ error: error.message, code: "method" } satisfies ErrorDto, error.status, error.headers);
  if (ports.isRequestError(error)) return reply({ error: error.message, code: codeOfStatus(error.status) } satisfies ErrorDto, error.status);
  console.error("style-library", error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  return reply({ error: "Thư viện Style tạm thời không khả dụng. Dữ liệu chưa được lưu. Hãy thử lại.", code: "unavailable" } satisfies ErrorDto, 503);
}

export async function handleStyleHttp(request: Request, deps: StyleHttpDeps): Promise<Response> {
  const { ports } = deps;
  try {
    const user = ports.identity(request);
    if (!user) throw new CatalogError("unauthenticated", "Hãy đăng nhập để dùng Thư viện Style.");
    const { pathname } = new URL(request.url);
    const path=segments(pathname,memberBase);
    if(pathname.startsWith(memberBase+"/")&&(path[0]==="personal"||path[0]==="submissions"||path[0]?.startsWith("my_")))return reply(await personal(request,user,deps,path));
    return pathname === adminBase || pathname.startsWith(`${adminBase}/`) ? await admin(request, user, deps) : await member(request, user, deps);
  } catch (error) {
    return fail(error, ports);
  }
}

const segments = (pathname: string, base: string) => pathname.slice(base.length).split("/").filter(Boolean);

// ---- members --------------------------------------------------------------------------------------------------------------

async function member(request: Request, user: Identity, { store, ports }: StyleHttpDeps): Promise<Response> {
  if (request.method !== "GET") throw methodNotAllowed("GET");
  const url = new URL(request.url);
  const path = segments(url.pathname, memberBase);
  if (path.length === 1 && path[0] === "session") {
    const body: SessionDto = { account: user.id, name: user.name, role: (await ports.isAdmin(user.id)) ? "admin" : "member" };
    return reply(body);
  }
  if (path.length === 1 && path[0] === "catalog") {
    // Cheap check first: an unchanged catalog costs one tiny query and no body.
    const tag = (version: number) => `W/"cat-${version}"`;
    const sent = request.headers.get("If-None-Match");
    const current = await store.catalogVersion();
    if (sent && sent.split(",").some(item => item.trim() === tag(current))) return revalidated(null, tag(current), request);
    const snapshot = await store.publishedSnapshot();
    const body: CatalogDto = { version: snapshot.version, categories: snapshot.categories.map(item => memberCategory(item.category, item.styles)), styles: snapshot.styles };
    return revalidated(body, tag(snapshot.version), request);
  }
  if (path.length === 1) {
    const served = await store.getPublished(styleId(path[0]));
    const body: PinnedDto = { ...served, availability: "current" };
    return revalidated(body, await etagOf(served.contentHash, served.categoryId, served.categoryName, "current"), request);
  }
  if (path.length === 3 && path[1] === "revisions") {
    const pinned = await store.resolvePinned(styleId(path[0]), revisionNumber(path[2]));
    const body: PinnedDto = { ...pinned.revision, availability: pinned.availability };
    return revalidated(body, await etagOf(pinned.revision.contentHash, pinned.revision.categoryId, pinned.revision.categoryName, pinned.availability), request);
  }
  throw new CatalogError("not-found", "Không tìm thấy.");
}

// ---- administrators -------------------------------------------------------------------------------------------------------

async function admin(request: Request, user: Identity, deps: StyleHttpDeps): Promise<Response> {
  const { store, ports, db } = deps;
  if (!(await ports.isAdmin(user.id))) throw new CatalogError("forbidden", "Tài khoản này không có quyền quản trị Thư viện Style.");
  const method = request.method;
  if (!["GET", "POST", "PUT"].includes(method)) throw methodNotAllowed("GET, POST, PUT");
  const url = new URL(request.url);
  const path = segments(url.pathname, adminBase);
  const actor: Actor = { id: user.id, name: user.name };
  const clock = () => new Date((deps.now ?? Date.now)()).toISOString();
  const body = async (limit = maxSmallRequestBytes) => { ports.assertWriteContext(request, user); return ports.readBody(request, limit); };
  const [first, second, third, fourth] = path;
  const onlyGet = () => { if (method !== "GET") throw methodNotAllowed("GET"); };
  const onlyPost = () => { if (method !== "POST") throw methodNotAllowed("POST"); };

  if (path.length === 0) {
    if (method === "GET") {
      const status = url.searchParams.get("status") ?? undefined;
      const categoryId = url.searchParams.get("categoryId") ?? undefined;
      if ((status && !statuses.includes(status as PublicationStatus)) || (categoryId && !categoryPath.test(categoryId))) throw bad("Bộ lọc không hợp lệ.");
      const query = url.searchParams.get("query")?.slice(0, 100);
      return reply(await store.listStyles({ ...(status ? { status: status as PublicationStatus } : {}), ...(categoryId ? { categoryId } : {}), ...(query ? { query } : {}) }));
    }
    if (method === "POST") {
      const input = await body(maxDocumentRequestBytes);
      const saved = await store.saveDraft({ categoryId: text(input.categoryId, "categoryId")!, document: stampRights(parseDocument(input.document), user.id, clock()) }, actor);
      return reply(saved, 201, versionTag(saved.styleVersion));
    }
  }

  if (first === "categories") {
    if (path.length === 1) {
      if (method === "GET") return reply(await store.listCategories({ includeArchived: url.searchParams.get("includeArchived") === "1" }));
      if (method === "POST") {
        const input = await body();
        const id = text(input.id, "id", { optional: true });
        if (id !== undefined && !categoryPath.test(id)) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
        const description = text(input.description, "description", { optional: true, max: 200 });
        return reply(await store.saveCategory({ ...(id ? { id, expectedVersion: await requireToken(request, () => store.categoryVersion(id)) } : {}), name: text(input.name, "name", { max: 100 })!, ...(description ? { description } : {}) }, actor));
      }
    }
    if (path.length === 2 && second === "reorder") {
      onlyPost();
      const input = await body();
      if (!Array.isArray(input.ids) || input.ids.length > 30 || !input.ids.every(id => typeof id === "string" && categoryPath.test(id))) throw bad("Danh sách danh mục không hợp lệ.");
      return reply(await store.reorderCategories(input.ids as string[], actor));
    }
    if (path.length === 3 && third === "archive") {
      onlyPost();
      if (!second || !categoryPath.test(second)) throw new CatalogError("not-found", "Không tìm thấy danh mục.");
      const input = await body();
      if (typeof input.archived !== "boolean") throw bad("Thiếu trường archived.");
      return reply(await store.archiveCategory(second, input.archived, actor));
    }
    throw new CatalogError("not-found", "Không tìm thấy.");
  }

  if (path.length === 1 && first === "preflight") {
    onlyPost();
    const input = await body(maxDocumentRequestBytes);
    return reply(await store.preflight(text(input.categoryId, "categoryId")!, parseDocument(input.document)));
  }

  if (path.length === 1 && first === "save-as") {
    onlyPost();
    const input = await body(maxDocumentRequestBytes);
    let derivedFrom: { styleId: string; revision: number } | undefined;
    if (input.derivedFrom !== undefined) {
      const source = input.derivedFrom as { styleId?: unknown; revision?: unknown };
      if (typeof source !== "object" || source === null || typeof source.styleId !== "string" || !stylePath.test(source.styleId) || integer(source.revision, "derivedFrom.revision") === undefined) throw bad("derivedFrom không hợp lệ.");
      derivedFrom = { styleId: source.styleId, revision: source.revision as number };
    }
    const saved = await store.saveAsNew({ categoryId: text(input.categoryId, "categoryId")!, document: stampRights(parseDocument(input.document), user.id, clock()), ...(derivedFrom ? { derivedFrom } : {}) }, actor);
    return reply(saved, 201, versionTag(saved.styleVersion));
  }

  if (path.length === 1 && first === "audit") {
    onlyGet();
    const filter = url.searchParams.get("styleId") ?? undefined;
    if (filter && !stylePath.test(filter)) throw bad("styleId không hợp lệ.");
    return reply(await store.listAudit({ ...(filter ? { styleId: filter } : {}), limit: Number(url.searchParams.get("limit") ?? 100) || 100 }));
  }

  if (path.length === 1 && first === "backup") {
    onlyGet();
    const file = await exportBackup(db, () => new Date((deps.now ?? Date.now)()));
    await store.recordEvent(actor, "backup.export", { counts: file.counts });
    return reply(file, 200, { "Content-Disposition": `attachment; filename="style-library-backup-${file.exportedAt.slice(0, 10)}.json"` });
  }

  const id = styleId(first);
  if (path.length === 1) { onlyGet(); const detail = await store.getStyle(id); return reply(detail, 200, versionTag(detail.record.version)); }

  if (path.length === 2 && second === "draft") {
    if (method !== "PUT") throw methodNotAllowed("PUT");
    const input = await body(maxDocumentRequestBytes);
    const token = await requireToken(request, () => store.styleVersion(id));
    const expectedRevision = integer(input.expectedRevision, "expectedRevision");
    const saved = await store.saveDraft({ styleId: id, expectedVersion: token, ...(expectedRevision ? { expectedRevision } : {}),
      categoryId: text(input.categoryId, "categoryId")!, document: stampRights(parseDocument(input.document), user.id, clock()) }, actor);
    return reply(saved, 200, versionTag(saved.styleVersion));
  }

  if (path.length === 2 && second === "unpublish") {
    onlyPost();
    await body();
    const record = await store.unpublish(id, actor, { expectedVersion: await requireToken(request, () => store.styleVersion(id)) });
    return reply(record, 200, versionTag(record.version));
  }

  if (second === "revisions") {
    const revision = revisionNumber(third);
    if (path.length === 3) { onlyGet(); const found = await store.getRevision(id, revision); return reply(found, 200, versionTag(found.styleVersion)); }
    if (path.length === 4) {
      if (fourth === "publish-check") { onlyGet(); return reply(await store.checkPublish(id, revision)); }
      if (fourth === "export") { onlyGet(); return reply(await store.exportRevision(id, revision)); }
      if (fourth === "publish") {
        onlyPost();
        const input = await body();
        const saved = await store.publish(id, revision, actor, { acknowledgedWarnings: input.acknowledgedWarnings === true, expectedVersion: await requireToken(request, () => store.styleVersion(id)) });
        return reply(saved, 200, versionTag(saved.styleVersion));
      }
      if (fourth === "revoke") {
        onlyPost();
        const input = await body();
        const record = await store.revoke(id, revision, actor, { reason: text(input.reason, "reason", { max: 1000 })!, expectedVersion: await requireToken(request, () => store.styleVersion(id)) });
        return reply(record, 200, versionTag(record.version));
      }
    }
  }
  throw new CatalogError("not-found", "Không tìm thấy.");
}
