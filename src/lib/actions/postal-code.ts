import "server-only";
import { auth } from "@clerk/nextjs/server";
import { z } from "zod";
import { isApiError } from "@/lib/api/errors";
import { postalCodes } from "@/lib/api/postal-codes";
import type { CepLookupResult } from "@/lib/domain/address";

const CEP_PATTERN = /^\d{5}-?\d{3}$/;

const responseSchema = z.object({
  street: z.string().nullable(),
  neighborhood: z.string().nullable(),
  city: z.string().min(1),
  state: z.string(),
});

/**
 * Looks up a CEP (8 digits, hyphen optional) for a signed-in user through the API's public endpoint. Never throws: an
 * unknown CEP is `not_found`; outages, rate limits and unexpected answers are `unavailable` (the form stays manual).
 */
export async function lookupPostalCode(input: unknown): Promise<CepLookupResult> {
  const { userId } = await auth();
  if (!userId) return { status: "unavailable" };
  if (typeof input !== "string" || !CEP_PATTERN.test(input.trim())) return { status: "invalid" };

  try {
    const parsed = responseSchema.safeParse(await postalCodes.lookup(input.trim().replace("-", "")));
    return parsed.success ? { status: "found", address: parsed.data } : { status: "unavailable" };
  } catch (error) {
    if (isApiError(error) && error.status === 404) return { status: "not_found" };
    if (isApiError(error) && error.status === 400) return { status: "invalid" };
    return { status: "unavailable" };
  }
}
