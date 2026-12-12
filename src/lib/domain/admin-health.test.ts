import { describe, expect, it } from "vitest";
import type { AdminIntegrationHealth } from "@/lib/api/types";
import { formatTimeAgo, formatUptime, hasLiveCheck, healthReasonText, healthStatusMeta, integrationDetails, sortIntegrations } from "./admin-health";

const item = (name: AdminIntegrationHealth["name"], state: AdminIntegrationHealth["state"]): AdminIntegrationHealth => ({
  name,
  state,
  configured: state !== "disabled",
  observed: false,
  details: {},
  lastSuccessAt: null,
  lastFailureAt: null,
  lastError: null,
  consecutiveFailures: 0,
});

describe("platform health helpers", () => {
  it("labels the overall status and falls back for unknown values", () => {
    expect(healthStatusMeta("degraded")).toMatchObject({ label: "Degradada", tone: "warning" });
    expect(healthStatusMeta("down").tone).toBe("danger");
    expect(healthStatusMeta("weird")).toMatchObject({ label: "weird", tone: "neutral" });
  });

  it("explains each reason in Portuguese, naming the failing integration", () => {
    expect(healthReasonText({ code: "integration_failing", severity: "degraded", integration: "llm", message: "llm: Rate limit exceeded" })).toBe("Modelo de linguagem (agentes): a última chamada falhou.");
    expect(healthReasonText({ code: "migrations_pending", severity: "down", integration: "database", message: "x" })).toMatch(/migrações pendentes/);
    expect(healthReasonText({ code: "future_code" as never, severity: "degraded", integration: null, message: "Something new" })).toBe("Something new");
  });

  it("formats how long ago something happened", () => {
    const now = new Date("2026-12-11T12:00:00Z");
    expect(formatTimeAgo(null, now)).toBe("—");
    expect(formatTimeAgo("not a date", now)).toBe("—");
    expect(formatTimeAgo("2026-12-11T11:59:30Z", now)).toBe("agora mesmo");
    expect(formatTimeAgo("2026-12-11T11:55:00Z", now)).toBe("há 5 min");
    expect(formatTimeAgo("2026-12-11T09:00:00Z", now)).toBe("há 3 h");
    expect(formatTimeAgo("2026-12-10T11:00:00Z", now)).toBe("há 1 dia");
    expect(formatTimeAgo("2026-12-08T12:00:00Z", now)).toBe("há 3 dias");
  });

  it("formats the uptime", () => {
    expect(formatUptime(30)).toBe("0 min");
    expect(formatUptime(8 * 60)).toBe("8 min");
    expect(formatUptime(5 * 3600 + 12 * 60)).toBe("5 h 12 min");
    expect(formatUptime(3 * 86400 + 4 * 3600 + 59)).toBe("3 d 4 h");
  });

  it("turns configuration facts into readable pairs, skipping empty ones", () => {
    expect(integrationDetails({ host: "ai-gateway.vercel.sh", keySet: true, gatekeeperPrefix: null, fromSet: false, latencyMs: 12, custom: "x" })).toEqual([
      { key: "host", label: "Host", value: "ai-gateway.vercel.sh" },
      { key: "keySet", label: "Chave configurada", value: "Sim" },
      { key: "fromSet", label: "Remetente configurado", value: "Não" },
      { key: "latencyMs", label: "Latência (ms)", value: "12" },
      { key: "custom", label: "custom", value: "x" },
    ]);
  });

  it("lists problems first and unconfigured integrations last, keeping the API order otherwise", () => {
    const sorted = sortIntegrations([item("database", "ok"), item("stripe", "disabled"), item("llm", "failing"), item("sentry", "unknown"), item("redis", "down"), item("email", "ok")]);
    expect(sorted.map((entry) => entry.name)).toEqual(["redis", "llm", "database", "email", "sentry", "stripe"]);
  });

  it("knows which integrations have a live check", () => {
    expect(hasLiveCheck("llm")).toBe(true);
    expect(hasLiveCheck("evolution")).toBe(true);
    expect(hasLiveCheck("stripe")).toBe(false);
  });
});
