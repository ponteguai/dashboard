import { Lock } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

export function NoPermission({ message = "Seu perfil não tem acesso a esta área. Peça a um administrador da empresa para alterar sua função." }: { message?: string }) {
  return <EmptyState icon={<Lock aria-hidden="true" />} title="Acesso restrito" description={message} />;
}
