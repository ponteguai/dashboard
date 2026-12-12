import { isUsableMcpUrl } from "./ai-connect";

/** `<base>/stores/<slug>/mcp`: the public MCP server tied to one store; null when the base address is not usable. */
export function storeMcpUrl(base: string | null | undefined, slug: string): string | null {
  const trimmed = base?.trim().replace(/\/+$/, "");
  if (!trimmed || !isUsableMcpUrl(trimmed) || !/^[a-z0-9-]+$/i.test(slug)) return null;
  return `${trimmed}/stores/${slug}/mcp`;
}

/**
 * Public MCP base address: `STORE_MCP_URL` when set; otherwise `https://mcp.<host>` of the storefront address
 * (`NEXT_PUBLIC_STOREFRONT_URL`, leading `www.` removed). Localhost and bare hosts have no such address.
 * Without an argument it reads the literal `process.env` names (server side).
 */
export function mcpBaseFromEnv(env?: { STORE_MCP_URL?: string; NEXT_PUBLIC_STOREFRONT_URL?: string }): string | null {
  const explicit = (env ? env.STORE_MCP_URL : process.env.STORE_MCP_URL)?.trim().replace(/\/+$/, "");
  if (explicit) return isUsableMcpUrl(explicit) ? explicit : null;

  const storefront = (env ? env.NEXT_PUBLIC_STOREFRONT_URL : process.env.NEXT_PUBLIC_STOREFRONT_URL)?.trim();
  if (!storefront) return null;
  try {
    const host = new URL(storefront).hostname.replace(/^www\./i, "").toLowerCase();
    if (!host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":")) return null;
    const derived = `https://mcp.${host}`;
    return isUsableMcpUrl(derived) ? derived : null;
  } catch {
    return null;
  }
}

export interface FrontendPromptInput {
  slug: string;
  storeName: string;
  /** Result of {@link storeMcpUrl}; null when the platform has no public MCP address configured. */
  mcpUrl: string | null;
}

const cleanName = (value: string) => value.replace(/[\u0000-\u001f\u007f"]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

/** Prompt the store owner pastes into an AI tool (ChatGPT, Claude, Lovable, Cursor, v0...) to build a custom storefront. */
export function buildFrontendPrompt({ slug, storeName, mcpUrl }: FrontendPromptInput): string {
  const name = cleanName(storeName) || slug;
  const server = mcpUrl ? `ao servidor MCP da Ponteguai em ${mcpUrl}` : `ao servidor MCP público da Ponteguai para a loja ${slug}`;

  return [
    `Crie o site completo da loja "${name}" (slug: ${slug}), integrado à API da Ponteguai.`,
    "",
    `1. Conecte-se a ${server}. Se o seu cliente tiver o prompt build_storefront_page do MCP, pode usá-lo.`,
    '2. Leia o guia de integração com a ferramenta get_integration_guide, tópico "all".',
    "3. Veja a loja e os produtos reais com get_store e list_products.",
    "4. Salve no projeto o cliente tipado devolvido por get_client_snippet e use-o para falar com a API.",
    "5. Construa uma loja completa, com:",
    "   - catálogo com busca;",
    "   - página de produto;",
    "   - carrinho com preços calculados pelo servidor (quote_cart);",
    '   - checkout que redireciona para o checkoutUrl; quando onlinePayments for false, mostre "Fazer pedido" e explique que o pedido fica "em verificação";',
    "   - página de acompanhamento do pedido.",
    "",
    "Regras:",
    "- Se get_store devolver tema ou cor da marca, aplique-os ao visual.",
    "- Nunca invente produtos, preços ou imagens: use só o que a API devolver.",
    "- Mostre textos do catálogo como texto simples (nunca como HTML).",
    "- Tudo em português do Brasil, mobile first e acessível (rótulos, foco visível, contraste).",
    "",
    'Ao terminar, me diga qual endereço publicado (origem, como https://minhaloja.exemplo.com) devo cadastrar em "Endereço da loja (front externo)" nas Configurações da loja na Ponteguai.',
  ].join("\n");
}
