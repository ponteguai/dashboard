export type QueryValue = string | number | boolean | null | undefined | readonly string[];

/** Version prefix of every dashboard route of the platform API. */
export const API_PREFIX = "/v1";

/** Joins base URL + `/v1` + path and appends the query string, skipping empty values (a list repeats the key). */
export function buildApiUrl(baseUrl: string, path: string, query?: Record<string, QueryValue>): string {
  const base = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const versioned = normalizedPath === API_PREFIX || normalizedPath.startsWith(`${API_PREFIX}/`) ? normalizedPath : `${API_PREFIX}${normalizedPath}`;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (Array.isArray(value)) {
      for (const item of value) if (item !== "") params.append(key, item);
      continue;
    }
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const search = params.toString();
  return `${base}${versioned}${search ? `?${search}` : ""}`;
}
