"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Color picker + hex text field sharing one value, posted as `name` (blank clears the color). */
export function ColorField({ name, defaultValue, id, error }: { name: string; defaultValue?: string | null; id: string; error?: string }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const valid = HEX.test(value);

  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label="Escolher cor"
        value={valid ? value.toLowerCase() : "#0f766e"}
        onChange={(event) => setValue(event.target.value)}
        className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-input bg-card p-1"
      />
      <Input
        id={id}
        name={name}
        value={value}
        onChange={(event) => setValue(event.target.value.startsWith("#") || event.target.value === "" ? event.target.value : `#${event.target.value}`)}
        placeholder="#0f766e"
        maxLength={7}
        spellCheck={false}
        autoCapitalize="none"
        aria-invalid={error || (value !== "" && !valid) ? true : undefined}
        aria-describedby={error ? `${id}-hint ${id}-error` : `${id}-hint`}
        className="max-w-36 font-mono"
      />
      {value ? (
        <Button variant="ghost" size="sm" onClick={() => setValue("")}>
          Remover cor
        </Button>
      ) : null}
    </div>
  );
}
