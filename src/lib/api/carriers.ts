import { apiFetch } from "./client";
import type { Carrier } from "./types";

export const carriers = {
  /** The static catalog (Correios, Jadlog...): code, name, tracking URL and the tracking-code format. */
  list: (tenantId: string) => apiFetch<Carrier[]>("/carriers", { tenantId }),
};
