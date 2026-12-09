import { describe, expect, it } from "vitest";
import { formatCalendarDate, formatDate, formatDateTime, isValidIsoDate, orderReference } from "./date";

describe("date formatting", () => {
  it("formats in the São Paulo calendar", () => {
    // 01:30 UTC is still the previous day in São Paulo (UTC-3)
    expect(formatDate("2026-12-05T01:30:00Z")).toBe("04/12/2026");
    expect(formatDateTime("2026-12-05T20:42:00Z")).toBe("05/12/2026 17:42");
  });

  it("shows an em dash for empty or invalid values", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not a date")).toBe("—");
    expect(formatDateTime(undefined)).toBe("—");
  });
});

describe("calendar dates", () => {
  it("never shifts a YYYY-MM-DD date with the time zone", () => {
    expect(formatCalendarDate("2026-12-05")).toBe("05/12/2026");
  });

  it("validates real dates only", () => {
    expect(isValidIsoDate("2026-02-28")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("05/12/2026")).toBe(false);
    expect(formatCalendarDate("2026-02-30")).toBe("—");
  });
});

describe("orderReference", () => {
  it("is the first 8 characters of the id, uppercased", () => {
    expect(orderReference("3f2a9c1e-1111-4222-8333-444455556666")).toBe("3F2A9C1E");
  });
});
