"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField, fieldAria } from "@/components/ui/form-field";
import { Input, Select } from "@/components/ui/input";
import type { CatalogFacets, Product } from "@/lib/api/types";
import { MAX_BRAND_LENGTH, MAX_PRODUCT_TAGS, MAX_TAG_LENGTH, parseTagList } from "@/lib/schemas/products";

/** Value of the "other" option of both selects: it opens an input for a new value. */
const OTHER = "__other__";

interface ProductClassificationProps {
  product?: Product;
  facets: CatalogFacets;
  error: (name: string) => string | undefined;
}

const sameText = (a: string, b: string) => a.toLocaleLowerCase("pt-BR") === b.toLocaleLowerCase("pt-BR");

/**
 * "Marca" and "Tags": each is a select of the values already in the catalog (so spellings stay the same) with an
 * "Outra…" option that opens an input for a new one. The form posts the effective values in hidden `brand` and `tags` fields.
 */
export function ProductClassification({ product, facets, error }: ProductClassificationProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-[16rem_1fr]">
      <BrandField product={product} facets={facets} error={error("brand")} />
      <TagsField product={product} facets={facets} error={error("tags")} />
    </div>
  );
}

function BrandField({ product, facets, error }: { product?: Product; facets: CatalogFacets; error?: string }) {
  const brandOptions = facets.brands.map((brand) => brand.name);
  // A brand the product already has stays selectable even when the catalog list does not carry it (read-only lists are capped)
  const current = product?.brand ?? "";
  const options = current && !brandOptions.some((name) => sameText(name, current)) ? [current, ...brandOptions] : brandOptions;
  const initial = current ? (options.find((name) => sameText(name, current)) ?? current) : "";

  const [choice, setChoice] = useState(initial);
  const [custom, setCustom] = useState("");
  const customInput = useRef<HTMLInputElement>(null);
  // Without any brand in use there is nothing to pick: go straight to the input
  const showCustom = choice === OTHER || options.length === 0;

  useEffect(() => {
    if (choice === OTHER) customInput.current?.focus();
  }, [choice]);

  const typed = custom.trim().replace(/\s+/g, " ");
  // A new brand written like an existing one (any case) takes the existing spelling
  const effective = showCustom ? (options.find((name) => sameText(name, typed)) ?? typed) : choice;

  return (
    <FormField label="Marca" htmlFor="brand" error={error} hint="Opcional. Escolha uma marca já usada para manter a mesma grafia ou use “Outra marca…” para cadastrar uma nova.">
      <input type="hidden" name="brand" value={effective} />
      {options.length > 0 ? (
        <Select {...fieldAria("brand", { hint: true, error })} value={choice} onChange={(event) => setChoice(event.target.value)}>
          <option value="">Sem marca</option>
          {options.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
          <option value={OTHER}>Outra marca…</option>
        </Select>
      ) : null}
      {showCustom ? (
        <Input
          {...(options.length > 0 ? { "aria-label": "Nova marca", "aria-invalid": error ? true : undefined } : fieldAria("brand", { hint: true, error }))}
          ref={customInput}
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          maxLength={MAX_BRAND_LENGTH}
          placeholder="Nome da marca"
          autoComplete="off"
        />
      ) : null}
    </FormField>
  );
}

function TagsField({ product, facets, error }: { product?: Product; facets: CatalogFacets; error?: string }) {
  const [selected, setSelected] = useState<string[]>(product?.tags ?? []);
  const [picking, setPicking] = useState("");
  const [custom, setCustom] = useState("");
  const customInput = useRef<HTMLInputElement>(null);
  const full = selected.length >= MAX_PRODUCT_TAGS;

  const available = facets.tags.map((tag) => tag.name).filter((name) => !selected.includes(name));
  // Without any tag in use there is nothing to choose: go straight to the input
  const showCustom = picking === OTHER || facets.tags.length === 0;
  // Text typed but not added yet still counts when the form is submitted
  const pending = showCustom ? parseTagList(custom) : [];
  const posted = [...new Set([...selected, ...pending])];

  useEffect(() => {
    if (picking === OTHER) customInput.current?.focus();
  }, [picking]);

  function add(names: string[]) {
    setSelected((list) => [...new Set([...list, ...names])].slice(0, MAX_PRODUCT_TAGS));
  }

  function addCustom() {
    const tags = parseTagList(custom).filter((tag) => tag.length <= MAX_TAG_LENGTH);
    if (tags.length === 0) return;
    add(tags);
    setCustom("");
  }

  function pick(value: string) {
    if (value === OTHER) {
      setPicking(OTHER);
      return;
    }
    setPicking("");
    if (value) add([value]);
  }

  return (
    <FormField label="Tags" htmlFor="tags" error={error} hint={`Opcional, até ${MAX_PRODUCT_TAGS}. Escolha tags já usadas ou use “Outra tag…” para criar uma nova.`}>
      <input type="hidden" name="tags" value={posted.join(", ")} />
      {selected.length > 0 ? (
        <ul aria-label="Tags do produto" className="flex flex-wrap gap-1.5">
          {selected.map((tag) => (
            <li key={tag} className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary py-0.5 pl-2.5 pr-1 text-xs text-secondary-foreground">
              {tag}
              <button
                type="button"
                aria-label={`Remover a tag ${tag}`}
                onClick={() => setSelected((list) => list.filter((entry) => entry !== tag))}
                className="rounded-full p-0.5 hover:bg-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X aria-hidden="true" className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {full ? (
        <p className="text-xs text-muted-foreground">Limite de {MAX_PRODUCT_TAGS} tags atingido. Remova uma para adicionar outra.</p>
      ) : (
        <>
          {facets.tags.length > 0 ? (
            <Select {...fieldAria("tags", { hint: true, error })} value={picking === OTHER ? OTHER : ""} onChange={(event) => pick(event.target.value)}>
              <option value="">Adicionar uma tag…</option>
              {available.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
              <option value={OTHER}>Outra tag…</option>
            </Select>
          ) : null}
          {showCustom ? (
            <div className="flex gap-2">
              <Input
                {...(facets.tags.length > 0 ? { "aria-label": "Nova tag", "aria-invalid": error ? true : undefined } : fieldAria("tags", { hint: true, error }))}
                ref={customInput}
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                onKeyDown={(event) => {
                  // Enter adds the tag instead of submitting the product form
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addCustom();
                  }
                }}
                maxLength={200}
                placeholder="Nova tag (separe várias por vírgula)"
                autoComplete="off"
              />
              <Button type="button" variant="outline" onClick={addCustom} disabled={parseTagList(custom).length === 0}>
                <Plus aria-hidden="true" />
                Adicionar
              </Button>
            </div>
          ) : null}
        </>
      )}
    </FormField>
  );
}
