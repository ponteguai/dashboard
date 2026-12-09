import { describe, expect, it } from "vitest";
import { assignableRoles, buildInviteUrl, canRemoveMember, daysUntil, expiryLabel, invitableRoles, isLastOwner, memberLabel, ownerCount } from "./team";

describe("assignableRoles", () => {
  it("lets an owner assign every role to anyone", () => {
    expect(assignableRoles("owner", "operator")).toEqual(["owner", "admin", "operator", "support"]);
    expect(assignableRoles("owner", "owner")).toEqual(["owner", "admin", "operator", "support"]);
  });

  it("never offers the owner role to an admin and does not let them touch owners", () => {
    expect(assignableRoles("admin", "support")).toEqual(["admin", "operator", "support"]);
    expect(assignableRoles("admin", "owner")).toEqual([]);
  });

  it("offers nothing without team:manage", () => {
    expect(assignableRoles("operator", "support")).toEqual([]);
    expect(assignableRoles("support", "support")).toEqual([]);
  });
});

describe("invitableRoles", () => {
  it("never includes owner and requires team:manage", () => {
    expect(invitableRoles("owner")).toEqual(["admin", "operator", "support"]);
    expect(invitableRoles("admin")).toEqual(["admin", "operator", "support"]);
    expect(invitableRoles("operator")).toEqual([]);
  });
});

describe("canRemoveMember", () => {
  it("lets anyone leave", () => {
    expect(canRemoveMember("support", "support", true)).toBe(true);
    expect(canRemoveMember("operator", "owner", true)).toBe(true);
  });

  it("needs team:manage to remove others, and an owner to remove an owner", () => {
    expect(canRemoveMember("admin", "operator", false)).toBe(true);
    expect(canRemoveMember("admin", "owner", false)).toBe(false);
    expect(canRemoveMember("owner", "owner", false)).toBe(true);
    expect(canRemoveMember("operator", "support", false)).toBe(false);
  });
});

describe("last owner", () => {
  const members = [{ role: "owner" as const }, { role: "admin" as const }];

  it("is protected from demotion and removal", () => {
    expect(ownerCount(members)).toBe(1);
    expect(isLastOwner(members, members[0]!)).toBe(true);
    expect(isLastOwner(members, members[1]!)).toBe(false);
    expect(isLastOwner([...members, { role: "owner" }], members[0]!)).toBe(false);
  });
});

describe("invite link", () => {
  it("builds the dashboard URL with an encoded token and no double slashes", () => {
    expect(buildInviteUrl("https://painel.exemplo.com.br/", "abc_DEF-123")).toBe("https://painel.exemplo.com.br/invite?token=abc_DEF-123");
    expect(buildInviteUrl(" http://localhost:3000 ", "a+b/c=")).toBe("http://localhost:3000/invite?token=a%2Bb%2Fc%3D");
  });
});

describe("expiry labels", () => {
  const now = new Date("2026-12-05T12:00:00Z");

  it("counts whole days", () => {
    expect(daysUntil("2026-12-12T12:00:00Z", now)).toBe(7);
    expect(expiryLabel("2026-12-12T11:00:00Z", now)).toBe("Expira em 6 dias");
    expect(expiryLabel("2026-12-06T13:00:00Z", now)).toBe("Expira em 1 dia");
    expect(expiryLabel("2026-12-05T20:00:00Z", now)).toBe("Expira hoje");
  });

  it("flags expired invitations", () => {
    expect(expiryLabel("2026-12-05T11:59:59Z", now)).toBe("Expirado");
  });
});

describe("memberLabel", () => {
  it("prefers name, then e-mail", () => {
    expect(memberLabel({ name: " Ana ", email: "a@x.com" })).toBe("Ana");
    expect(memberLabel({ name: null, email: "a@x.com" })).toBe("a@x.com");
    expect(memberLabel({ name: "", email: null })).toBe("Usuário sem nome");
  });
});
