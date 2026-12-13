import { LEGAL_LINKS, legalUrl } from "@/lib/domain/legal";
import { cn } from "@/lib/utils";

/** Discreet "Privacidade · Termos" line pointing at the platform's public pages; renders nothing without a storefront URL. */
export function LegalLinks({ className }: { className?: string }) {
  const links = LEGAL_LINKS.flatMap((link) => {
    const href = legalUrl(link.page);
    return href ? [{ ...link, href }] : [];
  });
  if (links.length === 0) return null;
  return (
    <nav aria-label="Documentos legais" className={cn("flex items-center gap-3 text-xs text-muted-foreground", className)}>
      {links.map(({ page, label, title, href }) => (
        <a key={page} href={href} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:text-foreground hover:underline">
          {label}
          <span className="sr-only">
            {" "}
            ({title}, abre em uma nova aba)
          </span>
        </a>
      ))}
    </nav>
  );
}

/** Sentence for the sign-up page: creating the account means accepting both documents. */
export function SignUpConsent({ className }: { className?: string }) {
  const terms = legalUrl("termos");
  const privacy = legalUrl("privacidade");
  if (!terms || !privacy) return null;
  const anchor = "font-medium underline underline-offset-2 hover:text-foreground";
  return (
    <p className={cn("max-w-sm text-center text-xs text-muted-foreground", className)}>
      Ao criar uma conta, você concorda com os{" "}
      <a href={terms} target="_blank" rel="noopener noreferrer" className={anchor}>
        Termos de Uso<span className="sr-only"> (abre em uma nova aba)</span>
      </a>{" "}
      e com a{" "}
      <a href={privacy} target="_blank" rel="noopener noreferrer" className={anchor}>
        Política de Privacidade<span className="sr-only"> (abre em uma nova aba)</span>
      </a>
      .
    </p>
  );
}
