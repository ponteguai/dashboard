const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, signDisplay: "exceptZero" });

/** Formats integer centavos as `R$ 1.234,56`. Non-integers are rounded (display only). */
export function formatBRL(cents: number): string {
  return brl.format(Math.round(cents) / 100).replace(/\u00a0/g, " ");
}

/**
 * Parses what a person types in a reais field into integer centavos.
 * Accepts `1.234,56`, `1234,56`, `1234.56`, `R$ 12`, `0,5`. Returns null for blank or invalid input.
 */
export function parseReaisToCents(input: string): number | null {
  const text = input.replace(/R\$/gi, "").replace(/\s+/g, "");
  if (text === "") return null;

  let normalized: string;
  if (text.includes(",")) {
    if (!/^\d{1,3}(\.\d{3})*,\d{1,2}$|^\d+,\d{1,2}$/.test(text)) return null;
    normalized = text.replace(/\./g, "").replace(",", ".");
  } else if (text.includes(".")) {
    if (/^\d+\.\d{1,2}$/.test(text)) normalized = text;
    else if (/^\d{1,3}(\.\d{3})+$/.test(text)) normalized = text.replace(/\./g, "");
    else return null;
  } else if (/^\d+$/.test(text)) {
    normalized = text;
  } else {
    return null;
  }

  const [whole = "0", fraction = ""] = normalized.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Integer centavos to the plain text of an input (`1234,56`), without currency symbol or thousand separators. */
export function centsToReaisInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return "";
  const value = Math.abs(Math.round(cents));
  const whole = Math.floor(value / 100);
  const fraction = String(value % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${whole},${fraction}`;
}

/** Percentage change from `previous` to `current`; null when there is no base to compare with. */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export function formatPercent(value: number): string {
  return `${percent.format(value)}%`;
}
