"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { slugHints, slugify } from "@/lib/domain/slug";
import { platformAddressLabel, trackingUrlConfigFromEnv } from "@/lib/domain/urls";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

interface SlugFieldProps {
  /** Id of the name input to derive the suggestion from. When omitted, no auto-suggestion is made. */
  nameInputId?: string;
  defaultValue?: string;
  error?: string;
  hint?: React.ReactNode;
}

/** Slug input with live normalization hints. Suggests a slug from the store name until the person edits it. */
export function SlugField({ nameInputId, defaultValue = "", error, hint }: SlugFieldProps) {
  const [slug, setSlug] = useState(defaultValue);
  const [touched, setTouched] = useState(Boolean(defaultValue));
  const hints = slugHints(slug);
  const normalized = slugify(slug);

  return (
    <FormField
      label="Endereço da loja (slug)"
      htmlFor="slug"
      error={error}
      required
      hint={
        <>
          {hint ?? "De 3 a 40 caracteres: letras minúsculas sem acento, números e hífens."}
          {slug ? (
            <>
              {" "}
              Endereço: <strong className="text-foreground">{platformAddressLabel(normalized || "…", trackingUrlConfigFromEnv()) ?? `/${normalized || "…"}`}</strong>
            </>
          ) : null}
        </>
      }
    >
      <Input
        {...fieldAria("slug", { hint: true, error })}
        name="slug"
        value={slug}
        maxLength={40}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required
        onChange={(event) => {
          setTouched(true);
          setSlug(event.target.value);
        }}
        onFocus={() => {
          if (!touched && nameInputId) {
            const name = document.getElementById(nameInputId) as HTMLInputElement | null;
            if (name?.value) setSlug(slugify(name.value));
          }
        }}
      />
      {hints.length > 0 ? (
        <ul className="space-y-1" aria-live="polite">
          {hints.map((message) => (
            <li key={message} className="flex items-center gap-1.5 text-xs text-warning">
              <Info aria-hidden="true" className="size-3.5 shrink-0" />
              {message}
            </li>
          ))}
          {normalized && normalized !== slug ? (
            <li>
              <button type="button" className="text-xs font-medium text-primary underline underline-offset-2" onClick={() => setSlug(normalized)}>
                Usar “{normalized}”
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </FormField>
  );
}
