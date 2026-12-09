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
  const filled = origins.map((origin) => origin.trim()).filter(Boolean);

  return (
    <fieldset className="space-y-2" aria-describedby="origins-hint">
      <legend className="text-sm font-medium">Origens permitidas (frontend externo)</legend>
      <p id="origins-hint" className="text-xs text-muted-foreground">
        Se você hospeda o front da loja em outro endereço (por exemplo na Vercel), liste aqui a origem https dele para que o navegador possa chamar a API pública desta loja. Use só o endereço, sem caminho:{" "}
        <code>https://minha-loja.vercel.app</code>. <code>localhost</code> já é sempre permitido. Máximo de {MAX_ORIGINS}.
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
                aria-invalid={invalid ? true : undefined}
                autoCapitalize="none"
                spellCheck={false}
                onChange={(event) => setOrigins((current) => current.map((entry, position) => (position === index ? event.target.value : entry)))}
              />
              <Button variant="ghost" size="icon-sm" aria-label={`Remover origem ${index + 1}`} onClick={() => setOrigins((current) => current.filter((_, position) => position !== index))}>
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
      {origins.some((origin) => origin.trim() !== "" && parseHttpsOrigin(origin) === null) ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          Cada origem deve começar com https:// e não ter caminho, parâmetros nem usuário.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <Button variant="outline" size="sm" disabled={origins.length >= MAX_ORIGINS} onClick={() => setOrigins((current) => [...current, ""])}>
        <Plus aria-hidden="true" />
        Adicionar origem
      </Button>
    </fieldset>
  );
}
