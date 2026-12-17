"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterDefinition {
  name: string;
  label: string;
  placeholder?: string;
  options?: FilterOption[];
  type?: "search" | "select";
}

interface ResourceFiltersProps {
  filters: FilterDefinition[];
}

/**
 * Keeps list filters in the URL, so the Laravel repository and
 * endpoint share the same public filtering contract.
 */
export function ResourceFilters({ filters }: ResourceFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const [expanded, open] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const pending = useRef(0);
  const selected = filters.filter(
    (f) => f.type !== "search" && searchParams.get(f.name),
  ).length;
  const canFold =
    filters.some((f) => f.type === "search") && filters.length > 1;
  useEffect(() => () => clearTimeout(pending.current), []);
  useEffect(() => {
    const input = form.current?.querySelector<HTMLInputElement>(
      'input[type="search"]',
    );
    if (input && input !== document.activeElement)
      input.value = searchParams.get(input.name) ?? "";
  }, [searchParams]);
  function update(delay = 0) {
    clearTimeout(pending.current);
    pending.current = window.setTimeout(() => {
      if (!form.current) return;
      const next = new URLSearchParams(searchParams.toString());
      for (const [name, value] of new FormData(form.current)) {
        if (String(value).trim()) next.set(name, String(value).trim());
        else next.delete(name);
      }
      next.delete("page");
      const query = next.toString();
      startTransition(() =>
        router.replace(query ? `${pathname}?${query}` : pathname, {
          scroll: false,
        }),
      );
    }, delay);
  }
  return (
    <form
      ref={form}
      className="filter-bar"
      data-folded={canFold && !expanded}
      aria-busy={isPending}
      aria-label="Filter resources"
      onSubmit={(event) => {
        event.preventDefault();
        update();
      }}
    >
      {canFold && (
        <button
          type="button"
          className="show-filters"
          aria-expanded={expanded}
          onClick={() => open(!expanded)}
        >
          {expanded ? "Close" : "Filters"}
          {selected ? " (" + selected + ")" : ""}
        </button>
      )}
      {filters.map((filter) => {
        const value = searchParams.get(filter.name) ?? "";
        const id = `filter-${filter.name}`;
        const isSearch = filter.type === "search";

        return (
          <div
            key={filter.name}
            className="form-field"
            data-filter={isSearch ? "search" : "select"}
          >
            <label className="field-label" htmlFor={id}>
              {filter.label}
            </label>
            {isSearch ? (
              <input
                className="field"
                id={id}
                name={filter.name}
                type="search"
                defaultValue={value}
                placeholder={filter.placeholder ?? "Search"}
                onChange={() => update(isSearch ? 300 : 0)}
              />
            ) : (
              <select
                className="field"
                id={id}
                name={filter.name}
                key={value}
                defaultValue={value}
                onChange={() => update(isSearch ? 300 : 0)}
              >
                <option value="">All</option>
                {filter.options?.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        );
      })}
      {searchParams.size > 0 && (
        <button
          type="button"
          className="text-link reset-filters"
          onClick={() => {
            clearTimeout(pending.current);
            form.current?.querySelectorAll("input,select").forEach((el) => {
              (el as HTMLInputElement).value = "";
            });
            router.replace(pathname, { scroll: false });
          }}
        >
          Clear filters
        </button>
      )}
      {isPending ? (
        <span className="sr-only" role="status">
          Updating results
        </span>
      ) : null}
    </form>
  );
}
