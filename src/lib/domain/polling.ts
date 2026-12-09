export interface PollOptions<T> {
  /** Delay between the end of one check and the start of the next. */
  intervalMs: number;
  /** Stops polling (calling `onTimeout`) once this much time has passed since the start. */
  timeoutMs: number;
  /** One check. Rejections are reported through `onError` and polling continues. */
  tick: () => Promise<T>;
  /** Polling ends as soon as this returns true for a result. */
  isDone: (result: T) => boolean;
  onResult?: (result: T) => void;
  onDone?: (result: T) => void;
  onTimeout?: () => void;
  onError?: (error: unknown) => void;
  /** After this many failures in a row polling gives up (default 5), calling `onTimeout`. */
  maxConsecutiveErrors?: number;
}

/**
 * Sequential polling (a new check only starts after the previous one finished) with an overall timeout.
 * Returns `stop()`, which is idempotent and also cancels any pending result handling.
 */
export function startPolling<T>(options: PollOptions<T>): () => void {
  const { intervalMs, timeoutMs, tick, isDone, onResult, onDone, onTimeout, onError, maxConsecutiveErrors = 5 } = options;
  const startedAt = Date.now();
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failures = 0;

  const stop = () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
  };

  const schedule = () => {
    if (stopped) return;
    if (Date.now() - startedAt + intervalMs > timeoutMs) {
      stop();
      onTimeout?.();
      return;
    }
    timer = setTimeout(run, intervalMs);
  };

  const run = async () => {
    if (stopped) return;
    try {
      const result = await tick();
      if (stopped) return;
      failures = 0;
      onResult?.(result);
      if (isDone(result)) {
        stop();
        onDone?.(result);
        return;
      }
    } catch (error) {
      if (stopped) return;
      failures += 1;
      onError?.(error);
      if (failures >= maxConsecutiveErrors) {
        stop();
        onTimeout?.();
        return;
      }
    }
    schedule();
  };

  schedule();
  return stop;
}

/** Defaults for the WhatsApp pairing dialog: check every 4 s for at most 3 minutes. */
export const CHANNEL_POLL_INTERVAL_MS = 4000;
export const CHANNEL_POLL_TIMEOUT_MS = 180_000;
/** Conversation page: refresh at most every 20 s, only while the tab is visible. */
export const CONVERSATION_REFRESH_MS = 20_000;
