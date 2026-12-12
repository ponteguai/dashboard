FROM node:25-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
# The pnpm version comes from "packageManager" in package.json
RUN corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

FROM base AS build
# NEXT_PUBLIC_* are inlined into the JavaScript bundles (and the CSP) at build time: changing them means rebuilding the
# image. They are public values (never put secrets here). Build args are visible to the RUN below as environment
# variables; an argument that is not passed stays unset (the app then uses its defaults).
ARG NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
ARG NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
ARG NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
ARG NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL=/
ARG NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL=/
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_STOREFRONT_URL
ARG NEXT_PUBLIC_STOREFRONT_ORDER_PATH=/pedido/{token}
ARG NEXT_PUBLIC_STORAGE_ORIGIN
ARG NEXT_PUBLIC_SENTRY_DSN
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# `next build` only needs *a* Clerk secret to initialise; the real CLERK_SECRET_KEY is a runtime variable and never enters the image.
# SENTRY_AUTH_TOKEN (source map upload) is an optional BuildKit secret (`docker build --secret id=sentry_auth_token,env=SENTRY_AUTH_TOKEN`):
# it is only mounted for this command, so it never enters a layer or the image. Without it the build does not touch Sentry.
RUN --mount=type=secret,id=sentry_auth_token \
    SENTRY_AUTH_TOKEN="$(cat /run/secrets/sentry_auth_token 2>/dev/null || true)" CLERK_SECRET_KEY=sk_test_build_only pnpm build

FROM node:25-alpine AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 --ingroup nodejs nextjs
COPY --from=build --chown=nextjs:nodejs /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# Runtime variables (not baked in): API_URL, CLERK_SECRET_KEY, and optionally SENTRY_TRACES_SAMPLE_RATE. The Sentry DSN and environment are NEXT_PUBLIC_* build args.
CMD ["node", "server.js"]
