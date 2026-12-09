import { describe, expect, it } from "vitest";
import { buildConnectGuide, isUsableMcpUrl } from "./ai-connect";

const URL_ = "https://api.ponteguai.test/mcp";

describe("isUsableMcpUrl", () => {
  it("accepts plain http(s) addresses", () => {
    expect(isUsableMcpUrl(URL_)).toBe(true);
    expect(isUsableMcpUrl("http://localhost:3401/mcp")).toBe(true);
  });

  it("rejects anything that could break a snippet or a command", () => {
    for (const bad of ["", "ftp://x/mcp", "javascript:alert(1)", "https://x/mcp?a=1", "https://x/mcp#f", "https://user:pw@x/mcp", "https://x/m cp", 'https://x/"', "https://x/`id`", "https://x/mcp;ls", "https://x/$(id)", "//x/mcp"]) {
      expect(isUsableMcpUrl(bad), bad).toBe(false);
    }
  });
});

describe("buildConnectGuide", () => {
  const guide = buildConnectGuide(URL_);
  const client = (id: string) => guide.clients.find((item) => item.id === id)!;

  it("refuses an unusable address", () => {
    expect(() => buildConnectGuide("javascript:alert(1)")).toThrow();
  });

  it("puts the exact address in every snippet and keeps the files and commands of the API README", () => {
    expect(guide.url).toBe(URL_);
    expect(client("claude").snippets[0]?.code).toBe(`claude mcp add --transport http ponteguai ${URL_}`);
    expect(JSON.parse(client("cursor").snippets[0]!.code)).toEqual({ mcpServers: { ponteguai: { url: URL_ } } });
    expect(client("cursor").snippets[0]?.where).toBe(".cursor/mcp.json");
    expect(JSON.parse(client("vscode").snippets[0]!.code)).toEqual({ servers: { ponteguai: { type: "http", url: URL_ } } });
    expect(client("vscode").snippets[0]?.where).toBe(".vscode/mcp.json");
    expect(JSON.parse(client("stdio").snippets[0]!.code)).toEqual({ command: "npx", args: ["-y", "mcp-remote", URL_] });
  });

  it("marks the mcp-remote bridge as third-party and untested", () => {
    expect(client("stdio").warning).toMatch(/terceiros/);
    expect(client("stdio").warning).toMatch(/não testada/);
    for (const id of ["claude", "cursor", "vscode"]) expect(client(id).warning).toBeUndefined();
  });

  it("changes only with the address", () => {
    const other = buildConnectGuide("http://localhost:3401/mcp");
    expect(JSON.stringify(other).replaceAll("http://localhost:3401/mcp", "X")).toBe(JSON.stringify(guide).replaceAll(URL_, "X"));
  });

  it("contains no secret or credential, only the public address", () => {
    const text = JSON.stringify(guide);
    expect(text).not.toMatch(/Bearer|sk_(test|live)|pk_(test|live)|api[_-]?key|client[_-]?secret|senha:/i);
    expect(guide.clients.flatMap((item) => item.snippets).every((snippet) => !/token/i.test(snippet.code))).toBe(true);
  });

  it("covers sign-in, disconnecting, examples and safety tips", () => {
    expect(guide.login.join(" ")).toMatch(/Clerk/);
    expect(guide.disconnect.join(" ")).toMatch(/Segurança/);
    expect(guide.disconnect.join(" ")).toMatch(/Acesso por IA/);
    expect(guide.examples.some((example) => /^Cadastre 3 produtos/.test(example))).toBe(true);
    expect(guide.examples.some((example) => /Marque o pedido #\w+ como enviado com o código/.test(example))).toBe(true);
    const safety = guide.safety.join(" ");
    expect(safety).toMatch(/prompt injection/);
    expect(safety).toMatch(/menor privilégio/);
    expect(safety).toMatch(/Atividade/);
  });
});
