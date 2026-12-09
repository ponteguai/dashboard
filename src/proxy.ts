import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

const isPublicRoute = createRouteMatcher(["/sign-in(.*)", "/sign-up(.*)"]);

// Everything except the Clerk pages requires a session (static files and the health probe are excluded by the matcher below).
export default clerkMiddleware(
  async (auth, request) => {
    if (!isPublicRoute(request)) await auth.protect();
    // The layout needs the path to decide what a suspended tenant may still open. Always overwritten: a client-sent value is never used.
    const headers = new Headers(request.headers);
    headers.set("x-pathname", request.nextUrl.pathname);
    return NextResponse.next({ request: { headers } });
  },
  { signInUrl: "/sign-in", signUpUrl: "/sign-up" },
);

// `api/health` bypasses the middleware entirely (container healthchecks carry no session).
export const config = {
  matcher: [
    "/((?!_next|api/health$|.*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)$).*)",
    "/(api(?!/health$)|trpc)(.*)",
  ],
};
