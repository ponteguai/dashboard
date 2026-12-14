export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  "about", "account", "admin", "api", "app", "assets", "auth", "billing", "blog", "cart", "cdn",
  "checkout", "dashboard", "docs", "health", "help", "login", "logout", "mail", "oauth", "pricing",
  "privacidade", "privacy", "public", "register", "settings", "signup", "static", "status", "support", "termos", "terms",
  "webhook", "webhooks", "www", "_next",
]);

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;

/** Turns free text (a store name, a typed slug) into slug shape: no accents, lowercase, single hyphens, max 40. */
export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 40)
    .replace(/-+$/, "");
}

export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug) && !slug.includes("--") && !RESERVED_SLUGS.has(slug);
}

/** Human hints (pt-BR) explaining why a typed slug is not valid yet. Empty when it is fine. */
export function slugHints(raw: string): string[] {
  const slug = raw.trim();
  if (slug === "") return [];
  const hints: string[] = [];
  if (slug !== slug.toLowerCase()) hints.push("Use apenas letras minúsculas.");
  if (/[^a-zA-Z0-9-]/.test(slug)) hints.push("Use apenas letras sem acento, números e hífens.");
  if (slug.length < 3) hints.push("Use pelo menos 3 caracteres.");
  if (slug.length > 40) hints.push("Use no máximo 40 caracteres.");
  if (slug.startsWith("-") || slug.endsWith("-")) hints.push("Não comece nem termine com hífen.");
  if (slug.includes("--")) hints.push("Não use hífens seguidos.");
  if (RESERVED_SLUGS.has(slug.toLowerCase())) hints.push("Este endereço é reservado pela plataforma.");
  return hints;
}
