import { describe, expect, it } from "vitest";
import { attentionFilter, channelAttentionMeta, currentUsageMonth, pickUsageMonth, planUsageLevel, usageBarWidth, usageMonthOptions } from "./admin-insights";

const NOW = new Date("2026-12-11T12:00:00Z");

describe("channels of every company", () => {
  it("labels each attention reason and tolerates an unknown one", () => {
    expect(channelAttentionMeta("agent_not_answering")).toMatchObject({ label: "Agente sem responder", tone: "danger" });
    expect(channelAttentionMeta("no_agent").tone).toBe("warning");
    expect(channelAttentionMeta("new_reason")).toMatchObject({ label: "new_reason", tone: "neutral" });
  });

  it("reads the 'só com atenção' checkbox", () => {
    expect([attentionFilter("1"), attentionFilter("true"), attentionFilter(["on"]), attentionFilter(undefined), attentionFilter("0"), attentionFilter("")]).toEqual([true, true, true, false, false, false]);
  });
});

describe("AI usage month", () => {
  it("uses the Brazilian calendar month (UTC-3)", () => {
    expect(currentUsageMonth(NOW)).toBe("2026-12");
    expect(currentUsageMonth(new Date("2027-01-01T02:59:00Z"))).toBe("2026-12");
    expect(currentUsageMonth(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01");
  });

  it("accepts only past or current months in YYYY-MM", () => {
    expect(pickUsageMonth("2026-11", NOW)).toBe("2026-11");
    expect(pickUsageMonth(["2026-12"], NOW)).toBe("2026-12");
    for (const bad of ["2027-01", "2026-13", "2026-1", "2019-12", "abc", "", undefined]) expect(pickUsageMonth(bad, NOW)).toBeUndefined();
  });

  it("offers the last 12 months, newest first, across the year boundary", () => {
    const options = usageMonthOptions(NOW);
    expect(options).toHaveLength(12);
    expect(options[0]).toEqual({ value: "2026-12", label: "dez/2026" });
    expect(options[11]).toEqual({ value: "2026-01", label: "jan/2026" });
    expect(usageMonthOptions(new Date("2026-02-10T12:00:00Z"), 3).map((option) => option.value)).toEqual(["2026-02", "2026-01", "2025-12"]);
  });
});

describe("plan usage highlight", () => {
  it("warns from 80% and asks for a bigger plan from 100%", () => {
    expect([planUsageLevel(null), planUsageLevel(79), planUsageLevel(80), planUsageLevel(99), planUsageLevel(100), planUsageLevel(250)]).toEqual(["unlimited", "ok", "warning", "warning", "over", "over"]);
  });

  it("keeps the bar width within 0-100", () => {
    expect([usageBarWidth(null), usageBarWidth(45), usageBarWidth(250), usageBarWidth(-3)]).toEqual([0, 45, 100, 0]);
  });
});
