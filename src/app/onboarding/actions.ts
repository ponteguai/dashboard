"use server";

import { revalidatePath } from "next/cache";
import { account } from "@/lib/api/account";
import { parseForm } from "@/lib/actions/form";
import { ok, type ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/run";
import { setTenantCookie } from "@/lib/auth/tenant-cookie";
import { createTenantSchema } from "@/lib/schemas/tenant";

export async function createTenantAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(createTenantSchema, formData);
  if (!parsed.success) return parsed.failure;

  return runAction(async () => {
    const tenant = await account.createTenant(parsed.data.name);
    await setTenantCookie(tenant.id);
    revalidatePath("/", "layout");
    return ok({ message: "Empresa criada!", redirectTo: "/" });
  });
}
