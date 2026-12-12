import * as Sentry from "@sentry/nextjs";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./sentry.server.config");
  if (process.env.NEXT_RUNTIME === "edge") await import("./sentry.edge.config");
}

// Errors thrown while rendering or handling a request on the server (Server Components, Server Actions, route handlers, proxy)
export const onRequestError = Sentry.captureRequestError;
