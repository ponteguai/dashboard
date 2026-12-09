import { NextResponse, type NextRequest } from "next/server";
import { audit } from "@/lib/api/audit";
import { friendlyError, isApiError } from "@/lib/api/errors";
import { getSession } from "@/lib/auth/session";
import { parseAuditFilterForm, toAuditApiFilters } from "@/lib/domain/audit";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * CSV export of the activity log. The browser calls this same-origin route; the Clerk token is added here, on the
 * server, and the upstream body is streamed through (so the bearer never reaches the browser). Needs `audit:read`.
 * The filters come from the URL and are sanitized exactly like the screen's.
 */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session.can("audit:read")) return NextResponse.json({ error: "Você não tem permissão para exportar a atividade." }, { status: 403, headers: NO_STORE });

  const filters = toAuditApiFilters(parseAuditFilterForm(Object.fromEntries(request.nextUrl.searchParams)));
  try {
    const upstream = await audit.exportCsv(session.tenant.tenantId, filters);
    const headers = new Headers({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="atividade.csv"',
      "X-Content-Type-Options": "nosniff",
      ...NO_STORE,
    });
    const truncated = upstream.headers.get("x-export-truncated");
    if (truncated) headers.set("X-Export-Truncated", truncated);
    return new Response(upstream.body, { status: 200, headers });
  } catch (error) {
    if (isApiError(error)) {
      const status = error.status >= 400 && error.status < 600 ? error.status : 502;
      return NextResponse.json({ error: friendlyError(error).message }, { status, headers: NO_STORE });
    }
    return NextResponse.json({ error: "Não foi possível exportar. Tente novamente." }, { status: 500, headers: NO_STORE });
  }
}
