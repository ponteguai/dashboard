"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { FormField, fieldAria } from "@/components/ui/form-field";
import type { CatalogFacets, Product } from "@/lib/api/types";
import { MAX_BRAND_LENGTH, parseTagList } from "@/lib/schemas/products";

const MAX_TAG_SUGGESTIONS = 10;

interface ProductClassificationProps {
  product?: Product;
  facets: CatalogFacets;
  error: (name: string) => string | undefined;
}

/** "Marca" (suggesting the spellings already in use) and comma-separated "Tags" with one-click suggestions. */
export function ProductClassification({ product, facets, error }: ProductClassificationProps) {
  const [tagsText, setTagsText] = useState(product?.tags.join(", ") ?? "");
  const current = new Set(parseTagList(tagsText));
  const suggestions = facets.tags.filter((tag) => !current.has(tag.name)).slice(0, MAX_TAG_SUGGESTIONS);

  function addTag(tag: string) {
    setTagsText((text) => (text.trim() === "" ? tag : `${text.trim().replace(/,$/, "")}, ${tag}`));
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[16rem_1fr]">
      <FormField label="Marca" htmlFor="brand" error={error("brand")} hint="Opcional. Escolha uma marca já usada para manter a mesma grafia.">
        <Input
          {...fieldAria("brand", { hint: true, error: error("brand") })}
          name="brand"
          defaultValue={product?.brand ?? ""}
          maxLength={MAX_BRAND_LENGTH}
          list={facets.brands.length > 0 ? "brand-options" : undefined}
          autoComplete="off"
        />
        {facets.brands.length > 0 ? (
          <datalist id="brand-options">
            {facets.brands.map((brand) => (
              <option key={brand.name} value={brand.name} />
            ))}
          </datalist>
        ) : null}
      </FormField>
      <FormField label="Tags" htmlFor="tags" error={error("tags")} hint="Separe por vírgula. Ex.: masculino, amadeirado">
        <Input
          {...fieldAria("tags", { hint: true, error: error("tags") })}
          name="tags"
          value={tagsText}
          onChange={(event) => setTagsText(event.target.value)}
          autoComplete="off"
        />
        {suggestions.length > 0 ? (
          <div role="group" aria-label="Tags já usadas" className="flex flex-wrap items-center gap-1.5 pt-1">
            <span aria-hidden="true" className="text-xs text-muted-foreground">
              Já usadas:
            </span>
            {suggestions.map((tag) => (
              <button
                key={tag.name}
                type="button"
                onClick={() => addTag(tag.name)}
                aria-label={`Adicionar a tag ${tag.name}`}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-xs text-secondary-foreground hover:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <Plus aria-hidden="true" className="size-3" />
                {tag.name}
              </button>
            ))}
          </div>
        ) : null}
      </FormField>
    </div>
  );
}
