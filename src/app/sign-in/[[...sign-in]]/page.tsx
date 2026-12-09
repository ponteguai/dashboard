import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { AuthShell } from "@/components/layout/auth-shell";

export const metadata: Metadata = { title: "Entrar" };

export default function SignInPage() {
  return (
    <AuthShell>
      <SignIn path="/sign-in" signUpUrl="/sign-up" />
    </AuthShell>
  );
}
