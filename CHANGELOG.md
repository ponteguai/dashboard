# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.
O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto adota
[versionamento semântico](https://semver.org/lang/pt-BR/) quando passar a publicar versões.

## [0.6.0] - 2026-12-14

Requer a API 0.7.0 (avaliações de pedidos).

### Adicionado

- **Avaliações** no menu (depois de Clientes): resumo com a nota média e a quantidade por estrela, filtros por loja e por nota, lista com o comentário e o pedido de cada avaliação e paginação. O cliente avalia de 1 a 5 estrelas, com comentário opcional, depois da entrega; as avaliações são vistas só por quem administra a loja.
- **Avaliação do cliente** no detalhe do pedido.
- Em **Configurações da loja**, os interruptores **Pedir a avaliação por e-mail** (ligado por padrão) e **Pedir a avaliação por WhatsApp** (desligado por padrão): o pedido é enviado um dia após a entrega, com um lembrete alguns dias depois.

## [0.5.0] - 2026-12-14

Requer a API 0.6.0 (campo `banners` da loja).

### Adicionado

- **Banners da página inicial** na aba **Aparência** da loja (também para lojas com front externo, que leem os banners pela API): até 6 banners, cada um com imagem para telas grandes e, se quiser, imagem para celular (envio direto ou URL), descrição da imagem (obrigatória), título, texto e botão opcionais, cores do texto (claro/escuro) e lado do texto. O **link é opcional**: o banner pode não abrir nada, abrir uma **página da loja** (como `/perfumes`) ou um **endereço externo** (https, como um link de WhatsApp); sem texto de botão, o banner inteiro vira o link. Cada banner tem um interruptor (ligado/desligado) e **data de início e de fim** opcionais, e mostra a situação: No ar, Agendado, Encerrado ou Desligado. Reordenar, remover e uma pré-visualização do banner. Não há limite por plano. Somente quem gerencia a loja salva; os demais veem a lista.

## [0.4.0] - 2026-12-12

### Changed

- **Administração com menu lateral**: o back-office (`/admin`) troca a barra de abas por um menu lateral escuro, com as 12 seções agrupadas em Empresas (Empresas, Domínios, Comunicados), WhatsApp e IA (Tarefas de IA, Canais de WhatsApp, Uso de IA), Financeiro (Planos, Taxas de cobrança, Reembolsos pendentes) e Operação (Saúde da plataforma, Auditoria), mais a «Visão geral». No celular o menu abre como gaveta. A busca global e o menu do usuário ficam na barra superior, e «Voltar ao painel» fica no rodapé do menu.

### Added

- **Assinatura em três abas**: a tela «Assinatura» passa a ter as abas «Plano» (seu plano e os planos disponíveis; é a aba inicial, inclusive no retorno do pagamento do Stripe), «Uso» (o uso dos limites, em `/settings/billing?tab=usage`; o link de upgrade dos medidores leva de volta aos planos) e «Taxas» (a taxa acumulada e o histórico de taxas, em `/settings/billing?tab=fees`). A aba «Taxas» só aparece quando a cobrança está ativada, e o histórico só é buscado ao abri-la.
- **Análises, o funil por agente**: nova página `/analytics` (item «Análises» no menu, para todos os perfis com leitura) que mostra, por agente de WhatsApp, o caminho da conversa até o pedido pago: «Conversas» → «Respondidas pelo agente» → «Passaram para uma pessoa», «Pedidos avulsos» (pedidos sob consulta), «Pedidos», «Pagos» e «Receita», com o percentual de cada etapa (sobre as conversas; os pagos, sobre os pedidos), barras acessíveis (cada etapa também escrita), uma tabela «Comparativo» com a linha «Total» e as «Respostas do agente» do período. Período em «Últimos 7 dias», «Últimos 30 dias», «Últimos 90 dias» ou datas «De» e «Até» (no máximo 366 dias; datas inválidas voltam aos últimos 30 dias, com aviso), filtro opcional por «Loja» e uma nota explicando a atribuição: só entram pedidos criados na conversa pelo agente ou por cotação aprovada; pedidos de teste e cancelados ficam de fora. Cliente da API: `analytics.agentFunnel` (`GET /v1/analytics/agents`). Requer a API 0.5.0.
- **Cotação enviada ao cliente por WhatsApp**: em «Pedidos sob consulta», o formulário de aprovação tem a opção «Enviar a cotação ao cliente por WhatsApp», marcada por padrão (`notifyCustomer`). Ao clicar em «Aprovar e criar pedido», o pedido é criado e o cliente recebe, pelo canal de WhatsApp da loja, os itens, o total e o link de pagamento. O aviso depois de aprovar diz se a cotação foi enviada ou se é preciso avisar o cliente (loja sem canal conectado, ou falha no envio). Cliente da API: `orderRequests.approve(tenantId, id, precos, notifyCustomer)` devolve o pedido com `customerNotification` (`sent`, `no_channel`, `failed`, `skipped`). Requer a API 0.5.0.
- **Privacidade (LGPD) por cliente**: na página do cliente, quem tem a permissão `privacy:manage` (Proprietário e Administrador) vê o card «Privacidade (LGPD)». «Exportar dados» baixa um arquivo JSON (`dados-cliente-<id>.json`) com o cadastro, os pedidos (itens, envios, pagamentos e reembolsos), os pedidos avulsos e as conversas de WhatsApp do cliente, por uma rota do painel que usa a sessão e a empresa atuais e nunca guarda cache (`GET /customers/:id/export`). «Excluir dados pessoais» explica o que fica (pedidos e pagamentos, anonimizados, por obrigação fiscal) e o que é removido, e exige digitar o nome exato do cliente (`POST /customers/:id/erase`, ação `eraseCustomerAction`); sem desfazer, sem afetar dados em terceiros (Pagar.me, WhatsApp). O botão fica desativado, com aviso, quando os pedidos já carregados mostram um pedido em andamento, e a recusa da API (pedidos em andamento, nome diferente, dados já removidos) aparece em português dentro da janela. Requer a API 0.5.0.
- **Cliente com dados removidos**: `Customer.erasedAt` (data da remoção). A página do cliente mostra o aviso «Os dados pessoais deste cliente foram removidos em <data>», sem o formulário de edição nem o card de privacidade; a lista de clientes mostra «Cliente removido» com a etiqueta «Dados removidos»; o cliente removido deixa de aparecer na busca do formulário de novo pedido. Requer a API 0.5.0.
- **Permissão `privacy:manage`** na tabela de permissões do painel (Proprietário e Administrador; Operador e Suporte não têm), e as ações «Dados pessoais do cliente exportados» e «Dados pessoais do cliente removidos (LGPD)» na Atividade, com os rótulos Pedidos, Conversas, Mensagens e Pedidos sob consulta nos números registrados. Requer a API 0.5.0.
- **Links para a Política de Privacidade e os Termos de Uso**: as páginas públicas da plataforma (`/privacidade` e `/termos`, servidas pela vitrine) são linkadas, em nova aba, nas telas de entrar, criar conta, criar empresa e convite (linha «Privacidade · Termos» no rodapé do cartão), no fim do menu lateral e do menu do celular, e a tela «Criar conta» diz «Ao criar uma conta, você concorda com os Termos de Uso e com a Política de Privacidade». Usam `NEXT_PUBLIC_STOREFRONT_URL` (a origem da plataforma); sem ela, os links não aparecem. `privacidade` e `termos` passam a ser endereços reservados para lojas também na validação do painel.

- **Avisos ao comprador por WhatsApp**: o card "Notificações aos compradores" (Configurações da loja) agora tem os grupos «Por e-mail» (os dois interruptores de sempre) e «Por WhatsApp», com três interruptores, todos desligados por padrão: «Avisar o comprador por WhatsApp quando o pedido for recebido», «Avisar o comprador por WhatsApp quando o envio mudar de status» e «Avisar o comprador por WhatsApp quando houver reembolso» (campos `notifyBuyersWhatsappOnOrder`, `notifyBuyersWhatsappOnShipment` e `notifyBuyersWhatsappOnRefund`). Quando a loja não tem canal de WhatsApp conectado, um aviso explica que nenhuma mensagem será enviada e manda conectar um em «Canais» (sem o aviso para quem só pode ler ou quando os canais não puderam ser lidos). Requer a API 0.5.0.
- **Endereço da loja (front externo) e «Também permitidas»**: o card «Integração com front externo» tem um campo explícito «Endereço da loja (front externo)», o endereço principal, em vez de depender da ordem de uma lista; as outras origens que também podem chamar a API ficam em «Também permitidas», no máximo 3 (eram 10) e só com o endereço da loja preenchido (esvaziar o endereço limpa as outras). Requer a API 0.5.0.
- **Domínios dentro da aba Aparência**: a aba «Domínios» deixa de existir. O domínio próprio vira a seção «Domínio próprio» da aba Aparência (fechada enquanto a loja não tem domínio) e o card «Integração com front externo» saiu das Configurações para a mesma aba, com seu próprio botão «Salvar front externo». Numa loja com front externo a aba mostra só o card do prompt e o do front externo (sem design nem domínio); numa loja sem ele, vêm Design atual, Domínio próprio, Editor manual, o prompt e o front externo. Os links antigos `?tab=domains` não são redirecionados (a atividade de domínios na auditoria aponta para a Aparência).
- **Salvar o endereço remove os domínios (com confirmação)**: ao salvar o endereço numa loja que tem domínios personalizados, a janela «Remover os domínios personalizados?» lista os domínios e avisa que serão removidos (os registros DNS no provedor não mudam); ao confirmar em «Remover domínios e salvar», o painel remove os domínios e depois salva o endereço. Cancelar não salva nada.
- **Sugestão do telefone de contato da loja**: abaixo de «Telefone / WhatsApp de contato» (Configurações da loja), os números dos canais de WhatsApp conectados da loja aparecem como atalhos, com o nome do canal e o agente que atende nele; um clique preenche o campo. Não aparecem para quem só pode ler, e uma falha ao ler os canais não impede o formulário.
- **Marca e Tags do produto são seleções**: a marca é uma lista das já usadas (mesma grafia) com «Sem marca» e «Outra marca…»; as tags são escolhidas em uma lista das já usadas, com «Outra tag…» para criar novas (várias por vírgula, Enter ou «Adicionar»), e aparecem como etiquetas removíveis. Quando o catálogo ainda não tem marcas ou tags, vai direto para o campo de texto. Uma marca nova escrita igual a uma existente (qualquer caixa) usa a grafia existente.
- **Card "Quer uma loja mais personalizada?" na aba Aparência**: um prompt pronto, com o botão "Copiar prompt", para colar em uma ferramenta de IA (ChatGPT, Claude, Lovable, Cursor, v0...). Ela se conecta ao servidor MCP público da Ponteguai, lê o catálogo real da loja e gera um site que usa a API; depois é só publicar e cadastrar o endereço em «Endereço da loja (front externo)». O card avisa que, com front externo, a plataforma deixa de exibir a loja e ela não pode ter domínio personalizado, e que o design manual não é visto pelos compradores quando a loja já usa um front externo.
- **Variável opcional `STORE_MCP_URL`** (somente servidor, lida na execução): endereço público do servidor MCP (ex.: `https://mcp.ponteguai.com.br`). Sem ela, o painel deriva `https://mcp.<host>` de `NEXT_PUBLIC_STOREFRONT_URL` (sem o `www.`); sem vitrine pública, o prompt cita só o slug da loja.
- **Front externo e domínio próprio são excludentes**: a aba de domínios de uma loja com front externo mostra um aviso em vez do formulário, o texto do endereço explica que ele é o endereço da loja (a plataforma deixa de exibi-la e os e-mails ao comprador apontam para ela) e as recusas da API (endereço com domínio, domínio com endereço) aparecem em português. Requer a API 0.5.0.

### Removed

- **Estúdio de IA do design da loja**: saem o formulário, as propostas, o envio de imagens de referência (e a compressão no navegador), as ações e a chamada `POST /stores/:id/theme/suggest`, o campo `aiEnabled` e as mensagens de erro específicas. O editor manual, o "Design atual", a prévia e "Voltar ao padrão" continuam. Também saem o `maxDuration` de `stores/[id]/page.tsx` e o `serverActions.bodySizeLimit` de 4 MB de `next.config.ts` (só existiam para o estúdio).
- **Limite de geração de design nos planos e no uso**: `designRunsPerMonth` e `designRuns` deixam de existir em planos, cobrança, detalhe da empresa e "Uso de IA" da administração (sem a coluna e o total de gerações; o custo unitário passa a ser só por resposta). Requer a API sem o estúdio de IA.

## [0.3.0] - 2026-12-11

### Added

- **Monitoramento de erros com Sentry** (`@sentry/nextjs`, organização `ponteguai`, projeto `dashboard`), no mesmo padrão
  da API: servidor (Node.js e edge), navegador, `onRequestError` e as fronteiras de erro (`error.tsx`,
  `(dashboard)/error.tsx`, `admin/error.tsx`, `global-error.tsx`). Variáveis novas, todas opcionais e vazias por padrão
  (sem DSN tudo é *no-op*): `NEXT_PUBLIC_SENTRY_DSN` e `NEXT_PUBLIC_SENTRY_ENVIRONMENT` (um valor só para servidor, *edge* e navegador, lido no build),
  `SENTRY_TRACES_SAMPLE_RATE` (padrão 0) e `SENTRY_AUTH_TOKEN` (só no build, envia os
  *source maps*; sem ele o build não muda). A *release* é a versão do `package.json`. Privacidade (LGPD): sem dados
  pessoais por padrão, sem *session replay*; *cookies*, `Authorization`, corpos de requisição e *query strings* são
  removidos e e-mail, CPF/CNPJ, CEP, telefone e tokens são mascarados antes do envio; só o id do usuário (Clerk) e o id da
  empresa vão como identificação. Não são reportados `redirect`/`notFound`, requisições abortadas nem erros 4xx da API.
  A CSP passa a liberar no `connect-src` o host de ingestão derivado de `NEXT_PUBLIC_SENTRY_DSN` (sem `tunnelRoute`). O
  Dockerfile ganha os argumentos `NEXT_PUBLIC_SENTRY_DSN` e `NEXT_PUBLIC_SENTRY_ENVIRONMENT` e o segredo opcional
  `sentry_auth_token`.
- **Administração da plataforma (exige a API 0.4.0)**:
  - **Plano concedido**: no detalhe da empresa, conceder um plano sem Stripe (cortesia), com motivo e data de término
    opcional, ver o histórico e revogar; selo de origem do plano (Concedido / Assinatura / Padrão) na lista de empresas; na
    assinatura da própria empresa, aviso "Plano concedido pela plataforma até dd/mm/aaaa".
  - **Comunicados** (`/admin/announcements`): rascunho com assunto, mensagem e público (todas as empresas ativas, por plano
    ou empresas específicas), pré-visualização, envio de teste para você e envio confirmado com o número de empresas e
    e-mails, com progresso e falhas.
  - **Excluir empresa**: "Zona de perigo" no detalhe da empresa, só para empresas suspensas, com confirmação pelo nome
    exato, andamento por etapa e opção de retomar.
  - **Saúde da plataforma** (`/admin/health`): situação de cada integração (configurada, último sucesso, último erro),
    versões da API e do MCP, migrações, falhas de tarefas de IA e teste ao vivo do modelo de linguagem e do WhatsApp; a visão
    geral mostra um aviso quando a plataforma não está operacional.
  - **Canais de WhatsApp** (`/admin/channels`) de todas as empresas, com o motivo de atenção e filtros, e **Uso de IA**
    (`/admin/ai-usage`): consumo mensal por empresa com barra do limite do plano (destaque a partir de 80% e 100%) e custo
    estimado; a visão geral mostra quantos canais precisam de atenção.
  - **Busca global** (`/admin/search`, caixa no cabeçalho do admin): empresas, lojas (slug atual ou antigo), domínios e
    origens, membros (e-mail) e ids colados, com link para a empresa.
  - O detalhe da empresa passa a mostrar o uso real de agentes, respostas de IA e design (antes sempre 0; correção na API).
- **Ferramenta "Consultar catálogo" envia fotos**: a descrição passa a dizer que o agente também envia as fotos dos
  produtos quando o cliente pede (recurso da API 0.4.0, sem opção nova).
- **Modelo de instruções para agentes novos**: o campo «Instruções (prompt)» de um agente novo já vem preenchido com um
  modelo para quem não é técnico (tom de voz, sobre a loja, horário de atendimento, pagamento, entrega e prazos, trocas e
  devoluções, perguntas frequentes), com os trechos da loja entre colchetes. O formulário avisa quantos trechos entre
  colchetes ainda faltam preencher, e com o campo vazio o botão «Usar modelo de instruções» insere o modelo de novo
  (`AGENT_PROMPT_TEMPLATE`, `unfilledTemplateParts`). Agentes existentes não mudam.
- **Planos de assinatura na administração** (`/admin/plans`, item «Planos» do menu do admin): lista dos planos (ordem,
  status Ativo/Arquivado/Padrão, preço mensal, taxa em %, limites, dias de teste e assinantes), **Novo plano**
  (`/admin/plans/new`: chave, nome, descrição, preço mensal em reais ou um preço já existente no Stripe, taxa em percentual
  — «2» ou «1,5» —, os seis limites com a opção «Ilimitado», dias de teste e ordem; envia `Idempotency-Key`, reaproveitada
  em novas tentativas com os mesmos dados) e o **detalhe** (`/admin/plans/[id]`: edição dos campos, com o aviso de que a
  taxa vale a partir da próxima fatura de renovação; card «Preço mensal» com histórico de preços e assinantes por preço e
  «Novo preço» com confirmação — os assinantes atuais mantêm o preço antigo, e o aviso quando o portal do cliente do
  Stripe precisa ser atualizado à mão —; arquivar/reativar com confirmação). O plano padrão é editável, mas não tem preço,
  teste nem arquivamento. Sem Stripe configurado, a tela explica que só o plano padrão pode ser editado. Usa
  `/v1/admin/billing/plans` da API.

## [0.2.0] - 2026-12-11

### Changed

- **Agentes sem campos técnicos**: o formulário de criação e edição de agente não pede mais **modelo** nem
  **temperatura**, e a lista de agentes não mostra o modelo. Agentes novos usam os padrões da plataforma (modelo padrão,
  temperatura 0,3); a edição não envia esses campos, então valores já salvos (por exemplo, definidos pelo MCP) são
  mantidos. Removidos `AGENT_MODEL_RE`, `DEFAULT_TEMPERATURE` e `temperatureLabel`.

## [0.1.0] - 2026-12-09

### Changed

- **Casos que faltavam na revisão de formulários**: o formulário de produto segura o botão enquanto uma imagem está sendo enviada (também no Enter); os diálogos de criar/editar canal e de editar pedido não fecham com Esc, clique fora ou X enquanto o envio roda (`usePendingReport`); os filtros de Atividade e Auditoria (`FilterForm`) validam ID de empresa/entidade e o período antes de navegar e explicam o erro, em vez de o servidor descartar o filtro em silêncio.
- **Testes de componente**: `jsdom` e `@testing-library/react` entram como dependências de desenvolvimento; `src/components/forms/interactions.test.tsx` cobre validação antes do envio, botão ocupado, bloqueio do diálogo e os filtros.

- **Layout fixo**: o menu lateral e a barra superior do painel e da administração não rolam mais com a página; só a área de conteúdo rola (`h-dvh` no shell, contêiner de rolagem em volta do `<main>`). A pré-visualização fixa do editor de design usa `top-4`, já que a barra deixou de sobrepor o conteúdo.

- **Formulários e ações**: todo formulário valida no navegador, antes de enviar, com os mesmos schemas zod das Server Actions (mensagens em
  português por campo, foco no primeiro campo inválido, `aria-invalid`/`aria-describedby`); o hook é `useClientValidation` /
  `validateWith` (`components/forms/use-client-validation.ts`). Toda ação mostra carregamento (botão desabilitado com spinner, sem envio
  duplo, também em Enter e atalhos), inclusive filtros GET das listas (`SearchForm`, `FilterSubmitButton`), navegação por clique
  (`LinkPending` na barra lateral, abas e paginação), upload de imagens, geração e aplicação de designs, cópia e tentativas após erro.
  Confirmações usam o `ConfirmDialog` (agora com spinner), nunca `window.alert/confirm/prompt`; cancelar um envio também pede confirmação.

### Added

- **Busca de CEP nos formulários de endereço** (contrato da API: `GET /v1/public/postal-codes/{postalCode}`,
  `lookupPostalCode`): em novo pedido e no diálogo de edição do endereço do pedido, ao digitar os 8 dígitos do CEP
  o painel consulta a API pelo servidor (só usuários logados) e preenche rua, bairro, cidade e UF, sem sobrescrever o que
  foi digitado; ao trocar de CEP, valores preenchidos pelo CEP anterior são trocados ou limpos. O foco vai para o número.
  Mensagens acessíveis "Buscando CEP…" e "CEP não encontrado: preencha o endereço."; se o serviço estiver fora do ar, o
  endereço continua sendo digitado normalmente.
- **SKU opcional ao criar produto**: deixado em branco, o campo não é enviado e a API gera um código a partir do nome
  (ex.: `DIOR-SAUVAGE-EAU-7K3F`), exibido na página do produto após salvar. Na edição o SKU continua obrigatório.
- **Marca e tags de produto** (contrato da API: `brand` e `tags` no produto, filtros `brand`/`tag` em `GET /v1/products`,
  `GET /v1/products/facets`). O formulário de produto ganhou **«Marca»** (com as marcas já usadas como sugestão, para manter a mesma
  grafia) e **«Tags»** (separadas por vírgula; guardadas em minúsculas, sem repetição, até 20 de até 40 caracteres; as tags mais usadas
  aparecem como botões para adicionar com um clique). A lista de produtos mostra a marca ao lado do SKU e até três tags por linha, a busca
  também encontra pela marca e há filtros por marca e por tag (várias tags separadas por vírgula exigem todas) na URL (`?brand=&tag=`).
  Uma API anterior, sem esses campos, é lida como "sem marca e sem tags" e sem sugestões.

- **Limites de plano ampliados** (contrato da API: `limits` com `stores`, `members`, `channels`, `agents`, `aiRepliesPerMonth` e
  `designRunsPerMonth`, sempre as seis chaves, `null` = ilimitado; `usage` com `channels`, `agents`, `aiReplies` e `designRuns`; `monthlyPeriod`).
  `/settings/billing` mostra o uso de cada dimensão (com a data de renovação dos contadores mensais e aviso/upgrade ao atingir o limite) e os
  seis limites nos cards dos planos; o detalhe da empresa no admin mostra as seis linhas de uso. As mensagens `plan_limit_reached` da API (canal,
  agente, geração de design etc.) agora aparecem em pt-BR com o nome do plano e o número permitido, com o link de upgrade. O painel não tem
  tela para criar/editar planos (isso é feito pela API de admin), então não há formulário a ajustar.

- **Automação de releases**: `release-pr.yml` abre/atualiza o PR `dev` → `main` a partir da entrada do topo deste arquivo, `release.yml` cria a tag `vX.Y.Z` e a release no GitHub quando o `package.json` muda na `main`, e `scripts/check-release.mjs` (também o job "Version & CHANGELOG" do CI em PRs para `main`) falha se `package.json`, a entrada do topo e as tags divergirem. `.github/copilot-instructions.md` documenta as convenções.
- **Testes end-to-end do painel em `e2e/`** (Playwright): rodam contra a API real do repositório `ponteguai-api` (`pnpm e2e:backend:up`, `pnpm e2e`); precisam de uma instância de desenvolvimento do Clerk e, sem ela, são ignorados. Substituem o repositório `ponteguai-e2e`.
- **Modo de teste da loja** (contrato da API: `mode` nas credenciais, `paymentsMode` nas lojas, `isTest` nos pedidos, `?test=all|exclude|only`,
  `orders.testOrders` no resumo, `paymentsMode`/`testOrders` e `orders.testLast7d` no admin). Uma loja cuja chave do Pagar.me começa com
  `sk_test_` está em modo de teste: os pedidos dela são de teste, não entram no faturamento nem na taxa da plataforma.
  - **Aba Pagamentos**: selo "Chave de teste (sandbox)" (âmbar) ou "Chave de produção" (verde) ao lado de "Configurado", explicação do que muda em
    modo de teste, a regra do prefixo `sk_test_` e, ao salvar uma chave, o modo detectado com aviso claro nas trocas teste → produção ("a partir de
    agora os pedidos serão reais"; os de teste antigos continuam teste) e produção → teste ("pedidos novos serão de teste e não entram no faturamento").
  - **Loja**: selo "Modo de teste" no cabeçalho e na lista de lojas, faixa persistente na página da loja e o aviso forte "Esta loja ainda usa chave de
    teste: compras reais não serão cobradas" quando a loja está ativa e pode ser aberta por compradores (domínio próprio ativo ou endereço da
    plataforma configurado).
  - **Início**: receita e contagens por status só de pedidos reais, com a linha "N pedidos de teste não incluídos" ligada a `/orders?test=only`.
  - **Pedidos**: selo "Teste" nas linhas (lista, início e página do cliente), filtro "Pedidos: todos / só reais / só de teste" na URL (`?test=`, padrão
    todos; mantém busca, filtros, paginação e `X-Total-Count`); no pedido, faixa "Pedido de teste: pagamento sandbox, não entra no faturamento" e o
    diálogo de reembolso com o texto de sandbox.
  - **Admin**: selo do modo e pedidos de teste por loja e no total do detalhe da empresa; linha de pedidos de teste (7 dias) na visão geral.
  - **Atividade**: o campo `mode` de "Credenciais do Pagar.me salvas" aparece como "Modo da chave" (Teste (sandbox) → Produção).
- `src/lib/api/normalize.ts`: leitura tolerante dos campos novos (ausentes numa API antiga = sem modo de teste; presentes e inválidos =
  erro `invalid_response`, nunca "ao vivo" por engano).
- Teste de contrato: passos "store test mode" (chave de teste/produção, aviso de troca, checkout público pelo Pagar.me falso → `isTest`, filtros
  `?test=`, 400 para outro valor, resumo sem o pedido de teste, reembolso de pedido de teste, pedidos manuais sempre reais, histórico preservado) e
  `POST /paymentlinks` no Pagar.me falso.

- **Implantação na Vercel**: `vercel.json` (`framework: nextjs`, função em `gru1`, São Paulo), seção "Deploying on Vercel" no
  README (diretório raiz, variáveis de build x execução, domínio `app.ponteguai.com.br`, requisitos do Clerk em produção e
  `CLERK_AUTHORIZED_PARTIES` da API, limite de 4,5 MB, plano Pro) e `.vercel` no `.gitignore`. O Docker continua como alternativa.
- Teste de contrato dos domínios com o formato novo (listar/criar/verificar no adaptador `development` da API).
- **Acesso por IA** (`/settings/ai-access`, só proprietário; `GET/PATCH /v1/tenants/:id/ai-access`, permissão
  `ai_access:manage`, que o administrador não tem): interruptor "Permitir que assistentes de IA acessem esta empresa"
  com explicação (o que a IA pode e nunca pode fazer, permissões de quem entra, registro em "Atividade", dados pessoais
  de compradores), confirmação ao ligar e ao desligar, estado sempre vindo do servidor e erros mapeados por ação
  (403, 409, conta suspensa). Sem `mcp.available`, a tela só avisa "não disponível neste ambiente".
- **Conectar IA** (`/settings/connect-ai`, no menu só com o acesso ligado): endereço MCP (`mcp.url`) com botão copiar,
  passo a passo para Claude, Cursor, VS Code e `mcp-remote` (não testado), o que se vê no login, como desconectar,
  exemplos de pedidos e dicas de segurança.
- **Atividade**: tipo de ator `mcp` com selo "IA" e o rótulo `<e-mail mascarado> via <cliente>`, opção "IA" nos filtros
  (também em `/admin/audit`) e rótulos para `tenant.ai_access_changed` e o campo `aiAccessEnabled`.
- Teste de contrato: `ai-access` (padrão desligado, ida e volta persistida, 400/404, auditoria antes/depois, só o
  proprietário: não-membro e administrador/operador/suporte recebem 403) e entrada de auditoria `mcp`.
- **Reembolsos pendentes** no admin (`/admin/refunds`, `GET /v1/admin/refunds` com `X-Total-Count` e `resolvable`;
  `POST /v1/admin/refunds/:id/resolve`): fila paginada, diálogo de resolução (resultado + observação obrigatória, aviso
  "verifique no painel da Pagar.me", confirmação, replay/409/422 mapeados) e link no detalhe da empresa.
- Tela de conta suspensa mostra o **motivo** e a **data** (`error.details` do 403 `tenant_suspended`, `ApiError.details`).
- Teste de contrato: fila e resolução de reembolsos pendentes (envelhecimento opcional por SQL), formato novo de
  auditoria, `refundedCents` na lista de pedidos, 422 de evento futuro e motivo/data da suspensão.
- **Reembolsos** no detalhe do pedido (`POST/GET /v1/orders/:id/refunds`): botão "Reembolsar" (só `orders:refund`:
  proprietário/administrador), diálogo com valor total/parcial, motivo, observação, confirmação irreversível e resultado;
  `Idempotency-Key` estável por tentativa; caminho "registrar reembolso manual" após `refund_not_supported`; histórico,
  pago / reembolsado / líquido, selos `Reembolsado em parte` / `Reembolsado`; selo na lista de pedidos quando a API
  informa `refundedCents`.
- Configuração da loja "Avisar o comprador por e-mail quando houver reembolso" (`notifyBuyersOnRefund`).
- **Transportadoras** (`GET /v1/carriers`): seletor, normalização e conferência do código de rastreio com "Usar mesmo
  assim" (`force`), link "Rastrear" (`trackingUrl`) e **linha do tempo do envio** com formulário de evento manual.
- **Atividade** (`/activity`, `audit:read`): log de auditoria com filtros, total/paginação, ações em pt-BR, alterações
  expansíveis, link para a entidade e **exportação CSV** em *streaming* pelo servidor do painel (`X-Export-Truncated`).
- **Conta suspensa** (`tenant_suspended`): tela de bloqueio (e aviso em `/settings/billing`) sem laços de erro; o
  `src/proxy.ts` passa o caminho como `x-pathname`.
- **Administração da plataforma** (`/admin`, `PLATFORM_ADMIN_USER_IDS` na API): visão geral, empresas, detalhe com
  suspender/reativar, auditoria, tarefas de IA (reenfileirar), domínios e faturas de taxa; acesso verificado no servidor
  (404 para quem não é admin) e sem `x-tenant-id`.
- Teste de contrato: reembolsos (manual e pelo gateway com um **Pagar.me falso** em `src/test/integration/fake-pagarme.ts`
  + `redirect-fetch.mjs`), transportadoras/linha do tempo, auditoria + CSV, administração e suspensão.

- Listas de produtos, clientes, pedidos, conversas e pedidos sob consulta mostram o **total real** (`X-Total-Count`):
  "Mostrando X–Y de N", "Página P de T", Anterior/Próxima com estados desabilitados, tamanho da página (10/25/50/100) e
  retorno à última página quando a atual deixou de existir. Sem o cabeçalho, a tela volta ao cálculo pela linha extra.
  `apiFetchPage` devolve `{ items, total }`.
- **Envio de imagens**: componente `ImageUploader` (arrastar e soltar, seletor, validação no cliente, progresso, cancelar,
  reordenar/remover) nos produtos e no logo da loja; ticket pela Server Action `requestUploadTicketAction` e PUT direto do
  navegador ao armazenamento. A URL manual continua como opção avançada. Nova variável opcional de build
  `NEXT_PUBLIC_STORAGE_ORIGIN` (CSP `connect-src`/`img-src`, `.env.example`, Dockerfile).
- Mensagens em pt-BR para 429 (com `Retry-After`) e 503, e para os erros de imagem da API.
- Configuração da loja **"Avisar o comprador por e-mail quando o envio mudar de status"** (`notifyBuyersOnShipment`).
- Teste de contrato: totais, ticket e PUT contra a API real (`STORAGE_PROVIDER=local`), 429 opcional e o novo campo da loja.
- Cobertura de testes (`pnpm test:coverage`: texto, `lcov` e HTML em `coverage/`, ignorado pelo git) com limites mínimos
  no `vitest.config.mts`.
- CI no GitHub Actions (`quality`: typecheck, lint, testes com cobertura e build; `docker`: build da imagem e teste de
  fumaça), CodeQL, Dependabot (npm, GitHub Actions e Docker) e modelo de pull request.
- `Dockerfile` multi-stage (saída `standalone` do Next.js, usuário não-root, `HEALTHCHECK`) e `.dockerignore`.
- Rota `GET /api/health` (sem autenticação, fora do middleware do Clerk) para probes de liveness.
- Cabeçalhos de segurança centralizados em `src/lib/security/headers.ts`: CSP com a origem da vitrine
  (`NEXT_PUBLIC_STOREFRONT_URL` / `NEXT_PUBLIC_STOREFRONT_SUBDOMAIN_DOMAIN`), HSTS, `Permissions-Policy` ampliada e
  `Cross-Origin-Opener-Policy`.
- `SECURITY.md` e este `CHANGELOG.md`.
- Campos `license`, `engines` e `packageManager` no `package.json`.

### Changed

- O campo "Modelo" do agente de WhatsApp agora sugere `openai/gpt-4o-mini`: com o Vercel AI Gateway (padrão da plataforma) os modelos têm o formato `provedor/modelo`.
- O teste de contrato usa chaves `sk_live_...` (formato de produção) nos passos de reembolso pelo gateway: uma chave `sk_test_` colocaria a loja em modo de teste.
- Receita, "Aguardando envio" e "Pedidos por status" do início passam a ser **só de pedidos reais** (a API não conta mais os de teste neles).
- A lista de pedidos usa o `refundedCents` que a API agora devolve (selo e líquido); o campo passou a ser obrigatório no tipo
  `OrderSummary`, mantendo tolerância a uma API antiga.
- **Atividade**: o diff segue o novo formato de `changes` (`{ campo: { before?, after?, truncated? } }` + `redactedFields`):
  tabela Campo / Antes / Depois, criações só "Depois", exclusões só "Antes", marcador "valor truncado" e
  "Campos alterados (valores não registrados)". O formato antigo (`previousX`, `fields`) deixou de ser interpretado.
- Evento manual de envio no futuro: o 422 `business_rule_violation` aparece no campo da data.
- `src/proxy.ts` devolve a resposta do Next com o cabeçalho de requisição `x-pathname` (usado pelo layout para a conta suspensa).
- Permissões `orders:refund` e `audit:read` (proprietário e administrador); operador e suporte não mudam.
- Formulário de envio: a transportadora vem do catálogo da API; o campo de texto livre vira "Outra".
- `lib/api` `list()` de produtos, clientes, pedidos, conversas e pedidos sob consulta passa a retornar `Page<T>`
  (`{ items, total }`) em vez de um array; `Pagination` recebe o `PageInfo` calculado por `buildPageInfo`.
- Imagens: o painel aceita, só em desenvolvimento, URLs `http://localhost` (onde o armazenamento local da API serve os
  arquivos); em produção continua exigindo https.
- Os links de acompanhamento e a prévia do estúdio passam a ler `process.env.NEXT_PUBLIC_*` literalmente, para o Next
  embutir os valores no build (antes, em um contêiner sem essas variáveis em tempo de execução, eles eram ignorados).
- A prévia da aba Aparência passa a usar o endereço da plataforma (subdomínio ou caminho) quando configurado, e só usa o
  domínio próprio da loja como alternativa; é a origem liberada no `frame-src` da CSP.
- `frame-src` deixa de aceitar qualquer origem `https:` quando a vitrine está configurada.
- `API_URL` e `NEXT_PUBLIC_APP_URL` vazios agora caem nos valores padrão (antes quebravam o build/execução).
- **Domínios próprios na Vercel** (a API passou a usar a API de domínios da Vercel; Cloudflare for SaaS saiu): `StoreDomain`
  agora é `{ tenantId, statusReason, provider: vercel|development, dnsInstructions: [{ type: CNAME|A|TXT, host, value,
  purpose }] }` (sem `dnsRecords`/`lastError`). A aba Domínios mostra o passo a passo em pt-BR (registros agrupados numa
  tabela acessível com copiar por valor; TXT de posse primeiro; explicação de domínio raiz x subdomínio; propagação; dica
  quando fica pendente por mais de 1 hora), o botão **Verificar** com selos pendente/ativo/falhou e o `statusReason`
  traduzido (lib `lib/domain/custom-domains.ts`). Erros mapeados: domínios próprios desligados (422), hostname recusado
  (no campo), 429 do provedor com `Retry-After`, 409 e 502. Os domínios existentes voltam a `pending` (migração `0023` da
  API): os tenants precisam atualizar o DNS e clicar em Verificar.
- **Imagens do estúdio de IA**: reduzidas no navegador a no máximo 1600 px e recodificadas em JPEG com qualidade decrescente
  até caberem em **3,5 MB** no total (antes: 1280 px, alvo de 400 KB, até 1,5 MB cada, com corpo de até 8 MB). Mostra
  "original → final" e o total, aceita arquivos de até 20 MB (também colados), recusa HEIC/HEIF com instrução, e
  `serverActions.bodySizeLimit` caiu de `8mb` para `4mb` (a Vercel recusa corpos acima de 4,5 MB).
- `next.config.ts`: `output: 'standalone'` só fora da Vercel (`VERCEL=1` mantém o padrão); o build do Docker não muda.
- `stores/[id]/page.tsx` declara `maxDuration = 120` (a geração de design espera até 2 min).

### Removed

- **Lojas em subdomínio da plataforma** (`<slug>.<domínio>`) e a variável `NEXT_PUBLIC_STOREFRONT_SUBDOMAIN_DOMAIN`
  (código, `.env.example`, Dockerfile, README, testes e a entrada `https://*.<domínio>` do `frame-src` da CSP). O endereço
  público de uma loja é só `NEXT_PUBLIC_STOREFRONT_URL/<slug>` (modo caminho) ou o domínio próprio ativo dela; o link de
  acompanhamento, a prévia da aba Aparência e as telas de lojas/domínios usam esses endereços.

