import { defineConfig, devices } from '@playwright/test';
import { dashboardEnvStatus } from './fixtures/env.js';
import { MEDIA_ORIGIN, PORTS, urls } from './harness.js';

const CI = Boolean(process.env.CI);

// Needs a Clerk development instance: without it the specs skip themselves (with the reason) and no server is started.
// The API (with the same Clerk keys) is started by `E2E_WITH_CLERK=1 pnpm e2e:backend:up` (ponteguai-api); the dashboard is started here.
const clerk = dashboardEnvStatus().enabled;

export default defineConfig({
  testDir: './specs',
  outputDir: 'test-results',
  globalSetup: './global.setup.ts',
  fullyParallel: false,
  forbidOnly: CI,
  retries: Number(process.env.E2E_RETRIES ?? (CI ? 2 : 0)),
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    [CI ? 'github' : 'list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['junit', { outputFile: 'test-results/junit.xml' }],
  ],
  use: {
    ...devices['Desktop Chrome'],
    baseURL: urls.dashboard,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    actionTimeout: 15_000,
    navigationTimeout: 45_000,
  },
  webServer: clerk
    ? {
        command: `node node_modules/next/dist/bin/next dev --port ${PORTS.dashboard}`,
        cwd: '..',
        url: `${urls.dashboard}/sign-in`,
        reuseExistingServer: false,
        timeout: 240_000,
        stdout: 'ignore',
        stderr: 'pipe',
        env: {
          API_URL: urls.apiClerk,
          NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.CLERK_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '',
          CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY ?? '',
          NEXT_PUBLIC_APP_URL: urls.dashboard,
          // Only a link target here: the storefront is not part of the dashboard's e2e (the preview iframe's address is asserted)
          NEXT_PUBLIC_STOREFRONT_URL: urls.storefront,
          // The browser PUTs uploads to the https origin the API publishes images under (the dashboard CSP must allow it)
          NEXT_PUBLIC_STORAGE_ORIGIN: MEDIA_ORIGIN,
          NEXT_TELEMETRY_DISABLED: '1',
        },
      }
    : undefined,
});
