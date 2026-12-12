# Ponteguai: painel (dashboard)

Painel de gestão multi-tenant para compradores brasileiros que compram no Paraguai e revendem/enviam pelo Brasil:
catálogo, pedidos com **vários envios por pedido** (transportadoras diferentes, rastreio manual), lojas, pagamentos
(chaves Pagar.me do próprio tenant), domínios próprios, equipe, assinatura (Stripe) e agentes de WhatsApp.

Next.js 16 (App Router) · React 19 · Clerk · Tailwind 4 · TypeScript estrito · zod · vitest.
Toda a interface é em **pt-BR** (sem biblioteca de i18n). A API (`..\ponteguai-api`) é somente leitura para este projeto.

## Rodar

```powershell
pnpm install                       # .npmrc aponta para o registry público
Copy-Item .env.example .env.local  # preencha com as chaves reais do Clerk
pnpm dev                           # http://localhost:3000
```

| Script | O que faz |
|---|---|
| `pnpm dev` / `build` / `start` | Next.js (porta 3000 no `dev`) |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint 9 + `eslint-config-next` (inclui as regras do React Compiler) |
| `pnpm test` | vitest (lógica pura: formatação, schemas, erros, cliente da API, permissões...) |
| `pnpm test:coverage` | vitest com cobertura v8 (`coverage/`: texto, lcov, html) e limites mínimos; usado no CI |
| `pnpm test:integration` | teste de contrato contra uma API real (veja "Teste de contrato"); fora do `pnpm test` |

`pnpm build` precisa de `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` e `CLERK_SECRET_KEY`; para só compilar use as chaves *dummy* do
`.env.example` (`$env:NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."; $env:CLERK_SECRET_KEY="sk_test_dummy"`). Nunca
commite chaves reais.

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `API_URL` | URL base da API (somente servidor, **variável de execução**). Padrão `http://localhost:3001`. Todas as rotas são `/v1/...`. |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Chave publicável do Clerk (**build**; também alimenta a CSP). A origem do painel deve constar em `CLERK_AUTHORIZED_PARTIES` da API. |
| `CLERK_SECRET_KEY` | Chave secreta do Clerk (somente servidor, **execução**; no build basta um valor *dummy*). |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `..._SIGN_UP_URL`, `..._FALLBACK_REDIRECT_URL` | Rotas de login (`/sign-in`, `/sign-up`, `/`) (**build**). |
| `NEXT_PUBLIC_APP_URL` | URL pública do painel (`metadataBase` e link de convite da equipe) (**build**). Deve ser igual ao `APP_URL` da API (links dos e-mails e retorno do Stripe). Sem ela, o link de convite usa a origem da requisição. |
| `NEXT_PUBLIC_STOREFRONT_URL` | Base da vitrine: endereço público de cada loja (`<URL>/<slug>`), link de acompanhamento do cliente, prévias da aba Aparência e origem liberada na CSP (**build**). Não existe subdomínio da plataforma: a loja só tem esse endereço ou o domínio próprio verificado. |
| `NEXT_PUBLIC_STOREFRONT_ORDER_PATH` | (opcional, **build**) caminho da página do pedido; padrão `/pedido/{token}`. |
| `NEXT_PUBLIC_STORAGE_ORIGIN` | (opcional, **build**) origem do armazenamento para onde o navegador envia imagens (Supabase: `https://<ref>.supabase.co`); entra no `connect-src`/`img-src` da CSP. Sem ela, em produção, só a URL manual de imagem fica disponível. Veja "Envio de imagens". |
| `PORT`, `HOSTNAME` | Servidor `standalone`/Docker (padrões `3000` e `0.0.0.0` na imagem). |
| `NEXT_PUBLIC_SENTRY_DSN` | (opcional, **build**) DSN do projeto `dashboard` no Sentry, único para o servidor (Node.js e edge) e para o navegador; o host de ingestão entra no `connect-src` da CSP. Vazio: Sentry desligado. Veja "Monitoramento de erros (Sentry)". |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | (opcional, **build**) nome do ambiente no Sentry (servidor e navegador). Padrão: `NODE_ENV`. |
| `SENTRY_TRACES_SAMPLE_RATE` | (opcional, execução) fração (0 a 1) das requisições do servidor com *tracing*. Padrão `0` (o navegador nunca envia desempenho). |
| `SENTRY_AUTH_TOKEN` | (opcional, só no **build**; nunca `NEXT_PUBLIC_`) envia os *source maps* ao Sentry (org `ponteguai`, projeto `dashboard`). Sem ele o build não toca no Sentry. |
| `API_URL` + `TEST_BEARER_TOKEN` (+ `TEST_ADMIN_BEARER_TOKEN`, `TEST_FAKE_PAGARME_PORT`, `TEST_DATABASE_ADMIN_URL` + `TEST_PG_MODULE_DIR`, `TEST_MCP_URL`, `TEST_DESIGN_AI_PER_HOUR`, `TEST_UPLOADS_PER_STORE_PER_MINUTE`) | Só para `pnpm test:integration` (veja "Teste de contrato"). O painel **não** tem variável para administradores: quem é admin é decidido pela API (`PLATFORM_ADMIN_USER_IDS`). |

`NEXT_PUBLIC_*` são lidas em **tempo de build** (entram no JavaScript do navegador e na CSP): mudar uma exige novo
build (`pnpm build`, nova imagem Docker ou novo *deploy* na Vercel). Apenas `API_URL` e `CLERK_SECRET_KEY` são lidas na
execução. Veja "Deploying on Vercel" e "Docker".

### Link de acompanhamento do cliente

`POST /v1/orders/:id/share-link` devolve apenas um `token` (uma vez; gerar outro invalida o anterior). O painel monta a URL
pública assim (ver `src/lib/domain/urls.ts`):

1. domínio próprio **ativo** da loja → `https://<domínio>/pedido/<token>`
2. senão, `<NEXT_PUBLIC_STOREFRONT_URL>/<slug>/pedido/<token>` (ex.: `https://ponteguai.com.br/<slug>/pedido/<token>`)

Sem nada configurado o painel mostra só o token e avisa o que falta configurar.

## Arquitetura

```
src/
  proxy.ts                    Clerk: tudo exige login, exceto /sign-in e /sign-up
  app/
    layout.tsx                ClerkProvider (ptBR), Toaster, metadata (robots: noindex)
    sign-in, sign-up          componentes do Clerk
    onboarding, invite        fora do shell (não exigem empresa); Server Actions próprias
    (dashboard)/              layout com getSession() + AppShell; páginas das seções
      <seção>/actions.ts      Server Actions ("use server") da seção
  components/
    ui/                       kit: Button, Input/Select/Textarea, FormField, Card, Badge/StatusBadge, DataTable,
                              PageHeader, EmptyState, Pagination, Dialog/ConfirmDialog, Toaster, Skeleton, CopyButton,
                              MoneyInput, SubmitButton, Alert, Tabs, StatCard
    layout/                   AppShell, SidebarNav, TenantSwitcher, NoPermission
    forms/                    FormError, AsyncCombobox
    orders|products|customers|stores|team|billing|whatsapp|ai/   componentes de cada seção
  hooks/                      useFormAction, useRunAction, use-toast
  lib/
    api/                      cliente da API (somente servidor) + módulos tipados por recurso
    auth/                     permissões, sessão/tenant (cookie)
    actions/                  resultado discriminado, parse de FormData, runAction, withTenant
    schemas/                  schemas zod (pt-BR) dos formulários
    domain/                   regras puras: status, envios/alocação, slug, URLs, paginação
    format/                   dinheiro e datas (pt-BR, fuso America/Sao_Paulo)
    nav/ security/            itens de navegação por papel; CSP
```

### Cliente da API (`src/lib/api`)

- `apiFetch<T>(path, { method, body, query, tenantId, timeoutMs })` (`client.ts`, `server-only`): adiciona
  `Authorization: Bearer <token do Clerk>` (de `auth().getToken()`) e `x-tenant-id`, `cache: "no-store"`, timeout de 15 s,
  JSON apenas. `path` é relativo a `/v1` (`/orders` → `/v1/orders`). O token nunca chega ao navegador.
- Falhas viram `ApiError { status, code, message }` (`errors.ts`; inclui `network_error` e `timeout`, status 0).
  `friendlyError(error)` devolve a mensagem em pt-BR por código (e traduz mensagens conhecidas da API); o texto
  original em inglês só aparece como "detalhe" quando ajuda.
- Um módulo por recurso (`orders.ts`, `products.ts`, `customers.ts`, `stores.ts`, `account.ts`) com os tipos de
  `types.ts`, que espelham as respostas da API. Dinheiro = centavos inteiros; datas = ISO.
- Páginas de detalhe usam `orNotFound(promise)` (404/400 → página 404).

### Sessão e tenant

`getSession()` (`lib/auth/session.ts`, em cache por requisição) chama `/v1/me` e devolve
`{ user, tenants, tenant, role, can(permission) }`. O tenant ativo vem do cookie httpOnly `tenant_id`, validado contra
os tenants do usuário (senão, o primeiro). Sem tenants → redireciona para `/onboarding`. Trocar de empresa é a Server
Action `selectTenantAction`. As permissões (`lib/auth/permissions.ts`) espelham `access.ts` da API e **só escondem ou
desabilitam controles**; quem garante é a API.

### Mutações: Server Actions

Convenção (veja `app/(dashboard)/customers/actions.ts` como exemplo mínimo):

```ts
"use server";
export async function updateCustomerAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const parsed = parseForm(updateCustomerSchema, formData);        // zod -> fieldErrors em pt-BR
  if (!parsed.success) return parsed.failure;
  return withTenant("customers:write", async ({ tenantId }) => {   // sessão + permissão + ApiError -> resultado
    await customers.update(tenantId, id, parsed.data);
    revalidatePath(`/customers/${id}`);
    return ok({ message: "Cliente salvo." });                      // ou ok({ redirectTo: "/customers/..." })
  });
}
```

- Retorno: `{ ok: true, message?, redirectTo?, ...dados } | { ok: false, error, detail?, code?, fieldErrors? }`.
- No cliente: `useFormAction(action)` (formulários: mantém os valores quando há erro, toast de sucesso, segue `redirectTo`,
  expõe `fieldError(name)`) com `<FormField>` + `<FormError state>` + `<SubmitButton pending>`; `useRunAction()` para botões
  (marcar pago, cancelar, remover...) com toast de sucesso/erro.
- Valores monetários vão como centavos inteiros (`MoneyInput` mostra reais e envia centavos num campo oculto). Listas
  dinâmicas (itens do pedido, imagens, origens) vão como JSON em campo oculto (`jsonField` nos schemas).

### Adicionar uma página

1. Crie `src/app/(dashboard)/<rota>/page.tsx` (Server Component): `const session = await getSession()`, busque dados com
   os módulos de `lib/api` passando `session.tenant.tenantId`, defina `metadata.title`.
2. Esconda/bloqueie por papel com `session.can(...)` (ou `<NoPermission />`); inclua no menu em `src/lib/nav/items.ts`.
3. Mutações: `actions.ts` na pasta (`"use server"`) seguindo a convenção acima; schemas em `src/lib/schemas`.
4. Listas: `pageRequest(searchParams.page)` + `takePage(rows, request)` + `<Pagination>` (a API não devolve total: pede-se
   uma linha a mais para saber se existe "Próxima").
5. Regras puras novas vão em `src/lib/domain` com teste ao lado.

`team`, `settings/billing`, `channels`, `agents`, `conversations` e `order-requests` agora têm telas completas (ver abaixo).
Os links enviados pela API (`/invite`, `/orders`, `/order-requests`, `/conversations`, `/settings/billing`) resolvem para elas.

## Teste de contrato (API real)

`src/test/integration/api-contract.integration.test.ts` roda **os módulos reais** de `src/lib/api/*` e as **Server Actions**
reais contra uma API em execução, como um cenário único e ordenado: onboarding → sessão (`/v1/me`, `getSession`) → loja
(criar, PATCH de perfil/cor/contato/`allowedOrigins`, GET uma) → produto (criar e editar com marca/tags, listar com
`q`/`active`/`brand`/`tag`, `/products/facets`, publicar) →
cliente → pedido (itens do catálogo e avulsos, endereço de entrega, filtros, GET enriquecido, PATCH de endereço/notas,
marcar pago, **dois envios** com transportadoras diferentes até `completed`, link de acompanhamento) → cancelamento num
segundo pedido → pagamentos → domínios → credenciais de pagamento (segredo nunca devolvido; senha do webhook só uma vez) →
equipe (convite, reconvite, revogação, regras do último proprietário) → assinatura (cobrança desativada ou ativa) →
agentes/canais/conversas/pedidos sob consulta → design da loja (tema, token de prévia, round trip PUT/GET/limpar, mapeamento
de erros, sugestões da IA) → resumo do painel → mapeamento de erros (404, 400, 403/404 de outro tenant,
401, 409, 422). Cada resposta é validada com zod (`src/test/integration/contract-schemas.ts`) **e** comparada em tempo de
compilação com os tipos TypeScript usados pelo painel.

Só o runtime do Next/Clerk é substituído: `auth().getToken()` devolve `TEST_BEARER_TOKEN`, cookies ficam em memória e
`revalidatePath`/`redirect`/`notFound` são stubs.

```powershell
# API compilada e Postgres no ar (migrado); CLERK_JWT_KEY da API compatível com o token abaixo
$env:API_URL = "http://localhost:3001"
$env:TEST_BEARER_TOKEN = "<JWT assinado localmente para um usuário de teste>"
pnpm test:integration
```

- Sem `API_URL` e `TEST_BEARER_TOKEN` o teste é **ignorado** (e nunca entra no `pnpm test`).
- Slugs, SKUs e e-mails levam um sufixo aleatório: pode rodar várias vezes. Cada execução cria **uma empresa nova**, e um
  usuário só pode ser dono de 5 (limite da API): use um usuário novo (outro `sub` no JWT) quando o limite for atingido; o
  teste avisa quando isso acontece.
- A API precisa responder para o `azp` do token (`CLERK_AUTHORIZED_PARTIES`) e o e-mail do usuário pode estar vazio.
- Etapas que dependem de infraestrutura opcional (domínios, WhatsApp/Evolution, Stripe) toleram a ausência e validam a
  mensagem de erro mapeada; criar um canal com sucesso é validado e removido ao final.
- **Domínios**: com a API **sem** `VERCEL_API_TOKEN`/`VERCEL_PROJECT_ID` e fora de produção (adaptador `development`), o
  teste confere o formato novo (`statusReason`, `provider`, `dnsInstructions`; sem `dnsRecords`/`lastError`): adicionar deixa
  `pending` com um CNAME, **verificar** (módulo da API e Server Action) marca `active`, o duplicado é 409 no campo, um
  hostname inválido é recusado e mapeado, e remover/404. Em produção sem Vercel a adição responde 422 e o teste confere a
  mensagem mapeada. O Vercel real (registros A/CNAME/TXT de verdade) **não** é coberto.
- Estúdio de IA: o teste lê `aiEnabled`. Sem chave de IA na API, verifica o erro 422 mapeado ("A IA de design não está
  configurada…"); com a API apontando para um servidor compatível com OpenAI (falso, por exemplo), exige de 1 a 3
  sugestões válidas (também com `count=1` e com imagem) e os erros 400 por campo. Para testar o limite por hora, rode a API
  com `DESIGN_AI_PER_HOUR=<n>` e defina `TEST_DESIGN_AI_PER_HOUR=<n>` (o teste repete pedidos até receber o limite).
- **Totais das listas**: produtos, clientes, pedidos, conversas e pedidos sob consulta têm o `X-Total-Count` conferido
  (com `q`, filtros, `limit`/`offset` e página além do fim) e alimentam `buildPageInfo`.
- **Envio de imagens** (API com `STORAGE_PROVIDER=local`, só desenvolvimento): ticket pela Server Action real, validação do
  ticket, **PUT feito pelo `putFile` real** (um adaptador sobre `fetch` faz o papel do `XMLHttpRequest`, que o Node não
  tem) com exatamente os cabeçalhos do ticket, arquivo servido de volta, imagens salvas no produto (ordem preservada e
  reordenada) e no logo, e os erros mapeados: formato/tamanho/vazio (400), loja inexistente (404), assinatura adulterada
  (401), tipo incoerente com os bytes (400), URL de outra empresa ou nunca enviada (400). Sem armazenamento na API, o teste
  confere o 503 mapeado e ignora o resto. Para exercitar o **429**, rode a API com `UPLOADS_PER_STORE_PER_MINUTE=<n>`
  (pequeno, por exemplo 8) e defina `TEST_UPLOADS_PER_STORE_PER_MINUTE=<n>`.
- **`notifyBuyersOnShipment`**: padrão `true`, ida e volta do interruptor e `PATCH` direto com o booleano.
- **Reembolsos** (pelo `createRefundAction` real): sem gateway, `refund_not_supported` + reembolso **manual** (reexecução
  por `Idempotency-Key`, 409 de chave reutilizada, valor acima do restante, pedido não pago, nada a reembolsar, validação
  da chave/motivo). Com o **Pagar.me falso** (abaixo): parcial e total pelo gateway (a API chama `DELETE /charges`),
  recusa do gateway (guardada e reexecutada), reembolso `pending` liquidado pelo webhook `charge.refunded` e boleto
  (`refund_not_supported` seguido do manual), com status do pagamento (`partially_refunded`/`refunded`) e `refundedCents`.
- **Transportadoras e linha do tempo**: catálogo (cada exemplo passa na conferência do painel), formato do código
  (erro por campo, `force`, apelido de transportadora validado), `trackingUrl`, eventos manuais (fuso, ordem, origem),
  erros 400/404 e `notifyBuyersOnRefund`.
- **Atividade**: lista, filtros, totais, paginação, **todas as ações geradas pelo cenário têm rótulo em pt-BR**, filtro de
  datas, CSV cru e pelo route handler do painel.
- **Acesso por IA** (`/tenants/:id/ai-access`): desligado por padrão, `mcp.available`/`mcp.url` conforme a plataforma
  (`TEST_MCP_URL`, se definida, é conferida), ligar/desligar pela Server Action real (o estado devolvido é o do servidor e
  persiste), corpos inválidos (400), id de outra empresa (404), auditoria `tenant.ai_access_changed` com antes/depois e o
  tipo de ator `mcp` como filtro válido. **Só o proprietário**: um não-membro é recusado; com `TEST_ADMIN_BEARER_TOKEN` +
  `TEST_DATABASE_ADMIN_URL`/`TEST_PG_MODULE_DIR` o teste torna esse segundo usuário membro como administrador, operador e
  suporte (por SQL, removido ao final) e confere o 403 da API, o espelho de permissões do painel e a recusa da ação; o
  mesmo acesso ao banco grava uma entrada de auditoria `mcp` (o que o servidor MCP escreveria) e confere listagem por
  `actorType=mcp`, rótulo "IA" e CSV. A API deve ser iniciada com `MCP_ENABLED=true` e `MCP_RESOURCE_URL=<url>/mcp`
  (migração `0022`); sem isso, `mcp.available` é `false` com `url: null` e o teste confere esse formato (o `PATCH` continua
  funcionando).
- **Administração** (`TEST_ADMIN_BEARER_TOKEN`; sem ele estes passos são ignorados): usuário comum não é admin (o portão
  responde 404 e nenhuma ação executa), leituras (visão geral, empresas, detalhe, auditoria, tarefas de IA, domínios,
  faturas), o cabeçalho de tenant é recusado pela API (por isso o cliente admin nunca o envia) e **suspensão**: motivo
  obrigatório, rotas do tenant respondem `tenant_suspended` exceto `/billing`, reativar restaura e a trilha de auditoria
  registra os dois eventos.
- **Modo de teste da loja** (com o Pagar.me falso): o formato da chave decide o modo. Chave `sk_live_...` → `mode: live` e `paymentsMode: live`; checkout
  **público** (`POST /v1/public/stores/:slug/checkout`, como a vitrine) gera pedido real; chave `sk_test_...` → `mode: test`, aviso de troca produção → teste,
  entrada de auditoria com `mode` antes → depois ("Modo da chave"); checkout em teste → `isTest: true` (detalhe e lista), `?test=only|exclude|all` com total
  coerente (`all` = `only` + `exclude`), `?test=bogus` → 400, resumo sem alteração em receita, `byStatus` e `awaitingShipment` (só `testOrders` sobe),
  também depois de o pedido de teste ser **pago** (webhook) e **reembolsado** pelo gateway; pedido criado pela equipe numa loja em teste continua real; ao
  voltar para produção o pedido novo é real e os de teste antigos continuam teste. **Os passos de gateway usam `sk_live_`** de propósito (uma chave
  `sk_test_` põe a loja em teste); só o primeiro passo de credenciais usa `sk_test_`. No admin, o detalhe da empresa confere `paymentsMode` e `testOrders`
  por loja e no total, e a visão geral `orders.testLast7d`. O e-mail com `[TESTE]` **não** é verificado aqui (depende do envio de e-mail da API).
- Limites de taxa: o checkout público tem 10 por minuto por IP (o teste faz 5) e as rotas `/v1/admin` também têm limite por minuto: **duas execuções seguidas
  em menos de um minuto** fazem os passos do admin falharem com "Muitas tentativas"; espere cerca de um minuto entre execuções.
- **Pagar.me falso** (`TEST_FAKE_PAGARME_PORT`; sem ele os passos de gateway são ignorados): `fake-pagarme.ts` sobe no
  próprio processo do teste (`POST /paymentlinks`, `GET /orders/:id`, `DELETE /charges/:id`) e a API o alcança porque é iniciada com
  `node --import tsx --import src/test/integration/redirect-fetch.mjs src/main.ts` e `E2E_PAGARME_FAKE_URL=http://localhost:<porta>`
  (o adaptador do Pagar.me monta a URL a partir da chave e não tem configuração de URL; o `redirect-fetch.mjs` redireciona
  `api.pagar.me`/`sdx-api.pagar.me` ao falso, no mesmo padrão de `ponteguai-api/e2e/stack/preload`). O pedido é "pago" por um
  webhook `order.paid` autenticado com as credenciais devolvidas ao salvar as chaves.
- **Usuário administrador**: inicie a API com `PLATFORM_ADMIN_USER_IDS=<sub do token admin>` e provisione esse usuário
  pelo mesmo webhook `user.created`. `TEST_BEARER_TOKEN` e `TEST_ADMIN_BEARER_TOKEN` são tokens de usuários **diferentes**.
- **Reembolsos pendentes (admin)**: com o Pagar.me falso em modo "pendente" (aceita o estorno mas não o conclui), o teste
  confere a fila (`X-Total-Count`, `resolvable: false`), o 422 de "novo demais", os 400/404 e a permissão. Para o resolver
  **de verdade** o reembolso precisa ter 15+ minutos: defina `TEST_DATABASE_ADMIN_URL` (URL do Postgres como dono) e
  `TEST_PG_MODULE_DIR` (pasta onde `pg` está instalado: `npm install pg`); o teste então envelhece o reembolso por SQL e
  cobre `succeeded` (pedido e pagamento atualizados, repetição = replay, resultado oposto = 409, trilha de auditoria com
  `changes` antes/depois) e `failed` (valor liberado, nota como motivo, novo reembolso possível). Sem essas variáveis só
  estes dois passos são ignorados.
- **Auditoria** (`changes`): cada entrada é conferida no formato `{ campo: { before?, after?, truncated? } }` +
  `redactedFields`; o formato antigo (`previousX`, `fields`) falha o teste.
- **Conta suspensa**: `error.details` traz motivo e data, lidos por `suspensionInfo`.
- Sem Clerk, o usuário de teste precisa existir: provisione-o pelo webhook `user.created` (assinado com
  `CLERK_WEBHOOK_SECRET` da API) para o mesmo `sub` do JWT, como faz `ponteguai-api/e2e/stack` (consulte-o: Postgres
  embutido com `embedded-postgres`, `docker/initdb/01-roles.sql`, migrações da API e a API com `CLERK_JWT_KEY` igual à
  chave pública do JWT). Sem isso a primeira chamada tenta consultar o Clerk e responde 500.
- Não coberto: checkout/portal reais do Stripe, geração de link no Pagar.me (só o **reembolso** e a leitura do pedido são
  simulados pelo falso), o Pagar.me real (sandbox/produção), QR/conexão do WhatsApp, 402 `plan_limit_reached`, aceitar
  convite (exige outro usuário), mensagens/aprovação de pedidos sob consulta (precisam do Evolution/IA para existirem
  dados), eventos de rastreio vindos da transportadora (integração só manual), o fluxo de admin com o Clerk real e a
  **conexão real de um cliente de IA** (login/consentimento OAuth do Clerk com Claude, Cursor ou VS Code, que exige uma
  instância do Clerk e um navegador: o teste cobre só o contrato `ai-access` e a auditoria).

## Rotas

`/sign-in`, `/sign-up`, `/onboarding`, `/invite?token=`, `/` (início), `/orders?status=&storeId=&q=&test=all|exclude|only`, `/orders/new`, `/orders/[id]`,
`/products`, `/products/new`, `/products/[id]`, `/customers`, `/customers/new`, `/customers/[id]`, `/stores`,
`/stores/[id]?tab=settings|products|domains|payments|appearance`, `/team`, `/settings/billing?checkout=success|cancelled`,
`/settings/ai-access` e `/settings/connect-ai` (só proprietário),
`/channels`, `/agents`, `/agents/new`, `/agents/[id]`, `/conversations`, `/conversations/[id]`,
`/order-requests?status=pending|approved|rejected`, `/activity` (+ `GET /activity/export`, CSV), `/admin/**` (só
administradores da plataforma), `GET /api/health` (liveness, pública).

### Modo de teste da loja

Uma loja cuja chave secreta do Pagar.me começa com **`sk_test_`** (minúsculas; qualquer outra coisa é produção) está em *modo de teste*. A API
deriva isso ao salvar a chave (`mode: "test" | "live"` em `PUT/GET .../payment-credentials/pagarme`, `null` enquanto não configurado; a chave nunca
volta) e o devolve nas lojas como `paymentsMode` (`test | live | none`). Pedidos feitos pelo checkout público com a loja em teste são **pedidos de teste**
(`isTest`): não entram na receita, nas contagens por status, no GMV nem na taxa da plataforma; os e-mails ao comprador continuam saindo, com
`[TESTE] ` no assunto. Pedidos criados pela equipe (painel ou MCP) são sempre reais. Credenciais que já existiam ficam `live` até o operador rodar o
*backfill* da API (`pnpm run credentials:backfill-mode`).

- **Leitura tolerante** (`lib/api/normalize.ts`, aplicada nos módulos `orders`, `stores`, `account` e `admin`): campo **ausente** (API antiga) = sem
  modo de teste (`isTest` falso, `paymentsMode` `none`, contagens 0, `mode` nulo); campo presente com valor inválido = `ApiError` `invalid_response`
  (502), nunca um "ao vivo" silencioso.
- **Aba Pagamentos**: selo ao lado de "Configurado" ("Chave de teste (sandbox)" âmbar, "Chave de produção" verde; nenhum selo sem modo), explicação do
  modo de teste e a regra `sk_test_`. Ao salvar, `savePaymentCredentialsAction` lê o modo **anterior** (uma leitura extra; se falhar, o salvamento segue e
  nenhuma troca é presumida) e devolve `modeNotice` (`lib/domain/test-mode.ts`, `describeModeChange`): modo detectado, e aviso âmbar nas trocas
  teste → produção ("a partir de agora os pedidos serão reais"; os de teste antigos continuam teste) e produção → teste ("pedidos novos serão de teste e
  não entram no faturamento"). Salvar de novo gera nova senha de webhook, como antes.
- **Loja**: selo "Modo de teste" no cabeçalho (`/stores/[id]`) e na lista de lojas; faixa âmbar persistente em todas as abas. O aviso forte "Esta loja ainda
  usa chave de teste: compras reais não serão cobradas" aparece quando a loja está **ativa** em teste **e** compradores podem abri-la: domínio próprio ativo
  ou endereço da plataforma configurado (`NEXT_PUBLIC_STOREFRONT_URL`). A página da loja confere os domínios só nesse caso (se a leitura falhar, o aviso
  fica ligado); a **lista** não conhece os domínios de cada loja e usa só o endereço da plataforma. Loja sem credenciais (`none`) não muda nada.
- **Início**: receita, "Aguardando envio" e "Pedidos por status" são só de pedidos reais (os links levam a `test=exclude`); com `orders.testOrders > 0` aparece a
  linha discreta "N pedidos de teste não incluídos", ligada a `/orders?test=only`.
- **Pedidos**: selo "Teste" nas linhas (`OrdersTable`: lista, início, página do cliente); filtro "Pedidos: todos / só reais / só de teste" na URL
  (`?test=all|exclude|only`; valor desconhecido = todos; `all` não é enviado à API). Faz parte do formulário de filtros: mantém busca, status, loja e
  `X-Total-Count`; a paginação preserva `test`, e trocar o filtro volta à página 1. No pedido de teste: faixa "Pedido de teste: pagamento sandbox, não entra
  no faturamento" e selo "Teste" no cabeçalho; o diálogo de reembolso avisa que o reembolso vai para o sandbox do Pagar.me (sem dinheiro real). Pago,
  reembolsado e líquido continuam como estão.
- **Admin** (`/admin`): selo do modo e "N pedidos de teste" por loja e no total do detalhe da empresa (fora do GMV); a visão geral mostra os pedidos de
  teste dos últimos 7 dias (`orders.testLast7d`), e `last24h`/`last7d` são só de pedidos reais.
- **Atividade**: o campo `mode` da ação "Credenciais do Pagar.me salvas" aparece como **Modo da chave**, "Teste (sandbox)" → "Produção".

### Reembolsos (`/orders/[id]`)

- **Botão "Reembolsar"**: só com pedido pago, valor restante e permissão `orders:refund` (proprietário/administrador;
  operador e suporte nem veem o botão). O diálogo tem 3 passos: formulário (valor total restante ou parcial em reais, no
  máximo o restante; motivo; observação; "registrar reembolso manual"), **confirmação** (irreversível e executado na conta
  Pagar.me da loja) e resultado (`pending` / `succeeded` / `failed`, origem `gateway` / `manual` / `external`).
- **`Idempotency-Key` obrigatória** (`POST /v1/orders/:id/refunds`): a chave nasce na primeira tentativa e é **reaproveitada
  enquanto os dados forem os mesmos**, então repetir depois de um timeout *reexecuta a resposta* (`Idempotent-Replayed:
  true`) em vez de reembolsar duas vezes. Muda valor/motivo/modo → chave nova; sucesso ou 409 (chave usada com outros
  dados) → chave descartada (`lib/domain/idempotency.ts`).
- **`refund_not_supported`** (422: boleto, pedido pago fora do gateway): o diálogo explica e oferece o caminho
  "Registrar reembolso manual" (`manual: true`; nada vai ao Pagar.me, só é registrado). Outros erros: valor acima do
  restante (mostra o máximo em R$), conflito de chave, `tenant_suspended`, 403.
- O resumo do pedido mostra pago / reembolsado / em processamento / **líquido**, o histórico com selos de status e o
  selo de pagamento `Reembolsado em parte` / `Reembolsado`. A lista de pedidos mostra o selo e o líquido a partir do
  `refundedCents` que `GET /v1/orders` já devolve em cada item (uma API antiga sem o campo continua funcionando: sem selo).
- Configuração da loja: "Avisar o comprador por e-mail quando houver reembolso" (`notifyBuyersOnRefund`, padrão ativo),
  ao lado do aviso de envio.

### Transportadoras e linha do tempo do envio

- `GET /v1/carriers` alimenta o seletor de transportadora ("Outra" continua com texto livre; digitar o nome/apelido de uma
  transportadora do catálogo também é validado **pela API**). O código de rastreio é normalizado (espaços removidos, caixa
  alta quando o padrão pede) e conferido pelo padrão do catálogo; se não bater, a tela avisa e oferece **"Usar mesmo
  assim"** (`force: true`). O `trackingUrl` devolvido vira o link "Rastrear" (só `https`, `rel="noopener noreferrer"`).
- Linha do tempo (`GET/POST /v1/orders/:orderId/shipments/:shipmentId/events`): eventos com selo de origem (manual /
  transportadora), visibilidade ao comprador e formulário para eventos manuais (data/hora lida como horário de Brasília,
  nunca no futuro: o painel valida e, se a API recusar um horário futuro (422 `business_rule_violation`), a mensagem vai
  para o campo da data). **A integração com transportadoras é manual hoje**: a tela diz isso; nada é consultado sozinho.
  A API já grava "Remessa criada" como evento (origem `manual`) ao criar um envio.

### Atividade (`/activity`, permissão `audit:read`)

Log de auditoria do tenant (`GET /v1/audit-logs`) com filtros na URL (ator, tipo de ator, ação por prefixo, entidade, id,
loja, período em **dias de Brasília**), paginação com `X-Total-Count` (a mesma barra das outras listas), ações
**humanizadas em pt-BR** (`lib/domain/audit.ts`; ação desconhecida mostra o nome técnico), link para a entidade quando há
tela (nunca montado a partir de texto livre) e "alterações" expansíveis. Alterações feitas por um **cliente de IA** (tipo
de ator `mcp`) levam o selo **"IA"** e o rótulo da API (`<e-mail mascarado> via <cliente>`); "IA" também é opção do
filtro "Quem fez" (aqui e em `/admin/audit`), e `tenant.ai_access_changed` aparece como "Acesso por IA alterado" (campo
`aiAccessEnabled` → "Acesso por IA", Sim/Não), com o grupo "Acesso por IA" no filtro de ação. O campo `changes` da API é
`{ campo: { before?, after?, truncated? } }` + `redactedFields` (só nomes): a tabela mostra **Campo / Antes / Depois**
com o nome do campo em pt-BR (o nome técnico quando não há tradução); **criações mostram só "Depois"** e **exclusões só "Antes"**
(a coluna que não existe some); um texto longo recebe o marcador **"valor truncado"** (e, se a API não guardou texto
algum, só o marcador); `redactedFields` vira "Campos alterados (valores não registrados): …" (e-mail, endereço,
observações…). Um valor simples (fora do formato antes/depois) é mostrado como "Depois", para um formato inesperado
nunca quebrar a tela. Atualizações trazem ids de contexto (`orderId`) só com `after`.
**Exportar CSV** chama `GET /activity/export` (route handler do painel), que repassa o corpo de
`GET /v1/audit-logs/export` em *streaming* com o token no servidor; `X-Export-Truncated` (limite de 10 000 linhas) vira
aviso. O item "Atividade" do menu só aparece com `audit:read`.

### Conta suspensa

A API responde 403 `tenant_suspended` em todas as rotas do tenant, exceto `GET /v1/billing`. O layout do painel é o **único**
lugar que detecta isso (o erro de um Server Component não chega com `code` ao `error.tsx`): troca a página por uma tela de
bloqueio (dentro do shell, o seletor de empresa continua funcionando) com link para a assinatura; em `/settings/billing`
mostra um aviso e deixa a página abrir. Para saber a rota atual o `src/proxy.ts` repassa o caminho no cabeçalho de
requisição `x-pathname` (sobrescrevendo qualquer valor vindo do cliente). O 403 traz `error.details: { reason, suspendedAt }`
(`ApiError.details`): a tela de bloqueio mostra **"Suspensa em"** e **"Motivo"** (texto simples numa linha, até 300
caracteres, escapado pelo React; nunca HTML) e a dica de falar com o suporte informando o nome da empresa; o aviso em
`/settings/billing` repete os dois. Sem `details` (API antiga) mostra só o texto padrão. Sem laços: o
carregamento do resumo é a única chamada que decide.

### Administração da plataforma (`/admin`)

Back-office da equipe da plataforma, visualmente distinto (faixa escura "Administração da plataforma").

- **Quem é administrador**: na **API**, defina `PLATFORM_ADMIN_USER_IDS` com o(s) id(s) de usuário do Clerk
  (`user_...`, separados por vírgula). Sem nenhum configurado, as rotas `/v1/admin` respondem 404; para quem não está na
  lista, 403. O painel não guarda lista alguma.
- **Acesso**: `src/app/admin/layout.tsx` chama `requireAdmin()` (`GET /v1/admin/overview` com o token e **sem**
  `x-tenant-id`; o cliente `lib/api/admin.ts` nunca envia tenant). Não administrador → `notFound()` (a rota não é
  revelada); falha da API (500/timeout) **não** vira "não é admin". Cada Server Action do admin refaz a checagem
  (`withAdmin`). O link no menu usa a mesma verificação, guardada por 60 s por usuário na memória do servidor (custa um
  403 barato por minuto para quem não é admin); `/admin` em si é sempre verificado ao vivo.
- **Telas**: Visão geral, Empresas (busca, status, plano, paginação com total), Detalhe da empresa (perfil, membros, lojas
  e domínios, assinatura, uso x limites (as seis dimensões, com os contadores mensais), GMV por mês em barras acessíveis, tarefas de IA, atividade recente, **suspender /
  reativar** com motivo obrigatório e confirmação, auditado), Auditoria (todas as empresas), Tarefas de IA (`dead|failed`
  + reenfileirar), **Reembolsos pendentes**, Domínios, Faturas de taxa (`overdue` = faturada e não paga 14+ dias após o fim do período), **Planos** e **Comunicados**.
  reativar** com motivo obrigatório e confirmação, auditado, e a **Zona de perigo**), Auditoria (todas as empresas), Tarefas de IA (`dead|failed`
  + reenfileirar), **Reembolsos pendentes**, Domínios, Faturas de taxa (`overdue` = faturada e não paga 14+ dias após o fim do período) e **Planos**.
- **Excluir empresa** (Zona de perigo no detalhe da empresa; API `POST /v1/admin/tenants/:id/delete` e
  `GET /v1/admin/tenants/:id/deletion`): é também como um pedido de exclusão de dados (LGPD) da empresa inteira é atendido.
  Só para empresa **suspensa**; o diálogo explica o que é apagado e só habilita «Excluir definitivamente» quando o nome
  exato da empresa é digitado (`confirmationMatches` em `lib/domain/tenant-deletion.ts`; a API confere de novo). A API
  responde 202 e roda as etapas em segundo plano (assinatura no Stripe e taxa final, credenciais, WhatsApp, domínios,
  arquivos, dados); o cartão mostra o andamento por etapa consultando `getTenantDeletionAction` a cada 3 s (até 10 min) e,
  ao concluir, volta para a lista, onde a empresa não aparece mais. Se uma etapa falhar (ou a exclusão parar por 15 min),
  mostra o motivo e «Retomar exclusão» (pede o nome de novo; o que já foi feito não é refeito). Com uma exclusão
  registrada o botão de reativar some (a API recusa com 409).
  + reenfileirar), **Reembolsos pendentes**, Domínios, Faturas de taxa (`overdue` = faturada e não paga 14+ dias após o fim do período), **Planos** e **Saúde da plataforma**.
- **Saúde da plataforma** (`/admin/health`; API `GET /v1/admin/health`): situação geral (Operacional / Degradada / Fora do
  ar) com os motivos em português, versão e tempo no ar da API, migrações aplicadas x disponíveis, servidor MCP, tarefas de
  IA mortas/com falha nas últimas 24 h com o último erro, domínios com falha, taxas em atraso e um cartão por integração
  (banco, Redis, modelo de linguagem, modelo de design, WhatsApp/Evolution, e-mail, Stripe, armazenamento, domínios Vercel,
  Clerk, Sentry, MCP): configurada sim/não, dados de configuração (nunca segredos), selo do estado, último sucesso e último
  erro ("há 5 min", com a mensagem do provedor). Esses dois vêm da memória da instância da API que respondeu (zeram quando
  ela reinicia). «Testar agora» (modelo de linguagem — uma chamada mínima paga — e Evolution) faz uma verificação ao vivo,
  no máximo uma por minuto por integração (429 vira "Esta integração foi verificada há pouco."). A visão geral (`/admin`)
  mostra um aviso com link para a página quando a situação não é "Operacional"; com uma API sem o endpoint (404) o aviso
  some e a página explica que a API ainda não oferece o diagnóstico. Regras puras em `lib/domain/admin-health.ts`.
  + reenfileirar), **Reembolsos pendentes**, Domínios, Faturas de taxa (`overdue` = faturada e não paga 14+ dias após o fim do período), **Canais de WhatsApp**, **Uso de IA** e **Planos**.
- **Canais de WhatsApp** (`/admin/channels?status&attention=1&q`; API `GET /v1/admin/channels`, com `X-Total-Count`):
  todos os números de todas as empresas, os que precisam de atenção primeiro — desconectado, sem agente, agente
  desativado ou "agente sem responder" (mensagem de cliente das últimas 24 h, em conversa com o agente, sem resposta há
  mais de 15 min). Mostra empresa (link para o detalhe), loja, integração, situação registrada, agente, última mensagem
  recebida/enviada e conversas aguardando uma pessoa; filtros por situação, busca e «Só com atenção». A visão geral soma
  esses canais em "Precisa de atenção" (some se a API ainda não tiver a rota). Nunca mostra número de cliente.
- **Uso de IA** (`/admin/ai-usage?month=AAAA-MM`; API `GET /v1/admin/ai-usage`): seletor dos últimos 12 meses (horário
  de Brasília), totais do mês (respostas, gerações de design, **custo estimado**, tarefas com problema) e ranking por
  empresa com barra de % do limite do plano atual: a partir de 80% "Perto do limite", a partir de 100% "Deveria subir de
  plano". O custo é uma estimativa da API (R$ 0,02 por resposta + R$ 0,30 por geração), não a fatura dos provedores.
  Regras puras em `lib/domain/admin-insights.ts`.
  + reenfileirar), **Reembolsos pendentes**, Domínios, Faturas de taxa (`overdue` = faturada e não paga 14+ dias após o fim do período), **Planos** e **Busca**.
- **Busca** (`/admin/search?q=`; API `GET /v1/admin/search`): a caixa "Loja, domínio, e-mail ou ID" no cabeçalho de toda
  página do admin (formulário GET simples, funciona sem JavaScript) responde "quem é o dono da loja `teste`?". Procura, sem
  diferenciar maiúsculas e por trecho, no nome da empresa e da loja, no slug (atual **ou antigo**), no domínio próprio, nas
  origens permitidas (uma URL colada, como `https://casadelraro.vercel.app/x`, vale pelo host) e no e-mail/nome dos
  membros; um ID colado acha a empresa, a loja ou o pedido. Os resultados vêm agrupados (Empresas, Lojas, Domínios e
  origens, Membros, Pedidos), as correspondências exatas primeiro (selo "Exato"), até 20 por grupo, cada um com a empresa
  (e a situação dela), a loja, o papel do membro ou a situação do domínio/pedido e o campo que bateu; todos levam ao
  detalhe da empresa. Menos de 2 caracteres não chama a API ("Digite pelo menos 2 caracteres"). Regras puras em
  `lib/domain/admin-search.ts`.
- **Planos** (`/admin/plans`, `/admin/plans/new`, `/admin/plans/[id]`; API `/v1/admin/billing/plans`): lista por
  `sortOrder` com status (Ativo / Arquivado / Padrão), preço mensal atual, taxa em %, limites, teste e assinantes. O
  formulário recebe a taxa em percentual («2», «1,5» → `feeBps` = percentual × 100, de 0 a 100%), cada um dos seis limites
  como número **ou** a caixa «Ilimitado» (`null`; campo vazio sem a caixa é erro, para uma omissão nunca virar
  "ilimitado") e o preço em reais (`parseReaisToCents`, mínimo R$ 1,00) ou, como opção avançada, um `price_...` já
  existente no Stripe. A criação manda `Idempotency-Key` (a mesma enquanto os dados não mudam, então repetir após um
  timeout não cria dois planos). A edição envia todos os campos editáveis (a chave não muda); a taxa nova vale a partir da
  próxima fatura de renovação. «Novo preço» cria um novo preço no Stripe após confirmação (os assinantes atuais mantêm o
  deles) e mostra quantos ficaram em preços antigos e, com `portalSync: "manual"`, o aviso para atualizar o portal do
  cliente no Stripe. Arquivar/reativar com confirmação. O plano **padrão** (empresas sem assinatura paga) é editável, mas
  sem preço, teste nem arquivamento; `422 billing_not_configured` vira "O Stripe não está configurado: só o plano padrão
  pode ser editado.". Regras puras em `lib/domain/plans.ts`, formulários em `lib/schemas/admin-plans.ts`.
- **Plano concedido** (card no detalhe da empresa; API `/v1/admin/tenants/:id/plan-grant` e `.../plan-grant/revoke`): dá
  à empresa um plano ativo e não padrão **sem Stripe** (cortesia, parceria, testes), com motivo obrigatório (3–500
  caracteres, auditado) e data de término opcional (vale até 23:59:59 do dia escolhido, horário de Brasília; no máximo 5
  anos; em branco = até ser revogado). Uma nova concessão substitui a ativa; revogar pede confirmação. Mostra a concessão
  ativa e o histórico (Ativa / Agendada / Expirada / Revogada). Enquanto ativa, a concessão decide o plano (limites)
  antes da assinatura e do plano padrão; a assinatura no Stripe não é alterada. A lista de empresas mostra a origem do
  plano (Concedido / Assinatura / Padrão) e o dono vê em `/settings/billing` "Plano concedido pela plataforma até
  dd/mm/aaaa" (ou "sem data de término"). Regras puras em `lib/domain/plan-grants.ts`, formulário em
  `lib/schemas/plan-grants.ts`.
- **Comunicados** (`/admin/announcements`, `/admin/announcements/new`, `/admin/announcements/[id]`, `.../[id]/edit`; API
  `/v1/admin/announcements`): avisos por e-mail aos responsáveis pelas lojas (manutenção, novos preços). Lista com
  situação (Rascunho / Enviando / Enviado / Falhou), público e enviados/falhas. O rascunho tem assunto, mensagem (texto
  simples: parágrafos, «- » listas, «# » título, **negrito**, links; a API escapa tudo e acrescenta o rodapé) e público:
  todas as empresas ativas, por plano (`GET /v1/admin/billing/plans`) ou empresas específicas (busca por nome), só
  proprietários ou proprietários e administradores, suspensas só se marcado. No detalhe: «Pré-visualizar» (o e-mail
  renderizado num iframe com `sandbox`), «Enviar teste para mim» e «Enviar», com confirmação que diz quantos e-mails e
  empresas recebem; o envio manda `expectedRecipients` (409 "O público mudou" se mudou). Enviando, a página se atualiza a
  cada 5 s e mostra progresso, contadores e as falhas de entrega. Regras em `lib/domain/announcements.ts`, formulários em
  `lib/schemas/admin-announcements.ts`.
- **Reembolsos pendentes** (`/admin/refunds?status=pending|succeeded|failed`, com `X-Total-Count`): a fila dos reembolsos
  pelo gateway que o Pagar.me nunca confirmou (mais antigos primeiro; ver o link no detalhe da empresa). Cada item traz
  `resolvable` (pendente há mais de 15 min); os que ainda não podem mostram "Resolvível em N min". **Resolver** abre um
  diálogo em 3 passos: (1) aviso forte — *"Verifique no painel da Pagar.me antes de confirmar; a API não consulta o
  gateway"* —, resultado (dinheiro devolvido = `succeeded` / não devolvido = `failed`) e observação obrigatória (3–300
  caracteres; vira o motivo da falha em `failed`); (2) confirmação com a caixa "Conferi no painel da Pagar.me"; (3)
  resultado com o selo do reembolso. Repetir o mesmo resultado responde 200 com `Idempotent-Replayed: true` ("nada
  mudou"); o resultado oposto é 409 ("já foi finalizado… nunca é alterado"); reembolso novo demais é 422 ("aguarde 15
  minutos"); a ação refaz a checagem de admin no servidor. A resolução é auditada (`admin.refund.resolved`) na trilha da
  própria empresa.
- CSP e cabeçalhos não mudam. Não há *impersonation*: o admin nunca age dentro de um tenant.

### Endereço de entrega dos pedidos

- `/orders/new` tem a seção opcional "Endereço de entrega" (sem endereço/retirada **ou** entrega). O destinatário começa
  com o nome do cliente escolhido; CEP com máscara (`00000-000`), UF em lista. As regras
  são as de `parseShippingAddress` da API (`lib/schemas/address.ts`): CEP de 8 dígitos, UF válida, limites de tamanho,
  erros por campo em pt-BR. Erros `shippingAddress.<campo>` devolvidos pela API também viram erro no campo
  (`apiFieldErrors`).
- **Busca de CEP** (criar pedido e editar endereço, ambos pelo `AddressSection`): ao completar 8 dígitos, o hook
  `useCepAutofill` (`components/forms/`) espera 400 ms e chama a Server Action `lookupPostalCodeAction`, que valida o CEP,
  exige usuário logado e consulta `GET /v1/public/postal-codes/{cep}` da API **pelo servidor** (a CSP não libera a API no
  navegador; `lib/actions/postal-code.ts`). Rua, bairro, cidade e UF são preenchidos só nos campos que a pessoa não
  digitou; ao trocar de CEP, os valores preenchidos antes são substituídos e os que o novo CEP não tem (CEP de cidade
  inteira: rua/bairro nulos) são limpos (`cepAutofill`). Respostas de um CEP que já saiu do campo são ignoradas; o foco
  vai para o número se ele estiver vazio. Status em `aria-live`: "Buscando CEP…", "CEP não encontrado: preencha o
  endereço."; com o serviço fora do ar, nada é bloqueado.
- `/orders/[id]` mostra o endereço formatado como etiqueta de envio, com "Copiar endereço" (`addressLabelText`), e um
  diálogo de edição (`PATCH /v1/orders/:id`: endereço e observações; "sem endereço" limpa). Pedidos cancelados ou
  concluídos mostram o botão desabilitado com a explicação. Ao criar um envio, o contato vem preenchido com o destinatário
  e o endereço aparece junto do formulário.
- `GET /v1/orders/:id` já traz `customer` e `store`; `GET /v1/stores/:id` é usado na página da loja (sem buscas extras).

### Acesso por IA e "Conectar IA" (`/settings/ai-access`, `/settings/connect-ai`)

A API hospeda um servidor MCP autenticado em `/mcp`: clientes de IA (Claude, Cursor, VS Code) entram por OAuth (Clerk) e
operam a empresa **com a função de quem entrou**. Vem **desligado por padrão** por empresa. Contrato:
`GET/PATCH /v1/tenants/:id/ai-access` → `{ enabled, updatedAt, mcp: { available, url } }`, permissão `ai_access:manage`
(**só proprietário**: o administrador não tem; espelhado em `lib/auth/permissions.ts`). A API é quem decide.

- **Acesso por IA** (item do menu "Conta", só proprietário): o interruptor "Permitir que assistentes de IA acessem esta
  empresa" (`components/ai/ai-access-switch.tsx`) só aparece com `mcp.available`; senão a tela mostra "não disponível
  neste ambiente" (a chave geral `MCP_ENABLED` da API está desligada). Explica o que a IA pode fazer (produtos, pedidos e
  envios, clientes, configurações e design da loja, pedidos sob consulta) e o que **nunca** pode (reembolsos, assinatura,
  equipe, domínios, credenciais), que age com as permissões de quem entra, que tudo fica em "Atividade" como feito por
  IA, que dados pessoais de compradores que a função enxerga passam a ser legíveis pelo cliente de IA e que só o
  proprietário liga/desliga. **Ligar e desligar pedem confirmação** (privacidade; as conexões existentes param na hora).
  Sem atualização otimista: o clique só abre o diálogo e a tela mostra o estado que o servidor devolveu
  (`setAiAccessAction` → `revalidatePath`). Erros por ação (`lib/domain/ai-access.ts`): 403 (só o proprietário), 409
  (alterado ao mesmo tempo), `tenant_suspended`, 404; o resto usa o texto genérico do código.
- **Conectar IA** (item do menu só **enquanto estiver ligado**, só proprietário): o endereço exato `mcp.url` com botão
  copiar e o passo a passo de `lib/domain/ai-connect.ts` (`buildConnectGuide(url)`: puro, só interpola o endereço, sem
  segredo): Claude (conector personalizado e `claude mcp add`), Cursor (`.cursor/mcp.json`), VS Code (`.vscode/mcp.json`)
  e `mcp-remote` para clientes só-stdio (**ferramenta de terceiros, não testada**), o que se vê no login, como
  desconectar (no cliente, na segurança da conta e desligando o acesso), exemplos de pedidos e dicas de segurança (revisar
  a Atividade, *prompt injection* via textos de compradores, menor privilégio com um membro de função limitada para a
  IA). O endereço só é usado se for `http(s)` simples (`isUsableMcpUrl`: sem credenciais, query ou metacaracteres), senão
  a tela trata como "não disponível". Os textos seguem a seção "Authenticated MCP" do README da API; o que ela não afirma
  fica de fora ou marcado como não verificado.
- O layout busca o estado (`getAiAccess`, em cache por requisição) só para proprietários e **nunca quebra a página** se
  falhar (apenas esconde "Conectar IA").
- Limitação de produto: a API só devolve `mcp.url` para o proprietário; um membro que queira conectar precisa receber o
  endereço dele.

### Equipe, assinatura e WhatsApp

- **`/team`**: membros (função, e-mail, entrada), troca de função e remoção/saída com confirmação. As funções oferecidas
  seguem `assertCanAssignRole`/`assertCanRemove` da API (`lib/domain/team.ts`): só proprietários concedem ou retiram
  `owner`; o último proprietário não pode ser rebaixado nem removido. Convites (admin/operador/suporte): o link
  `${NEXT_PUBLIC_APP_URL}/invite?token=...` aparece **uma única vez** (a API também envia por e-mail). 402 mostra o CTA
  para `/settings/billing`.
- **`/settings/billing`** (`billing:manage`): visão geral (`GET /v1/billing`), planos (cada card lista os seis limites, "Ilimitado" quando
  `null`), uso x limites das seis dimensões do plano (lojas, membros incluindo convites pendentes, números de WhatsApp, agentes de IA e, por
  mês, respostas da IA e gerações de design com IA, com a data de renovação de `monthlyPeriod.end`; barra âmbar a partir de 80 % e vermelha
  com link de upgrade no limite), taxa acumulada (a taxa sobre faturamento entra como segunda linha na mesma fatura de renovação),
  histórico (`/billing/fees`). Assinar = `POST /billing/checkout` e redirecionamento (a URL do Stripe só é aceita se for
  `https`); quem já tem assinatura ativa usa o portal (`POST /billing/portal`). Sem Stripe configurado na API
  (`enabled: false`) a página explica que não há planos nem cobrança.
- **WhatsApp**: `/channels` (criar, conectar por QR/código de pareamento, editar, excluir), `/agents` (CRUD; prompt até 8000
  caracteres, ferramentas com descrição em pt-BR; modelo e temperatura não são pedidos: agentes novos usam os padrões da
  plataforma e a edição mantém os valores salvos), `/conversations` (lista e conversa com envio como
  pessoa, devolver ao agente, encerrar), `/order-requests` (aprovar com preço por item, recusar). Detalhes:
  - O QR é exibido só se for imagem `data:image/(png|jpeg|webp);base64` pequena (`qrImageSrc`); o status é checado a cada
    4 s por até 3 min **apenas enquanto o diálogo está aberto** (`startPolling`), lendo o status guardado (atualizado pelo
    webhook do gateway) para não gerar um QR novo a cada verificação. "Novo QR code" é manual.
  - A conversa se atualiza sozinha a cada 20 s só com a aba visível (pode ser desligado) e tem botão "Atualizar".
- **Contadores do menu**: "Conversas" (com a equipe) e "Pedidos sob consulta" (pendentes) vêm de `getDashboardSummary`
  (`lib/api/summary.ts`), com `React.cache` — o layout e a página inicial compartilham **uma** chamada por requisição. As
  ações que mudam esses números chamam `revalidatePath("/", "layout")`.

### Listas com total e paginação

As listas de **produtos, clientes, pedidos, conversas e pedidos sob consulta** devolvem um array simples e o total no
cabeçalho `X-Total-Count` (linhas que casam com os filtros, ignorando `limit`/`offset`). O cliente da API (`apiFetchPage`
em `src/lib/api/client.ts`) transforma isso em `{ items, total }` (`Page<T>`); cabeçalho ausente ou inválido vira
`total: null` e a tela cai graciosamente para o "tem próxima página?" calculado pela linha extra (`parseTotalCount` em
`lib/api/page.ts`). As listas continuam usando `limit`/`offset`; não há paginação por cursor.

- Estado na URL: `?page=`, `?pageSize=` (10, 25, 50 ou 100; padrão 25), mais `q` e os filtros da tela. Mudar o tamanho
  volta para a página 1. Lógica pura em `lib/domain/pagination.ts` (`pageRequest`, `buildPageInfo`, `buildHref`).
- `components/ui/pagination.tsx`: "Mostrando 26–50 de 137", "Página 2 de 6", Anterior/Próxima (desabilitados como `<span
  aria-disabled>`, sem link), tamanho da página e, se a página pedida passou do fim (a lista encolheu), "Ir para a última
  página".
- Conversas: a API só filtra por status; o filtro por canal é aplicado à página buscada, então o total geral some e a tela
  avisa. O resumo de pedidos na página do cliente mostra o total real ("Ver todos os N pedidos").

### Envio de imagens (produtos e logo da loja)

Fluxo de 2 passos, igual ao da API (`POST /v1/stores/:storeId/uploads`):

1. **Ticket** (Server Action `requestUploadTicketAction`, permissão `catalog:write`): o token do Clerk só existe no
   servidor, então o ticket `{ uploadUrl, method: "PUT", headers, publicUrl, expiresAt, maxBytes }` é pedido por ela e
   validado (`parseUploadTicket`: URL http(s) sem credenciais, método `PUT`, cabeçalhos seguros) antes de chegar ao navegador.
2. **PUT direto do navegador** para `uploadUrl`, com **exatamente** os cabeçalhos do ticket, por `XMLHttpRequest`
   (`lib/uploads/xhr.ts`: progresso, cancelamento, sem cookies). Os bytes não passam pelo painel nem pela API.

Depois o `publicUrl` entra em `imageUrls` do produto (até 8, ordem = ordem da lista, a primeira é a principal) ou no
`logoUrl` da loja, e é salvo pelo formulário normal.

- **`ImageUploader`** (`components/forms/image-uploader.tsx`): arrastar e soltar + seletor, validação no cliente (JPEG, PNG,
  WebP, AVIF; sem SVG/GIF; arquivo vazio; tamanho) antes de qualquer requisição, vários arquivos nos produtos com mover
  para antes/depois e remover, progresso por arquivo (`role="progressbar"`), cancelar, `aria-live` para os avisos, erros em
  pt-BR (400 formato/tamanho, 404 loja, 429 com o `Retry-After` — "tente novamente em N segundos" —, 503 sem armazenamento
  configurado/indisponível) e o limite real (`maxBytes`) aprendido a cada ticket. Usado em `ProductImages` (produto novo e
  edição) e `LogoField` (configurações da loja); a **URL manual continua como opção avançada** (`<details>`).
- Produtos não pertencem a uma loja, mas o ticket é por loja: usa-se a primeira loja ativa (`pickUploadStoreId`). Sem
  nenhuma loja o envio fica indisponível e a URL manual abre sozinha.
- **`NEXT_PUBLIC_STORAGE_ORIGIN`** (opcional, **build**): origem do armazenamento para onde o *navegador* envia (Supabase:
  `https://<ref>.supabase.co`). Entra no `connect-src` e no `img-src` da CSP. Em produção, **sem ela o envio fica desativado**
    (um aviso explica e só resta a URL manual); em desenvolvimento o envio sempre aparece (a CSP libera `http://localhost:*`, onde o
  `STORAGE_PROVIDER=local` da API serve os arquivos). Se a API devolver um ticket para uma origem diferente, o uploader
  recusa antes do PUT com a explicação.
- **CORS do bucket (a configurar fora deste repositório)**: é uma requisição cross-origin com *preflight* (`Content-Type`
  não é "simples"). O Storage do Supabase normalmente já responde CORS para qualquer origem; se houver um CDN ou um bucket S3
  compatível na frente, libere a origem do painel (`NEXT_PUBLIC_APP_URL`) com os métodos
  `PUT` e `OPTIONS` e os cabeçalhos de requisição `Content-Type`, `x-upsert` e `Cache-Control` (mais qualquer outro que o
  ticket traga), `Access-Control-Max-Age` de alguns minutos. Falha de rede no PUT aparece como "Falha de rede durante o
  envio… pode ser CORS". O bucket (público) é quem impõe tipo e tamanho: `allowed_mime_types` = os 4 formatos e
  `file_size_limit` = `UPLOAD_MAX_BYTES` da API.
- Limitações: imagens enviadas e nunca salvas (ou trocadas depois) ficam no armazenamento; a API não tem limpeza nem cota por
  empresa ainda. A lista salva só quando o formulário é salvo.

### Avisos ao comprador (configurações da loja)

A aba **Configurações** da loja tem dois interruptores: "Avisar o comprador por e-mail quando o envio mudar de status"
(`notifyBuyersOnShipment`) e "Avisar o comprador por e-mail quando houver reembolso" (`notifyBuyersOnRefund`), ambos com
padrão ativo no `GET`/`PATCH /v1/stores/:id`. São `<input type="checkbox" role="switch">`
(`components/ui/switch.tsx`): marcado envia `on`; como o formulário sempre o inclui, "ausente" significa desligado.

### Domínios próprios (aba Domínios)

Aba **Domínios** em `/stores/[id]?tab=domains` (escrita exige `stores:manage`). Os domínios dos tenants ficam no projeto da
**vitrine** na Vercel; a API os adiciona, verifica e remove pela API de domínios da Vercel (o painel só conversa com a
API). Contrato da resposta (lista, `POST /v1/stores/:id/domains` → 201 e `.../verify`; veja o README da API, "Custom domains
(Vercel)"): `{ id, tenantId, storeId, hostname, status: pending|active|failed, statusReason, provider: vercel|development,
providerId, dnsInstructions: [{ type: CNAME|A|TXT, host, value, purpose }], verifiedAt, createdAt, updatedAt }`
(`dnsRecords`/`lastError` não existem mais; não há "alvo de CNAME" da plataforma nem `cdn.`).

- **Passo a passo** (`components/stores/domains-panel.tsx` + `dns-instructions.tsx`; lógica pura em `lib/domain/custom-domains.ts`,
  com testes): "1. No painel do seu provedor de DNS, crie estes registros", "2. Aguarde a propagação" e "3. Clique em
  Verificar". Os registros vão numa tabela acessível (`<caption>`, `scope`) com **Tipo**, **Nome/Host**, **Valor** e **Para quê**,
  e um botão de copiar por nome e por valor. Agrupados em etapas: primeiro o desafio **TXT** de posse (`_vercel.<raiz>`,
  quando o domínio está em uso em outra conta da hospedagem), depois o **CNAME** (subdomínio) ou **A** (domínio raiz).
- **Raiz x subdomínio** (`isApexHostname`, heurística que só escolhe o texto; os registros vêm sempre da API): subdomínio
  (`www.`, `loja.`) é o mais simples, um CNAME; domínio raiz precisa de A, ou de um provedor de DNS com "CNAME flattening"/ALIAS.
  O formulário de adicionar explica isso e sugere `www.exemplo.com.br`.
- **Situação**: selos *Pendente* / *Ativo* / *Falhou* e o `statusReason` traduzido (`statusReasonText`; texto desconhecido
  aparece como veio). O botão **Verificar** chama `.../verify` (a lista **não** consulta a Vercel: mostra o último estado
  guardado, então só o Verificar o atualiza). `failed` não tem registros: mostra o motivo, e oferece verificar de novo ou
  remover. Pendente sem registros (domínios que a migração `0023` devolveu a `pending`) pede para clicar em Verificar.
  Pendente há mais de 1 hora mostra as causas usuais (valor copiado errado, registro antigo duplicado, proxy do Cloudflare
  ligado, TTL). `provider: development` não tem tratamento especial.
- **Erros** (`lib/api/errors.ts`, com testes): 422 "domínios próprios não habilitados neste ambiente" (produção sem
  Vercel configurada); domínio inválido, não público ou o da própria plataforma (400/422 → erro no campo "Domínio"); **429**
  com `Retry-After` ("O provedor de domínios está limitando novas adições… tente novamente em N segundos/minutos");
  **409** domínio já cadastrado (no campo); 502 sem vazar detalhes do provedor; conta suspensa como nas demais telas.
- **Domínios existentes**: a migração `0023` os devolveu a `pending` e o DNS **muda** (novo alvo): avise os tenants antes do
  *deploy* e peça para clicarem em Verificar e atualizarem o DNS.
- O endereço público da loja (`<URL da vitrine>/<slug>`, ou o domínio próprio quando ativo) continua sendo mostrado na aba.

### Aparência da loja (estúdio de IA)

Aba **Aparência** em `/stores/[id]?tab=appearance` (escrita exige `stores:manage`; os demais papéis veem só o design atual).

- **Design atual**: resumo (paleta, fonte, layout), prévia ao vivo da **vitrine real** em um `<iframe>` (alternância
  desktop/celular) e "Voltar ao padrão" (`PUT /stores/:id/theme` com `null`, com confirmação). Sem design salvo, a prévia
  é a vitrine pura; com design, usa um token de prévia do tema salvo.
- **Estúdio de IA** (só quando `aiEnabled`; senão uma nota explica que o administrador da plataforma precisa configurar a
  chave de IA): descrição (até 1500 caracteres), até 3 imagens, URL de referência e quantidade (1–3). As imagens são
  **redimensionadas e comprimidas no navegador** antes de seguirem em base64 pela Server Action (veja "Limite de corpo da
  requisição" abaixo): lado máximo 1600 px, recodificadas em JPEG (o que também remove EXIF e metadados), com qualidade
  decrescente (0,85 → 0,4, e lados de 1280/1024/800/640 px se preciso) até caberem na **cota da requisição**: no máximo
  **3,5 MB** de base64 somando as imagens (a cota é repartida entre as vagas livres, e nunca passa de 1,5 MB por imagem,
  o limite da API). A tela mostra, por imagem, as dimensões e "tamanho original → final" e, no total, o tamanho final do
  envio. Arquivos de até **20 MB** são aceitos (arrastados, escolhidos ou colados com Ctrl+V); acima disso, vazios, HEIC/HEIF
  (fotos do iPhone: o navegador não decodifica, a mensagem ensina a converter), SVG/GIF/AVIF e imagens corrompidas ou
  grandes demais (100 megapixels) recebem uma mensagem em pt-BR. A lógica pura está em `lib/domain/image-resize.ts` (dimensões,
  escada de qualidade, estimativas de tamanho) e `lib/domain/image-prepare.ts` (laço de compressão, com o canvas atrás da
  interface `ImageCodec`; a implementação do navegador é `components/appearance/canvas-codec.ts`). Os dados das imagens
  nunca são registrados em log. A geração leva de 20 a 60 s (timeout de 2 min no cliente da API); a UI mostra o
  progresso em uma região `aria-live`.
- **Resultados**: até 3 cartões, cada um com prévia (iframe preguiçoso, `sandbox="allow-scripts allow-same-origin"`,
  `referrerPolicy="no-referrer"`), "Aplicar este design", "Ajustar manualmente" (carrega no editor) e "Descartar". Os
  tokens de prévia valem 30 min (`expiresAt`): ao expirar, um aviso oferece renovar as prévias (`POST /theme/preview`).
- **Editor manual**: paleta (cor + hex validado, com o mesmo aviso de contraste que a API corrige automaticamente), fontes,
  raio, densidade, layout, textos do destaque, seções (ligar/desligar e mover), "sobre" e até 4 vantagens; a prévia é
  reemitida com debounce de ~800 ms e os erros da API (`theme.hero.headline: …`) viram erros por campo.
- **Configuração obrigatória para as prévias aparecerem**: a prévia abre `<URL da loja>?preview=<token>`, montada com os
  mesmos `NEXT_PUBLIC_STOREFRONT_*` do link de acompanhamento, mas **preferindo o endereço da plataforma**
  (`<URL da vitrine>/<slug>`) ao domínio próprio da loja, que só é usado quando `NEXT_PUBLIC_STOREFRONT_URL` não está
  configurada (`previewBaseUrl`). Defina `NEXT_PUBLIC_STOREFRONT_URL` com a vitrine real e inclua a **origem do painel** em
  `DASHBOARD_ORIGINS` da vitrine (ela precisa autorizar o painel como "ancestral" do iframe). Sem endereço configurado a
  aba avisa que não há prévia. A CSP do painel só libera no `frame-src` a origem de `NEXT_PUBLIC_STOREFRONT_URL` (mais
  `http://localhost:*` em desenvolvimento); se ela não estiver definida, qualquer origem `https:` é aceita. O próprio
  painel continua sem poder ser embutido (`frame-ancestors 'none'`).

## Segurança

Cabeçalhos definidos em `src/lib/security/headers.ts` (aplicados por `next.config.ts` a todas as rotas), com testes:

| Cabeçalho | Valor / motivo |
|---|---|
| `Content-Security-Policy` | `src/lib/security/csp.ts`: `default-src 'self'`; scripts do Next (inline, sem nonce) e do Clerk (`*.clerk.accounts.dev`, `*.clerk.com`, o host da chave publicável, Cloudflare Turnstile); `connect-src` só `self` + Clerk (+ o armazenamento de imagens e o host do Sentry, quando configurados) (o navegador **não** chama a API: Server Actions e Server Components chamam); `img-src` aceita `https:` (fotos e logos dos tenants); `frame-src` só Clerk, Turnstile e a vitrine configurada; `frame-ancestors 'none'`; `object-src 'none'`; `form-action 'self'`. Em desenvolvimento libera `unsafe-eval`, `ws:` e `localhost`. |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` |
| `X-Content-Type-Options` / `X-Frame-Options` | `nosniff` / `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | câmera, microfone, geolocalização, pagamento, USB e *topics* desativados |
| `Cross-Origin-Opener-Policy` | `same-origin-allow-popups` (mantém o login social do Clerk em popup) |

A CSP é montada **em tempo de build** com `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_STOREFRONT_*` e, se existir,
`NEXT_PUBLIC_SENTRY_DSN` (só o host de ingestão do DSN entra no `connect-src`, nunca a chave): ao mudar
essas variáveis é preciso gerar o build de novo. Limitação: `script-src` mantém `'unsafe-inline'` (scripts de
inicialização do Next sem nonce). Também: `robots: noindex`; nenhum `dangerouslySetInnerHTML`; nenhuma variável secreta
usa o prefixo `NEXT_PUBLIC_`; o token de sessão só existe no servidor; a chave secreta do Pagar.me é somente-escrita e a
senha do webhook é mostrada uma única vez, logo após salvar, e não é guardada. Para reportar vulnerabilidades, veja
`SECURITY.md`.

### Monitoramento de erros (Sentry)

`@sentry/nextjs` (organização `ponteguai`, projeto `dashboard`), com a mesma ideia da API (DSN, ambiente e
`SENTRY_TRACES_SAMPLE_RATE`; aqui o DSN e o ambiente são os `NEXT_PUBLIC_SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_ENVIRONMENT`, um
valor só para servidor, *edge* e navegador; *release* = `version` do `package.json`, a mesma nos dois lados). **Sem DSN tudo é *no-op*** (desenvolvimento, testes, CI): o SDK nem é inicializado.

- **Onde**: `src/instrumentation.ts` (`register` + `onRequestError`), `src/sentry.server.config.ts`,
  `src/sentry.edge.config.ts`, `src/instrumentation-client.ts` (navegador) e `withSentryConfig` em `next.config.ts`
  (silencioso, sem telemetria, **sem `tunnelRoute`**, *source maps* só se houver `SENTRY_AUTH_TOKEN`; o build funciona sem ele).
  As fronteiras de erro (`error.tsx`, `(dashboard)/error.tsx`, `admin/error.tsx` e `global-error.tsx`) chamam `Sentry.captureException`.
- **Privacidade (LGPD)**: `sendDefaultPii: false`, sem *session replay*, sem desempenho no navegador. `beforeSend` /
  `beforeSendTransaction` (`src/lib/observability/sentry.ts`, com testes) removem *cookies*, `Authorization` e demais
  cabeçalhos (ficam `user-agent`, `content-type`, `x-request-id`), corpos de requisição, *query strings*, variáveis locais,
  *breadcrumbs* de console e de cliques, e mascaram tokens, e-mail, CPF/CNPJ, CEP e telefone nos textos. Do usuário só vão o
  id do Clerk e, como *tag* `tenantId`, o id da empresa (definidos em `src/lib/api/client.ts`, onde já estão à mão). Se o
  *scrubbing* falhar, o evento é descartado.
- **O que não é reportado**: erros de fluxo do Next (`redirect`, `notFound`, `forbidden`...), requisições abortadas e
  `ApiError` com status 4xx (erro de uso, já mostrado à pessoa). Falhas de rede/timeout da API (status 0) e 5xx são reportadas.
- **CSP**: o host de ingestão derivado de `NEXT_PUBLIC_SENTRY_DSN` entra no `connect-src` (veja "Segurança").
## Qualidade, CI e entrega

### Testes end-to-end (Playwright)

`e2e/` guarda a suíte de navegador do painel (login pelo Clerk, lojas, produtos, foto, pedidos e envios, reembolso, atividade, domínios,
editor de design, equipe, modo de teste, back-office). Ela roda contra a **API real e um Postgres real**, que ficam em `../ponteguai-api/e2e`
(os repositórios precisam estar lado a lado) com *fakes* de Pagar.me, Vercel, SMTP e LLM. Precisa de uma instância de **desenvolvimento** do
Clerk (`CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_KEY`, `E2E_CLERK_USER_EMAIL`; veja `../ponteguai-api/e2e/.env.example`); sem
elas os testes são ignorados com o motivo e nenhum servidor sobe. O painel não conhece a vitrine: o que a vitrine mostraria é conferido pela API
pública (`/v1/public/...`).

```powershell
$env:E2E_WITH_CLERK = '1'; pnpm e2e:backend:up   # `pnpm e2e:up` em ..\ponteguai-api, com a API usando as chaves do Clerk
pnpm e2e                                          # o Playwright sobe `next dev` na :3303 e roda e2e/specs
pnpm e2e:backend:down
pnpm e2e:typecheck; pnpm e2e:lint
```

Os passos de administração só rodam com `E2E_CLERK_USER_IS_ADMIN=1` (o usuário de teste precisa ter `publicMetadata.role = "admin"` no Clerk).
Detalhes, portas e convenções: [ponteguai-api/e2e/README.md](../ponteguai-api/e2e/README.md). `e2e/` fica fora do `tsc`, do ESLint e do
contexto do Docker deste repositório.

### Cobertura

`pnpm test:coverage` roda o vitest com cobertura (v8) e gera `coverage/` (texto no terminal, `lcov.info` e `index.html`;
a pasta é ignorada pelo git). A cobertura mede a lógica testável em unidade: `src/lib/**`, `src/proxy.ts` e
`src/app/api/**`. Páginas, componentes e Server Actions são exercitados pelo teste de contrato ao vivo, não por esta
execução. Os **limites mínimos** ficam em `vitest.config.mts` (`coverage.thresholds`) e valem no CI: foram definidos como
o valor medido menos ~5 pontos (medido: instruções 90,2 %, ramos 91,1 %, funções 80,4 %, linhas 89,6 %; limites 84 / 85 /
73 / 83). Suba-os quando a cobertura crescer; não os baixe para fazer um PR passar.

### Integração contínua (`.github/`)

- `workflows/ci.yml`: Node 22, pnpm da chave `packageManager` do `package.json` (`pnpm/action-setup`), cache do pnpm,
  `concurrency` com `cancel-in-progress`, permissões `contents: read`. Job **quality**: `pnpm install --frozen-lockfile`,
  `typecheck`, `lint`, `test:coverage` (publica o relatório como artefato) e `build` com variáveis públicas *dummy*. Job
  **docker**: constrói a imagem (sem *push*) e confere `GET /api/health` no contêiner. Job **e2e**: faz checkout deste repositório e de
  `ponteguai-api` lado a lado (secret `REPOS_TOKEN`, leitura no repositório da API), confere tipos e lint de `e2e/` e, se os secrets do Clerk
  existirem, sobe o backend e roda o Playwright (veja *Testes end-to-end*).
- `workflows/codeql.yml`: análise estática do CodeQL (somente push e PR para `dev`); o resultado vai para o resumo do job e para o artefato `codeql-results`, porque enviar à aba Security exige o GitHub Code Security em repositório privado.
- `dependabot.yml`: npm (semanal, atualizações *minor/patch* agrupadas; majors de Next/React só manualmente), GitHub Actions e Docker.
- `pull_request_template.md`: checklist de PR. `CHANGELOG.md` (Keep a Changelog) e `SECURITY.md` ficam na raiz.
- Se o `pnpm install` local ou o `pnpm/action-setup` precisarem resolver o próprio pnpm (campo `packageManager`) e a sua
  configuração global apontar para um registry privado sem acesso, aponte a configuração de usuário do npm para o `.npmrc`
  do projeto só nesse comando: `$env:NPM_CONFIG_USERCONFIG="$PWD\.npmrc"`.

### Deploying on Vercel

Modelo de hospedagem: painel, vitrine e docs na **Vercel**; API e MCP público em uma VPS. O Docker (abaixo) continua
funcionando como alternativa.

1. **Projeto**: importe o repositório na Vercel. *Framework Preset*: Next.js (o `vercel.json` já declara `framework: "nextjs"`).
   **Root Directory**: a raiz deste repositório (`.`); se um dia ele ficar dentro de um monorepo, aponte para a pasta do painel.
   Node 22 (`engines`); o pnpm vem do campo `packageManager` (`pnpm@12.5.1`). *Build*/*Install Command* padrão
   (`pnpm install`, `pnpm build`); o `.npmrc` do projeto fixa o registry público. Se a Vercel não souber instalar essa versão do pnpm
   (não foi possível testar aqui), ajuste o *Install Command* ou o campo `packageManager`.
2. **Região das funções**: `vercel.json` fixa `"regions": ["gru1"]` (São Paulo, `sa-east-1`; o padrão da Vercel é `iad1`,
   Washington). Fica perto dos usuários e da API. Mais de uma região exige o plano Pro.
3. **Variáveis de ambiente** (*Settings → Environment Variables*, por ambiente: Production e Preview separados):

   | Variável | Tipo | Valor em produção |
   |---|---|---|
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | build | `pk_live_...` da instância de **produção** do Clerk |
   | `NEXT_PUBLIC_APP_URL` | build | `https://app.ponteguai.com.br` (igual ao `APP_URL` da API) |
   | `NEXT_PUBLIC_STOREFRONT_URL` | build | URL da vitrine na plataforma (ex.: `https://ponteguai.com.br`) |
   | `NEXT_PUBLIC_STOREFRONT_ORDER_PATH` | build (opcional) | `/pedido/{token}` |
   | `NEXT_PUBLIC_STORAGE_ORIGIN` | build (opcional) | `https://<ref>.supabase.co` (origem do envio de imagens; entra na CSP) |
   | `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT` | build (opcional) | DSN do projeto `dashboard` e nome do ambiente (ex.: `production`); valem para servidor, *edge* e navegador, e o host do DSN entra na CSP. Mudar exige novo deploy |
   | `SENTRY_TRACES_SAMPLE_RATE` | execução (opcional) | `0` (sem *tracing*) |
   | `SENTRY_AUTH_TOKEN` | build (opcional) | token de *source maps* (escopos `project:releases` e `org:read`); marque como *Sensitive* e só no ambiente de build |
   | `NEXT_PUBLIC_CLERK_SIGN_IN_URL` e demais `NEXT_PUBLIC_CLERK_*` | build (opcional) | só se mudar os padrões do `.env.example` |
   | `API_URL` | execução (servidor) | URL pública da API na VPS (`https://api.ponteguai.com.br`) |
   | `CLERK_SECRET_KEY` | execução (servidor) | `sk_live_...` (marque como *Sensitive*) |

   `NEXT_PUBLIC_*` são inlined no build e na CSP: mudar uma exige **novo deploy** (*Redeploy*). Nenhuma chave secreta usa o
   prefixo `NEXT_PUBLIC_`. A API precisa aceitar chamadas vindas da Vercel (o painel chama a API **do servidor**, sem CORS;
   os IPs de saída da Vercel não são fixos).
4. **Domínio** `app.ponteguai.com.br`: *Settings → Domains → Add*; no DNS (Cloudflare) crie o `CNAME app` que a Vercel
   mostrar (como "somente DNS", sem proxy laranja). O certificado é emitido sozinho.
5. **Clerk em produção**: a instância de **produção** exige que o domínio da conta tenha os registros DNS que o Clerk lista
   (*Clerk Dashboard → Domains*: CNAMEs de `clerk.`, `accounts.`, e-mail/DKIM) e usa chaves `pk_live`/`sk_live`. Nada de especial
   no código. A origem `https://app.ponteguai.com.br` precisa constar em **`CLERK_AUTHORIZED_PARTIES` da API** (senão todo
   token é recusado com 401). *Previews* (`*.vercel.app`) só fazem login se a instância de desenvolvimento do Clerk e a
   `CLERK_AUTHORIZED_PARTIES` da API de teste listarem a origem; use chaves `pk_test` no ambiente Preview.
6. **Limite de corpo da requisição**: funções da Vercel recusam corpos acima de **4,5 MB** com 413
   (`FUNCTION_PAYLOAD_TOO_LARGE`; existe um opt-in beta de 20 MiB, que não usamos). O único Server Action com corpo grande é o
   do estúdio de IA (imagens de referência em base64): o navegador reduz as imagens a no máximo **3,5 MB** no total
   (veja "Aparência da loja") e `next.config.ts` define `serverActions.bodySizeLimit: "4mb"`. Os demais envios de arquivo
   (produtos, logo) vão **direto do navegador para o Supabase** por URL assinada e não passam pelo painel; formulários normais são pequenos.
7. **Duração**: o estúdio de IA espera até 2 min pelo modelo; `stores/[id]/page.tsx` declara `maxDuration = 120`
   (o padrão com *Fluid compute* já é 300 s).
8. **`output: 'standalone'`**: `next.config.ts` só o ativa **fora** da Vercel (`process.env.VERCEL` é definido nos builds
   dela): a Vercel empacota as funções sozinha, e a documentação dela não pede o modo *standalone*. O build do Docker não muda.
9. **Saúde**: `GET /api/health` é público e fora do middleware do Clerk (`src/proxy.ts`). Em *previews* a *Deployment
   Protection* da Vercel pode exigir login antes de qualquer rota; em produção com domínio próprio não.
10. **Plano**: use **Pro** (ou superior) em produção: o Hobby é só para uso pessoal/não comercial e tem limites menores (domínios,
    regiões, equipe). A CSP não muda para a Vercel; só `NEXT_PUBLIC_STORAGE_ORIGIN` entra se o armazenamento for outro.

Não verificado contra uma conta real da Vercel/Clerk: o *deploy*, a emissão de certificados e o login em produção.

### Docker (alternativa)

Imagem para hospedar fora da Vercel (VPS, Kubernetes, etc.); o modo `standalone` continua funcionando.

```powershell
docker build -t ponteguai-dashboard `
  --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_live_xxx `
  --build-arg NEXT_PUBLIC_APP_URL=https://painel.exemplo.com.br `
  --build-arg NEXT_PUBLIC_STOREFRONT_URL=https://loja.exemplo.com.br .

docker run -d -p 3000:3000 `
  -e CLERK_SECRET_KEY=sk_live_xxx -e API_URL=https://api.exemplo.com.br ponteguai-dashboard
```

- **`NEXT_PUBLIC_*` são argumentos de *build*** (`--build-arg`, a mesma lista da tabela da Vercel acima); mudar um exige
  reconstruir a imagem. **`API_URL` e `CLERK_SECRET_KEY` são de execução** (`docker run -e`) e nunca entram na imagem (o
  build usa uma chave *dummy* só para inicializar o Next). Sentry: `--build-arg NEXT_PUBLIC_SENTRY_DSN=...` (e
  `NEXT_PUBLIC_SENTRY_ENVIRONMENT`) no build, que vale para servidor e navegador; o `SENTRY_AUTH_TOKEN` (opcional, *source
  maps*) vai como segredo do BuildKit, que não entra em nenhuma camada:
  `docker build --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN ...`.
- Imagem multi-stage (`deps` → `build` → `runner`) com `output: 'standalone'`, `NODE_ENV=production`, usuário não-root
  (`nextjs`, uid 1001), porta 3000 e `HEALTHCHECK` em `GET /api/health` (responde `{"status":"ok"}` sem autenticação e sem
  chamar a API nem o Clerk).
- Sem Docker, o mesmo servidor sobe com `pnpm build` e `node .next/standalone/server.js` depois de copiar
  `.next/static` para `.next/standalone/.next/static` e `public` para `.next/standalone/public` (é o que o Dockerfile faz).
  Para rodar atrás de proxy no Windows, use `HOSTNAME=0.0.0.0` (o middleware do Next chama a si mesmo por `localhost`).
