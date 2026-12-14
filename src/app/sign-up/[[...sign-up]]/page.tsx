import type { Metadata } from "next";
import { SignUp } from "@clerk/nextjs";
import { AuthShell } from "@/components/layout/auth-shell";
import { SignUpConsent } from "@/components/layout/legal-links";

export const metadata: Metadata = { title: "Criar conta" };

export default function SignUpPage() {
  return (
    <AuthShell>
      <SignUp path="/sign-up" signInUrl="/sign-in" />
      <SignUpConsent />
    </AuthShell>
  );
}
