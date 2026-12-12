import { describe, expect, it } from "vitest";
import { parseForm } from "@/lib/actions/form";
import { createAnnouncementFormSchema, updateAnnouncementFormSchema } from "./admin-announcements";

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

const ID = "0b0e4a3c-1c3f-4f4e-9a55-0d2f7a9f1111";
const TENANT = "1b0e4a3c-1c3f-4f4e-9a55-0d2f7a9f2222";
const base = { subject: "Manutenção programada", body: "Domingo, 2h.", recipientRoles: "owners" };

describe("announcement form schemas", () => {
  it("clears the lists that do not belong to the audience and never includes suspended companies for all active", () => {
    const parsed = parseForm(createAnnouncementFormSchema, form({ ...base, idempotencyKey: "announcement-key-1", audience: "all_active", planKeys: "pro", tenantIds: TENANT, includeSuspended: "on" }));
    expect(parsed).toEqual({
      success: true,
      data: {
        idempotencyKey: "announcement-key-1",
        input: { ...base, audience: "all_active", planKeys: [], tenantIds: [], recipientRoles: "owners", includeSuspended: false },
      },
    });
  });

  it("requires a plan or a company for those audiences, on the right field", () => {
    const plan = parseForm(updateAnnouncementFormSchema, form({ ...base, announcementId: ID, audience: "plan", planKeys: "" }));
    expect(plan.success).toBe(false);
    if (!plan.success) expect(plan.failure.fieldErrors?.planKeys).toBe("Escolha pelo menos um plano.");

    const tenants = parseForm(updateAnnouncementFormSchema, form({ ...base, announcementId: ID, audience: "tenants", tenantIds: "not-a-uuid" }));
    expect(tenants.success).toBe(false);
    if (!tenants.success) expect(tenants.failure.fieldErrors?.tenantIds).toMatch(/Empresas inválidas/);

    const ok = parseForm(updateAnnouncementFormSchema, form({ ...base, announcementId: ID, audience: "tenants", tenantIds: `${TENANT},${TENANT}`, recipientRoles: "owners_admins", includeSuspended: "on" }));
    expect(ok.success && ok.data.input).toMatchObject({ tenantIds: [TENANT], recipientRoles: "owners_admins", includeSuspended: true });
  });
});
