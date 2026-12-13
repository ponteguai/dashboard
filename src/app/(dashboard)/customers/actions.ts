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

const eraseSchema = z.object({
  customerId: uuidField("Cliente"),
  confirmName: z.string().trim().min(1, "Digite o nome exato do cliente.").max(200, "Digite o nome exato do cliente."),
});

/**
 * LGPD: irreversibly erases the personal data of a customer (orders stay, anonymized). The exact name is the confirmation;
 * the API checks it again, together with orders in progress and whether the data was already erased.
 */
export async function eraseCustomerAction(_previous: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(eraseSchema, formData);
  if (!parsed.success) return parsed.failure;

  return withTenant("privacy:manage", async ({ tenantId }) => {
    await customers.erase(tenantId, parsed.data.customerId, parsed.data.confirmName);
    revalidatePath("/customers");
    revalidatePath(`/customers/${parsed.data.customerId}`);
    revalidatePath("/orders");
    return ok({ message: "Os dados pessoais do cliente foram removidos." });
  });
}
