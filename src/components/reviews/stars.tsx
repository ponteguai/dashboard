import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Read-only stars: filled up to the rating. Announced as "4 de 5 estrelas". */
export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span role="img" aria-label={`${rating} de 5 ${rating === 1 ? "estrela" : "estrelas"}`} className={cn("inline-flex items-center gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} aria-hidden="true" className={cn("size-4", value <= rating ? "fill-amber-400 text-amber-500" : "text-muted-foreground/40")} />
      ))}
    </span>
  );
}
