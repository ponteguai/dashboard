import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      // `server-only` throws outside the Next.js server bundle; unit tests run in plain Node.
      "server-only": fileURLToPath(new URL("./src/test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: [...configDefaults.exclude, "src/test/integration/**"],
    clearMocks: true,
    unstubGlobals: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov", "html"],
      reportsDirectory: "./coverage",
      // Unit tests cover the pure logic (domain, schemas, API client/errors, security, proxy). Pages, components and
      // Server Actions are exercised by the live contract test (`pnpm test:integration`), not by this run.
      include: ["src/lib/**/*.{ts,tsx}", "src/proxy.ts", "src/app/api/**/*.ts"],
      exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts"],
      // Measured: statements 90.2, branches 91.1, functions 80.4, lines 89.6. Thresholds are that minus ~5 points; raise
      // them as coverage grows, never lower them silently.
      thresholds: { statements: 84, branches: 85, functions: 73, lines: 83 },
    },
  },
});
