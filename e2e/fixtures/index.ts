import { test as base, expect } from '@playwright/test';
import { readState, type StackState } from '../harness.js';
import { dashboardEnvStatus } from './env.js';
import { DashboardApp } from '../pages/dashboard-app.js';

export { expect };

export const env = dashboardEnvStatus();

interface Fixtures {
  stack: StackState;
  /** The dashboard with the Clerk test user already signed in (and a company created, if the user had none). */
  app: DashboardApp;
}

export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  stack: async ({}, use) => {
    await use(readState());
  },

  app: async ({ page }, use) => {
    const app = new DashboardApp(page);
    await app.signIn(process.env.E2E_CLERK_USER_EMAIL!);
    await use(app);
  },
});

/** Short unique suffix so repeated runs against the same Clerk user never collide on slugs, SKUs or e-mails. */
export const runId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
