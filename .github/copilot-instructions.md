# Ponteguai Dashboard — Copilot instructions

`ponteguai-dashboard` is the multi-tenant back office for Brazilian buyers who purchase in Paraguay and resell/ship in Brazil: catalog, orders with several shipments each, stores, payments (the tenant's own Pagar.me keys), custom domains, team, subscription (Stripe), WhatsApp agents, custom storefront prompt (MCP), audit log and the platform-owner back-office. Next.js 16 (App Router) · React 19 · Clerk · Tailwind 4 · strict TypeScript · zod · vitest. The **API (`ponteguai-api`) is read-only for this project**: its contract comes from the API's OpenAPI, never from changing the API here.

Read the [README](../README.md) (in pt-BR) before larger changes.

## Architecture and placement

| What it does | Where it goes |
|---|---|
| Route, layout, page | `src/app/...` (`(dashboard)/<section>/` inside the shell) |
| Mutation | `src/app/(dashboard)/<section>/actions.ts` (`"use server"`), `parseForm` (zod) + `withTenant(permission, ...)` |
| Calling the API | `src/lib/api/` (server-only, one typed module per resource, `types.ts` mirrors the API) |
| Pure rules (status, shipment allocation, slugs, URLs, pagination) | `src/lib/domain/` |
| Form schemas (pt-BR messages) | `src/lib/schemas/` |
| Money and dates | `src/lib/format/` (pt-BR, `America/Sao_Paulo`) |
| Permissions and session | `src/lib/auth/` |
| UI kit and section components | `src/components/ui/`, `src/components/<section>/` |

- Auth is `src/proxy.ts` (Next 16 proxy, Clerk; never create `middleware.ts`). Everything requires login except `/sign-in` and `/sign-up`.
- The Clerk token never reaches the browser: all API calls go through `apiFetch` on the server. Failures become `ApiError`; show `friendlyError(...)`.
- Permissions (`can(...)`) only hide or disable controls; **the API is what enforces them**. Never rely on the UI for security.
- Money is integer cents from the API; dates are ISO. `NEXT_PUBLIC_*` variables are read at **build time**: changing one needs a new build.
- No client-side fetching of tenant data when a Server Component or Server Action can do it.

## Language

- **The UI is pt-BR** (no i18n library); identifiers, routes and commit messages are English. `CHANGELOG.md` and the README are in pt-BR.
- The store-owner manual (in `ponteguai-storefront`, `content/manual`) quotes UI labels as `**«Label»**` and checks them against this repository's sources (`pnpm docs:check-labels` there). When you rename or remove a quoted label, update the manual in the same effort.

## Security (non-negotiable)

- No secrets, real keys or real personal data in code, tests, logs or screenshots. Never commit `.env*` except `.env.example`.
- Keep the CSP and security headers (`src/lib/security`, `next.config.ts`); explain any change in the PR.
- Tenant text is rendered as text, never as HTML.
- Server Actions re-check permission and tenant (`withTenant`); the active tenant comes from the validated `tenant_id` cookie.

## Tests

vitest, next to the code (`*.test.ts(x)`): pure logic, schemas, errors, the API client, permissions. Add tests for new logic and keep the coverage thresholds (`vitest.config.mts`); never lower them. `pnpm test:integration` is a live contract test against a real API (not part of `pnpm test`). `e2e/` is the Playwright suite against the real API from `ponteguai-api` (needs a Clerk development instance, otherwise it skips); it is excluded from `tsc`, ESLint and the Docker context.

## Validation (run before saying "done")

1. `pnpm typecheck` and `pnpm lint` — zero errors.
2. `pnpm test:coverage`; `pnpm build` for routing, proxy, CSP or config changes (dummy Clerk keys from `.env.example` are enough).
3. `pnpm e2e:typecheck` and `pnpm e2e:lint` after touching `e2e/`.

Never use `as any`, `@ts-ignore` or `eslint-disable` without a one-line reason.

## Keep docs and config in sync (same change)

| Changed | Update |
|---|---|
| Env var | `.env.example` + README + `ponteguai-infra` (`docs/env-matrix.md`, compose) |
| API contract the UI depends on | the typed module in `src/lib/api/` + `types.ts` |
| UI label quoted in the manual | `ponteguai-storefront` (`content/manual`) |
| User-facing change | `CHANGELOG.md` + `package.json` version |

## Versioning

SemVer + Keep a Changelog: every user-facing change bumps `package.json` and adds a matching top entry `## [x.y.z] - YYYY-MM-DD` (`Added`/`Changed`/`Fixed`/`Removed`) in `CHANGELOG.md` (pt-BR); the two always agree and there is no `Unreleased` section. **`package.json` is the only source of the version**: never hard-code it or read it from an env var. **MINOR** for features, **PATCH** for fixes, **MAJOR** only for a forced behaviour change (for example a new required environment variable). List new or changed env vars explicitly.

- Before bumping, check whether the current version is already released (`git tag --sort=-creatordate`, tags are `vX.Y.Z`). **Released**: new version, new heading at the top, never add bullets to a released entry. **Not released yet**: keep the version and add bullets to its entry.
- `scripts/check-release.mjs` (CI job "Version & CHANGELOG" on PRs to `main`) enforces agreement; `release-pr.yml` opens/updates the `dev` → `main` PR when `CHANGELOG.md` changes on `dev`; merging it runs `release.yml` (tag `vX.Y.Z` + GitHub release). The API must be deployed first; the dashboard works with API versions N-1 and N.

## Editing rules

- Minimal, scoped changes; no drive-by refactors. Remove dead imports/code immediately.
- Comments only for non-obvious constraints, one short line.
- Conventional Commits. Commits made with an AI assistant carry `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.
- Never revert user changes or run destructive git commands unless asked.

## Working as the Copilot coding agent (issues → PRs)

- Branch from `dev`; PRs target `dev` (never `main`). Title in English, imperative.
- Restate the acceptance criteria as a checklist in the PR body; finish by ticking it and listing the validation commands you ran with their results.
- If the issue is ambiguous or touches authentication, permissions, billing or the CSP in a way not covered here, open the PR as draft and ask in the description.
