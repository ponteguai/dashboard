"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { buildFrontendPrompt } from "@/lib/domain/frontend-prompt";

interface CustomFrontendCardProps {
  slug: string;
  storeName: string;
  /** Store-tied public MCP address, or null when the platform has none configured. */
  mcpUrl: string | null;
  /** The store's external frontend (its main address), or null when the platform serves the store. */
  externalFrontendUrl: string | null;
}

/** A prompt the owner pastes into an AI tool so that it builds a custom storefront on top of the Ponteguai API (through the MCP server). */
export function CustomFrontendCard({ slug, storeName, mcpUrl, externalFrontendUrl }: CustomFrontendCardProps) {
  const prompt = useMemo(() => buildFrontendPrompt({ slug, storeName, mcpUrl }), [slug, storeName, mcpUrl]);
  const promptId = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [copied, setCopied] = useState(false);
  const externalFrontend = externalFrontendUrl;

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("Prompt copiado.");
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      field.current?.focus();
      field.current?.select();
      toast.error("Não foi possível copiar automaticamente.", "O texto foi selecionado: copie com Ctrl+C (ou Cmd+C).");
    }
  }

  return (
    <Card>
      <CardHeader className="sm:flex-col sm:items-start">
        <CardTitle className="flex items-center gap-2">
          <Sparkles aria-hidden="true" className="size-4 text-primary" />
          Quer uma loja mais personalizada?
        </CardTitle>
        <CardDescription>
          Copie o prompt abaixo e cole em uma ferramenta de IA, como ChatGPT, Claude, Lovable, Cursor ou v0. Ela se conecta ao MCP da Ponteguai, lê o seu catálogo real e gera um site que usa a API da Ponteguai. Publique onde preferir (Vercel,
          Netlify, Cloudflare Pages...) e cadastre o endereço do site no card “Integração com front externo”, logo abaixo, em “Endereço da loja (front externo)”.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {externalFrontend ? (
          <Alert tone="info" title="Esta loja já usa um front externo">
            A loja é servida pelo front externo em <strong className="break-all">{externalFrontend}</strong>, e a plataforma não a exibe. Por isso o design da plataforma (editor manual e pré-visualização) fica oculto. Para voltar a usá-lo, esvazie o “Endereço da loja (front externo)” no card abaixo.
          </Alert>
        ) : null}
        <div className="space-y-2">
          <label htmlFor={promptId} className="text-sm font-medium">
            Prompt para a ferramenta de IA
          </label>
          <textarea
            id={promptId}
            ref={field}
            readOnly
            value={prompt}
            rows={14}
            onFocus={(event) => event.currentTarget.select()}
            className="w-full resize-y rounded-md border border-input bg-muted/40 px-3 py-2 font-mono text-xs leading-relaxed focus-visible:outline-2 focus-visible:outline-ring"
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={copy}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              Copiar prompt
            </Button>
            <span role="status" aria-live="polite" className="text-sm text-success">
              {copied ? "Prompt copiado." : ""}
            </span>
          </div>
        </div>
        <Alert tone="warning">Com um front externo cadastrado, a Ponteguai deixa de exibir a loja no próprio site (mostra só um aviso com o link) e a loja não pode ter domínio personalizado.</Alert>
      </CardContent>
    </Card>
  );
}
