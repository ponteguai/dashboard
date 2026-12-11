import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ userId: "user_1" as string | null }));
const getToken = vi.fn();
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: session.userId, getToken }) }));

import { lookupPostalCode } from "./postal-code";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("lookupPostalCode", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    session.userId = "user_1";
    getToken.mockResolvedValue("clerk-token");
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("API_URL", "http://api.test");
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllEnvs();
  });

  it("calls the public endpoint with the digits and returns the address", async () => {
    fetchMock.mockResolvedValue(json({ postalCode: "85851-000", street: null, neighborhood: null, city: "Foz do Iguaçu", state: "PR" }));
    await expect(lookupPostalCode(" 85851-000 ")).resolves.toEqual({
      status: "found",
      address: { street: null, neighborhood: null, city: "Foz do Iguaçu", state: "PR" },
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://api.test/v1/public/postal-codes/85851000");
  });

  it("rejects anything that is not 8 digits without calling the API", async () => {
    for (const input of ["1234567", "123456789", "01310-10a", "01.310-100", 1310100, null]) {
      await expect(lookupPostalCode(input)).resolves.toEqual({ status: "invalid" });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("only answers signed-in users", async () => {
    session.userId = null;
    await expect(lookupPostalCode("01310100")).resolves.toEqual({ status: "unavailable" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps 404 to not_found, 400 to invalid and outages, rate limits and odd answers to unavailable", async () => {
    const error = (status: number) => json({ error: { code: "x", message: "m" } }, status);
    fetchMock.mockResolvedValueOnce(error(404));
    await expect(lookupPostalCode("00000000")).resolves.toEqual({ status: "not_found" });
    fetchMock.mockResolvedValueOnce(error(400));
    await expect(lookupPostalCode("00000000")).resolves.toEqual({ status: "invalid" });
    for (const status of [429, 503, 500]) {
      fetchMock.mockResolvedValueOnce(error(status));
      await expect(lookupPostalCode("01310100")).resolves.toEqual({ status: "unavailable" });
    }
    fetchMock.mockResolvedValueOnce(json({ city: "" }));
    await expect(lookupPostalCode("01310100")).resolves.toEqual({ status: "unavailable" });
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(lookupPostalCode("01310100")).resolves.toEqual({ status: "unavailable" });
  });
});
