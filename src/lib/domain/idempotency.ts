/** The API accepts 8-128 characters: letters, digits and `. _ : -`. */
export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;

export const isValidIdempotencyKey = (value: string): boolean => IDEMPOTENCY_KEY_RE.test(value);

/** A new random key, e.g. `refund-3f2a9c1e-...` (unique per attempt that must not be repeated by accident). */
export function newIdempotencyKey(prefix = "refund", random: () => string = () => crypto.randomUUID()): string {
  const key = `${prefix}-${random()}`;
  if (!isValidIdempotencyKey(key)) throw new Error("Generated an invalid idempotency key");
  return key;
}

export interface KeyState {
  key: string;
  /** What the key was issued for: the same key must never be sent with different data (the API answers 409). */
  fingerprint: string;
}

/** Stable text for "the same request": object keys sorted, undefined dropped. */
export function fingerprintOf(parts: Record<string, unknown>): string {
  return JSON.stringify(Object.keys(parts).sort().filter((key) => parts[key] !== undefined).map((key) => [key, parts[key]]));
}

/**
 * The key to send for a request. A retry of the same request (a timeout, a gateway error, a double click) reuses the key,
 * so the API replays the first answer instead of refunding twice; different data gets a fresh key.
 */
export function keyFor(state: KeyState | null, fingerprint: string, make: () => string = newIdempotencyKey): KeyState {
  return state && state.fingerprint === fingerprint ? state : { key: make(), fingerprint };
}

export type AttemptOutcome = "success" | "key_conflict" | "other_failure";

/** What to remember after an attempt: nothing once it worked (the next refund is a new one) or when the key clashed. */
export function afterAttempt(state: KeyState, outcome: AttemptOutcome): KeyState | null {
  return outcome === "other_failure" ? state : null;
}

/** Classifies an action failure for {@link afterAttempt}. */
export function outcomeOf(result: { ok: boolean; code?: string }): AttemptOutcome {
  if (result.ok) return "success";
  return result.code === "conflict" ? "key_conflict" : "other_failure";
}
