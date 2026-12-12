import { beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({ setUser: vi.fn(), setTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => sentry);

import { tagErrorScope } from "./scope";

describe("tagErrorScope", () => {
  beforeEach(() => vi.clearAllMocks());

  it("tags the user and tenant ids only", () => {
    tagErrorScope({ userId: "user_abc", tenantId: "tenant-1" });
    expect(sentry.setUser).toHaveBeenCalledWith({ id: "user_abc" });
    expect(sentry.setTag).toHaveBeenCalledWith("tenantId", "tenant-1");
  });

  it("skips what is missing (signed out, admin routes without a tenant) and never throws", () => {
    tagErrorScope({ userId: null });
    expect(sentry.setUser).not.toHaveBeenCalled();
    expect(sentry.setTag).not.toHaveBeenCalled();

    sentry.setUser.mockImplementation(() => {
      throw new Error("sdk broke");
    });
    expect(() => tagErrorScope({ userId: "user_abc" })).not.toThrow();
  });
});
