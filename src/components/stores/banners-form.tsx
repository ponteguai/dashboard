"use client";

import { useId, useState } from "react";
import { ArrowDown, ArrowUp, ImageOff, Plus, Trash2 } from "lucide-react";
import { updateBannersAction } from "@/app/(dashboard)/stores/actions";
import { ImageUploader } from "@/components/forms/image-uploader";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation, validateWith } from "@/components/forms/use-client-validation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Switch } from "@/components/ui/switch";
import { useFormAction } from "@/hooks/use-form-action";
import type { Store, StoreBanner } from "@/lib/api/types";
import { bannerProblem, bannerStatus, bannerStatusLabel, fromLocalInput, linkKind, MAX_BANNERS, toLocalInput, type BannerStatus, type LinkKind } from "@/lib/domain/banners";
import type { UploadsConfig } from "@/lib/domain/uploads";
import { updateBannersSchema } from "@/lib/schemas/stores";

const validate = validateWith(updateBannersSchema);

/** A banner as the owner edits it: blank fields are empty strings and the dates are `datetime-local` values. */
interface Row {
  key: string;
  id: string | null;
  imageUrl: string;
  mobileImageUrl: string;
  alt: string;
  title: string;
  text: string;
  ctaLabel: string;
  linkKind: LinkKind;
  link: string;
  tone: "dark" | "light";
  position: "left" | "right";
  active: boolean;
  startsAt: string;
  endsAt: string;
}

let rowSequence = 0;
const nextKey = () => `banner-row-${(rowSequence += 1)}`;

const emptyRow = (): Row => ({
  key: nextKey(),
  id: null,
  imageUrl: "",
  mobileImageUrl: "",
  alt: "",
  title: "",
  text: "",
  ctaLabel: "",
  linkKind: "none",
  link: "",
  tone: "dark",
  position: "right",
  active: true,
  startsAt: "",
  endsAt: "",
});

const rowFromBanner = (banner: StoreBanner): Row => ({
  key: nextKey(),
  id: banner.id,
  imageUrl: banner.imageUrl,
  mobileImageUrl: banner.mobileImageUrl ?? "",
  alt: banner.alt,
  title: banner.title ?? "",
  text: banner.text ?? "",
  ctaLabel: banner.ctaLabel ?? "",
  linkKind: linkKind(banner.link),
  link: banner.link ?? "",
  tone: banner.tone,
  position: banner.position,
  active: banner.active,
  startsAt: toLocalInput(banner.startsAt),
  endsAt: toLocalInput(banner.endsAt),
});

/** The list as the action receives it (a button label without a link is dropped, a link kind of "none" clears the link). */
function serialize(rows: readonly Row[]) {
  return rows.map((row) => {
    const link = row.linkKind === "none" ? "" : row.link.trim();
    return {
      id: row.id,
      imageUrl: row.imageUrl,
      mobileImageUrl: row.mobileImageUrl,
      alt: row.alt,
      title: row.title,
      text: row.text,
      ctaLabel: link === "" ? "" : row.ctaLabel,
      link,
      tone: row.tone,
      position: row.position,
      active: row.active,
      startsAt: fromLocalInput(row.startsAt),
      endsAt: fromLocalInput(row.endsAt),
    };
  });
}

const STATUS_TONE: Record<BannerStatus, "success" | "info" | "neutral" | "warning"> = { visible: "success", scheduled: "info", ended: "neutral", off: "warning" };

/** How the banner is going to look: the picture with the text and the button over it. */
function Preview({ row }: { row: Row }) {
  const light = row.tone === "light";
  const hasText = row.title.trim() !== "";
  if (row.imageUrl.trim() === "") {
    return (
      <div className="flex aspect-[16/6] items-center justify-center rounded-md border border-dashed border-input text-muted-foreground">
        <ImageOff aria-hidden="true" className="size-5" />
        <span className="sr-only">Sem pré-visualização</span>
      </div>
    );
  }
  return (
    <div className="relative aspect-[16/6] overflow-hidden rounded-md border border-border bg-muted" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={row.imageUrl} alt="" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />
      {hasText ? (
        <div className={`absolute inset-0 flex items-center px-[6%] ${row.position === "left" ? "justify-start" : "justify-end"} ${light ? "bg-white/30 text-neutral-900" : "bg-black/35 text-white"}`}>
          <div className="max-w-[45%] space-y-1">
            <p className="text-sm font-semibold leading-tight sm:text-base">{row.title}</p>
            {row.text.trim() !== "" ? <p className="line-clamp-2 text-[10px] opacity-90 sm:text-xs">{row.text}</p> : null}
            {row.linkKind !== "none" && row.ctaLabel.trim() !== "" ? (
              <span className={`mt-1 inline-block rounded-full px-3 py-1 text-[10px] font-semibold ${light ? "bg-neutral-900 text-white" : "bg-white text-neutral-900"}`}>{row.ctaLabel}</span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface RowEditorProps {
  row: Row;
  index: number;
  total: number;
  storeId: string;
  uploads: UploadsConfig;
  disabled: boolean;
  now: Date;
  onChange: (changes: Partial<Row>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
  onBusyChange: (busy: boolean) => void;
}

function RowEditor({ row, index, total, storeId, uploads, disabled, now, onChange, onMove, onRemove, onBusyChange }: RowEditorProps) {
  const base = useId();
  const field = (name: string) => `${base}-${name}`;
  const status = bannerStatus({ active: row.active, startsAt: fromLocalInput(row.startsAt), endsAt: fromLocalInput(row.endsAt) }, now);
  const problem = bannerProblem({
    imageUrl: row.imageUrl,
    mobileImageUrl: row.mobileImageUrl,
    alt: row.alt,
    title: row.title,
    text: row.text,
    ctaLabel: row.linkKind === "none" ? "" : row.ctaLabel,
    link: row.linkKind === "none" ? "" : row.link,
    startsAt: fromLocalInput(row.startsAt),
    endsAt: fromLocalInput(row.endsAt),
  });
  // A picture that has not been chosen yet is not an error to shout about: the save reports it
  const shownProblem = row.imageUrl.trim() === "" ? null : problem;
  const setUrl = (name: "imageUrl" | "mobileImageUrl") => (next: React.SetStateAction<string[]>) => {
    const current = row[name] ? [row[name]] : [];
    const urls = typeof next === "function" ? next(current) : next;
    onChange({ [name]: urls[0] ?? "" });
  };

  return (
    <li className="space-y-4 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">Banner {index + 1}</h3>
          <Badge tone={STATUS_TONE[status]} suppressHydrationWarning>
            {bannerStatusLabel(status)}
          </Badge>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" disabled={disabled || index === 0} aria-label={`Mover o banner ${index + 1} para cima`} onClick={() => onMove(-1)}>
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" disabled={disabled || index === total - 1} aria-label={`Mover o banner ${index + 1} para baixo`} onClick={() => onMove(1)}>
            <ArrowDown aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Remover o banner ${index + 1}`} onClick={onRemove}>
            <Trash2 aria-hidden="true" />
          </Button>
        </div>
      </div>

      <Preview row={row} />

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Imagem para telas grandes</p>
          <p className="text-xs text-muted-foreground">Cerca de 1920 px de largura (formato 16:6 ou parecido). Deixe livre o lado oposto ao do texto.</p>
          <ImageUploader
            storeId={storeId}
            purpose="banner"
            value={row.imageUrl ? [row.imageUrl] : []}
            onChange={setUrl("imageUrl")}
            max={1}
            config={uploads}
            label={`Imagem do banner ${index + 1} para telas grandes`}
            disabled={disabled}
            onBusyChange={onBusyChange}
          />
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Imagem para celular (opcional)</p>
          <p className="text-xs text-muted-foreground">Cerca de 900 × 1125 px (4:5); o texto aparece embaixo. Sem ela, a imagem grande é reaproveitada.</p>
          <ImageUploader
            storeId={storeId}
            purpose="banner"
            value={row.mobileImageUrl ? [row.mobileImageUrl] : []}
            onChange={setUrl("mobileImageUrl")}
            max={1}
            config={uploads}
            label={`Imagem do banner ${index + 1} para celular`}
            disabled={disabled}
            onBusyChange={onBusyChange}
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <FormField label="Descrição da imagem" htmlFor={field("alt")} required hint="Lida por leitores de tela. Se a imagem já tem texto, repita o que ela diz.">
          <Input {...fieldAria(field("alt"), { hint: true })} value={row.alt} maxLength={200} onChange={(event) => onChange({ alt: event.target.value })} />
        </FormField>
        <FormField label="Título (opcional)" htmlFor={field("title")} hint="Escrito sobre a imagem. Deixe em branco se a imagem já traz o texto.">
          <Input {...fieldAria(field("title"), { hint: true })} value={row.title} maxLength={80} onChange={(event) => onChange({ title: event.target.value })} />
        </FormField>
        <FormField label="Texto (opcional)" htmlFor={field("text")} className="md:col-span-2">
          <Textarea {...fieldAria(field("text"), {})} value={row.text} maxLength={200} rows={2} onChange={(event) => onChange({ text: event.target.value })} />
        </FormField>
        <FormField label="Cores do texto" htmlFor={field("tone")} hint="Escolha conforme a imagem: texto claro sobre imagem escura, ou o contrário.">
          <Select {...fieldAria(field("tone"), { hint: true })} value={row.tone} onChange={(event) => onChange({ tone: event.target.value === "light" ? "light" : "dark" })}>
            <option value="dark">Texto claro (imagem escura)</option>
            <option value="light">Texto escuro (imagem clara)</option>
          </Select>
        </FormField>
        <FormField label="Lado do texto" htmlFor={field("position")} hint="Em telas grandes.">
          <Select {...fieldAria(field("position"), { hint: true })} value={row.position} onChange={(event) => onChange({ position: event.target.value === "left" ? "left" : "right" })}>
            <option value="right">Direita</option>
            <option value="left">Esquerda</option>
          </Select>
        </FormField>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <FormField label="Ao clicar" htmlFor={field("linkKind")} hint="Sem link, o banner só enfeita.">
          <Select
            {...fieldAria(field("linkKind"), { hint: true })}
            value={row.linkKind}
            onChange={(event) => {
              const kind = event.target.value as LinkKind;
              // Switching the kind starts the address over: a page path is not a valid web address and vice versa
              onChange({ linkKind: kind, link: kind === row.linkKind ? row.link : kind === "page" ? "/" : "", ...(kind === "none" ? { ctaLabel: "" } : {}) });
            }}
          >
            <option value="none">Não abre nada</option>
            <option value="page">Abre uma página da loja</option>
            <option value="url">Abre um endereço externo (https)</option>
          </Select>
        </FormField>
        {row.linkKind !== "none" ? (
          <FormField
            label={row.linkKind === "page" ? "Página da loja" : "Endereço (https)"}
            htmlFor={field("link")}
            hint={row.linkKind === "page" ? "O caminho da página, como /perfumes ou /produto/123." : "Por exemplo, um link de WhatsApp: https://wa.me/5545999990000"}
          >
            <Input
              {...fieldAria(field("link"), { hint: true })}
              value={row.link}
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={500}
              placeholder={row.linkKind === "page" ? "/perfumes" : "https://…"}
              onChange={(event) => onChange({ link: event.target.value })}
            />
          </FormField>
        ) : (
          <div className="hidden md:block" />
        )}
        {row.linkKind !== "none" ? (
          <FormField label="Texto do botão (opcional)" htmlFor={field("cta")} hint="Sem botão, o banner inteiro vira o link." className="md:col-span-2">
            <Input {...fieldAria(field("cta"), { hint: true })} value={row.ctaLabel} maxLength={40} onChange={(event) => onChange({ ctaLabel: event.target.value })} />
          </FormField>
        ) : null}
      </div>

      <fieldset className="space-y-3 rounded-md border border-border p-3">
        <legend className="px-1 text-sm font-medium">Exibição</legend>
        <label className="flex items-center gap-3">
          <Switch checked={row.active} onChange={(event) => onChange({ active: event.target.checked })} aria-label={`Banner ${index + 1} ligado`} />
          <span className="text-sm">Ligado (desligue para guardar o banner sem exibi-lo)</span>
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <FormField label="Começa em (opcional)" htmlFor={field("startsAt")} hint="Sem data, aparece assim que for salvo. Horário do seu navegador.">
            <Input {...fieldAria(field("startsAt"), { hint: true })} type="datetime-local" value={row.startsAt} onChange={(event) => onChange({ startsAt: event.target.value })} />
          </FormField>
          <FormField label="Termina em (opcional)" htmlFor={field("endsAt")} hint="Sem data, fica até você desligar ou remover.">
            <Input {...fieldAria(field("endsAt"), { hint: true })} type="datetime-local" value={row.endsAt} onChange={(event) => onChange({ endsAt: event.target.value })} />
          </FormField>
        </div>
      </fieldset>

      {shownProblem ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          Banner {index + 1}: {shownProblem}
        </p>
      ) : null}
    </li>
  );
}

interface BannersFormProps {
  store: Store;
  readOnly: boolean;
  uploads: UploadsConfig;
}

/** The home-page banners of the store: a short ordered list with pictures, optional text, link and schedule. Saved as a whole. */
export function BannersForm({ store, readOnly, uploads }: BannersFormProps) {
  const action = useFormAction(updateBannersAction, { successMessage: "Banners salvos." });
  const form = useClientValidation(action, validate);
  const [rows, setRows] = useState<Row[]>(() => store.banners.map(rowFromBanner));
  const [uploading, setUploading] = useState(0);
  // Taken once: the badges describe the moment the form was opened
  const [now] = useState(() => new Date());
  const update = (key: string, changes: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)));
  const move = (index: number, direction: -1 | 1) =>
    setRows((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  const disabled = readOnly || action.pending;

  return (
    <form onSubmit={form.onSubmit} noValidate>
      <input type="hidden" name="storeId" value={store.id} />
      <input type="hidden" name="banners" value={JSON.stringify(serialize(rows))} />
      <Card>
        <CardHeader className="sm:flex-col sm:items-start">
          <CardTitle>Banners da página inicial</CardTitle>
          <CardDescription>
            Imagens grandes no topo da loja, antes dos produtos, para destacar uma coleção, uma promoção ou o atacado. Até {MAX_BANNERS}; podem abrir uma página da loja ou um endereço externo e ter data para começar e terminar.
          </CardDescription>
        </CardHeader>
        <fieldset disabled={readOnly || action.pending} className="min-w-0">
          <CardContent className="space-y-4">
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum banner. A loja mostra só os produtos em destaque.</p> : null}
            <ol className="space-y-4">
              {rows.map((row, index) => (
                <RowEditor
                  key={row.key}
                  row={row}
                  index={index}
                  total={rows.length}
                  storeId={store.id}
                  uploads={uploads}
                  disabled={disabled}
                  now={now}
                  onChange={(changes) => update(row.key, changes)}
                  onMove={(direction) => move(index, direction)}
                  onRemove={() => setRows((current) => current.filter((candidate) => candidate.key !== row.key))}
                  onBusyChange={(busy) => setUploading((count) => Math.max(0, count + (busy ? 1 : -1)))}
                />
              ))}
            </ol>
            {!readOnly ? (
              <Button variant="outline" size="sm" disabled={rows.length >= MAX_BANNERS || action.pending} onClick={() => setRows((current) => [...current, emptyRow()])}>
                <Plus aria-hidden="true" />
                Adicionar banner
              </Button>
            ) : null}
            <FormError state={form.state} />
            {form.fieldError("banners") ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {form.fieldError("banners")}
              </p>
            ) : null}
          </CardContent>
          {!readOnly ? (
            <CardFooter>
              <SubmitButton pending={action.pending} pendingLabel="Salvando…" disabled={uploading > 0} title={uploading > 0 ? "Aguarde o envio das imagens terminar." : undefined}>
                Salvar banners
              </SubmitButton>
            </CardFooter>
          ) : null}
        </fieldset>
      </Card>
    </form>
  );
}
