FROM node:22-alpine AS base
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
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# `next build` only needs *a* Clerk secret to initialise; the real CLERK_SECRET_KEY is a runtime variable and never enters the image.
RUN CLERK_SECRET_KEY=sk_test_build_only pnpm build

FROM node:22-alpine AS runner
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
# Runtime variables (not baked in): API_URL, CLERK_SECRET_KEY
CMD ["node", "server.js"]
