"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseForm } from "@/lib/actions/form";
import { ok, type ActionResult } from "@/lib/actions/result";
import { withTenant } from "@/lib/actions/tenant-action";
import { customers } from "@/lib/api/customers";
import { uuidField } from "@/lib/schemas/common";
import { createCustomerSchema, updateCustomerSchema } from "@/lib/schemas/customers";

export async function createCustomerAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(createCustomerSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("customers:write", async ({ tenantId }) => {
    const customer = await customers.create(tenantId, parsed.data);
    revalidatePath("/customers");
    return ok({ message: "Cliente criado.", redirectTo: `/customers/${customer.id}` });
  });
}

const idSchema = z.object({ customerId: uuidField("Cliente") });

export async function updateCustomerAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const id = parseForm(idSchema, formData);
  if (!id.success) return id.failure;
  const parsed = parseForm(updateCustomerSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("customers:write", async ({ tenantId }) => {
    await customers.update(tenantId, id.data.customerId, parsed.data);
    revalidatePath("/customers");
    revalidatePath(`/customers/${id.data.customerId}`);
    return ok({ message: "Cliente salvo." });
  });
}
