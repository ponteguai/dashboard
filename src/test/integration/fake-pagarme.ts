import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

/**
 * A stateful fake of the parts of Pagar.me v5 the API uses: `POST /paymentlinks` (what a public checkout creates),
 * `GET /orders/:id` (read back a paid order and its charge) and `DELETE /charges/:id` (cancel part or all of it). The test
 * registers provider orders itself and then sends the API a webhook for them. The API process reaches this server through
 * `redirect-fetch.mjs` (see README, "Teste de contrato").
 */
export type RefundMode = "ok" | "pending" | "reject";

interface FakeOrder {
  code: string;
  amountCents: number;
  method: string;
  canceledCents: number;
}

export interface FakePagarme {
  url: string;
  register(providerOrderId: string, order: { code: string; amountCents: number; method?: string }): void;
  /** What the next DELETE /charges answers: refunded, accepted but pending, or rejected (422). */
  setRefundMode(mode: RefundMode): void;
  canceledCents(providerOrderId: string): number;
  /** Money returned directly at the gateway (its own dashboard), or a pending refund that finally went through. */
  settle(providerOrderId: string, cents: number): void;
  /** DELETE /charges calls received, in order. */
  refundCalls(): Array<{ chargeId: string; amountCents: number; reason: string | null }>;
  /** `POST /paymentlinks` calls received (the order code the API sent and the shape of the key it used, never the key). */
  paymentLinkCalls(): Array<{ orderCode: string | null; sandboxKey: boolean }>;
  close(): Promise<void>;
}

const readBody = (request: IncomingMessage): Promise<string> =>
  new Promise((resolve) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });

const json = (response: ServerResponse, status: number, body: unknown) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};

export async function startFakePagarme(port: number): Promise<FakePagarme> {
  const orders = new Map<string, FakeOrder>();
  const calls: Array<{ chargeId: string; amountCents: number; reason: string | null }> = [];
  const linkCalls: Array<{ orderCode: string | null; sandboxKey: boolean }> = [];
  let mode: RefundMode = "ok";

  const chargeOf = (id: string, order: FakeOrder) => ({
    id: `ch_${id}`,
    status: order.canceledCents >= order.amountCents ? "canceled" : "paid",
    payment_method: order.method,
    amount: order.amountCents,
    paid_amount: order.amountCents,
    canceled_amount: order.canceledCents,
  });

  const server: Server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (!request.headers.authorization?.startsWith("Basic ")) return json(response, 401, { message: "Authentication required" });

    if (request.method === "POST" && url.pathname === "/core/v5/paymentlinks") {
      const body = JSON.parse((await readBody(request)) || "{}") as { order_code?: string };
      const key = Buffer.from(request.headers.authorization.slice("Basic ".length), "base64").toString("utf8").split(":")[0] ?? "";
      linkCalls.push({ orderCode: body.order_code ?? null, sandboxKey: key.startsWith("sk_test_") });
      const id = `pl_${linkCalls.length}`;
      return json(response, 200, { id, url: `https://checkout.fake.test/${id}` });
    }

    const lookup = /^\/core\/v5\/orders\/([^/]+)$/.exec(url.pathname);
    if (request.method === "GET" && lookup) {
      const id = decodeURIComponent(lookup[1]!);
      const order = orders.get(id);
      if (!order) return json(response, 404, { message: "Order not found" });
      return json(response, 200, { id, code: order.code, status: "paid", amount: order.amountCents, charges: [chargeOf(id, order)] });
    }

    const charge = /^\/core\/v5\/charges\/ch_([^/]+)$/.exec(url.pathname);
    if (request.method === "DELETE" && charge) {
      const id = decodeURIComponent(charge[1]!);
      const order = orders.get(id);
      if (!order) return json(response, 404, { message: "Charge not found" });
      const body = JSON.parse((await readBody(request)) || "{}") as { amount?: number; reason?: string };
      calls.push({ chargeId: `ch_${id}`, amountCents: body.amount ?? 0, reason: body.reason ?? null });
      if (mode === "reject") return json(response, 422, { message: "The charge cannot be canceled" });
      if (mode === "ok") order.canceledCents += body.amount ?? 0;
      return json(response, 200, { ...chargeOf(id, order), last_transaction: { status: mode === "ok" ? "refunded" : "pending" } });
    }
    json(response, 404, { message: "not found" });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, resolve);
  });

  return {
    url: `http://localhost:${port}`,
    register: (providerOrderId, order) => {
      orders.set(providerOrderId, { code: order.code, amountCents: order.amountCents, method: order.method ?? "pix", canceledCents: 0 });
    },
    setRefundMode: (next) => {
      mode = next;
    },
    canceledCents: (providerOrderId) => orders.get(providerOrderId)?.canceledCents ?? 0,
    settle: (providerOrderId, cents) => {
      const order = orders.get(providerOrderId);
      if (order) order.canceledCents += cents;
    },
    refundCalls: () => [...calls],
    paymentLinkCalls: () => [...linkCalls],
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
