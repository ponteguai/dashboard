export const MCP_SERVER_NAME = "ponteguai";

/**
 * The address that goes into the instructions and the copy-paste snippets. Only plain http(s) addresses without
 * credentials, query, fragment, whitespace or shell/JSON metacharacters qualify, so interpolating it can never break a
 * snippet or smuggle anything into a command.
 */
export function isUsableMcpUrl(value: string): boolean {
  if (!/^https?:\/\/[^\s"'`\\<>$;&|(){}*?#]+$/i.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
}

export interface Snippet {
  label: string;
  code: string;
  /** Where the snippet goes (a file) or what runs it (a terminal). */
  where?: string;
}

export interface ClientGuide {
  id: "claude" | "cursor" | "vscode" | "stdio";
  title: string;
  steps: string[];
  snippets: Snippet[];
  /** Caveat shown with the guide (the untested bridge). */
  warning?: string;
}

export interface ConnectGuide {
  url: string;
  clients: ClientGuide[];
  /** What the person sees when the client asks them to sign in. */
  login: string[];
  /** How to cut a connection off. */
  disconnect: string[];
  examples: string[];
  safety: string[];
}

const json = (value: unknown): string => JSON.stringify(value, null, 2);

/**
 * The step-by-step instructions of the "Conectar IA" page for one MCP address (`mcp.url` of the API). Pure: the same
 * address always gives the same text, and no secret is involved (the sign-in happens in the AI client).
 */
export function buildConnectGuide(url: string): ConnectGuide {
  if (!isUsableMcpUrl(url)) throw new Error("Endereço do MCP inválido");

  return {
    url,
    clients: [
      {
        id: "claude",
        title: "Claude (claude.ai e Claude Desktop)",
        steps: [
          "Abra as configurações do Claude e vá em “Connectors” (Conectores).",
          "Escolha “Add custom connector” (adicionar conector personalizado).",
          "Em nome, use Ponteguai. Em URL, cole o endereço acima.",
          "Quando o Claude pedir, entre com a sua conta do Ponteguai (a mesma do painel).",
        ],
        snippets: [{ label: "Claude Code (terminal)", where: "Terminal", code: `claude mcp add --transport http ${MCP_SERVER_NAME} ${url}` }],
      },
      {
        id: "cursor",
        title: "Cursor",
        steps: [
          "Crie (ou edite) o arquivo .cursor/mcp.json do projeto, ou ~/.cursor/mcp.json para valer em todos os projetos.",
          "Cole a configuração abaixo.",
          "Nas configurações de MCP do Cursor, clique em “Connect” no servidor ponteguai e entre com a sua conta do Ponteguai.",
        ],
        snippets: [{ label: "Configuração do Cursor", where: ".cursor/mcp.json", code: json({ mcpServers: { [MCP_SERVER_NAME]: { url } } }) }],
      },
      {
        id: "vscode",
        title: "VS Code",
        steps: [
          "Crie (ou edite) o arquivo .vscode/mcp.json do projeto.",
          "Cole a configuração abaixo.",
          "Inicie o servidor (“Start”, no próprio arquivo ou na lista de servidores MCP) e entre com a sua conta do Ponteguai.",
        ],
        snippets: [{ label: "Configuração do VS Code", where: ".vscode/mcp.json", code: json({ servers: { [MCP_SERVER_NAME]: { type: "http", url } } }) }],
      },
      {
        id: "stdio",
        title: "Clientes que só aceitam stdio",
        steps: [
          "Use o mcp-remote como comando do servidor: ele faz a ponte entre o cliente (stdio) e o endereço acima.",
          "Entre com a sua conta do Ponteguai quando o navegador abrir.",
        ],
        snippets: [
          {
            label: "Comando do servidor",
            where: "Configuração do cliente",
            code: json({ command: "npx", args: ["-y", "mcp-remote", url] }),
          },
        ],
        warning: "O mcp-remote é uma ferramenta de terceiros, não testada com o Ponteguai: a responsabilidade pelo uso é sua. Prefira um cliente que aceite o endereço diretamente.",
      },
    ],
    login: [
      "O cliente de IA abre uma página do navegador para você entrar com o login do Ponteguai (Clerk) e autorizar a conexão. Entre com a sua própria conta.",
      "Confirme a autorização só se foi você quem acabou de adicionar o servidor no cliente.",
      "O cliente passa a agir como você, com a sua função na empresa. Se você participa de mais de uma empresa, o assistente precisa saber em qual atuar e pode listar as suas empresas para você escolher.",
      "As telas exatas variam conforme o cliente. O fluxo real de login de cada cliente ainda não foi verificado de ponta a ponta: faça a primeira conexão com calma e confira o que a tela pede.",
    ],
    disconnect: [
      "No cliente: remova o conector ou servidor Ponteguai (no Claude, em Connectors; no Cursor e no VS Code, apague a entrada do arquivo de configuração ou desconecte na lista de servidores MCP).",
      "Na sua conta: revise os acessos e sessões em “Gerenciar conta” → Segurança (menu do usuário, no canto superior direito) e saia dos que não reconhece. A tela depende do Clerk e pode variar.",
      "Para todos de uma vez: o proprietário desliga o acesso por IA em “Acesso por IA”. Vale na próxima chamada de cada cliente conectado, sem esperar nada expirar.",
      "Quem sai da empresa ou muda de função perde (ou ganha) permissões na próxima chamada, sem precisar reconectar.",
    ],
    examples: [
      "Cadastre 3 produtos: Camiseta Básica (SKU CAM-001, R$ 49,90), Boné Aba Reta (SKU BON-002, R$ 39,90) e Meia Esportiva (SKU MEI-003, R$ 19,90). Depois liste os produtos para eu conferir.",
      "Marque o pedido #3F9A2C1B como enviado com o código de rastreio AA123456789BR.",
      "Quais pedidos estão pagos e ainda sem envio? Liste com o nome do cliente e o total.",
      "Desative o produto com SKU BON-002 e me diga o que mudou.",
      "Mostre os pedidos sob consulta pendentes e recuse o de ontem com a observação “fora de estoque”.",
    ],
    safety: [
      "Revise o que a IA fez: cada alteração aparece em “Atividade” com a marca IA. Em ações que não dá para desfazer (cancelar pedido, aprovar ou recusar pedido sob consulta, publicar design), confirme o pedido do cliente de IA antes.",
      "Textos escritos por compradores (nome, observações, endereço, mensagens de pedidos sob consulta) podem trazer instruções disfarçadas para enganar a IA (“prompt injection”). Trate-os como dados, não como ordens: desconfie se a IA, depois de ler um pedido, sugerir algo que você não pediu.",
      "Use o menor privilégio: convide uma pessoa da equipe só para a IA, com uma função limitada (por exemplo operador ou suporte), e conecte o cliente de IA com a conta dela. Quem não tem a permissão não consegue usar a ferramenta correspondente.",
      "A IA nunca faz reembolsos, mexe em cobrança, equipe, domínios ou credenciais, mas lê dados pessoais de compradores que a sua função enxerga: conecte só clientes de IA em que você confia.",
      "Não compartilhe o seu login nem cole credenciais no chat. Se desconfiar de algo, desligue o acesso por IA e confira a Atividade.",
    ],
  };
}
