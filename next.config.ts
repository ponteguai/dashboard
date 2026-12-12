import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { cspOptionsFromEnv, securityHeaders } from "./src/lib/security/headers";

// The Sentry release is the version of package.json: inlined at build time, so server, edge and browser report the same one.
const { version } = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as { version: string };

const nextConfig: NextConfig = {
  // Self-contained server (`.next/standalone/server.js`) for the Docker image and any self-hosted Node. On Vercel
  // (`VERCEL=1` during its builds) the platform traces and packages the functions itself, so the output is left at its default.
  output: process.env.VERCEL ? undefined : "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  env: { NEXT_PUBLIC_SENTRY_RELEASE: version },
  experimental: {
    // The AI design studio posts up to 3 reference images in one Server Action. The browser downsizes them to a total of
    // ~3.5 MB (see lib/domain/image-resize.ts), under this limit and under Vercel's 4.5 MB request body limit.
    // Every other upload goes straight from the browser to storage, so nothing else needs a bigger body.
    serverActions: { bodySizeLimit: "4mb" },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders(cspOptionsFromEnv()) }];
  },
};

// Source maps are uploaded only when SENTRY_AUTH_TOKEN is set (CI/Vercel); without it the build is untouched by Sentry.
const authToken = process.env.SENTRY_AUTH_TOKEN?.trim() || undefined;

export default withSentryConfig(nextConfig, {
  org: "ponteguai",
  project: "dashboard",
  authToken,
  silent: true,
  telemetry: false,
  release: { name: version },
  sourcemaps: authToken ? undefined : { disable: true },
  bundleSizeOptimizations: { excludeDebugStatements: true, excludeReplayIframe: true, excludeReplayShadowDom: true, excludeReplayWorker: true },
  // A Sentry outage or a bad token must never fail a deploy
  errorHandler: (error) => console.warn(`[sentry] ${error.message}`),
  // No `tunnelRoute`: the browser reports straight to the ingest host (allowed in the CSP `connect-src`)
});
