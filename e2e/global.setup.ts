import { clerkSetup } from '@clerk/testing/playwright';
import { dashboardEnvStatus } from './fixtures/env.js';

/** Fetches a Clerk testing token for the dashboard specs. */
export default async function globalSetup(): Promise<void> {
  const status = dashboardEnvStatus();
  if (!status.enabled) {
    console.log(`[e2e] dashboard specs will be skipped: ${status.reason}`);
    return;
  }
  await clerkSetup();
}
