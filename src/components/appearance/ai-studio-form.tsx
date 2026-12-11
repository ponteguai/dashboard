"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { suggestDesignsAction, type SuggestionsResult } from "@/app/(dashboard)/stores/theme-actions";
import { FormError } from "@/components/forms/form-error";
import { useClientValidation } from "@/components/forms/use-client-validation";
import { Alert } from "@/components/ui/alert";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useFormAction } from "@/hooks/use-form-action";
import { fail, type ActionFailure } from "@/lib/actions/result";
import { EXAMPLE_PROMPTS, PROMPT_MAX, progressMessage, validateSuggestInput } from "@/lib/domain/design-ai";
import { cn } from "@/lib/utils";
import { ImageDropzone, type PreparedImage } from "./image-dropzone";

interface AiStudioFormProps {
  storeId: string;
  onResult: (result: SuggestionsResult) => void;
}

function validateSuggest(formData: FormData): ActionFailure | null {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  const result = validateSuggestInput({
    prompt: field("prompt"),
    referenceUrl: field("referenceUrl"),
    count: Number(field("count") || 3),
    images: formData.getAll("images").filter((value): value is string => typeof value === "string" && value !== ""),
  });
  if (result.ok) return null;
  // "Nothing to generate from" is shown on the description field, which is also what clears it when edited
  const { _form: nothingToGenerate, ...fieldErrors } = result.fieldErrors;
  if (nothingToGenerate) fieldErrors.prompt ??= nothingToGenerate;
  return fail("Revise os campos destacados e tente novamente.", { fieldErrors });
}

export function AiStudioForm({ storeId, onResult }: AiStudioFormProps) {
  const [prompt, setPrompt] = useState("");
  const [images, setImages] = useState<PreparedImage[]>([]);
  const [preparingImages, setPreparingImages] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const action = useFormAction(suggestDesignsAction, { onSuccess: (result) => onResult({ suggestions: result.suggestions, expiresAt: result.expiresAt, notes: result.notes }) });
  const form = useClientValidation(action, validateSuggest);
  const errors = form.fieldError;
  const pending = action.pending;

  // Counts the seconds while waiting; the interval callback is the only place that sets state
  useEffect(() => {
    if (!pending) return;
    const startedAt = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [pending]);

  return (
    <form
      noValidate
      onChange={form.onChange}
      onSubmit={(event) => {
        setSeconds(0);
        form.onSubmit(event);
      }}
      className="space-y-5"
    >
      <input type="hidden" name="storeId" value={storeId} />
      {images.map((image) => (
        <input key={image.id} type="hidden" name="images" value={image.dataUrl} />
      ))}

      <FormField
        label="Descreva a loja e o visual que você quer"
        htmlFor="ai-prompt"
        error={errors("prompt") ?? errors("_form")}
        hint="Fale do público, do estilo e das cores. Quanto mais específico, melhor."
      >
        <Textarea
          {...fieldAria("ai-prompt", { hint: true, error: errors("prompt") ?? errors("_form") })}
          name="prompt"
          rows={4}
          value={prompt}
          maxLength={PROMPT_MAX}
          disabled={pending}
          placeholder="Ex.: loja de eletrônicos premium, tons escuros, visual limpo e sofisticado"
          onChange={(event) => setPrompt(event.target.value)}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ul className="flex flex-wrap gap-1.5" aria-label="Exemplos de descrição">
            {EXAMPLE_PROMPTS.map((example) => (
              <li key={example}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setPrompt(example)}
                  className="rounded-full border border-input px-2.5 py-1 text-xs hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  {example}
                </button>
              </li>
            ))}
          </ul>
          <span className={cn("text-xs tabular-nums", prompt.length > PROMPT_MAX - 100 ? "text-warning" : "text-muted-foreground")} aria-live="polite">
            {prompt.length} / {PROMPT_MAX}
          </span>
        </div>
      </FormField>

      <ImageDropzone images={images} onChange={setImages} onWorkingChange={setPreparingImages} disabled={pending} error={errors("images")} />

      <FormField
        label="Site de referência (opcional)"
        htmlFor="ai-reference"
        error={errors("referenceUrl")}
        hint="Sites comuns são lidos para extrair cores, textos e uma imagem. Instagram e Facebook costumam bloquear a leitura automática: nesse caso, envie um print do perfil nas imagens acima."
      >
        <Input {...fieldAria("ai-reference", { hint: true, error: errors("referenceUrl") })} name="referenceUrl" type="url" inputMode="url" placeholder="https://www.exemplo.com.br" maxLength={500} disabled={pending} autoComplete="off" />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-[12rem_1fr] sm:items-end">
        <FormField label="Quantas sugestões?" htmlFor="ai-count" error={errors("count")}>
          <Select {...fieldAria("ai-count", { error: errors("count") })} name="count" defaultValue="3" disabled={pending}>
            <option value="1">1 sugestão</option>
            <option value="2">2 sugestões</option>
            <option value="3">3 sugestões</option>
          </Select>
        </FormField>
        <p className="text-xs text-muted-foreground">Nada é salvo até você escolher “Aplicar este design”.</p>
      </div>

      <FormError state={form.state} />

      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton pending={pending} pendingLabel="Gerando…" size="lg" disabled={preparingImages} title={preparingImages ? "Aguarde as imagens serem preparadas." : undefined}>
          <Sparkles aria-hidden="true" />
          Gerar sugestões
        </SubmitButton>
        <div role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
          {pending ? (
            <span>
              {progressMessage(seconds)} <span className="tabular-nums">({seconds} s)</span> Isso leva de 20 a 60 segundos; não feche esta página.
            </span>
          ) : null}
        </div>
      </div>
      {pending ? <Alert tone="info">Estamos trabalhando nas suas sugestões. O botão fica desativado até a IA terminar.</Alert> : null}
    </form>
  );
}
