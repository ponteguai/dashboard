"use client";

import { forwardRef, useState } from "react";
import { centsToReaisInput, parseReaisToCents } from "@/lib/format/money";
import { cn } from "@/lib/utils";
import { fieldClasses } from "./input";

interface MoneyInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange" | "type" | "name"> {
  /** Name of the hidden field that carries integer centavos (blank when empty or invalid). */
  name: string;
  defaultCents?: number | null;
  /** Reports the parsed value on every change (null when blank or invalid). */
  onCentsChange?: (cents: number | null) => void;
}

/**
 * Text input in reais (`1.234,56`) that submits integer centavos through a hidden field of the same `name`,
 * so server schemas always receive cents.
 */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput(
  { name, defaultCents, onCentsChange, className, onBlur, ...props },
  ref,
) {
  const [text, setText] = useState(() => centsToReaisInput(defaultCents));
  const cents = parseReaisToCents(text);
  const invalid = text.trim() !== "" && cents === null;

  return (
    <div className="relative">
      <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
        R$
      </span>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        value={text}
        aria-invalid={invalid ? true : props["aria-invalid"]}
        onChange={(event) => {
          setText(event.target.value);
          onCentsChange?.(parseReaisToCents(event.target.value));
        }}
        onBlur={(event) => {
          const parsed = parseReaisToCents(event.target.value);
          if (parsed !== null) setText(centsToReaisInput(parsed));
          onBlur?.(event);
        }}
        className={cn(fieldClasses, "h-10 pl-9 tabular-nums", className)}
        {...props}
      />
      <input type="hidden" name={name} value={cents === null ? "" : String(cents)} />
      {invalid ? (
        <span role="alert" className="sr-only">
          Valor inválido
        </span>
      ) : null}
    </div>
  );
});
