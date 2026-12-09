import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { statusMeta, type StatusKind, type Tone } from "@/lib/domain/status";

const badgeVariants = cva("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", {
  variants: {
    tone: {
      neutral: "border-border bg-secondary text-secondary-foreground",
      info: "border-blue-200 bg-blue-50 text-info",
      success: "border-green-200 bg-green-50 text-success",
      warning: "border-amber-200 bg-amber-50 text-warning",
      danger: "border-red-200 bg-red-50 text-destructive",
    } satisfies Record<Tone, string>,
  },
  defaultVariants: { tone: "neutral" },
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/** Status pill with the pt-BR label and color of an order, shipment, payment, store or domain status. */
export function StatusBadge({ kind, status, className }: { kind: StatusKind; status: string; className?: string }) {
  const meta = statusMeta(kind, status);
  return (
    <Badge tone={meta.tone} className={className}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {meta.label}
    </Badge>
  );
}
