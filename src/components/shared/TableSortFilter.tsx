"use client";

import { Fragment, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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

export interface TablePaginationProps {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: readonly number[];
  className?: string;
}

const DEFAULT_PAGE_SIZES = [10, 25, 50, 100] as const;

export function usePagination<T>(rows: T[], initialPageSize = 10) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const totalItems = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [rows, safePage, pageSize]);

  function handlePageChange(next: number) {
    setPage(Math.min(Math.max(1, next), totalPages));
  }

  function handlePageSizeChange(nextSize: number) {
    setPageSize(nextSize);
    setPage(1);
  }

  const paginationProps: TablePaginationProps = {
    page: safePage,
    pageSize,
    totalItems,
    totalPages,
    onPageChange: handlePageChange,
    onPageSizeChange: handlePageSizeChange,
  };

  return {
    page: safePage,
    setPage: handlePageChange,
    pageSize,
    setPageSize: handlePageSizeChange,
    totalItems,
    totalPages,
    pagedRows,
    paginationProps,
  };
}

export function useTableSortFilter<T, K extends string>(
  rows: T[],
  getSearchText: (row: T) => string,
  getSortValue: (row: T, key: K) => string | number,
  initialPageSize = 10
) {
  const [search, setSearchState] = useState("");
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

  const pagination = usePagination(processed, initialPageSize);

  function setSearch(val: string) {
    setSearchState(val);
    pagination.setPage(1);
  }

  return {
    search,
    setSearch,
    sort,
    setSort,
    toggleSort,
    rows: processed,
    pagedRows: pagination.pagedRows,
    page: pagination.page,
    setPage: pagination.setPage,
    pageSize: pagination.pageSize,
    setPageSize: pagination.setPageSize,
    totalPages: pagination.totalPages,
    paginationProps: pagination.paginationProps,
  };
}

function buildPageNumbers(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

/**
 * Bilah pagination seragam untuk seluruh tabel aplikasi (info rentang data, jumlah baris per halaman, dan navigasi halaman).
 */
export function TablePagination({
  page,
  pageSize,
  totalItems,
  totalPages,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  className,
}: TablePaginationProps) {
  const startIdx = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(page * pageSize, totalItems);
  const pageNumbers = buildPageNumbers(page, totalPages);

  return (
    <div
      className={cn(
        "flex flex-col gap-2 pt-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          {totalItems === 0
            ? "Menampilkan 0 data"
            : `Menampilkan ${startIdx}–${endIdx} dari ${totalItems} data`}
        </span>
        <div className="flex items-center gap-1.5">
          <span>Baris:</span>
          <Select
            value={String(pageSize)}
            onValueChange={(val) => {
              const parsed = Number(val || 10);
              if (Number.isFinite(parsed) && parsed > 0) {
                onPageSizeChange(parsed);
              }
            }}
          >
            <SelectTrigger size="sm" className="h-8 w-16 text-xs" aria-label="Baris per halaman">
              <SelectValue>{pageSize}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((opt) => (
                <SelectItem key={opt} value={String(opt)}>
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
          aria-label="Halaman pertama"
          title="Halaman pertama"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Halaman sebelumnya"
          title="Sebelumnya"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>

        {pageNumbers.map((item, idx) =>
          item === "ellipsis" ? (
            <span key={`e-${idx}`} className="px-1.5 text-muted-foreground">
              …
            </span>
          ) : (
            <Button
              key={item}
              type="button"
              variant={item === page ? "default" : "outline"}
              size="sm"
              onClick={() => onPageChange(item)}
              className="min-w-8 px-2 text-xs tabular-nums"
            >
              {item}
            </Button>
          )
        )}

        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Halaman berikutnya"
          title="Berikutnya"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(totalPages)}
          aria-label="Halaman terakhir"
          title="Halaman terakhir"
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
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

  const hasSort = Boolean(sortOptions && sortOptions.length > 0 && sort && onSortChange);
  const hasFilterOrSort = Boolean(children || hasSort);
  const isSortActive = Boolean(sort?.key && sort?.dir);

  return (
    <div className={cn("flex shrink-0 flex-wrap items-center gap-2 lg:justify-end", className)}>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="relative h-9 w-9"
              title={placeholder}
              aria-label={placeholder}
            >
              <Search className="h-4 w-4" />
              {value.trim() !== "" && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
              )}
            </Button>
          }
        />
        <PopoverContent align="end" className="w-60 gap-1.5 p-2.5">
          <div className="text-xs font-medium">Pencarian</div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
              className="h-9 pl-8 text-sm"
            />
          </div>
          {value.trim() !== "" && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-full text-xs"
              onClick={() => onChange("")}
            >
              Hapus Pencarian
            </Button>
          )}
        </PopoverContent>
      </Popover>

      {hasFilterOrSort && (
        <Popover>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="relative h-9 w-9"
                title="Filter & Urutkan"
                aria-label="Filter & Urutkan"
              >
                <SlidersHorizontal className="h-4 w-4" />
                {isSortActive && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                )}
              </Button>
            }
          />
          <PopoverContent align="end" className="w-64 gap-2 p-2.5">
            <div className="text-xs font-medium">Filter &amp; Urutkan</div>
            {children && (
              <div className="flex flex-col gap-1.5 [&>button]:w-full [&>div]:w-full">
                {children}
              </div>
            )}
            {hasSort && sort && onSortChange && sortOptions && (
              <div className="space-y-1">
                <div className="text-[11px] text-muted-foreground">Urutkan</div>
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
                  <SelectTrigger className="h-9 w-full" aria-label="Sort by">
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
              </div>
            )}
            {isSortActive && onSortChange && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-full text-xs"
                onClick={() => onSortChange({ key: null, dir: null })}
              >
                Reset Urutan
              </Button>
            )}
          </PopoverContent>
        </Popover>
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
