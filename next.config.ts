import type { NextConfig } from "next";
import { cspOptionsFromEnv, securityHeaders } from "./src/lib/security/headers";

const nextConfig: NextConfig = {
  // Self-contained server (`.next/standalone/server.js`) for the Docker image and any self-hosted Node. On Vercel
  // (`VERCEL=1` during its builds) the platform traces and packages the functions itself, so the output is left at its default.
  output: process.env.VERCEL ? undefined : "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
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

export default nextConfig;
