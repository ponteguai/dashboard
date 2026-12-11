"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { fieldClasses } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface AsyncComboboxProps<T> {
  id: string;
  /** Name of the hidden input that carries the selected key. */
  name?: string;
  placeholder?: string;
  search: (query: string) => Promise<T[]>;
  getKey: (item: T) => string;
  /** Text shown in the input once selected. */
  getLabel: (item: T) => string;
  renderOption?: (item: T) => React.ReactNode;
  defaultValue?: T | null;
  onSelect?: (item: T | null) => void;
  invalid?: boolean;
  describedBy?: string;
  required?: boolean;
  emptyText?: string;
  className?: string;
}

/** Accessible search-as-you-type select (ARIA 1.2 combobox with listbox popup, keyboard navigable). */
export function AsyncCombobox<T>({
  id,
  name,
  placeholder,
  search,
  getKey,
  getLabel,
  renderOption,
  defaultValue = null,
  onSelect,
  invalid,
  describedBy,
  required,
  emptyText = "Nenhum resultado",
  className,
}: AsyncComboboxProps<T>) {
  const listId = useId();
  const [selected, setSelected] = useState<T | null>(defaultValue);
  const [text, setText] = useState(defaultValue ? getLabel(defaultValue) : "");
  const [options, setOptions] = useState<T[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sequence = useRef(0);
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const load = useCallback(
    (query: string, delay: number) => {
      clearTimeout(timer.current);
      const current = ++sequence.current;
      setLoading(true);
      timer.current = setTimeout(async () => {
        try {
          const result = await search(query);
          if (current === sequence.current) {
            setOptions(result);
            setFailed(false);
            setActive(result.length > 0 ? 0 : -1);
          }
        } catch {
          if (current === sequence.current) {
            setOptions([]);
            setFailed(true);
          }
        } finally {
          if (current === sequence.current) setLoading(false);
        }
      }, delay);
    },
    [search],
  );

  function choose(item: T) {
    setSelected(item);
    setText(getLabel(item));
    setOpen(false);
    onSelect?.(item);
  }

  function clear() {
    setSelected(null);
    setText("");
    onSelect?.(null);
  }

  const activeId = open && active >= 0 ? `${listId}-opt-${active}` : undefined;

  return (
    <div
      ref={container}
      className={cn("relative", className)}
      onBlur={(event) => {
        if (!container.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        required={required && !selected}
        className={cn(fieldClasses, "h-10 pr-9")}
        onChange={(event) => {
          const value = event.target.value;
          setText(value);
          if (selected) {
            setSelected(null);
            onSelect?.(null);
          }
          setOpen(true);
          load(value, 250);
        }}
        onFocus={() => {
          setOpen(true);
          if (options.length === 0) load(text, 0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setOpen(true);
            setActive((index) => (options.length === 0 ? -1 : (index + 1) % options.length));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((index) => (options.length === 0 ? -1 : (index - 1 + options.length) % options.length));
          } else if (event.key === "Enter" && open && active >= 0) {
            event.preventDefault();
            const item = options[active];
            if (item) choose(item);
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {name ? <input type="hidden" name={name} value={selected ? getKey(selected) : ""} /> : null}

      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center">
        {loading ? <Loader2 aria-hidden="true" className="size-4 animate-spin text-muted-foreground" /> : null}
        {!loading && (selected || text) ? (
          <button type="button" aria-label="Limpar seleção" className="rounded p-0.5 text-muted-foreground hover:text-foreground" onClick={clear}>
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>

      {open ? (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-border bg-card py-1 shadow-lg">
          {options.length === 0 && !loading ? (
            <li role="presentation" className="px-3 py-2 text-sm text-muted-foreground">
              {failed ? "Não foi possível buscar. Tente novamente." : emptyText}
            </li>
          ) : null}
          {options.map((item, index) => (
            <li
              key={getKey(item)}
              id={`${listId}-opt-${index}`}
              role="option"
              aria-selected={selected !== null && getKey(selected) === getKey(item)}
              className={cn("cursor-pointer px-3 py-2 text-sm", index === active ? "bg-primary-light" : "hover:bg-secondary")}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(item)}
              onMouseEnter={() => setActive(index)}
            >
              {renderOption ? renderOption(item) : getLabel(item)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
