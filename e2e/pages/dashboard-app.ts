import { clerk, setupClerkTestingToken } from '@clerk/testing/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

export interface CreatedStore {
  id: string;
  name: string;
  slug: string;
}

export interface CreatedProduct {
  id: string;
  sku: string;
  name: string;
}

/**
 * Page object for the dashboard (Next.js + Clerk). Locators follow the labels, roles and headings of the pt-BR UI.
 * NOTE: written against the dashboard source; it has not been run against a live Clerk instance (see README).
 */
export class DashboardApp {
  constructor(readonly page: Page) {}

  /** Signs in the Clerk test user (no password or e-mail code: a Clerk testing token and a sign-in ticket) and lands on the home page. */
  async signIn(emailAddress: string): Promise<void> {
    await setupClerkTestingToken({ page: this.page });
    await this.page.goto('/sign-in');
    await clerk.signIn({ page: this.page, emailAddress });
    await this.page.goto('/');
    await this.ensureCompany();
  }

  /** A brand-new Clerk user has no company yet: the app redirects to the onboarding form. */
  private async ensureCompany(): Promise<void> {
    await this.page.waitForURL((url) => url.pathname === '/' || url.pathname === '/onboarding');
    if (new URL(this.page.url()).pathname === '/onboarding') {
      await this.page.getByLabel('Nome da empresa').fill(`E2E ${Date.now().toString(36)}`);
      await this.page.getByRole('button', { name: 'Criar empresa' }).click();
      await this.page.waitForURL((url) => url.pathname === '/');
    }
    await expect(this.heading('Início')).toBeVisible();
  }

  heading(name: string | RegExp, level = 1): Locator {
    return this.page.getByRole('heading', { level, name });
  }

  /** Sonner-style toast text. */
  toast(text: string | RegExp): Locator {
    return this.page.getByText(text).first();
  }

  nav(): Locator {
    return this.page.getByRole('navigation', { name: 'Navegação principal' });
  }

  async createStore(name: string, slug: string): Promise<CreatedStore> {
    await this.page.goto('/stores');
    await this.page.getByLabel('Nome da loja').fill(name);
    await this.page.getByLabel('Endereço da loja (slug)').fill(slug);
    await this.page.getByRole('button', { name: 'Criar loja' }).click();
    await this.page.waitForURL(/\/stores\/[0-9a-f-]{36}$/);
    await expect(this.heading(name)).toBeVisible();
    return { id: this.page.url().split('/').pop()!, name, slug };
  }

  async createProduct(input: { sku: string; name: string; price: string; description?: string }): Promise<CreatedProduct> {
    await this.page.goto('/products/new');
    await this.page.getByLabel('SKU').fill(input.sku);
    await this.page.getByLabel('Nome', { exact: true }).fill(input.name);
    if (input.description) await this.page.getByLabel('Descrição').fill(input.description);
    await this.page.getByLabel('Preço de varejo').fill(input.price);
    await this.page.getByRole('button', { name: 'Criar produto' }).click();
    await this.page.waitForURL(/\/products\/[0-9a-f-]{36}$/);
    await expect(this.heading(input.name)).toBeVisible();
    return { id: this.page.url().split('/').pop()!, sku: input.sku, name: input.name };
  }

  /** On a product page: publish it in the given store (visible, store price = retail price). */
  async publishInStore(storeName: string): Promise<void> {
    const row = this.page.getByRole('listitem').filter({ has: this.page.getByRole('heading', { level: 3, name: storeName }) });
    await row.getByRole('button', { name: 'Publicar' }).click();
    await expect(this.toast('Produto publicado na loja.')).toBeVisible();
    await expect(row.getByText('Publicado e visível')).toBeVisible();
  }

  orderRow(reference: string): Locator {
    return this.page.getByRole('row').filter({ has: this.page.getByRole('link', { name: `#${reference}` }) });
  }

  async openOrder(reference: string): Promise<void> {
    await this.page.goto('/orders');
    await this.page.getByRole('link', { name: `#${reference}` }).click();
    await expect(this.heading(`Pedido #${reference}`)).toBeVisible();
  }

  async confirmDialog(buttonName: string): Promise<void> {
    await this.page.getByRole('alertdialog').or(this.page.getByRole('dialog')).getByRole('button', { name: buttonName }).click();
  }

  async openTeam(): Promise<void> {
    await this.page.goto('/team');
    await expect(this.heading('Equipe')).toBeVisible();
  }
}
