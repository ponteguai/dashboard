"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseHttpsOrigin } from "@/lib/domain/urls";

const MAX_ORIGINS = 10;

/** List editor for `allowedOrigins`. Posts a JSON list as `allowedOrigins`. */
export function OriginsEditor({ defaultOrigins = [], error }: { defaultOrigins?: string[]; error?: string }) {
  const [origins, setOrigins] = useState<string[]>(defaultOrigins);
  // The submitted message goes away once the list is edited
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const filled = origins.map((origin) => origin.trim()).filter(Boolean);
  const hasInvalid = origins.some((origin) => origin.trim() !== "" && parseHttpsOrigin(origin) === null);
  const shownError = error && error !== dismissedError ? error : undefined;

  const edit = (update: (current: string[]) => string[]) => {
    setDismissedError(error ?? null);
    setOrigins(update);
  };

  return (
    <fieldset className="space-y-2" aria-describedby={["origins-hint", hasInvalid ? "origins-invalid" : null, shownError ? "origins-error" : null].filter(Boolean).join(" ")}>
      <legend className="text-sm font-medium">Origens permitidas (frontend externo)</legend>
      <p id="origins-hint" className="text-xs text-muted-foreground">
        Se você hospeda o front da loja em outro endereço (por exemplo na Vercel), liste aqui a origem https dele. Use só o endereço, sem caminho:{" "}
        <code>https://minha-loja.vercel.app</code>. <code>localhost</code> já é sempre permitido. Máximo de {MAX_ORIGINS}.{" "}
        <strong>A primeira origem é o endereço da loja:</strong> com ela, a plataforma deixa de exibir a loja (só mostra um aviso com o link) e os e-mails ao comprador apontam para ela. A loja não pode ter domínio personalizado ao mesmo tempo: ao salvar origens, os domínios personalizados da loja são removidos (você confirma antes).
      </p>
      <input type="hidden" name="allowedOrigins" value={JSON.stringify(filled)} />
      <ul className="space-y-2">
        {origins.map((origin, index) => {
          const invalid = origin.trim() !== "" && parseHttpsOrigin(origin) === null;
          return (
            <li key={index} className="flex items-center gap-2">
              <Input
                aria-label={`Origem ${index + 1}`}
                value={origin}
                inputMode="url"
                placeholder="https://minha-loja.vercel.app"
                aria-invalid={invalid || shownError ? true : undefined}
                aria-describedby={invalid ? "origins-invalid" : undefined}
                autoCapitalize="none"
                spellCheck={false}
                onChange={(event) => edit((current) => current.map((entry, position) => (position === index ? event.target.value : entry)))}
              />
              <Button variant="ghost" size="icon-sm" aria-label={`Remover origem ${index + 1}`} onClick={() => edit((current) => current.filter((_, position) => position !== index))}>
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
      {hasInvalid ? (
        <p id="origins-invalid" role="alert" className="text-xs font-medium text-destructive">
          Cada origem deve começar com https:// e não ter caminho, parâmetros nem usuário.
        </p>
      ) : null}
      {shownError ? (
        <p id="origins-error" role="alert" className="text-xs font-medium text-destructive">
          {shownError}
        </p>
      ) : null}
      <Button variant="outline" size="sm" disabled={origins.length >= MAX_ORIGINS} onClick={() => edit((current) => [...current, ""])}>
        <Plus aria-hidden="true" />
        Adicionar origem
      </Button>
    </fieldset>
  );
}
