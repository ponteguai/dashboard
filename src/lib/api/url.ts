export type QueryValue = string | number | boolean | null | undefined;

/** Version prefix of every dashboard route of the platform API. */
export const API_PREFIX = "/v1";

/** Joins base URL + `/v1` + path and appends the query string, skipping empty values. */
export function buildApiUrl(baseUrl: string, path: string, query?: Record<string, QueryValue>): string {
  const base = baseUrl.replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const versioned = normalizedPath === API_PREFIX || normalizedPath.startsWith(`${API_PREFIX}/`) ? normalizedPath : `${API_PREFIX}${normalizedPath}`;

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const search = params.toString();
  return `${base}${versioned}${search ? `?${search}` : ""}`;
}
