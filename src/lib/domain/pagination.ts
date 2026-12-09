export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;
/** The API's cap for `limit`. */
const API_MAX_LIMIT = 100;

export interface PageRequest {
  page: number;
  pageSize: number;
  offset: number;
  /** Rows to ask the API for: one extra to detect a next page when `X-Total-Count` is missing (capped at the API limit). */
  fetchLimit: number;
}

const firstOf = (value: string | string[] | number | undefined): string | number | undefined => (Array.isArray(value) ? value[0] : value);

/** `?pageSize=` -> one of {@link PAGE_SIZES}; anything else is the default. */
export function parsePageSize(raw: string | string[] | number | undefined): number {
  const value = Number.parseInt(String(firstOf(raw) ?? ""), 10);
  return (PAGE_SIZES as readonly number[]).includes(value) ? value : DEFAULT_PAGE_SIZE;
}

/** `?page=` (1-based) and `?pageSize=` -> offset/limit for the API. Invalid values fall back to page 1 / 25 rows. */
export function pageRequest(rawPage: string | string[] | undefined, rawPageSize?: string | string[] | number): PageRequest {
  const parsed = Number.parseInt(String(firstOf(rawPage) ?? "1"), 10);
  const page = Number.isFinite(parsed) && parsed >= 1 && parsed <= 10_000 ? parsed : 1;
  const pageSize = parsePageSize(rawPageSize);
  return { page, pageSize, offset: (page - 1) * pageSize, fetchLimit: Math.min(pageSize + 1, API_MAX_LIMIT) };
}

export interface PageInfo {
  page: number;
  pageSize: number;
  /** Rows of the current page (the extra "peek" row removed). */
  count: number;
  /** 1-based position of the first/last row shown (0/0 for an empty page). */
  from: number;
  to: number;
  /** Rows matching the filters, or null when the API did not send `X-Total-Count`. */
  total: number | null;
  totalPages: number | null;
  hasPrev: boolean;
  hasNext: boolean;
  /** The page is past the end (the list shrank, or a hand-edited URL): offer a way back to `totalPages`. */
  outOfRange: boolean;
}

/**
 * Splits the fetched rows into the visible page and the paging facts. With `total` the next page is exact; without it
 * we use the extra row (and, at the 100-row cap where there is no extra row, "a full page" as the best guess).
 */
export function buildPageInfo<T>(request: PageRequest, fetched: { items: T[]; total: number | null }): { rows: T[]; info: PageInfo } {
  const rows = fetched.items.slice(0, request.pageSize);
  const { total } = fetched;
  const hasNext =
    total !== null ? request.offset + rows.length < total : fetched.items.length > request.pageSize || (request.fetchLimit === request.pageSize && rows.length === request.pageSize);
  const totalPages = total === null ? null : Math.max(1, Math.ceil(total / request.pageSize));
  return {
    rows,
    info: {
      page: request.page,
      pageSize: request.pageSize,
      count: rows.length,
      from: rows.length > 0 ? request.offset + 1 : 0,
      to: request.offset + rows.length,
      total,
      totalPages,
      hasPrev: request.page > 1,
      hasNext,
      outOfRange: rows.length === 0 && request.page > 1 && (total === null || total > 0),
    },
  };
}

export type SearchParams = Record<string, string | string[] | undefined>;

/** Builds `path?a=1&b=2` from search params, applying overrides (an undefined/empty override removes the key). */
export function buildHref(path: string, params: SearchParams, overrides: Record<string, string | number | undefined> = {}): string {
  const query = new URLSearchParams();
  const merged: Record<string, string | number | undefined> = {};
  for (const [key, value] of Object.entries(params)) merged[key] = Array.isArray(value) ? value[0] : value;
  Object.assign(merged, overrides);
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === "") continue;
    query.set(key, String(value));
  }
  const search = query.toString();
  return search ? `${path}?${search}` : path;
}

/** First value of a search param, trimmed; undefined when empty. */
export function firstParam(value: string | string[] | undefined): string | undefined {
  const text = (Array.isArray(value) ? value[0] : value)?.trim();
  return text ? text : undefined;
}
