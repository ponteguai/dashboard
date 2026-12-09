import "server-only";
import { notFound } from "next/navigation";
import { isApiError } from "./errors";

/** For detail pages: an unknown (404) or malformed (400) id renders the 404 page instead of the error boundary. */
export async function orNotFound<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (isApiError(error) && (error.status === 404 || error.status === 400)) notFound();
    throw error;
  }
}
