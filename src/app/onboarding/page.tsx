import type { Metadata } from "next";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { AuthShell } from "@/components/layout/auth-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getMe } from "@/lib/auth/session";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Criar empresa" };

export default async function OnboardingPage() {
  const me = await getMe();

  return (
    <AuthShell>
      <Card className="w-full max-w-md">
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>{me.tenants.length > 0 ? "Nova empresa" : "Bem-vindo! Vamos começar"}</CardTitle>
          <CardDescription>
            {me.tenants.length > 0
              ? "Cada empresa tem seus próprios produtos, pedidos, lojas e equipe."
              : "Crie sua empresa para organizar catálogo, pedidos, lojas e equipe em um só lugar."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OnboardingForm />
        </CardContent>
      </Card>
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        {me.tenants.length > 0 ? (
          <Link href="/" className="underline underline-offset-2 hover:text-foreground">
            Voltar ao painel
          </Link>
        ) : null}
        <span className="flex items-center gap-2">
          {me.user.email ?? "Sua conta"}
          <UserButton />
        </span>
      </div>
    </AuthShell>
  );
}
