import type { StoreTheme } from "@/lib/api/types";
import { layoutSummary, paletteSwatches } from "@/lib/domain/theme";

/** Color chips of a palette (name + hex as accessible text). */
export function PaletteSwatches({ palette, showHex = false }: { palette: StoreTheme["palette"]; showHex?: boolean }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Paleta de cores">
      {paletteSwatches(palette).map((swatch) => (
        <li key={swatch.key} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-6 rounded-full border border-black/10 shadow-sm" style={{ backgroundColor: swatch.color }} />
          <span className="sr-only">
            {swatch.label}: {swatch.color}
          </span>
          {showHex ? <span className="font-mono text-xs text-muted-foreground">{swatch.color}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Palette + the main layout choices of a design. */
export function ThemeSummary({ theme, showHex = false }: { theme: StoreTheme; showHex?: boolean }) {
  return (
    <div className="space-y-3">
      <PaletteSwatches palette={theme.palette} showHex={showHex} />
      <ul className="space-y-0.5 text-sm text-muted-foreground">
        {layoutSummary(theme).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="text-sm">
        <span className="text-muted-foreground">Título: </span>
        <span className="font-medium">{theme.hero.headline}</span>
      </p>
    </div>
  );
}
