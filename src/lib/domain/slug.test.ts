import { describe, expect, it } from "vitest";
import { isValidSlug, slugHints, slugify } from "./slug";

describe("slugify", () => {
  it("removes accents, lowercases and hyphenates", () => {
    expect(slugify("Importados São João & Cia")).toBe("importados-sao-joao-cia");
    expect(slugify("  --Loja   do Zé--  ")).toBe("loja-do-ze");
  });

  it("caps at 40 characters without a trailing hyphen", () => {
    const slug = slugify("a".repeat(39) + " b");
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith("-")).toBe(false);
  });
});

describe("isValidSlug", () => {
  it.each(["loja", "minha-loja-2", "a1b"])("accepts %s", (slug) => expect(isValidSlug(slug)).toBe(true));
  it.each(["ab", "-loja", "loja-", "lo--ja", "Loja", "loja_x", "admin", "www", "a".repeat(41)])("rejects %s", (slug) => expect(isValidSlug(slug)).toBe(false));
});

describe("slugHints", () => {
  it("is silent for empty or valid slugs", () => {
    expect(slugHints("")).toEqual([]);
    expect(slugHints("minha-loja")).toEqual([]);
  });

  it("explains what is wrong, in pt-BR", () => {
    expect(slugHints("Minha Loja")).toEqual(expect.arrayContaining(["Use apenas letras minúsculas.", "Use apenas letras sem acento, números e hífens."]));
    expect(slugHints("ab")).toContain("Use pelo menos 3 caracteres.");
    expect(slugHints("-abc-")).toContain("Não comece nem termine com hífen.");
    expect(slugHints("a--b")).toContain("Não use hífens seguidos.");
    expect(slugHints("admin")).toContain("Este endereço é reservado pela plataforma.");
  });
});
