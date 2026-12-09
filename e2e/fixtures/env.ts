export type DashboardEnvStatus = { enabled: true } | { enabled: false; reason: string };

const REQUIRED = ['CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY', 'E2E_CLERK_USER_EMAIL'] as const;

/**
 * The dashboard specs sign in through Clerk (a development instance with a test user that has an e-mail of the form
 * `name+clerk_test@example.com`) and need the API stack started with the same Clerk keys (`E2E_WITH_CLERK=1 pnpm e2e:backend:up`).
 */
export function dashboardEnvStatus(env: NodeJS.ProcessEnv = process.env): DashboardEnvStatus {
  const missing = REQUIRED.filter((name) => !env[name]);
  if (missing.length > 0) return { enabled: false, reason: `missing environment variables: ${missing.join(', ')}` };
  return { enabled: true };
}
