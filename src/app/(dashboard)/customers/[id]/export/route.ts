import { NextResponse, type NextRequest } from "next/server";
import { customers } from "@/lib/api/customers";
import { friendlyError, isApiError } from "@/lib/api/errors";
import { getSession } from "@/lib/auth/session";
import { uuidField } from "@/lib/schemas/common";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * LGPD export of everything held about one customer, as a JSON file. The browser calls this same-origin route; the Clerk
 * token and the tenant are added here, on the server, and the upstream body is streamed through (so the bearer never
 * reaches the browser). Never cached. Needs `privacy:manage`; the API enforces it again and refuses an erased customer (422).
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session.can("privacy:manage")) {
    return NextResponse.json({ error: "Você não tem permissão para exportar os dados de clientes." }, { status: 403, headers: NO_STORE });
  }

  const id = uuidField("Cliente").safeParse((await params).id);
  if (!id.success) return NextResponse.json({ error: "Cliente não encontrado." }, { status: 404, headers: NO_STORE });

  try {
    const upstream = await customers.exportData(session.tenant.tenantId, id.data);
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="dados-cliente-${id.data.slice(0, 8)}.json"`,
        "X-Content-Type-Options": "nosniff",
        ...NO_STORE,
      },
    });
  } catch (error) {
    if (isApiError(error)) {
      const status = error.status >= 400 && error.status < 600 ? error.status : 502;
      return NextResponse.json({ error: friendlyError(error).message }, { status, headers: NO_STORE });
    }
    return NextResponse.json({ error: "Não foi possível exportar. Tente novamente." }, { status: 500, headers: NO_STORE });
  }
}
