"use server";

import { lookupPostalCode } from "@/lib/actions/postal-code";
import type { CepLookupResult } from "@/lib/domain/address";

/** CEP autocomplete of the address forms (the browser cannot reach the API: CSP `connect-src`). */
export async function lookupPostalCodeAction(postalCode: string): Promise<CepLookupResult> {
  return lookupPostalCode(postalCode);
}
