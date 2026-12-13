import { MEDIA_ORIGIN, placeOrder, solidPng, type StackState } from '../harness.js';
import { env, expect, runId, test } from '../fixtures/index.js';
import { serveMedia } from '../fixtures/media.js';

// These specs sign in through Clerk, so they need a Clerk development instance (see README). Without it they are skipped.
test.skip(!env.enabled, env.enabled ? '' : `Clerk is not configured: ${env.reason}`);

// One Clerk test user owns everything: run the flows in order and one at a time
test.describe.configure({ mode: 'serial' });

const suffix = runId();
const store = { name: `Loja E2E ${suffix}`, slug: `e2e-${suffix}` };
const product = { sku: `E2E-${suffix}`.toUpperCase(), name: `Fone E2E ${suffix}`, price: '99,90', description: 'Criado pelo teste e2e do painel.' };

// What the storefront renders comes from the public API: the dashboard's e2e checks that contract instead of running the storefront
const publicProducts = async (stack: StackState, slug: string) =>
  (await (await fetch(`${stack.urls.api}/v1/public/stores/${slug}/products`)).json()) as { id: string; name: string; priceCents: number; imageUrls: string[] }[];

const publicOrder = async (stack: StackState, token: string) =>
  (await (await fetch(`${stack.urls.api}/v1/public/orders/${token}`)).json()) as {
    shipments: { status: string; carrier: string | null; trackingCode: string | null }[];
    refund: { status: string; refundedCents: number } | null;
  };

test.describe('dashboard', () => {
  test('signs in with Clerk and lands on the home page', async ({ app, page }) => {
    await expect(app.heading('Início')).toBeVisible();
    await expect(app.nav().getByRole('link', { name: 'Lojas' })).toBeVisible();
    await expect(page).toHaveURL('/');
  });

  test('creates a store, refuses a duplicate address and lists it', async ({ app, page }) => {
    const created = await app.createStore(store.name, store.slug);
    expect(created.slug).toBe(store.slug);

    await page.goto('/stores');
    await page.getByLabel('Nome da loja').fill('Outra loja');
    await page.getByLabel('Endereço da loja (slug)').fill(store.slug);
    await page.getByRole('button', { name: 'Criar loja' }).click();
    await expect(page.getByText('Esse endereço da loja (slug) já está em uso. Escolha outro.').first()).toBeVisible();

    await expect(page.getByRole('table', { name: 'Lojas' }).getByRole('link', { name: store.name })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Lojas' })).toContainText(`/${store.slug}`);
  });

  test('adds a product and publishes it in the store', async ({ app, stack }) => {
    await app.createProduct(product);
    await app.publishInStore(store.name);

    // The public catalog (what the storefront sells from) lists what was just published
    await expect
      .poll(async () => (await publicProducts(stack, store.slug)).find((item) => item.name === product.name)?.priceCents, { timeout: 45_000 })
      .toBe(9990);
  });

  test('uploads a product photo with the image uploader and the public catalog serves it', async ({ app, page, stack }) => {
    test.slow();
    // The browser PUTs to https://media.e2e.test (see MEDIA_ORIGIN in ponteguai-api/e2e); the test answers it from the API's local storage
    await serveMedia(page);
    const photo = { name: 'foto-e2e.png', mimeType: 'image/png', buffer: solidPng(96, 96, [200, 30, 60]) };
    const name = `Vaso com foto ${suffix}`;

    await page.goto('/products/new');
    await page.getByLabel('SKU').fill(`FOTO-${suffix}`.toUpperCase());
    await page.getByLabel('Nome', { exact: true }).fill(name);
    await page.getByLabel('Preço de varejo').fill('45,90');
    const uploader = page.getByRole('group', { name: 'Imagens do produto' });
    await uploader.locator('input[type="file"]').setInputFiles(photo);
    // Progress goes away and a thumbnail from the storage origin appears as the main image
    await expect(uploader.getByRole('progressbar')).toHaveCount(0, { timeout: 30_000 });
    await expect(uploader.getByRole('listitem').filter({ hasText: 'Principal' }).locator('img')).toHaveAttribute('src', new RegExp(`^${MEDIA_ORIGIN}/`));
    await page.getByRole('button', { name: 'Criar produto' }).click();
    await page.waitForURL(/\/products\/[0-9a-f-]{36}$/);
    await app.publishInStore(store.name);

    await expect
      .poll(async () => (await publicProducts(stack, store.slug)).find((item) => item.name === name)?.imageUrls[0] ?? '', { timeout: 45_000 })
      .toMatch(new RegExp(`^${MEDIA_ORIGIN}/`));
  });

  test('lists products in pages: totals, page size, previous/next and an out-of-range page', async ({ app, page }) => {
    test.slow();
    // Eleven products with a unique prefix: two pages at 10 per page, whatever else the tenant has
    const prefix = `Paginado ${suffix}`;
    for (let index = 1; index <= 11; index += 1) {
      await app.createProduct({ sku: `PG-${suffix}-${index}`.toUpperCase(), name: `${prefix} ${String(index).padStart(2, '0')}`, price: '10,00' });
    }

    const list = `/products?q=${encodeURIComponent(prefix)}&pageSize=10`;
    await page.goto(list);
    const pager = page.getByRole('navigation', { name: 'Paginação' });
    await expect(pager.getByText('Mostrando 1–10 de 11')).toBeVisible();
    await expect(pager.getByText('Página 1 de 2')).toBeVisible();
    await pager.getByRole('link', { name: 'Próxima' }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(pager.getByText('Mostrando 11 de 11')).toBeVisible();
    await expect(pager.getByText('Página 2 de 2')).toBeVisible();
    await pager.getByRole('link', { name: 'Anterior' }).click();
    await expect(pager.getByText('Mostrando 1–10 de 11')).toBeVisible();

    await page.goto(`${list}&page=9`);
    await expect(page.getByText('Nenhum resultado nesta página')).toBeVisible();
    await page.getByRole('link', { name: 'Ir para a última página' }).click();
    await expect(pager.getByText('Mostrando 11 de 11')).toBeVisible();
  });

  test('shows an order placed in the storefront and lets staff pay it, ship it and set the tracking code', async ({ app, page, stack }) => {
    // The buyer: through the public checkout API, exactly what the storefront does
    const slug = store.slug;
    const [first] = (await (await fetch(`${stack.urls.api}/v1/public/stores/${slug}/products`)).json()) as { id: string }[];
    const order = await placeOrder(stack, slug, [{ productId: first!.id, quantity: 2 }], { name: 'Maria Compradora' });

    // Staff: see it in the list and open it
    await page.goto('/orders');
    await expect(page.getByRole('table', { name: 'Pedidos' })).toContainText(`#${order.reference}`);
    await expect(app.orderRow(order.reference)).toContainText('Maria Compradora');
    await app.openOrder(order.reference);
    await expect(page.getByText('Aguardando pagamento').first()).toBeVisible();
    await expect(page.getByText('R$ 199,80').first()).toBeVisible();

    // Mark as paid (shipments are only possible after payment)
    await page.getByRole('button', { name: 'Marcar como pago' }).click();
    await app.confirmDialog('Marcar como pago');
    await expect(page.getByText('Aguardando pagamento')).toHaveCount(0);

    // Create a shipment with everything that is left
    await page.getByRole('button', { name: 'Novo envio' }).click();
    await page.getByRole('button', { name: 'Enviar tudo que resta' }).click();
    await page.getByLabel('Transportadora').fill('Correios');
    await page.getByRole('button', { name: 'Criar envio' }).click();
    await expect(app.toast('Envio criado.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Envio 1' })).toBeVisible();

    // Update the shipment: tracking code and status
    await page.getByText('Editar envio / atualizar status').click();
    const form = page.getByRole('form', { name: 'Editar envio' });
    await form.getByLabel('Código de rastreio').fill('BR123456789XX');
    await form.getByLabel('Status do envio').selectOption({ label: 'Postado' });
    await form.getByRole('button', { name: 'Salvar envio' }).click();
    await expect(app.toast('Envio atualizado.')).toBeVisible();
    await expect(page.getByText('BR123456789XX')).toBeVisible();

    // The buyer sees it on the public order (what the storefront's tracking page renders)
    await expect
      .poll(async () => (await publicOrder(stack, order.token)).shipments[0], { timeout: 15_000 })
      .toMatchObject({ carrier: 'Correios', trackingCode: 'BR123456789XX', status: 'posted' });
  });

  test('refunds part of a paid order by hand through the refund dialog and the order shows it', async ({ app, page, stack }) => {
    const [first] = (await (await fetch(`${stack.urls.api}/v1/public/stores/${store.slug}/products`)).json()) as { id: string }[];
    const order = await placeOrder(stack, store.slug, [{ productId: first!.id, quantity: 1 }], { name: 'Joana Reembolso' });
    await app.openOrder(order.reference);
    await page.getByRole('button', { name: 'Marcar como pago' }).click();
    await app.confirmDialog('Marcar como pago');
    await expect(page.getByText('Aguardando pagamento')).toHaveCount(0);

    // Paid by hand: there is no gateway charge, so the refund is registered manually (partial, R$ 1,00)
    await page.getByRole('button', { name: 'Reembolsar' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: `Reembolsar o pedido #${order.reference}` })).toBeVisible();
    await dialog.getByRole('radio', { name: 'Valor parcial' }).check();
    await dialog.getByLabel('Valor a reembolsar').fill('1,00');
    await dialog.getByLabel('Motivo').selectOption({ index: 0 });
    await dialog.getByLabel('Observação (opcional)').fill(`e2e ${suffix}`);
    await dialog.getByRole('checkbox', { name: /Registrar reembolso manual/ }).check();
    await dialog.getByRole('button', { name: 'Continuar' }).click();

    // The confirmation is explicit: the button stays disabled until the checkbox is ticked
    await expect(dialog.getByRole('heading', { name: /Registrar reembolso manual de R\$\s1,00\?/ })).toBeVisible();
    const confirm = dialog.getByRole('button', { name: 'Registrar reembolso', exact: true });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole('checkbox', { name: /Confirmo que o dinheiro/ }).check();
    await confirm.click();
    await expect(dialog.getByRole('heading', { name: 'Reembolso enviado' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Fechar' }).click();

    const card = page.getByRole('list', { name: 'Histórico de reembolsos' });
    await expect(card.getByRole('listitem')).toHaveCount(1);
    await expect(card).toContainText(/R\$\s1,00/);
    await expect(card).toContainText(`e2e ${suffix}`);
    await expect(page.getByText('Reembolsado em parte')).toBeVisible();

    // The buyer sees the partial refund on the public order (what the storefront's tracking page renders)
    await expect.poll(async () => (await publicOrder(stack, order.token)).refund, { timeout: 15_000 }).toMatchObject({ status: 'partial', refundedCents: 100 });
  });

  test('store test mode: a sandbox key shows the mode badge, test orders carry the "Teste" badge and the orders filter separates them', async ({ app, page, stack }) => {
    const openPayments = async () => {
      await page.goto('/stores');
      await page.getByRole('table', { name: 'Lojas' }).getByRole('link', { name: store.name }).click();
      await page.waitForURL(/\/stores\/[0-9a-f-]{36}$/);
      await page.getByRole('navigation', { name: 'Seções da loja' }).getByRole('link', { name: 'Pagamentos' }).click();
      await expect(page).toHaveURL(/tab=payments/);
    };
    const saveKey = async (secretKey: string) => {
      await page.getByLabel('Chave secreta').fill(secretKey);
      await page.getByRole('button', { name: 'Salvar credenciais' }).click();
      await expect(app.toast('Credenciais salvas.')).toBeVisible();
    };

    // A sandbox key (sk_test_): "Pagamentos" says so, and the store carries the persistent "Modo de teste" badge
    await openPayments();
    await saveKey(stack.pagarme.testSecretKey);
    await expect(page.getByText('Chave de teste (sandbox)')).toBeVisible();
    await expect(page.getByText('Esta loja está em modo de teste')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Modo de teste', { exact: true }).first()).toBeVisible();

    // An order placed now is a test order: "Teste" badge in the list and on the order page
    const [first] = (await (await fetch(`${stack.urls.api}/v1/public/stores/${store.slug}/products`)).json()) as { id: string }[];
    const order = await placeOrder(stack, store.slug, [{ productId: first!.id, quantity: 1 }], { name: 'Teresa Teste' });
    expect(order.isTest).toBe(true);
    await page.goto('/orders');
    await expect(app.orderRow(order.reference)).toContainText('Teste');

    // The filter "Pedidos: todos / só reais / só de teste"
    const filter = async (label: string) => {
      await page.goto('/orders');
      await page.getByLabel('Pedidos reais ou de teste').selectOption({ label });
      await page.getByRole('button', { name: 'Filtrar' }).click();
    };
    await filter('Pedidos: só de teste');
    await expect(page).toHaveURL(/test=only/);
    await expect(app.orderRow(order.reference)).toBeVisible();
    await expect(page.getByRole('table', { name: 'Pedidos' }).getByText('Teste', { exact: true }).first()).toBeVisible();
    await filter('Pedidos: só reais');
    await expect(page).toHaveURL(/test=exclude/);
    await expect(app.orderRow(order.reference)).toHaveCount(0);
    await expect(page.getByRole('table', { name: 'Pedidos' })).not.toContainText(`#${order.reference}`);
    await filter('Pedidos: todos');
    await expect(app.orderRow(order.reference)).toBeVisible();

    await app.openOrder(order.reference);
    await expect(page.getByText('Teste', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('A loja estava em modo de teste quando este pedido foi feito')).toBeVisible();

    // Back to a live key: the badge goes away, the dashboard warns about the change, and the old order keeps its "Teste" badge
    await openPayments();
    await saveKey(stack.pagarme.secretKey);
    await expect(page.getByText('Atenção: a loja saiu do modo de teste e agora usa a chave de produção')).toBeVisible();
    await expect(page.getByText('Chave de produção')).toBeVisible();
    await page.goto('/orders');
    await expect(app.orderRow(order.reference)).toContainText('Teste');
  });

  test('shows the activity trail (Atividade): filters, before/after details and the CSV export', async ({ app }) => {
    const { page } = app;
    await page.goto('/activity');
    await expect(page.getByRole('heading', { level: 1, name: 'Atividade' })).toBeVisible();
    const trail = page.getByRole('list', { name: 'Atividade' });
    await expect(trail.getByRole('listitem').first()).toBeVisible();
    // This run created a store, products and a refund: all of it is in the trail
    await expect(trail).toContainText('Reembolso');

    await page.getByRole('search', { name: 'Filtrar atividade' }).getByLabel('Tipo de ação').selectOption({ label: 'Reembolsos' });
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page).toHaveURL(/action=order\.refund\./);
    const refunds = page.getByRole('list', { name: 'Atividade' }).getByRole('listitem');
    await expect(refunds.first()).toContainText('Reembolso');
    await expect(page.getByRole('list', { name: 'Atividade' })).not.toContainText('Produto criado');

    // Details expand to the technical action and the recorded changes
    await refunds.first().getByText(/Ver detalhes/).click();
    await expect(refunds.first().getByText('order.refund.')).toBeVisible();

    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar CSV' }).click();
    expect((await download).suggestedFilename()).toMatch(/\.csv$/);
    await expect(page.getByText('Arquivo gerado.')).toBeVisible();

    await page.getByRole('link', { name: 'Limpar' }).click();
    await expect(page).toHaveURL(/\/activity$/);
  });

  test('has no back-office for a regular company member', async ({ app }) => {
    const { page } = app;
    test.skip(Boolean(process.env.E2E_CLERK_USER_IS_ADMIN), 'E2E_CLERK_USER_IS_ADMIN says the test user is a platform admin');
    await page.goto('/admin');
    await expect(page.getByRole('navigation', { name: 'Seções da administração' })).toHaveCount(0);
  });

  test.describe('platform admin (back-office)', () => {
    test.skip(!process.env.E2E_CLERK_USER_IS_ADMIN, 'Set E2E_CLERK_USER_IS_ADMIN=1 once the test user has publicMetadata.role = "admin" in Clerk');

    test('walks the back-office sections', async ({ app }) => {
      const { page } = app;
      await page.goto('/admin');
      await expect(page.getByRole('heading', { level: 1, name: 'Visão geral' })).toBeVisible();
      const nav = page.getByRole('navigation', { name: 'Seções da administração' });
      for (const section of ['Empresas', 'Auditoria', 'Tarefas de IA', 'Reembolsos pendentes', 'Domínios', 'Taxas de cobrança', 'Planos']) {
        await nav.getByRole('link', { name: section }).click();
        await expect(page.getByRole('heading', { level: 1, name: section })).toBeVisible();
      }
    });

    test('finds the test company, opens it and offers suspension (without suspending)', async ({ app }) => {
      const { page } = app;
      await page.goto('/admin/tenants');
      await page.getByRole('search', { name: 'Filtrar empresas' }).getByLabel('Nome da empresa').fill('E2E');
      await page.getByRole('button', { name: 'Filtrar' }).click();
      await page.getByRole('table', { name: 'Empresas' }).getByRole('link').first().click();
      await expect(page.getByRole('button', { name: 'Suspender empresa' })).toBeVisible();
      // Each store shows its payments mode (the e2e store was left live by the test-mode step above)
      await expect(page.getByText(/^(Modo de teste|Produção|Sem pagamento)$/).first()).toBeVisible();

      // The dialog asks for a reason before anything happens
      await page.getByRole('button', { name: 'Suspender empresa' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: /Continuar|Suspender/ }).first().click();
      await expect(dialog.getByRole('alert').or(dialog.getByText(/motivo/i)).first()).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('heading', { name: 'Empresa suspensa' })).toHaveCount(0);
    });

    test('lists pending refunds and the cross-company audit', async ({ app }) => {
      const { page } = app;
      await page.goto('/admin/refunds?status=pending');
      await expect(page.getByRole('heading', { level: 1, name: 'Reembolsos pendentes' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Situação dos reembolsos' })).toBeVisible();
      await page.goto('/admin/audit');
      await expect(page.getByRole('heading', { level: 1, name: 'Auditoria' })).toBeVisible();
      await expect(page.getByRole('list', { name: 'Atividade' }).getByRole('listitem').first()).toBeVisible();
    });
  });

  test('adds a custom domain, shows its DNS instructions table, activates it with "Verificar" and removes it', async ({ app, page }) => {
    // The dashboard's API instance has no Vercel settings (development domain provider): adding leaves the domain pending
    // with a CNAME instruction, and verifying activates it. Against Vercel the same table lists the real records.
    const hostname = `loja-${suffix}.e2e-lojas.com.br`;
    await page.goto('/stores');
    await page.getByRole('link', { name: store.name }).click();
    await page.getByRole('navigation', { name: 'Seções da loja' }).getByRole('link', { name: 'Aparência' }).click();
    // The custom domain section starts collapsed while the store has no domain
    await page.getByText('Domínio próprio', { exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Domínios personalizados' })).toBeVisible();

    await page.getByLabel('Domínio', { exact: true }).fill(hostname);
    await page.getByRole('button', { name: 'Adicionar domínio' }).click();

    const item = page.getByRole('listitem').filter({ hasText: hostname });
    const dnsTable = item.getByRole('table', { name: `Registros DNS para ${hostname}` });
    await expect(dnsTable).toBeVisible();
    await expect(item.getByRole('heading', { name: 'Aponte o domínio para a loja' })).toBeVisible();
    await expect(dnsTable.getByRole('columnheader', { name: 'Tipo' })).toBeVisible();
    await expect(dnsTable.getByRole('row').filter({ hasText: 'CNAME' })).toContainText(hostname);

    await item.getByRole('button', { name: 'Verificar' }).click();
    await expect(app.toast('Domínio verificado e ativo.')).toBeVisible();
    await item.getByText('Ver registros DNS').click();
    await expect(dnsTable).toBeVisible();

    await item.getByRole('button', { name: 'Remover' }).click();
    await app.confirmDialog('Remover domínio');
    await expect(page.getByText('Nenhum domínio configurado')).toBeVisible();
  });

  test('changes the store design in the editor, requests a signed preview for the real storefront and saves it', async ({ app, page, stack }) => {
    await page.goto('/stores');
    await page.getByRole('link', { name: store.name }).click();
    await page.getByRole('navigation', { name: 'Seções da loja' }).getByRole('link', { name: 'Aparência' }).click();
    await expect(page.getByRole('heading', { name: 'Design atual' })).toBeVisible();

    await page.locator('#color-primary').fill('#be123c');
    await page.getByLabel('Título', { exact: true }).fill(`Vitrine ${suffix}`);

    // The live preview frames the storefront with a signed ?preview= token. How the storefront renders it is covered by the
    // storefront's own e2e (themes), so only the dashboard's side is checked here.
    const frame = page.locator('iframe[title="Pré-visualização do design em edição na loja real"]');
    await expect(frame).toHaveAttribute('src', new RegExp(`^${stack.urls.storefront}/.*[?&]preview=`), { timeout: 30_000 });
    await page.getByRole('button', { name: 'Salvar design' }).click();
    await expect(app.toast('Design aplicado à loja.')).toBeVisible();

    // Back to the default look
    await page.getByRole('button', { name: 'Voltar ao padrão' }).click();
    await app.confirmDialog('Voltar ao padrão');
    await expect(page.getByText('Visual padrão da plataforma')).toBeVisible();
  });

  test('invites a team member and revokes the invitation', async ({ app, page }) => {
    await app.openTeam();
    const email = `convidado-${suffix}@e2e.test`;
    await page.getByLabel('E-mail').fill(email);
    await page.getByLabel('Função').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Convidar' }).click();

    await expect(app.toast('Convite criado.')).toBeVisible();
    await expect(page.getByText(`Convite criado para ${email}`)).toBeVisible();
    await expect(page.getByLabel('Link do convite')).toHaveValue(/\/invite\?token=/);
    await expect(page.getByRole('table', { name: 'Convites pendentes' })).toContainText(email);

    await page.getByRole('button', { name: new RegExp(`Revogar.*${email}|Revogar convite`) }).first().click();
    await app.confirmDialog('Revogar convite');
    await expect(page.getByRole('table', { name: 'Convites pendentes' })).toHaveCount(0);
  });
});
