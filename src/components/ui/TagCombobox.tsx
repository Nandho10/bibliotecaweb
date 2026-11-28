import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, X } from "lucide-react";

interface TagComboboxProps {
  label?: string;
  required?: boolean;
  value: string;
  onChange: (val: string) => void;
  options: string[];
  multiple?: boolean;
  placeholder?: string;
  onCreateOption?: (newValue: string) => void;
}

export function TagCombobox({
  label,
  required = false,
  value,
  onChange,
  options,
  multiple = false,
  placeholder = "Selecione ou digite...",
  onCreateOption,
}: TagComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedValues = useMemo(() => {
    if (!value) return [];
    if (!multiple) return [value.trim()].filter(Boolean);
    return value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [value, multiple]);

  const allOptions = useMemo(() => {
    const set = new Set<string>(options.filter(Boolean));
    selectedValues.forEach((v) => set.add(v));
    return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [options, selectedValues]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allOptions.slice(0, 80);
    return allOptions.filter((opt) => opt.toLowerCase().includes(q)).slice(0, 80);
  }, [allOptions, query]);

  const canCreate = useMemo(() => {
    const q = query.trim();
    if (!q) return false;
    return !allOptions.some((o) => o.toLowerCase() === q.toLowerCase());
  }, [allOptions, query]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const toggleItem = (item: string) => {
    if (!multiple) {
      onChange(item);
      setOpen(false);
      setQuery("");
      return;
    }
    const exists = selectedValues.includes(item);
    const next = exists ? selectedValues.filter((v) => v !== item) : [...selectedValues, item];
    onChange(next.join(", "));
    setQuery("");
  };

  const handleCreate = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    onCreateOption?.(trimmed);
    toggleItem(trimmed);
  };

  const hasValue = selectedValues.length > 0;

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
          {label}
          {required && (
            <span className={hasValue ? "ml-0.5 text-[var(--accent-pine)]" : "ml-0.5 text-[var(--accent-terracotta)]"}>
              *
            </span>
          )}
        </label>
      )}
      <div
        onClick={() => setOpen(true)}
        className={`flex min-h-[38px] w-full flex-wrap items-center gap-1.5 rounded-xl border bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm transition-colors cursor-text ${
          open
            ? "border-[var(--accent-gold)] ring-2 ring-[var(--accent-gold-soft)]"
            : "border-[var(--border-hairline)] hover:border-[var(--border-strong)]"
        }`}
      >
        {multiple ? (
          selectedValues.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--ink-primary)]"
            >
              {item}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleItem(item);
                }}
                aria-label={`Remover ${item}`}
                className="text-[var(--ink-muted)] hover:text-[var(--accent-terracotta)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))
        ) : (
          !open &&
          selectedValues[0] && (
            <span className="truncate text-[var(--ink-primary)]">{selectedValues[0]}</span>
          )
        )}

        <input
          type="text"
          value={open ? query : multiple ? query : ""}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && canCreate) {
              e.preventDefault();
              handleCreate();
            } else if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
          }}
          placeholder={hasValue && !open ? "" : placeholder}
          className="min-w-[80px] flex-1 bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:outline-none"
        />

        <div className="ml-auto flex items-center gap-1">
          {hasValue && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange("");
                setQuery("");
              }}
              aria-label="Limpar seleção"
              className="rounded p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
        </div>
      </div>

      {open && (
        <div className="thin-scroll absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 shadow-xl">
          {canCreate && (
            <button
              type="button"
              onClick={handleCreate}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[var(--accent-pine)] hover:bg-[var(--accent-pine-soft)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar “{query.trim()}”
            </button>
          )}
          {filtered.length === 0 && !canCreate ? (
            <div className="px-3 py-2 text-xs text-[var(--ink-muted)]">Nenhuma opção encontrada.</div>
          ) : (
            filtered.map((opt) => {
              const isSelected = selectedValues.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleItem(opt)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--accent-gold-soft)] font-semibold text-[var(--ink-primary)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-gold)]" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
