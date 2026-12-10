import { cn } from "@/lib/utils";
import { formatLimit, usageOf } from "@/lib/domain/billing";

const BAR: Record<ReturnType<typeof usageOf>["level"], string> = {
  ok: "bg-primary",
  warning: "bg-amber-500",
  full: "bg-destructive",
  unlimited: "bg-primary/40",
};

/** Usage versus a plan limit, as an accessible progress bar. `fullText` replaces the default message at the limit; `upgradeHref` adds an upgrade link there. */
export function UsageMeter({ label, used, limit, hint, fullText, upgradeHref }: { label: string; used: number; limit: number | null; hint?: string; fullText?: string; upgradeHref?: string }) {
  const usage = usageOf(used, limit);
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-sm tabular-nums text-muted-foreground">
          {used} de {formatLimit(limit)}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={`Uso de ${label.toLowerCase()}`}
        aria-valuemin={0}
        aria-valuemax={limit ?? undefined}
        aria-valuenow={used}
        aria-valuetext={limit === null ? `${used}, ilimitado` : `${used} de ${limit}`}
        className="h-2 overflow-hidden rounded-full bg-secondary"
      >
        <div className={cn("h-full rounded-full transition-[width]", BAR[usage.level])} style={{ width: `${usage.percent ?? 12}%` }} />
      </div>
      {usage.level === "full" ? (
        <p className="text-xs font-medium text-destructive">
          {fullText ?? "Limite atingido: não é possível adicionar mais."}
          {upgradeHref ? (
            <>
              {" "}
              <a href={upgradeHref} className="underline underline-offset-2">
                Ver planos e fazer upgrade
              </a>
            </>
          ) : null}
        </p>
      ) : null}
      {usage.level === "warning" ? <p className="text-xs text-warning">Perto do limite do plano.</p> : null}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
