// The shared stack (Postgres, API, fakes, seed) lives in ponteguai-api/e2e: the repositories sit side by side.
// Start it with `E2E_WITH_CLERK=1 pnpm e2e:backend:up` before running the tests.
export * from '../../ponteguai-api/e2e/lib/index.js';
