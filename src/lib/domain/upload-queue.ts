export type UploadStatus = "requesting" | "uploading" | "done" | "error" | "cancelled";

export interface UploadItem {
  id: string;
  name: string;
  size: number;
  status: UploadStatus;
  /** 0-100, only meaningful while uploading/done. */
  progress: number;
  error?: string;
  /** Public URL, once done. */
  url?: string;
}

export type UploadAction =
  | { type: "add"; id: string; name: string; size: number }
  | { type: "ticket"; id: string }
  | { type: "progress"; id: string; loaded: number; total: number }
  | { type: "done"; id: string; url: string }
  | { type: "fail"; id: string; message: string }
  | { type: "cancel"; id: string }
  | { type: "dismiss"; id: string }
  | { type: "clearFinished" };

const ACTIVE: ReadonlySet<UploadStatus> = new Set(["requesting", "uploading"]);

export const isActive = (item: Pick<UploadItem, "status">) => ACTIVE.has(item.status);

/** Percentage clamped to 0-100 (browsers can report `loaded > total` or an unknown total). */
export function percent(loaded: number, total: number): number {
  if (!Number.isFinite(loaded) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((loaded / total) * 100)));
}

/**
 * State of the upload queue of one uploader. Late events (a progress tick after cancel, a success after a failure) are
 * ignored so a finished item never changes again.
 */
export function uploadReducer(state: readonly UploadItem[], action: UploadAction): UploadItem[] {
  if (action.type === "add") {
    if (state.some((item) => item.id === action.id)) return [...state];
    return [...state, { id: action.id, name: action.name, size: action.size, status: "requesting", progress: 0 }];
  }
  if (action.type === "clearFinished") return state.filter(isActive);
  if (action.type === "dismiss") return state.filter((item) => item.id !== action.id || isActive(item));

  return state.map((item) => {
    if (item.id !== action.id || !isActive(item)) return item;
    switch (action.type) {
      case "ticket":
        return item.status === "requesting" ? { ...item, status: "uploading", progress: 0 } : item;
      case "progress":
        // Keep 100% for the "done" transition: a PUT that has sent every byte is still waiting for the answer
        return item.status === "uploading" ? { ...item, progress: Math.min(99, percent(action.loaded, action.total)) } : item;
      case "done":
        return { ...item, status: "done", progress: 100, url: action.url, error: undefined };
      case "fail":
        return { ...item, status: "error", error: action.message };
      case "cancel":
        return { ...item, status: "cancelled", error: undefined };
    }
  });
}

export function hasActiveUploads(items: readonly UploadItem[]): boolean {
  return items.some(isActive);
}

/** Average progress of the active uploads, for a single "Enviando N imagens… X%" status line. */
export function overallProgress(items: readonly UploadItem[]): number {
  const active = items.filter(isActive);
  if (active.length === 0) return 0;
  return Math.round(active.reduce((sum, item) => sum + item.progress, 0) / active.length);
}
