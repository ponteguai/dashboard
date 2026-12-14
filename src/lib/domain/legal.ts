export type LegalPage = "privacidade" | "termos";

export const LEGAL_LINKS: ReadonlyArray<{ page: LegalPage; label: string; title: string }> = [
  { page: "privacidade", label: "Privacidade", title: "Política de Privacidade" },
  { page: "termos", label: "Termos", title: "Termos de Uso" },
];

/**
 * Public address of a legal page, which the storefront serves at the root of the platform host
 * (`<NEXT_PUBLIC_STOREFRONT_URL>/privacidade`). Null when the storefront URL is not configured or not an http(s) URL:
 * then there is nothing to link to. The default argument reads the literal `process.env.NEXT_PUBLIC_*` name, which Next
 * inlines at build time (also in client components).
 */
export function legalUrl(page: LegalPage, storefrontUrl: string | undefined = process.env.NEXT_PUBLIC_STOREFRONT_URL): string | null {
  const value = storefrontUrl?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return `${url.origin}/${page}`;
  } catch {
    return null;
  }
}
