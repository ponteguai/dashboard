import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
  },
}));

import { ApiError } from "@/lib/api/errors";
import { fail, ok } from "./result";
import { failureFromError, runAction } from "./run";

describe("failureFromError", () => {
  it("turns API errors into friendly pt-BR failures that keep the code", () => {
    expect(failureFromError(new ApiError(402, "plan_limit_reached", "Plan limit reached"))).toEqual({
      ok: false,
      error: "Você atingiu o limite do seu plano.",
      code: "plan_limit_reached",
      detail: undefined,
    });
  });

  it("includes the API detail for validation errors", () => {
    expect(failureFromError(new ApiError(400, "validation_error", "sku is invalid"))).toMatchObject({ detail: "sku is invalid", code: "validation_error" });
  });

  it("puts a conflict on the field that caused it, with the action's own message", () => {
    const conflict = new ApiError(409, "conflict", 'slug "loja" is already in use');
    expect(failureFromError(conflict, { conflict: "Esse endereço da loja (slug) já está em uso. Escolha outro.", conflictField: "slug" })).toEqual({
      ok: false,
      error: "Esse endereço da loja (slug) já está em uso. Escolha outro.",
      code: "conflict",
      fieldErrors: { slug: "Esse endereço da loja (slug) já está em uso. Escolha outro." },
    });
    // Without a context there is no field to blame and the text stays neutral
    expect(failureFromError(conflict)).toMatchObject({ error: "Já existe um registro com esses dados.", code: "conflict" });
    expect(failureFromError(conflict).fieldErrors).toBeUndefined();
  });

  it("only applies the conflict context to 409s", async () => {
    const result = await runAction(
      async () => {
        throw new ApiError(404, "not_found", "Product not found");
      },
      { conflict: "Já existe um produto com esse SKU.", conflictField: "sku" },
    );
    expect(result).toMatchObject({ ok: false, error: "Registro não encontrado.", code: "not_found" });
    expect((result as { fieldErrors?: unknown }).fieldErrors).toBeUndefined();
  });

  it("hides unexpected errors behind a generic message", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(failureFromError(new Error("secret internals"))).toEqual({ ok: false, error: "Ocorreu um erro inesperado. Tente novamente." });
    spy.mockRestore();
  });

  it("lets Next.js control-flow errors (redirect) through", () => {
    expect(() => failureFromError(new Error("NEXT_REDIRECT"))).toThrow("NEXT_REDIRECT");
  });
});

describe("runAction", () => {
  it("returns the success result untouched", async () => {
    await expect(runAction(async () => ok({ message: "feito", redirectTo: "/x" }))).resolves.toEqual({ ok: true, message: "feito", redirectTo: "/x" });
  });

  it("converts thrown API errors into failed results", async () => {
    const result = await runAction(async () => {
      throw new ApiError(404, "not_found", "Order not found");
    });
    expect(result).toEqual({ ok: false, error: "Registro não encontrado.", code: "not_found", detail: undefined });
  });
});

describe("result helpers", () => {
  it("builds the discriminated union", () => {
    expect(ok()).toEqual({ ok: true });
    expect(ok({ url: "u" })).toEqual({ ok: true, url: "u" });
    expect(fail("erro", { fieldErrors: { name: "obrigatório" } })).toEqual({ ok: false, error: "erro", fieldErrors: { name: "obrigatório" } });
  });
});
