import { adminBase, codeOfStatus, ifMatch, memberBase, type CatalogDto, type ErrorDto, type PinnedDto, type SessionDto } from "./api";
import {
  CatalogError, type Actor, type CategoryCount, type PublishedStyle, type PublishedSummary, type StyleCategory, type StyleDocument, type StyleExport, type StyleRecord,
  type StyleRevision, type StyleSummary,
} from "./model";
import { filterPublished } from "./rules";
import type { AdminFilter, CategoryInput, PinnedStyle, PublishedFilter, PublishOptions, RevokeInput, SaveAsNewInput, SaveDraftInput, StoreEnvironment, StyleCatalogStore, StyleDetail, VersionGuard } from "./store";
import type { Issue } from "./validate";

export interface HttpCatalogOptions {
  /** Defaults to the page's own origin. The Style API is same-origin: the platform's session cookie is the only credential. */
  readonly baseUrl?: string;
  readonly fetch?: typeof fetch;
  readonly label?: string;
}

interface CacheEntry<T> { readonly etag: string; readonly value: T }

const pinnedCacheLimit = 32;
const lostConnection = () => new CatalogError("unavailable", "Không kết nối được máy chủ. Dữ liệu CHƯA được lưu — kiểm tra mạng rồi thử lại.");

/**
 * The browser side of the Style Library API. It speaks `StyleCatalogStore`, so the Style Manager and the User Style Library work on it
 * unchanged. It NEVER falls back to another store: when the server cannot be reached it throws, and the caller must not say "saved".
 *
 * The `actor` argument of every call is ignored: the server takes the signed-in account from the platform session. Version tokens
 * (`expectedVersion`) travel as `If-Match`; the server refuses a change to an existing record without one.
 */
export class HttpCatalogStore implements StyleCatalogStore {
  readonly environment: StoreEnvironment;
  private readonly send: typeof fetch;
  private readonly base: string;
  private account?: Promise<SessionDto>;
  private catalogCache?: CacheEntry<CatalogDto>;
  private readonly pinned = new Map<string, CacheEntry<PinnedDto>>();
  private readonly current = new Map<string, CacheEntry<PinnedDto>>();

  constructor(options: HttpCatalogOptions = {}) {
    this.base = options.baseUrl ?? "";
    this.send = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
    this.environment = { kind: "server-test", label: options.label ?? "Kho Style trên máy chủ (Worker + D1) · môi trường thử nghiệm", savesToServer: true };
  }

  // ---- transport ---------------------------------------------------------------------------------------------------

  private session(): Promise<SessionDto> {
    this.account ??= this.exchange<SessionDto>("GET", `${memberBase}/session`).then(result => result.body, error => { this.account = undefined; throw error; });
    return this.account;
  }

  private async exchange<T>(method: string, path: string, options: { body?: unknown; token?: number; etag?: string; write?: boolean } = {}):
    Promise<{ status: number; body: T; etag: string | null }> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (options.write) {
      headers["X-Member-Account"] = (await this.session()).account;
      headers["Content-Type"] = "application/json";
    }
    if (options.token !== undefined) headers["If-Match"] = ifMatch(options.token);
    if (options.etag) headers["If-None-Match"] = options.etag;
    let response: Response;
    try {
      // `no-store` keeps the browser's own HTTP cache out of the way: revalidation is explicit (ETag below) and revoke must take effect at once.
      response = await this.send(this.base + path, { method, headers, credentials: "same-origin", cache: "no-store", ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }) });
    } catch {
      throw lostConnection();
    }
    if (response.status === 304) return { status: 304, body: undefined as T, etag: response.headers.get("ETag") };
    let body: unknown;
    try { body = await response.json(); } catch {
      throw new CatalogError(response.ok ? "unavailable" : codeOfStatus(response.status), `Máy chủ trả lời không hợp lệ (HTTP ${response.status}). Dữ liệu CHƯA được lưu.`);
    }
    if (!response.ok) {
      const failure = body as Partial<ErrorDto>;
      // A 409 can mean the signed-in account changed: ask the server who we are again before the next write.
      if (response.status === 409 || response.status === 401) this.account = undefined;
      throw new CatalogError(failure.code && failure.code !== "bad-request" && failure.code !== "method" ? failure.code : codeOfStatus(response.status), failure.error ?? `Máy chủ từ chối (HTTP ${response.status}).`, failure.issues ?? []);
    }
    return { status: response.status, body: body as T, etag: response.headers.get("ETag") };
  }

  private async read<T>(path: string): Promise<T> { return (await this.exchange<T>("GET", path)).body; }
  private async write<T>(method: "POST" | "PUT", path: string, body: unknown, token?: number): Promise<T> {
    return (await this.exchange<T>(method, path, { body, write: true, ...(token === undefined ? {} : { token }) })).body;
  }

  /** GET with ETag revalidation. A 304 returns the copy this tab already holds; an error (revoked, withdrawn) drops it. */
  private async revalidate<T>(path: string, held: CacheEntry<T> | undefined, keep: (entry: CacheEntry<T>) => void, drop: () => void): Promise<T> {
    try {
      const result = await this.exchange<T>("GET", path, held ? { etag: held.etag } : {});
      if (result.status === 304 && held) return held.value;
      if (result.etag) keep({ etag: result.etag, value: result.body });
      return result.body;
    } catch (error) {
      drop();
      throw error;
    }
  }

  private static query(values: Record<string, string | undefined>): string {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
    const text = params.toString();
    return text ? `?${text}` : "";
  }

  /** The whole library as one JSON file (administrators only). It is a backup of server data, not an export of one Style. */
  backup(): Promise<unknown> { return this.read(`${adminBase}/backup`); }

  /** Who the server believes is signed in, and whether they are an administrator. The page decides which areas to show from this. */
  personal<T>(body?:unknown,path="personal"):Promise<T>{
    const route=memberBase+"/"+path;
    return body===undefined?this.read<T>(route):this.write<T>("POST",route,body);
  }

  whoAmI(): Promise<SessionDto> { return this.session(); }

  // ---- AdminCatalogStore -------------------------------------------------------------------------------------------

  listCategories(options: { includeArchived?: boolean } = {}): Promise<readonly StyleCategory[]> {
    return this.read(`${adminBase}/categories${options.includeArchived ? "?includeArchived=1" : ""}`);
  }

  saveCategory(input: CategoryInput, _actor: Actor): Promise<StyleCategory> {
    const { expectedVersion, ...body } = input;
    return this.write("POST", `${adminBase}/categories`, body, expectedVersion);
  }

  reorderCategories(ids: readonly string[], _actor: Actor): Promise<readonly StyleCategory[]> { return this.write("POST", `${adminBase}/categories/reorder`, { ids }); }

  archiveCategory(id: string, archived: boolean, _actor: Actor): Promise<StyleCategory> { return this.write("POST", `${adminBase}/categories/${encodeURIComponent(id)}/archive`, { archived }); }

  listStyles(filter: AdminFilter = {}): Promise<readonly StyleSummary[]> {
    return this.read(`${adminBase}${HttpCatalogStore.query({ categoryId: filter.categoryId, status: filter.status, query: filter.query })}`);
  }

  getStyle(styleId: string): Promise<StyleDetail> { return this.read(`${adminBase}/${encodeURIComponent(styleId)}`); }

  getRevision(styleId: string, revision: number): Promise<StyleRevision> { return this.read(`${adminBase}/${encodeURIComponent(styleId)}/revisions/${revision}`); }

  checkPublish(styleId: string, revision: number): Promise<readonly Issue[]> { return this.read(`${adminBase}/${encodeURIComponent(styleId)}/revisions/${revision}/publish-check`); }

  preflight(categoryId: string, document: StyleDocument): Promise<{ readonly draft: readonly Issue[]; readonly publish: readonly Issue[] }> {
    return this.write("POST", `${adminBase}/preflight`, { categoryId, document });
  }

  saveDraft(input: SaveDraftInput, _actor: Actor): Promise<StyleRevision> {
    if (!input.styleId) return this.write("POST", adminBase, { categoryId: input.categoryId, document: input.document });
    return this.write("PUT", `${adminBase}/${encodeURIComponent(input.styleId)}/draft`,
      { categoryId: input.categoryId, document: input.document, ...(input.expectedRevision === undefined ? {} : { expectedRevision: input.expectedRevision }) }, input.expectedVersion);
  }

  publish(styleId: string, revision: number, _actor: Actor, options: PublishOptions = {}): Promise<StyleRevision> {
    return this.write("POST", `${adminBase}/${encodeURIComponent(styleId)}/revisions/${revision}/publish`, { acknowledgedWarnings: options.acknowledgedWarnings === true }, options.expectedVersion);
  }

  unpublish(styleId: string, _actor: Actor, options: VersionGuard = {}): Promise<StyleRecord> {
    return this.write("POST", `${adminBase}/${encodeURIComponent(styleId)}/unpublish`, {}, options.expectedVersion);
  }

  revoke(styleId: string, revision: number, _actor: Actor, input: RevokeInput): Promise<StyleRecord> {
    return this.write("POST", `${adminBase}/${encodeURIComponent(styleId)}/revisions/${revision}/revoke`, { reason: input.reason }, input.expectedVersion);
  }

  saveAsNew(input: SaveAsNewInput, _actor: Actor): Promise<StyleRevision> {
    return this.write("POST", `${adminBase}/save-as`, { categoryId: input.categoryId, document: input.document, ...(input.derivedFrom ? { derivedFrom: input.derivedFrom } : {}) });
  }

  exportRevision(styleId: string, revision: number): Promise<StyleExport> { return this.read(`${adminBase}/${encodeURIComponent(styleId)}/revisions/${revision}/export`); }

  // ---- UserCatalogStore --------------------------------------------------------------------------------------------

  private catalog(): Promise<CatalogDto> {
    return this.revalidate(`${memberBase}/catalog`, this.catalogCache, entry => { this.catalogCache = entry; }, () => { this.catalogCache = undefined; });
  }

  async listPublishedCategories(): Promise<readonly CategoryCount[]> {
    // Members never see archive flags or version tokens: those fields only exist to satisfy the shared category type.
    return (await this.catalog()).categories.map(item => ({
      category: { id: item.id, name: item.name, ...(item.description ? { description: item.description } : {}), order: item.order, archived: false, version: 0 }, styles: item.styles }));
  }

  async listPublished(filter: PublishedFilter = {}): Promise<readonly PublishedSummary[]> { return filterPublished((await this.catalog()).styles, filter); }

  async getPublished(styleId: string): Promise<PublishedStyle> {
    const dto = await this.revalidate(`${memberBase}/${encodeURIComponent(styleId)}`, this.current.get(styleId), entry => { this.current.set(styleId, entry); }, () => { this.current.delete(styleId); });
    const { availability: _availability, ...style } = dto;
    return style;
  }

  async resolvePinned(styleId: string, revision: number): Promise<PinnedStyle> {
    const key = `${styleId}@${revision}`;
    const dto = await this.revalidate(`${memberBase}/${encodeURIComponent(styleId)}/revisions/${revision}`, this.pinned.get(key),
      entry => {
        this.pinned.delete(key);
        this.pinned.set(key, entry);
        for (const oldest of this.pinned.keys()) { if (this.pinned.size <= pinnedCacheLimit) break; this.pinned.delete(oldest); }
      }, () => { this.pinned.delete(key); });
    const { availability, ...revisionDto } = dto;
    return { revision: revisionDto, availability };
  }
}
