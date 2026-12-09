const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** A query param that must be a UUID (anything else is ignored instead of causing an API error). */
export function uuidOrUndefined(value: string | undefined): string | undefined {
  return isUuid(value) ? value : undefined;
}
