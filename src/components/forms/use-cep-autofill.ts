"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  cepAutofill,
  cepDigits,
  cepStatusMessage,
  maskCep,
  type CepAutofillField,
  type CepAutofillValues,
  type CepLookupResult,
  type CepLookupStatus,
} from "@/lib/domain/address";

export const CEP_LOOKUP_DELAY_MS = 400;

interface UseCepAutofillOptions {
  initialCep?: string;
  initial?: Partial<CepAutofillValues>;
  /** The Server Action (injected so tests do not reach the server). */
  lookup: (postalCode: string) => Promise<CepLookupResult>;
  /** After an address is found and applied (e.g. to focus the number field). */
  onFound?: () => void;
  delayMs?: number;
}

/**
 * CEP field + street/neighborhood/city/state with autocomplete: once the CEP has 8 digits it is looked up (debounced;
 * answers for a CEP that is no longer in the field are ignored) and fills only the fields the person has not typed in.
 * Failures only change the status line: the form always stays fillable by hand.
 */
export function useCepAutofill({ initialCep = "", initial = {}, lookup, onFound, delayMs = CEP_LOOKUP_DELAY_MS }: UseCepAutofillOptions) {
  const [cep, setCep] = useState(() => maskCep(initialCep));
  const [values, setValues] = useState<CepAutofillValues>(() => ({
    street: initial.street ?? "",
    neighborhood: initial.neighborhood ?? "",
    city: initial.city ?? "",
    state: initial.state ?? "",
  }));
  const [status, setStatus] = useState<CepLookupStatus>("idle");
  const edited = useRef(new Set<CepAutofillField>());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sequence = useRef(0);
  const latest = useRef({ lookup, onFound });

  useEffect(() => {
    latest.current = { lookup, onFound };
  });

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      sequence.current += 1;
    },
    [],
  );

  const onCepChange = useCallback(
    (raw: string) => {
      const masked = maskCep(raw);
      setCep(masked);
      if (timer.current) clearTimeout(timer.current);
      const request = ++sequence.current;
      const digits = cepDigits(masked);
      if (digits.length !== 8) {
        setStatus("idle");
        return;
      }
      setStatus("loading");
      timer.current = setTimeout(async () => {
        timer.current = null;
        let result: CepLookupResult;
        try {
          result = await latest.current.lookup(digits);
        } catch {
          result = { status: "unavailable" };
        }
        if (request !== sequence.current) return;
        setStatus(result.status === "invalid" ? "idle" : result.status);
        if (result.status !== "found") return;
        const typed = new Set(edited.current);
        setValues((current) => cepAutofill(current, typed, result.address));
        latest.current.onFound?.();
      }, delayMs);
    },
    [delayMs],
  );

  const setField = useCallback((field: CepAutofillField, value: string) => {
    edited.current.add(field);
    setValues((current) => ({ ...current, [field]: value }));
  }, []);

  return { cep, onCepChange, values, setField, status, message: cepStatusMessage(status) };
}
