import type { Metadata } from "next";
import Link from "next/link";
import { UserButton } from "@clerk/nextjs";
import { AuthShell } from "@/components/layout/auth-shell";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { firstParam } from "@/lib/domain/pagination";
import { getMe } from "@/lib/auth/session";
import { AcceptInvitationForm } from "./accept-invitation-form";

export const metadata: Metadata = { title: "Convite" };

// Linked from the invitation e-mail: /invite?token=...
export default async function InvitePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const token = firstParam((await searchParams).token);
  const me = await getMe();

  return (
    <AuthShell>
      <Card className="w-full max-w-md">
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>Convite para a equipe</CardTitle>
          <CardDescription>
            Você está entrando como <strong className="text-foreground">{me.user.email ?? "sua conta"}</strong>. O convite só vale para o e-mail que o recebeu.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {token ? (
            <AcceptInvitationForm token={token} />
          ) : (
            <Alert tone="danger" title="Link de convite incompleto">
              Abra novamente o link que você recebeu por e-mail ou peça um novo convite a quem administra a empresa.
            </Alert>
          )}
          {me.tenants.length > 0 ? (
            <Link href="/" className={buttonVariants({ variant: "ghost", className: "w-full" })}>
              Ir para o painel
            </Link>
          ) : null}
        </CardContent>
      </Card>
      <UserButton />
    </AuthShell>
  );
}
