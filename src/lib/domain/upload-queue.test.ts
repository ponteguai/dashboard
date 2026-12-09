import { describe, expect, it } from "vitest";
import { hasActiveUploads, overallProgress, percent, uploadReducer, type UploadAction, type UploadItem } from "./upload-queue";

const run = (actions: UploadAction[], start: UploadItem[] = []) => actions.reduce(uploadReducer, start);
const add = (id: string, name = `${id}.jpg`): UploadAction => ({ type: "add", id, name, size: 1000 });

describe("percent", () => {
  it("rounds and clamps to 0-100, treating an unknown total as 0", () => {
    expect(percent(50, 200)).toBe(25);
    expect(percent(1, 3)).toBe(33);
    expect(percent(300, 200)).toBe(100);
    expect(percent(-5, 200)).toBe(0);
    expect(percent(10, 0)).toBe(0);
    expect(percent(Number.NaN, 10)).toBe(0);
  });
});

describe("uploadReducer", () => {
  it("goes requesting -> uploading -> done, with progress capped below 100 until the server answers", () => {
    const [requesting] = run([add("a")]);
    expect(requesting).toMatchObject({ status: "requesting", progress: 0 });

    const [uploading] = run([{ type: "ticket", id: "a" }, { type: "progress", id: "a", loaded: 50, total: 100 }], [requesting!]);
    expect(uploading).toMatchObject({ status: "uploading", progress: 50 });

    const [full] = run([{ type: "progress", id: "a", loaded: 100, total: 100 }], [uploading!]);
    expect(full!.progress).toBe(99);

    const [done] = run([{ type: "done", id: "a", url: "https://cdn/x.jpg" }], [full!]);
    expect(done).toMatchObject({ status: "done", progress: 100, url: "https://cdn/x.jpg" });
  });

  it("ignores progress before the ticket and for unknown ids", () => {
    const state = run([add("a"), { type: "progress", id: "a", loaded: 10, total: 100 }, { type: "progress", id: "zzz", loaded: 10, total: 100 }]);
    expect(state).toHaveLength(1);
    expect(state[0]).toMatchObject({ status: "requesting", progress: 0 });
  });

  it("records a failure with its message and never changes a finished item again", () => {
    const failed = run([add("a"), { type: "ticket", id: "a" }, { type: "fail", id: "a", message: "Falha de rede" }]);
    expect(failed[0]).toMatchObject({ status: "error", error: "Falha de rede" });
    // a late success/progress/cancel after the failure is ignored
    expect(run([{ type: "done", id: "a", url: "u" }, { type: "progress", id: "a", loaded: 1, total: 2 }, { type: "cancel", id: "a" }], failed)[0]).toMatchObject({ status: "error", error: "Falha de rede" });
  });

  it("cancels an active upload; late events from the aborted request are ignored", () => {
    const cancelled = run([add("a"), { type: "ticket", id: "a" }, { type: "cancel", id: "a" }]);
    expect(cancelled[0]).toMatchObject({ status: "cancelled" });
    const after = run([{ type: "progress", id: "a", loaded: 90, total: 100 }, { type: "fail", id: "a", message: "Envio cancelado." }, { type: "done", id: "a", url: "u" }], cancelled);
    expect(after[0]).toMatchObject({ status: "cancelled", progress: 0 });
    expect(after[0]!.url).toBeUndefined();
  });

  it("does not add the same id twice", () => {
    expect(run([add("a"), add("a")])).toHaveLength(1);
  });

  it("dismisses finished items only, and clears all finished ones", () => {
    const state = run([add("a"), add("b"), add("c"), { type: "fail", id: "a", message: "x" }, { type: "ticket", id: "b" }]);
    expect(run([{ type: "dismiss", id: "b" }], state)).toHaveLength(3); // b is active: cannot be dismissed
    expect(run([{ type: "dismiss", id: "a" }], state).map((item) => item.id)).toEqual(["b", "c"]);
    expect(run([{ type: "clearFinished" }], state).map((item) => item.id)).toEqual(["b", "c"]);
  });

  it("does not mutate the previous state", () => {
    const before = run([add("a")]);
    const snapshot = JSON.stringify(before);
    run([{ type: "ticket", id: "a" }, { type: "progress", id: "a", loaded: 1, total: 2 }], before);
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe("hasActiveUploads / overallProgress", () => {
  it("averages only the active uploads", () => {
    const state = run([
      add("a"),
      add("b"),
      add("c"),
      { type: "ticket", id: "a" },
      { type: "ticket", id: "b" },
      { type: "progress", id: "a", loaded: 20, total: 100 },
      { type: "progress", id: "b", loaded: 60, total: 100 },
      { type: "fail", id: "c", message: "x" },
    ]);
    expect(hasActiveUploads(state)).toBe(true);
    expect(overallProgress(state)).toBe(40);
  });

  it("is idle with nothing in flight", () => {
    expect(hasActiveUploads([])).toBe(false);
    expect(overallProgress([])).toBe(0);
    expect(hasActiveUploads(run([add("a"), { type: "cancel", id: "a" }]))).toBe(false);
  });
});
