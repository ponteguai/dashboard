import { describe, expect, it } from "vitest";
import type { AdminTenantDeletion } from "@/lib/api/types";
import { confirmationMatches, currentDeletionStep, deletionProgress, deletionStatusMeta } from "./tenant-deletion";

const KEYS = ["billing", "secrets", "whatsapp", "domains", "storage", "data"] as const;
const deletion = (doneCount: number, status: AdminTenantDeletion["status"] = "running") => ({
  status,
  steps: KEYS.map((key, index) => ({ key, done: index < doneCount })),
});

describe("tenant deletion", () => {
  it("accepts only the exact company name (spaces around ignored, case and accents count)", () => {
    expect(confirmationMatches("  Loja da Maria ", "Loja da Maria")).toBe(true);
    expect(confirmationMatches("loja da maria", "Loja da Maria")).toBe(false);
    expect(confirmationMatches("Loja da Maria", "Loja da María")).toBe(false);
    expect(confirmationMatches("   ", "   ")).toBe(false);
  });

  it("reports progress and the step being run (or that failed)", () => {
    expect(deletionProgress(deletion(0))).toEqual({ done: 0, total: 6, percent: 0 });
    expect(deletionProgress(deletion(3))).toEqual({ done: 3, total: 6, percent: 50 });
    expect(currentDeletionStep(deletion(3, "failed"))).toBe("domains");
    expect(currentDeletionStep(deletion(6, "completed"))).toBeNull();
    expect(deletionProgress({ steps: [] }).percent).toBe(0);
  });

  it("labels the statuses, tolerating an unknown one", () => {
    expect(deletionStatusMeta("failed")).toEqual({ label: "Exclusão interrompida", tone: "danger" });
    expect(deletionStatusMeta("other")).toEqual({ label: "other", tone: "neutral" });
  });
});
