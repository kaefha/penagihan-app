"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { Loader2, Plus, Search, SlidersHorizontal } from "lucide-react";
import type { MasterLop } from "@/types/opname";
import { formatRp } from "@/components/master-data/master-helpers";
import { useMasterData } from "@/components/master-data/use-master-data";
import { RowActionMenu } from "@/components/shared/RowActionMenu";
import {
  SortableTableHead,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { LopFormDialog } from "./LopFormDialog";
import {
  countDocReadiness,
  DOC_READINESS_ITEMS,
  getVerificationBadgeClass,
  VERIFICATION_LABELS,
} from "./lop-helpers";

/**
 * Halaman Manajemen Lokasi / LOP dengan 4 ringkasan KPI, filter PM & Region,
 * sortir tabel, dan akses ke halaman detail per LOP.
 */
export function LopManagementView() {
  const { loading, data, saveEntity, deleteEntity } = useMasterData();

  const [pmFilter, setPmFilter] = useState("ALL");
  const [regionFilter, setRegionFilter] = useState("ALL");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingLop, setEditingLop] = useState<MasterLop | null>(null);

  const uniqueRegions = useMemo(() => {
    const vals = new Set<string>();
    for (const l of data.lops) {
      if (l.region?.trim()) vals.add(l.region.trim());
    }
    return Array.from(vals).sort((a, b) => a.localeCompare(b, "id-ID"));
  }, [data.lops]);

  const enrichedRows = useMemo(() => {
    return data.lops
      .filter((l) => {
        if (pmFilter !== "ALL" && (l.pmPersonelId || "") !== pmFilter) return false;
        if (regionFilter !== "ALL" && (l.region || "").trim() !== regionFilter) return false;
        return true;
      })
      .map((l) => {
        const pm = data.personels.find((p) => p.id === l.pmPersonelId);
        const sp = data.suratPesanans.find((s) => s.id === l.suratPesananId);
        const district = data.districts.find((d) => d.id === l.districtId);
        const stoObj = data.stos.find((s) => s.id === l.stoId);
        const mandor = data.mandors.find((m) => m.id === l.mandorId);
        const docReadyCount = countDocReadiness(l.docReadiness);
        return {
          raw: l,
          id: l.id,
          name: l.name,
          idIhld: l.idIhld ?? "",
          region: district?.region || l.region || "",
          pmName: pm?.nama ?? "Belum ditentukan",
          sto: stoObj?.code || l.sto || "",
          district: district?.name || l.area || "",
          noSp: sp?.noSp ?? "",
          mandorName: mandor?.name || l.subcon || "",
          nilaiSp: l.nilaiSp ?? 0,
          docReadyCount,
          docReadiness: l.docReadiness,
          verifWaspang: l.verifWaspang ?? "menunggu",
          verifAdmin: l.verifAdmin ?? "menunggu",
        };
      });
  }, [
    data.lops,
    data.personels,
    data.suratPesanans,
    data.districts,
    data.stos,
    data.mandors,
    pmFilter,
    regionFilter,
  ]);

  const table = useTableSortFilter<
    (typeof enrichedRows)[number],
    "name" | "region" | "sto" | "noSp" | "nilaiSp" | "docReadyCount"
  >(
    enrichedRows,
    useCallback(
      (r) =>
        `${r.name} ${r.idIhld} ${r.region} ${r.pmName} ${r.sto} ${r.district} ${r.noSp} ${r.mandorName}`,
      []
    ),
    useCallback((r, k) => r[k], [])
  );

  const summary = useMemo(() => {
    return table.rows.reduce(
      (acc, r) => {
        acc.total += 1;
        if (r.verifWaspang === "disetujui") acc.verifWaspang += 1;
        if (r.verifAdmin === "disetujui") acc.verifAdmin += 1;
        acc.totalNilaiSp += r.nilaiSp;
        return acc;
      },
      { total: 0, verifWaspang: 0, verifAdmin: 0, totalNilaiSp: 0 }
    );
  }, [table.rows]);

  const pmFilterLabel = useMemo(() => {
    if (pmFilter === "ALL") return "Semua PM";
    return data.personels.find((p) => p.id === pmFilter)?.nama ?? "Semua PM";
  }, [pmFilter, data.personels]);

  return (
    <div className="space-y-4">
      {/* Header Judul */}
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Manajemen Lokasi</h1>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
        <p className="text-sm text-muted-foreground">
          Daftar lokasi proyek, status kesiapan dokumen &amp; verifikasi 2-tahap (Waspang &amp;
          Admin)
        </p>
      </div>

      {/* 4 Kartu Ringkasan KPI */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Total Lokasi
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5">
            <div className="text-2xl font-semibold">{summary.total}</div>
            <p className="text-xs text-muted-foreground">
              {data.lops.length} total LOP terdaftar
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Verif. Waspang
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5">
            <div className="text-2xl font-semibold text-blue-600 dark:text-blue-400">
              {summary.verifWaspang}
            </div>
            <p className="text-xs text-muted-foreground">Tahap 1</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Verif. Admin
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5">
            <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
              {summary.verifAdmin}
            </div>
            <p className="text-xs text-muted-foreground">Tahap 2 — Final</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Total Nilai SP
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5">
            <div className="text-2xl font-semibold">{formatRp(summary.totalNilaiSp)}</div>
            <p className="text-xs text-muted-foreground">Nilai terfilter</p>
          </CardContent>
        </Card>
      </div>

      {/* Judul Daftar + Ikon Search/Filter & Tombol Tambah Lokasi sejajar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-medium">Daftar Lokasi / LOP</h2>
          <p className="text-sm text-muted-foreground">
            Klik nama LOP atau tombol Detail untuk membuka detail lokasi.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="relative h-9 w-9"
                  title="Cari nama, STO, IHLD"
                  aria-label="Cari nama, STO, IHLD"
                >
                  <Search className="h-4 w-4" />
                  {table.search.trim() !== "" && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                  )}
                </Button>
              }
            />
            <PopoverContent align="end" className="w-60 gap-1.5 p-2.5">
              <div className="text-xs font-medium">Pencarian Lokasi / LOP</div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={table.search}
                  onChange={(e) => table.setSearch(e.target.value)}
                  placeholder="Cari nama, STO, IHLD..."
                  className="pl-8"
                />
              </div>
              {table.search.trim() !== "" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-full text-xs"
                  onClick={() => table.setSearch("")}
                >
                  Hapus Pencarian
                </Button>
              )}
            </PopoverContent>
          </Popover>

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
                  {(pmFilter !== "ALL" ||
                    regionFilter !== "ALL" ||
                    table.sort.key !== null) && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                  )}
                </Button>
              }
            />
            <PopoverContent align="end" className="w-60 gap-2 p-2.5">
              <div className="text-xs font-medium">Filter &amp; Urutkan</div>
              <div className="space-y-1">
                <div className="text-[11px] text-muted-foreground">PM</div>
                <Select value={pmFilter} onValueChange={(v) => setPmFilter(String(v || "ALL"))}>
                  <SelectTrigger className="w-full" aria-label="Filter PM">
                    <SelectValue placeholder="Semua PM">{pmFilterLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua PM</SelectItem>
                    {data.personels.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nama}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-muted-foreground">Region</div>
                <Select
                  value={regionFilter}
                  onValueChange={(v) => setRegionFilter(String(v || "ALL"))}
                >
                  <SelectTrigger className="w-full" aria-label="Filter Region">
                    <SelectValue placeholder="Semua Region">
                      {regionFilter === "ALL" ? "Semua Region" : regionFilter}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Region</SelectItem>
                    {uniqueRegions.map((reg) => (
                      <SelectItem key={reg} value={reg}>
                        {reg}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-muted-foreground">Urutkan</div>
                <Select
                  value={
                    table.sort.key && table.sort.dir
                      ? `${String(table.sort.key)}:${table.sort.dir}`
                      : "DEFAULT"
                  }
                  onValueChange={(v) => {
                    const val = String(v || "DEFAULT");
                    if (val === "DEFAULT") {
                      table.setSort({ key: null, dir: null });
                      return;
                    }
                    const [k, dir] = val.split(":");
                    table.setSort({
                      key: k as typeof table.sort.key,
                      dir: dir === "desc" ? "desc" : "asc",
                    });
                  }}
                >
                  <SelectTrigger className="w-full" aria-label="Sort by">
                    <SelectValue>
                      {table.sort.key && table.sort.dir
                        ? `${table.sort.key} (${table.sort.dir})`
                        : "Default"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DEFAULT">Default</SelectItem>
                    <SelectItem value="name:asc">Nama Lapangan (A–Z)</SelectItem>
                    <SelectItem value="name:desc">Nama Lapangan (Z–A)</SelectItem>
                    <SelectItem value="region:asc">Region (A–Z)</SelectItem>
                    <SelectItem value="sto:asc">STO (A–Z)</SelectItem>
                    <SelectItem value="nilaiSp:desc">Nilai SP (Tertinggi)</SelectItem>
                    <SelectItem value="nilaiSp:asc">Nilai SP (Terendah)</SelectItem>
                    <SelectItem value="docReadyCount:desc">
                      Kesiapan Dokumen (Tertinggi)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {(pmFilter !== "ALL" ||
                regionFilter !== "ALL" ||
                table.sort.key !== null) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-full text-xs"
                  onClick={() => {
                    setPmFilter("ALL");
                    setRegionFilter("ALL");
                    table.setSort({ key: null, dir: null });
                  }}
                >
                  Reset Filter
                </Button>
              )}
            </PopoverContent>
          </Popover>

          <Button
            type="button"
            onClick={() => {
              setEditingLop(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Lokasi
          </Button>
        </div>
      </div>

      {/* Tabel 8 Kolom */}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead
                label="Nama Lapangan & ID IHLD"
                sortKey="name"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Region & PM"
                sortKey="region"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="STO & District"
                sortKey="sto"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="SP & Mandor"
                sortKey="noSp"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Nilai SP"
                sortKey="nilaiSp"
                sort={table.sort}
                onSort={table.toggleSort}
                align="right"
              />
              <SortableTableHead
                label="Kesiapan Dokumen"
                sortKey="docReadyCount"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <TableHead>Status Verifikasi (2-Tahap)</TableHead>
              <TableHead className="w-28 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.pagedRows.length > 0 ? (
              table.pagedRows.map((row) => {
                const readinessLabel =
                  row.docReadyCount === 4
                    ? "Siap"
                    : row.docReadyCount > 0
                      ? `${row.docReadyCount}/4`
                      : "Belum";

                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <Link
                          href={`/lop/${row.id}`}
                          className="block font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {row.name}
                        </Link>
                        <span className="inline-block rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                          ID: {row.idIhld || "-"}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="space-y-1">
                        {row.region ? (
                          <Badge
                            variant="outline"
                            className="border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
                          >
                            {row.region}
                          </Badge>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                        <div className="text-xs text-muted-foreground">{row.pmName}</div>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="font-semibold">{row.sto || "-"}</div>
                      <div className="text-xs text-muted-foreground">{row.district || "-"}</div>
                    </TableCell>

                    <TableCell>
                      <div className="font-medium">{row.noSp || "-"}</div>
                      <div className="text-xs text-muted-foreground">{row.mandorName || "-"}</div>
                    </TableCell>

                    <TableCell className="text-right font-medium">
                      {row.nilaiSp > 0 ? formatRp(row.nilaiSp) : "—"}
                    </TableCell>

                    <TableCell>
                      <div className="inline-flex items-center gap-2 rounded-full border bg-muted/20 px-2.5 py-1">
                        <div className="flex items-center gap-1" title={`${row.docReadyCount}/4 dokumen siap`}>
                          {DOC_READINESS_ITEMS.map((item) => {
                            const ready = Boolean(row.docReadiness?.[item.key]);
                            return (
                              <span
                                key={item.key}
                                title={item.label}
                                className={cn(
                                  "h-2 w-2 rounded-full",
                                  ready ? "bg-emerald-500" : "bg-muted-foreground/30"
                                )}
                              />
                            );
                          })}
                        </div>
                        <span
                          className={cn(
                            "text-xs font-medium",
                            row.docReadyCount === 4
                              ? "text-emerald-600 dark:text-emerald-400"
                              : row.docReadyCount > 0
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-muted-foreground"
                          )}
                        >
                          {readinessLabel}
                        </span>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <Badge
                          variant="outline"
                          className={getVerificationBadgeClass(row.verifWaspang)}
                        >
                          Waspang: {VERIFICATION_LABELS[row.verifWaspang]}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={getVerificationBadgeClass(row.verifAdmin)}
                        >
                          Admin: {VERIFICATION_LABELS[row.verifAdmin]}
                        </Badge>
                      </div>
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/lop/${row.id}`}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                        >
                          Detail
                        </Link>
                        <RowActionMenu
                          ariaLabel={`Menu aksi ${row.name}`}
                          detailHref={`/lop/${row.id}`}
                          onEdit={() => {
                            setEditingLop(row.raw);
                            setDialogOpen(true);
                          }}
                          onDelete={() => void deleteEntity("lops", row.id)}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-muted-foreground">
                  Tidak ada data lokasi LOP yang cocok.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <TablePagination {...table.paginationProps} />
      </div>

      <LopFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editLop={editingLop}
        personels={data.personels}
        suratPesanans={data.suratPesanans}
        kontraks={data.kontraks}
        districts={data.districts}
        stos={data.stos}
        mandors={data.mandors}
        pelaksanas={data.pelaksanas}
        onSave={async (item, editId) => {
          await saveEntity("lops", item, editId, () => {
            setDialogOpen(false);
            setEditingLop(null);
          });
        }}
      />
    </div>
  );
}
