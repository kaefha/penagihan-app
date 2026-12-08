"use client";

import { Fragment, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export type SortDirection = "asc" | "desc" | null;

export interface SortState<K extends string> {
  key: K | null;
  dir: SortDirection;
}

export interface SortOption<K extends string> {
  key: K;
  label: string;
}

export function useTableSortFilter<T, K extends string>(
  rows: T[],
  getSearchText: (row: T) => string,
  getSortValue: (row: T, key: K) => string | number
) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortState<K>>({ key: null, dir: null });

  function toggleSort(key: K) {
    setSort((prev) => {
      if (prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return { key: null, dir: null };
    });
  }

  const processed = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? rows.filter((r) => getSearchText(r).toLowerCase().includes(q))
      : rows;

    if (!sort.key || !sort.dir) return filtered;
    const sortKey = sort.key;
    const mult = sort.dir === "asc" ? 1 : -1;

    return [...filtered].sort((a, b) => {
      const va = getSortValue(a, sortKey);
      const vb = getSortValue(b, sortKey);
      if (typeof va === "number" && typeof vb === "number") {
        return (va - vb) * mult;
      }
      return String(va).localeCompare(String(vb), "id-ID", { numeric: true }) * mult;
    });
  }, [rows, search, sort, getSearchText, getSortValue]);

  return {
    search,
    setSearch,
    sort,
    setSort,
    toggleSort,
    rows: processed,
  };
}

/**
 * Toolbar kontrol tabel (filter pencarian, filter tambahan, dropdown Sort by, dan aksi)
 * yang disejajarkan di sebelah kanan teks judul/deskripsi.
 */
export function TableFilterBar<K extends string = string>({
  value,
  onChange,
  placeholder = "Filter data...",
  sort,
  onSortChange,
  sortOptions,
  children,
  actions,
  className,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  sort?: SortState<K>;
  onSortChange?: (next: SortState<K>) => void;
  sortOptions?: readonly SortOption<K>[];
  children?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  const sortSelectValue =
    sort?.key && sort.dir ? `${sort.key}:${sort.dir}` : "DEFAULT";

  const activeSortOption =
    sort?.key && sortOptions
      ? sortOptions.find((opt) => opt.key === sort.key)
      : undefined;

  const activeSortLabel =
    activeSortOption && sort?.dir
      ? `${activeSortOption.label} ${sort.dir === "asc" ? "↑" : "↓"}`
      : "Sort by";

  return (
    <div className={cn("flex flex-wrap items-center gap-2 lg:justify-end", className)}>
      <div className="relative w-full sm:w-44">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-9 pl-8 text-sm"
        />
      </div>
      {children}
      {sortOptions && sortOptions.length > 0 && sort && onSortChange && (
        <Select
          value={sortSelectValue}
          onValueChange={(val) => {
            const raw = String(val || "DEFAULT");
            if (raw === "DEFAULT") {
              onSortChange({ key: null, dir: null });
              return;
            }
            const sep = raw.lastIndexOf(":");
            if (sep > 0) {
              const key = raw.slice(0, sep) as K;
              const dir = raw.slice(sep + 1);
              if (dir === "asc" || dir === "desc") {
                onSortChange({ key, dir });
              }
            }
          }}
        >
          <SelectTrigger className="h-9 w-[165px]" aria-label="Sort by">
            <SelectValue placeholder="Sort by">
              <span className="inline-flex items-center gap-1.5 truncate">
                <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{activeSortLabel}</span>
              </span>
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="DEFAULT">Sort by: Default</SelectItem>
            {sortOptions.map((opt) => (
              <Fragment key={opt.key}>
                <SelectItem value={`${opt.key}:asc`}>{opt.label} ↑</SelectItem>
                <SelectItem value={`${opt.key}:desc`}>{opt.label} ↓</SelectItem>
              </Fragment>
            ))}
          </SelectContent>
        </Select>
      )}
      {actions}
    </div>
  );
}

export function SortableTableHead<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  align = "left",
  className,
}: {
  label: string;
  sortKey: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const active = sort.key === sortKey ? sort.dir : null;
  const Icon = active === "asc" ? ArrowUp : active === "desc" ? ArrowDown : ArrowUpDown;

  return (
    <TableHead className={cn(align === "right" && "text-right", className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1 font-semibold hover:text-foreground",
          align === "right" && "flex-row-reverse"
        )}
      >
        <span>{label}</span>
        <Icon className={cn("h-3.5 w-3.5", active ? "text-foreground" : "opacity-50")} />
      </button>
    </TableHead>
  );
}
