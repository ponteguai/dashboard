/** A page of a list endpoint: the plain-array body plus the `X-Total-Count` header (null when the header is missing/invalid). */
export interface Page<T> {
  items: T[];
  total: number | null;
}

/** `X-Total-Count` -> a non-negative integer, or null (missing header, junk, negative, absurd). Never throws. */
export function parseTotalCount(value: string | null | undefined): number | null {
  const text = value?.trim();
  if (!text || !/^\d{1,12}$/.test(text)) return null;
  const total = Number(text);
  return Number.isSafeInteger(total) ? total : null;
}

/** `Retry-After` (seconds or an HTTP date) -> whole seconds to wait, at least 1; null when missing/invalid. */
export function parseRetryAfter(value: string | null | undefined, now: number = Date.now()): number | null {
  const text = value?.trim();
  if (!text) return null;
  if (/^\d{1,6}$/.test(text)) return Math.max(1, Number(text));
  if (!/[a-z]{3}/i.test(text)) return null; // an HTTP date always names the day/month
  const date = Date.parse(text);
  if (Number.isNaN(date)) return null;
  return Math.max(1, Math.ceil((date - now) / 1000));
}
