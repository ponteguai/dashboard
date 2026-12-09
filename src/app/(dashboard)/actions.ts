"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ApiError } from "@/lib/api/errors";
import { ok, type ActionResult } from "@/lib/actions/result";
import { runAction } from "@/lib/actions/run";
import { getMe } from "@/lib/auth/session";
import { setTenantCookie } from "@/lib/auth/tenant-cookie";

/** Switches the active company (cookie `tenant_id`), after checking the user really belongs to it. */
export async function selectTenantAction(tenantId: string): Promise<ActionResult> {
  return runAction(async () => {
    const id = z.guid().safeParse(tenantId);
    const me = await getMe();
    if (!id.success || !me.tenants.some((tenant) => tenant.tenantId === id.data)) {
      throw new ApiError(403, "forbidden", "Not a member of this tenant");
    }
    await setTenantCookie(id.data);
    revalidatePath("/", "layout");
    return ok({ redirectTo: "/" });
  });
}
