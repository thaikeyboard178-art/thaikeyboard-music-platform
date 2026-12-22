import type { CatalogErrorCode, PublishedStyle, PublishedSummary, StyleCategory } from "./model";

/**
 * The wire contract between `HttpCatalogStore` (browser) and the Worker. Both sides import this file, so a status code or a field
 * cannot drift apart. The full description for people is `docs/arranger-studio/style-library-api.md`.
 */

export const adminBase = "/api/admin/styles";
export const memberBase = "/api/styles";

/** Who the server believes is calling. The browser needs `account` for the `X-Member-Account` header on writes. */
export interface SessionDto {
  readonly account: string;
  readonly name: string;
  readonly role: "admin" | "member";
}

/** A category as members see it: no archive flag, no internal version. */
export interface MemberCategoryDto {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly order: number;
  readonly styles: number;
}

export interface CatalogDto {
  /** Moves on every member-visible change. It is also the ETag, so an open library revalidates cheaply. */
  readonly version: number;
  readonly categories: readonly MemberCategoryDto[];
  readonly styles: readonly PublishedSummary[];
}

export interface PinnedDto extends PublishedStyle {
  readonly availability: "current" | "superseded" | "withdrawn";
}

export interface ErrorDto {
  readonly error: string;
  readonly code: CatalogErrorCode | "bad-request" | "method";
  readonly issues?: readonly string[];
}

/** One status per catalog error code, in both directions. */
export const statusOfCode: Readonly<Record<CatalogErrorCode, number>> = {
  "not-found": 404, conflict: 409, invalid: 422, immutable: 409, blocked: 422, revoked: 410, unauthenticated: 401, forbidden: 403,
  rate: 429, precondition: 428, "too-large": 413, unavailable: 503,
};

export function codeOfStatus(status: number): CatalogErrorCode {
  switch (status) {
    case 401: return "unauthenticated";
    case 403: return "forbidden";
    case 404: return "not-found";
    case 409: return "conflict";
    case 410: return "revoked";
    case 429: return "rate";
    case 413: return "too-large";
    case 415: case 400: case 422: return "invalid";
    case 428: return "precondition";
    default: return "unavailable";
  }
}

export const memberCategory = (category: StyleCategory, styles: number): MemberCategoryDto =>
  ({ id: category.id, name: category.name, ...(category.description ? { description: category.description } : {}), order: category.order, styles });

/** `If-Match: "7"`, the Style or category version the client based its change on. */
export const ifMatch = (version: number) => `"${version}"`;
export function parseIfMatch(header: string | null): number | undefined {
  const match = header?.trim().match(/^"(\d{1,12})"$/);
  return match ? Number(match[1]) : undefined;
}

export const maxDocumentRequestBytes = 6 * 1024 * 1024;
export const maxSmallRequestBytes = 8 * 1024;
