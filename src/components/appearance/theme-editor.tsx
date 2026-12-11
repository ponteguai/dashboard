"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Loader2, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { previewThemeAction, saveThemeAction } from "@/app/(dashboard)/stores/theme-actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { useNow } from "@/hooks/use-now";
import type { StoreTheme } from "@/lib/api/types";
import { CARD_STYLES, DENSITIES, FONT_PAIRS, FOOTER_STYLES, GRID_STYLES, HEADER_STYLES, HERO_STYLES, RADII } from "@/lib/api/types";
import {
  CARD_LABELS,
  DENSITY_LABELS,
  FONT_PAIR_LABELS,
  FONT_STACKS,
  FOOTER_LABELS,
  GRID_LABELS,
  HEADER_LABELS,
  HERO_LABELS,
  PALETTE_LABELS,
  RADIUS_LABELS,
  SECTION_LABELS,
  contrastWarnings,
  draftToTheme,
  isPreviewExpired,
  moveSection,
  sameTheme,
  themeToDraft,
  toggleSection,
  type PaletteKey,
  type ThemeDraft,
} from "@/lib/domain/theme";
import { withPreviewToken } from "@/lib/domain/urls";
import { ABOUT_MAX, BENEFITS_MAX, BENEFIT_TEXT_MAX, BENEFIT_TITLE_MAX, CTA_MAX, HEADLINE_MAX, SUBHEADLINE_MAX } from "@/lib/schemas/theme";
import { cn } from "@/lib/utils";
import { HexColorInput } from "./hex-color-input";
import { StorefrontPreview } from "./storefront-preview";

const FONT_SAMPLE = "Moda, tecnologia e muito mais — 1234";

function Counter({ value, max }: { value: string; max: number }) {
  return (
    <span className={cn("tabular-nums", value.length > max ? "text-destructive" : "text-muted-foreground")}>
      {value.length}/{max}
    </span>
  );
}

function OptionSelect<T extends string>({
  id,
  label,
  value,
  options,
  labels,
  onChange,
  error,
}: {
  id: string;
  label: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
  error?: string;
}) {
  return (
    <FormField label={label} htmlFor={id} error={error}>
      <Select {...fieldAria(id, { error })} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </Select>
    </FormField>
  );
}

interface ThemeEditorProps {
  storeId: string;
  /** The design being edited (the saved one, a suggestion or the default look). */
  seed: StoreTheme;
  /** What is saved in the store right now (to enable "Salvar" only when something changed). */
  savedTheme: StoreTheme | null;
  /** Public address of the storefront (to build the preview URL); null when not configured. */
  storefrontBase: string | null;
  /** Put the editor back on the saved design. */
  onRestore?: () => void;
}

/**
 * Manual design editor. Every valid change is previewed on the real storefront (a signed preview token is requested
 * ~800 ms after the last edit); "Salvar" applies it to the store.
 */
export function ThemeEditor({ storeId, seed, savedTheme, storefrontBase, onRestore }: ThemeEditorProps) {
  const router = useRouter();
  const now = useNow();
  const [draft, setDraft] = useState<ThemeDraft>(() => themeToDraft(seed));
  const [apiErrors, setApiErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ token: string; expiresAt: string; key: string } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  const parsed = draftToTheme(draft);
  const themeKey = parsed.success ? JSON.stringify(parsed.theme) : null;
  const expired = preview ? isPreviewExpired(preview.expiresAt, now) : false;
  const needsPreview = themeKey !== null && (preview?.key !== themeKey || expired);
  const delay = preview ? 800 : 150;

  useEffect(() => {
    if (!themeKey || !needsPreview) return;
    const theme = JSON.parse(themeKey) as StoreTheme;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await previewThemeAction(storeId, theme);
        if (cancelled) return;
        if (result.ok) {
          setPreview({ token: result.token, expiresAt: result.expiresAt, key: themeKey });
          setPreviewError(null);
        } else {
          setPreviewError(result.error);
        }
      } catch {
        if (!cancelled) setPreviewError("Não foi possível atualizar a pré-visualização.");
      }
    }, delay);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [themeKey, needsPreview, delay, storeId]);

  const set = <K extends keyof ThemeDraft>(key: K, value: ThemeDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setApiErrors({});
  };

  const error = (path: string): string | undefined => apiErrors[path] ?? (parsed.success ? undefined : parsed.fieldErrors[path]);
  const paletteError = (key: PaletteKey) => error(`palette.${key}`);
  const warnings = contrastWarnings({ background: draft.background, surface: draft.surface, text: draft.text, muted: draft.muted || null });
  const changed = parsed.success ? !sameTheme(parsed.theme, savedTheme) : true;
  const previewUrl = preview && storefrontBase && !expired ? withPreviewToken(storefrontBase, preview.token) : null;

  function save() {
    if (!parsed.success || saving) return;
    const theme = parsed.theme;
    startSaving(async () => {
      try {
        const result = await saveThemeAction(storeId, theme);
        if (result.ok) {
          setApiErrors({});
          toast.success(result.message ?? "Design aplicado à loja.");
          router.refresh();
        } else {
          setApiErrors(result.fieldErrors ?? {});
          toast.error(result.error, result.detail);
        }
      } catch {
        toast.error("Não foi possível salvar o design. Tente novamente.");
      }
    });
  }

  const paletteFields: PaletteKey[] = ["primary", "accent", "background", "surface", "text", "muted"];
  const draftKeyOf = (key: PaletteKey) => key as keyof ThemeDraft;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
      <div className="space-y-6">
        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Cores</CardTitle>
            <CardDescription>Use o formato #rrggbb. Se o texto ficar difícil de ler, a loja corrige automaticamente para preto ou branco.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {paletteFields.map((key) => (
                <FormField key={key} label={PALETTE_LABELS[key]} htmlFor={`color-${key}`} error={paletteError(key)}>
                  <HexColorInput
                    id={`color-${key}`}
                    label={PALETTE_LABELS[key]}
                    value={draft[draftKeyOf(key)] as string}
                    optional={key === "accent" || key === "muted"}
                    error={paletteError(key)}
                    onChange={(value) => set(draftKeyOf(key), value as never)}
                    describedBy={paletteError(key) ? `color-${key}-error` : undefined}
                  />
                </FormField>
              ))}
            </div>
            {warnings.map((warning) => (
              <Alert key={warning.field} tone="warning">
                {warning.message}
              </Alert>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tipografia e estilo</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Fonte</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {FONT_PAIRS.map((pair) => (
                  <label key={pair} className={cn("flex cursor-pointer flex-col gap-1 rounded-lg border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", draft.fontPair === pair ? "border-primary bg-primary-light/40" : "border-border hover:bg-secondary/40")}>
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <input type="radio" name="fontPair" value={pair} checked={draft.fontPair === pair} onChange={() => set("fontPair", pair)} className="accent-primary" />
                      {FONT_PAIR_LABELS[pair]}
                    </span>
                    <span className="text-sm text-muted-foreground" style={{ fontFamily: FONT_STACKS[pair] }}>
                      {FONT_SAMPLE}
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Os exemplos usam fontes do seu sistema; a loja carrega as fontes próprias de cada estilo.</p>
              {error("fontPair") ? <p role="alert" className="text-xs font-medium text-destructive">{error("fontPair")}</p> : null}
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              <OptionSelect id="radius" label="Cantos" value={draft.radius} options={RADII} labels={RADIUS_LABELS} onChange={(value) => set("radius", value)} error={error("radius")} />
              <OptionSelect id="density" label="Espaçamento" value={draft.density} options={DENSITIES} labels={DENSITY_LABELS} onChange={(value) => set("density", value)} error={error("density")} />
              <OptionSelect id="header" label="Cabeçalho" value={draft.header} options={HEADER_STYLES} labels={HEADER_LABELS} onChange={(value) => set("header", value)} error={error("layout.header")} />
              <OptionSelect id="hero" label="Destaque da página inicial" value={draft.hero} options={HERO_STYLES} labels={HERO_LABELS} onChange={(value) => set("hero", value)} error={error("layout.hero")} />
              <OptionSelect id="grid" label="Grade de produtos" value={draft.grid} options={GRID_STYLES} labels={GRID_LABELS} onChange={(value) => set("grid", value)} error={error("layout.grid")} />
              <OptionSelect id="card" label="Cartão do produto" value={draft.card} options={CARD_STYLES} labels={CARD_LABELS} onChange={(value) => set("card", value)} error={error("layout.card")} />
              <OptionSelect id="footer" label="Rodapé" value={draft.footer} options={FOOTER_STYLES} labels={FOOTER_LABELS} onChange={(value) => set("footer", value)} error={error("layout.footer")} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Textos do destaque</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField label="Título" htmlFor="headline" error={error("hero.headline")} required hint={<Counter value={draft.headline} max={HEADLINE_MAX} />}>
              <Input {...fieldAria("headline", { hint: true, error: error("hero.headline") })} value={draft.headline} onChange={(event) => set("headline", event.target.value)} />
            </FormField>
            <FormField label="Subtítulo (opcional)" htmlFor="subheadline" error={error("hero.subheadline")} hint={<Counter value={draft.subheadline} max={SUBHEADLINE_MAX} />}>
              <Input {...fieldAria("subheadline", { hint: true, error: error("hero.subheadline") })} value={draft.subheadline} onChange={(event) => set("subheadline", event.target.value)} />
            </FormField>
            <FormField label="Texto do botão" htmlFor="ctaLabel" error={error("hero.ctaLabel")} required hint={<Counter value={draft.ctaLabel} max={CTA_MAX} />} className="sm:max-w-xs">
              <Input {...fieldAria("ctaLabel", { hint: true, error: error("hero.ctaLabel") })} value={draft.ctaLabel} onChange={(event) => set("ctaLabel", event.target.value)} />
            </FormField>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="sm:flex-col sm:items-start">
            <CardTitle>Seções da página inicial</CardTitle>
            <CardDescription>Marque o que aparece e use as setas para mudar a ordem.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-2">
              {draft.sections.map((section, index) => (
                <li key={section.key} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                  <label className="flex flex-1 items-center gap-2 text-sm">
                    <Checkbox checked={section.enabled} onChange={(event) => set("sections", toggleSection(draft.sections, section.key, event.target.checked))} />
                    <span className={section.enabled ? "font-medium" : "text-muted-foreground"}>{SECTION_LABELS[section.key]}</span>
                  </label>
                  <Button variant="ghost" size="icon-sm" aria-label={`Mover ${SECTION_LABELS[section.key]} para cima`} disabled={index === 0} onClick={() => set("sections", moveSection(draft.sections, index, -1))}>
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Mover ${SECTION_LABELS[section.key]} para baixo`} disabled={index === draft.sections.length - 1} onClick={() => set("sections", moveSection(draft.sections, index, 1))}>
                    <ArrowDown aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ol>
            {error("sections") ? <p role="alert" className="mt-2 text-xs font-medium text-destructive">{error("sections")}</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sobre a loja e vantagens</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormField label="Sobre a loja (opcional)" htmlFor="about" error={error("about")} hint={<Counter value={draft.about} max={ABOUT_MAX} />}>
              <Textarea {...fieldAria("about", { hint: true, error: error("about") })} rows={4} value={draft.about} onChange={(event) => set("about", event.target.value)} />
            </FormField>

            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">Vantagens (até {BENEFITS_MAX})</legend>
              {draft.benefits.map((benefit, index) => (
                <div key={index} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1fr_2fr_auto] sm:items-start">
                  <FormField label={`Título ${index + 1}`} htmlFor={`benefit-title-${index}`} error={error(`benefits.${index}.title`)} hint={<Counter value={benefit.title} max={BENEFIT_TITLE_MAX} />}>
                    <Input
                      {...fieldAria(`benefit-title-${index}`, { hint: true, error: error(`benefits.${index}.title`) })}
                      value={benefit.title}
                      onChange={(event) => set("benefits", draft.benefits.map((entry, position) => (position === index ? { ...entry, title: event.target.value } : entry)))}
                    />
                  </FormField>
                  <FormField label="Texto" htmlFor={`benefit-text-${index}`} error={error(`benefits.${index}.text`)} hint={<Counter value={benefit.text} max={BENEFIT_TEXT_MAX} />}>
                    <Input
                      {...fieldAria(`benefit-text-${index}`, { hint: true, error: error(`benefits.${index}.text`) })}
                      value={benefit.text}
                      onChange={(event) => set("benefits", draft.benefits.map((entry, position) => (position === index ? { ...entry, text: event.target.value } : entry)))}
                    />
                  </FormField>
                  <Button variant="ghost" size="icon-sm" className="sm:mt-6" aria-label={`Remover vantagem ${index + 1}`} onClick={() => set("benefits", draft.benefits.filter((_, position) => position !== index))}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              ))}
              {error("benefits") ? <p role="alert" className="text-xs font-medium text-destructive">{error("benefits")}</p> : null}
              <Button variant="outline" size="sm" disabled={draft.benefits.length >= BENEFITS_MAX} onClick={() => set("benefits", [...draft.benefits, { title: "", text: "" }])}>
                <Plus aria-hidden="true" />
                Adicionar vantagem
              </Button>
            </fieldset>
          </CardContent>
          <CardFooter className="justify-between">
            <div className="flex items-center gap-2">
              {onRestore ? (
                <Button variant="ghost" disabled={saving} onClick={onRestore}>
                  <RotateCcw aria-hidden="true" />
                  Voltar ao design salvo
                </Button>
              ) : null}
            </div>
            <div className="flex items-center gap-3">
              {!parsed.success ? <span className="text-xs text-destructive">Corrija os campos destacados para salvar.</span> : !changed ? <span className="text-xs text-muted-foreground">Sem alterações</span> : null}
              <Button onClick={save} disabled={saving || !parsed.success || !changed} aria-busy={saving}>
                {saving ? <Loader2 aria-hidden="true" className="animate-spin" /> : <Save aria-hidden="true" />}
                {saving ? "Salvando…" : "Salvar design"}
              </Button>
            </div>
          </CardFooter>
        </Card>
      </div>

      <aside className="xl:sticky xl:top-20 xl:self-start" aria-label="Pré-visualização do design em edição">
        <Card>
          <CardHeader>
            <CardTitle>Pré-visualização ao vivo</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!parsed.success ? <Alert tone="warning">Há campos inválidos: a pré-visualização mostra a última versão válida.</Alert> : null}
            {previewError ? <Alert tone="danger">{previewError}</Alert> : null}
            <StorefrontPreview
              configured={storefrontBase !== null}
              url={previewUrl}
              title="Pré-visualização do design em edição na loja real"
              busy={parsed.success && needsPreview}
              hint="Mostra a loja de verdade com este design, sem salvar. O link de prévia vale por 30 minutos."
            />
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
