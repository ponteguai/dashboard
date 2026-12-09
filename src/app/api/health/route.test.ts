import { describe, expect, it } from "vitest";
import { GET, HEAD } from "./route";

describe("GET /api/health", () => {
  it("answers 200 {status: ok} without touching Clerk or the API, and is never cached", async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("supports HEAD for load balancers", () => {
    const response = HEAD();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
