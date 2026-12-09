/**
 * Liveness probe for the container HEALTHCHECK and load balancers. Unauthenticated and dependency-free on purpose: it must
 * not call the API or Clerk (a slow upstream should not make the orchestrator restart the dashboard). It is excluded from
 * the Clerk middleware in `src/proxy.ts`.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}

export function HEAD() {
  return new Response(null, { status: 200, headers: { "Cache-Control": "no-store" } });
}
