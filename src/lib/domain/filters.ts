/** Client-side checks of the GET filter forms. The server silently drops invalid filters; this tells the user why. */

export type FilterRule =
  | { kind: "uuid"; field: string; label: string }
  | { kind: "pattern"; field: string; label: string; pattern: string; message: string }
  /** Two `YYYY-MM-DD` fields (`<input type="date">`): the first may not be after the second. */
  | { kind: "dateRange"; from: string; to: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Field name -> message. Empty values are fine (an empty filter means "all"). */
export function validateFilters(values: Record<string, string>, rules: readonly FilterRule[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const rule of rules) {
    if (rule.kind === "dateRange") {
      const from = (values[rule.from] ?? "").trim();
      const to = (values[rule.to] ?? "").trim();
      if (from && to && from > to) errors[rule.from] = "A data inicial não pode ser depois da data final.";
      continue;
    }
    const value = (values[rule.field] ?? "").trim();
    if (!value) continue;
    if (rule.kind === "uuid" && !UUID.test(value)) errors[rule.field] = `${rule.label}: informe o ID completo (formato UUID).`;
    if (rule.kind === "pattern" && !new RegExp(`^(?:${rule.pattern})$`).test(value)) errors[rule.field] = `${rule.label}: ${rule.message}`;
  }
  return errors;
}
