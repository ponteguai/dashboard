import { describe, expect, it } from "vitest";
import { aiAccessSchema, setAiAccessSchema } from "./ai-access";

const base = { enabled: true, updatedAt: "2026-12-07T15:00:00.000Z", mcp: { available: true, url: "https://api.ponteguai.test/mcp" } };

describe("aiAccessSchema", () => {
  it("parses the API response", () => {
    expect(aiAccessSchema.parse(base)).toEqual(base);
    expect(aiAccessSchema.parse({ ...base, enabled: false, updatedAt: null })).toEqual({ ...base, enabled: false, updatedAt: null });
  });

  it("keeps a local http address (development)", () => {
    expect(aiAccessSchema.parse({ ...base, mcp: { available: true, url: "http://localhost:3401/mcp" } }).mcp).toEqual({ available: true, url: "http://localhost:3401/mcp" });
  });

  it("understands a platform with the MCP server off (available=false, url null)", () => {
    expect(aiAccessSchema.parse({ enabled: false, updatedAt: null, mcp: { available: false, url: null } })).toEqual({
      enabled: false,
      updatedAt: null,
      mcp: { available: false, url: null },
    });
  });

  it("never exposes an address while the platform says the server is off", () => {
    expect(aiAccessSchema.parse({ ...base, mcp: { available: false, url: "https://api.ponteguai.test/mcp" } }).mcp).toEqual({ available: false, url: null });
  });

  it("treats a missing or unusable address as unavailable instead of rendering a broken page", () => {
    for (const url of [null, "", "javascript:alert(1)", "ftp://x/mcp", "https://x/mcp?token=1", "https://u:p@x/mcp", "https://x/mcp\"; rm -rf /", "not a url"]) {
      expect(aiAccessSchema.parse({ ...base, mcp: { available: true, url } }).mcp, String(url)).toEqual({ available: false, url: null });
    }
  });

  it("rejects an unexpected shape", () => {
    expect(aiAccessSchema.safeParse({ enabled: "yes", updatedAt: null, mcp: { available: true, url: null } }).success).toBe(false);
    expect(aiAccessSchema.safeParse({ enabled: true, updatedAt: null }).success).toBe(false);
  });
});

describe("setAiAccessSchema", () => {
  it("accepts only a boolean", () => {
    expect(setAiAccessSchema.safeParse({ enabled: true }).success).toBe(true);
    expect(setAiAccessSchema.safeParse({ enabled: false }).success).toBe(true);
    expect(setAiAccessSchema.safeParse({ enabled: "true" }).success).toBe(false);
    expect(setAiAccessSchema.safeParse({}).success).toBe(false);
  });
});
