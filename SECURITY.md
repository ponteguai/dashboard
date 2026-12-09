# Política de segurança

## Versões com suporte

Apenas a versão mais recente da branch `main` recebe correções de segurança.

## Como reportar uma vulnerabilidade

**Não abra uma issue pública.** Use o *relato privado de vulnerabilidades* do GitHub (aba **Security** → **Report a
vulnerability**) deste repositório. Se isso não estiver disponível, contate diretamente os mantenedores pelo canal
interno da equipe, sem incluir detalhes técnicos em canais abertos.

Inclua, se possível: descrição e impacto, passos para reproduzir, versão/commit afetado e, se tiver, uma sugestão de
correção. Nunca inclua chaves, tokens ou dados reais de clientes no relato.

Expectativa de atendimento: confirmação em até 3 dias úteis e uma avaliação inicial em até 10 dias úteis. Pedimos que a
divulgação pública aguarde a correção disponível.

## Escopo e modelo de segurança

Este projeto é o painel (Next.js) da plataforma; a autorização de verdade é feita pela API, e o painel só esconde
controles conforme o papel do usuário.

- **Sessão e tenant:** a autenticação é do Clerk. O token de sessão só existe no servidor (Server Components e Server
  Actions); o navegador nunca fala com a API. O tenant ativo vem de um cookie `httpOnly` validado contra os tenants do
  usuário a cada requisição.
- **Segredos:** `CLERK_SECRET_KEY` e `API_URL` são variáveis de execução, somente do servidor. Variáveis `NEXT_PUBLIC_*`
  são públicas e entram no JavaScript do navegador em tempo de build: nunca coloque segredos nelas. A chave secreta do
  Pagar.me é somente-escrita e a senha do webhook é exibida uma única vez.
- **Cabeçalhos:** CSP restritiva (`frame-ancestors 'none'`, sem objetos, formulários só para a própria origem, iframes só
  do Clerk e da vitrine configurada), HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
  `Permissions-Policy`. Limitação conhecida: `script-src` mantém `'unsafe-inline'` por causa dos scripts de inicialização
  do Next.js (sem nonce).
- **Conteúdo do usuário:** nenhum `dangerouslySetInnerHTML`; as prévias da vitrine rodam em `iframe` com `sandbox` e
  `referrerPolicy="no-referrer"`.
- **Container:** a imagem roda como usuário não-root, sem segredos embutidos.

Dependências são monitoradas pelo Dependabot e o código pelo CodeQL (veja `.github/`).
