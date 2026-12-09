import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startPolling } from "./polling";

describe("startPolling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("checks at the interval and stops as soon as the result is final", async () => {
    const results = ["connecting", "connecting", "connected"];
    const tick = vi.fn(async () => results.shift() ?? "connected");
    const onDone = vi.fn();
    const onTimeout = vi.fn();

    startPolling({ intervalMs: 4000, timeoutMs: 180_000, tick, isDone: (value) => value === "connected", onDone, onTimeout });

    await vi.advanceTimersByTimeAsync(3999);
    expect(tick).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(tick).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(8000);
    expect(tick).toHaveBeenCalledTimes(3);
    expect(onDone).toHaveBeenCalledWith("connected");

    await vi.advanceTimersByTimeAsync(60_000);
    expect(tick).toHaveBeenCalledTimes(3);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("gives up after the overall timeout without running more checks", async () => {
    const tick = vi.fn(async () => "connecting");
    const onTimeout = vi.fn();
    startPolling({ intervalMs: 4000, timeoutMs: 20_000, tick, isDone: () => false, onTimeout });

    await vi.advanceTimersByTimeAsync(60_000);
    expect(tick.mock.calls.length).toBeLessThanOrEqual(5);
    expect(tick.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });

  it("never overlaps checks: the next one is scheduled after the previous finished", async () => {
    let running = 0;
    let maxRunning = 0;
    const tick = vi.fn(async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setTimeout(resolve, 10_000));
      running -= 1;
      return "connecting";
    });
    startPolling({ intervalMs: 1000, timeoutMs: 60_000, tick, isDone: () => false });

    await vi.advanceTimersByTimeAsync(40_000);
    expect(maxRunning).toBe(1);
  });

  it("stop() cancels pending checks and is idempotent", async () => {
    const tick = vi.fn(async () => "connecting");
    const onTimeout = vi.fn();
    const stop = startPolling({ intervalMs: 1000, timeoutMs: 60_000, tick, isDone: () => false, onTimeout });

    await vi.advanceTimersByTimeAsync(2500);
    const calls = tick.mock.calls.length;
    stop();
    stop();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(tick).toHaveBeenCalledTimes(calls);
    expect(onTimeout).not.toHaveBeenCalled();
  });

  it("ignores a check that finishes after stop()", async () => {
    let resolve: (value: string) => void = () => undefined;
    const tick = vi.fn(() => new Promise<string>((done) => (resolve = done)));
    const onResult = vi.fn();
    const stop = startPolling({ intervalMs: 1000, timeoutMs: 60_000, tick, isDone: () => true, onResult });

    await vi.advanceTimersByTimeAsync(1000);
    stop();
    resolve("connected");
    await vi.advanceTimersByTimeAsync(10);
    expect(onResult).not.toHaveBeenCalled();
  });

  it("survives transient errors but gives up after too many in a row", async () => {
    const onError = vi.fn();
    const onTimeout = vi.fn();
    let calls = 0;
    const tick = vi.fn(async () => {
      calls += 1;
      if (calls === 2) return "connecting";
      throw new Error("boom");
    });
    startPolling({ intervalMs: 1000, timeoutMs: 600_000, tick, isDone: () => false, onError, onTimeout, maxConsecutiveErrors: 3 });

    await vi.advanceTimersByTimeAsync(20_000);
    // error, ok (resets the streak), then three errors in a row -> stop
    expect(onError).toHaveBeenCalledTimes(4);
    expect(tick).toHaveBeenCalledTimes(5);
    expect(onTimeout).toHaveBeenCalledTimes(1);
  });
});
