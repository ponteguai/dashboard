import * as React from "react";
import { Store } from "lucide-react";
import { LegalLinks } from "./legal-links";

/** Centered card layout for sign-in, sign-up, onboarding and invitation pages. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4 py-10">
      <div className="flex items-center gap-2 text-primary">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Store aria-hidden="true" className="size-5" />
        </span>
        <span className="text-lg font-semibold tracking-tight">Ponteguai</span>
      </div>
      {children}
      <LegalLinks />
    </main>
  );
}
