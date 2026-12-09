"use client";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { isHexColor } from "@/lib/domain/theme";

interface HexColorInputProps {
  id: string;
  /** Accessible name of the field (the visible label is rendered by the parent). */
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Optional colors can be cleared. */
  optional?: boolean;
  describedBy?: string;
}

/** Color picker + hex text field sharing one value, with validation feedback (`#rrggbb`). */
export function HexColorInput({ id, label, value, onChange, error, optional = false, describedBy }: HexColorInputProps) {
  const valid = isHexColor(value);
  const invalid = Boolean(error) || (value !== "" && !valid);

  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={`${label}: escolher cor`}
        value={valid ? value.toLowerCase() : "#000000"}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-input bg-card p-1"
      />
      <Input
        id={id}
        value={value}
        onChange={(event) => {
          const next = event.target.value.trim();
          onChange(next === "" || next.startsWith("#") ? next : `#${next}`);
        }}
        placeholder="#1a2b3c"
        maxLength={7}
        spellCheck={false}
        autoCapitalize="none"
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        className="max-w-32 font-mono"
      />
      {optional && value ? (
        <Button variant="ghost" size="sm" onClick={() => onChange("")} aria-label={`Remover ${label.toLowerCase()}`}>
          Limpar
        </Button>
      ) : null}
    </div>
  );
}
