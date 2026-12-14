"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { parseHttpsOrigin } from "@/lib/domain/urls";
import { MAX_ALLOWED_ORIGINS } from "@/lib/schemas/stores";

interface OriginsEditorProps {
  defaultMain?: string | null;
  defaultExtras?: string[];
  mainError?: string;
  extrasError?: string;
}

/** The store's own frontend: a main address (`externalFrontendUrl`) and a short list of "also allowed" origins (`allowedOrigins`, posted as JSON). */
export function OriginsEditor({ defaultMain = null, defaultExtras = [], mainError, extrasError }: OriginsEditorProps) {
  const [main, setMain] = useState(defaultMain ?? "");
  const [extras, setExtras] = useState<string[]>(defaultExtras);
  // The submitted message goes away once the list is edited
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const hasMain = main.trim() !== "";
  const mainInvalid = hasMain && parseHttpsOrigin(main) === null;
  // Extra origins need a main address: they are not sent without it
  const filled = hasMain ? extras.map((origin) => origin.trim()).filter(Boolean) : [];
  const hasInvalid = extras.some((origin) => origin.trim() !== "" && parseHttpsOrigin(origin) === null);
  const shownError = extrasError && extrasError !== dismissedError ? extrasError : undefined;

  const edit = (update: (current: string[]) => string[]) => {
    setDismissedError(extrasError ?? null);
    setExtras(update);
  };

  return (
    <div className="space-y-4">
      <p id="origins-hint" className="text-xs text-muted-foreground">
        Se você hospeda o front da loja em outro endereço (por exemplo na Vercel), informe aqui o endereço dele. Com ele, a plataforma deixa de exibir a loja (só mostra um aviso com o link) e os e-mails ao comprador apontam para ele. A loja não pode ter domínio personalizado ao mesmo tempo: ao salvar o endereço, os domínios personalizados da loja são removidos (você confirma antes). Use só a origem https, sem caminho; <code>localhost</code> já é sempre permitido.
      </p>
      <FormField
        label="Endereço da loja (front externo)"
        htmlFor="externalFrontendUrl"
        error={mainError ?? (mainInvalid ? "Use um endereço que comece com https:// e não tenha caminho, parâmetros nem usuário." : undefined)}
        hint="O endereço principal: https://minha-loja.vercel.app. Deixe em branco para a plataforma exibir a loja."
      >
        <Input
          {...fieldAria("externalFrontendUrl", { hint: true, error: mainError })}
          name="externalFrontendUrl"
          value={main}
          inputMode="url"
          placeholder="https://minha-loja.vercel.app"
          autoCapitalize="none"
          spellCheck={false}
          onChange={(event) => setMain(event.target.value)}
        />
      </FormField>

      <input type="hidden" name="allowedOrigins" value={JSON.stringify(filled)} />
      <fieldset className="space-y-2" disabled={!hasMain} aria-describedby={["origins-extra-hint", hasInvalid ? "origins-invalid" : null, shownError ? "origins-error" : null].filter(Boolean).join(" ")}>
        <legend className="text-sm font-medium">Também permitidas</legend>
        <p id="origins-extra-hint" className="text-xs text-muted-foreground">
          Outras origens https que também podem chamar a API da loja (por exemplo, um endereço de testes). Até {MAX_ALLOWED_ORIGINS}; só com o endereço da loja preenchido.
        </p>
        <ul className="space-y-2">
          {extras.map((origin, index) => {
            const invalid = origin.trim() !== "" && parseHttpsOrigin(origin) === null;
            return (
              <li key={index} className="flex items-center gap-2">
                <Input
                  aria-label={`Origem também permitida ${index + 1}`}
                  value={origin}
                  inputMode="url"
                  placeholder="https://teste.minha-loja.vercel.app"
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
        <Button variant="outline" size="sm" disabled={extras.length >= MAX_ALLOWED_ORIGINS} onClick={() => edit((current) => [...current, ""])}>
          <Plus aria-hidden="true" />
          Adicionar origem
        </Button>
      </fieldset>
    </div>
  );
}
