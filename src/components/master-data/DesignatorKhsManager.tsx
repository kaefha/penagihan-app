"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  FileText,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type { MasterDesignator } from "@/types/opname";
import {
  downloadDesignatorTemplateXlsx,
  parseDesignatorImportFile,
  type ImportedDesignatorRow,
} from "@/lib/designator-io";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { formatRp } from "./master-helpers";
import { useMasterData } from "./use-master-data";

const SCOPE_UMUM = "UMUM";
const SCOPE_ALL = "ALL";

/**
 * Halaman Master Data Designator dengan alur pemilihan Kontrak KHS terlebih dahulu
 * karena tiap KHS bisa memiliki daftar designator dan harga satuan yang berbeda.
 */
export function DesignatorKhsManager() {
  const searchParams = useSearchParams();
  const initialKhsParam = searchParams.get("khs");
  const { loading, data, reload, saveEntity, deleteEntity } = useMasterData();

  const [selectedScope, setSelectedScope] = useState<string | null>(
    () => (initialKhsParam ? initialKhsParam : null)
  );
  const [khsSearch, setKhsSearch] = useState("");

  // Dialog Tambah / Edit Designator
  const [desDialogOpen, setDesDialogOpen] = useState(false);
  const [desEditId, setDesEditId] = useState<string | null>(null);
  const [desKontrakId, setDesKontrakId] = useState("NONE");
  const [desCode, setDesCode] = useState("");
  const [desJenis, setDesJenis] = useState("");
  const [desSatuan, setDesSatuan] = useState("");
  const [desHarga, setDesHarga] = useState("");
  const [desHargaMaterial, setDesHargaMaterial] = useState("");
  const [desHargaJasa, setDesHargaJasa] = useState("");

  // Dialog Salin Designator dari KHS lain / Standar
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneSourceId, setCloneSourceId] = useState("NONE");
  const [cloneOverwrite, setCloneOverwrite] = useState(false);
  const [cloning, setCloning] = useState(false);

  // Upload & Download Template Designator (.xlsx / .csv)
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importRows, setImportRows] = useState<ImportedDesignatorRow[]>([]);
  const [importSkipped, setImportSkipped] = useState(0);
  const [importTargetKontrakId, setImportTargetKontrakId] = useState("NONE");
  const [importOverwrite, setImportOverwrite] = useState(true);
  const [importing, setImporting] = useState(false);

  const kontrakMap = useMemo(
    () => new Map(data.kontraks.map((k) => [k.id, k])),
    [data.kontraks]
  );

  const spKontrakMap = useMemo(
    () => new Map(data.suratPesanans.map((sp) => [sp.id, sp.kontrakId])),
    [data.suratPesanans]
  );

  // Statistik per KHS untuk kartu pemilihan
  const khsCards = useMemo(() => {
    const q = khsSearch.trim().toLowerCase();
    return data.kontraks
      .filter((k) => !q || `${k.noKhs} ${k.judul}`.toLowerCase().includes(q))
      .map((k) => {
        const items = data.designators.filter((d) => (d.kontrakId || "") === k.id);
        const spCount = data.suratPesanans.filter((sp) => sp.kontrakId === k.id).length;
        const lopCount = data.lops.filter((l) => {
          const effKontrak = l.kontrakId || (l.suratPesananId ? spKontrakMap.get(l.suratPesananId) : "");
          return effKontrak === k.id;
        }).length;
        return { kontrak: k, items, spCount, lopCount };
      });
  }, [data.kontraks, data.designators, data.suratPesanans, data.lops, khsSearch, spKontrakMap]);

  const umumDesignators = useMemo(
    () => data.designators.filter((d) => !(d.kontrakId || "")),
    [data.designators]
  );

  const activeKontrak = useMemo(() => {
    if (!selectedScope || selectedScope === SCOPE_UMUM || selectedScope === SCOPE_ALL) return null;
    return kontrakMap.get(selectedScope) ?? null;
  }, [selectedScope, kontrakMap]);

  // Jika query parameter ?khs=... tidak ditemukan setelah data selesai dimuat, fallback ke daftar KHS
  const effectiveScope = useMemo(() => {
    if (!selectedScope) return null;
    if (selectedScope === SCOPE_UMUM || selectedScope === SCOPE_ALL) return selectedScope;
    if (loading && data.kontraks.length === 0) return selectedScope;
    return kontrakMap.has(selectedScope) ? selectedScope : null;
  }, [selectedScope, loading, data.kontraks.length, kontrakMap]);

  const scopedDesignators = useMemo(() => {
    if (!effectiveScope || effectiveScope === SCOPE_ALL) return data.designators;
    if (effectiveScope === SCOPE_UMUM) return umumDesignators;
    return data.designators.filter((d) => (d.kontrakId || "") === effectiveScope);
  }, [effectiveScope, data.designators, umumDesignators]);

  const desTable = useTableSortFilter<
    MasterDesignator,
    "code" | "jenis" | "satuan" | "hargaSatuan" | "hargaMaterial" | "hargaJasa"
  >(
    scopedDesignators,
    useCallback(
      (r) => {
        const k = r.kontrakId ? kontrakMap.get(r.kontrakId) : null;
        return `${r.code} ${r.jenis} ${r.satuan} ${k?.noKhs ?? "Standar Umum"}`;
      },
      [kontrakMap]
    ),
    useCallback((r, k) => r[k] ?? 0, [])
  );

  const switcherLabel = useMemo(() => {
    if (!effectiveScope) return "Pilih KHS";
    if (effectiveScope === SCOPE_UMUM) return "Standar / Umum (Tanpa KHS)";
    if (effectiveScope === SCOPE_ALL) return "Semua KHS (Gabungan)";
    const k = kontrakMap.get(effectiveScope);
    return k ? `${k.noKhs} — ${k.judul}` : "Pilih KHS";
  }, [effectiveScope, kontrakMap]);

  const dialogKontrakLabel = useMemo(() => {
    if (desKontrakId === "NONE") return "Standar / Umum (Lintas KHS)";
    const k = kontrakMap.get(desKontrakId);
    return k ? `${k.noKhs} — ${k.judul}` : "Standar / Umum (Lintas KHS)";
  }, [desKontrakId, kontrakMap]);

  const cloneSourceLabel = useMemo(() => {
    if (cloneSourceId === "NONE") return `Standar / Umum (${umumDesignators.length} item)`;
    const k = kontrakMap.get(cloneSourceId);
    const count = data.designators.filter((d) => (d.kontrakId || "") === cloneSourceId).length;
    return k ? `${k.noKhs} — ${k.judul} (${count} item)` : "Pilih sumber KHS";
  }, [cloneSourceId, umumDesignators.length, kontrakMap, data.designators]);

  function openCreateDialog(forcedScope?: string | null) {
    const scope = forcedScope ?? effectiveScope;
    const defaultKontrak =
      scope && scope !== SCOPE_UMUM && scope !== SCOPE_ALL ? scope : "NONE";
    setDesEditId(null);
    setDesKontrakId(defaultKontrak);
    setDesCode("");
    setDesJenis("");
    setDesSatuan("");
    setDesHarga("");
    setDesHargaMaterial("");
    setDesHargaJasa("");
    setDesDialogOpen(true);
  }

  function openEditDialog(d: MasterDesignator) {
    setDesEditId(d.id);
    setDesKontrakId(d.kontrakId || "NONE");
    setDesCode(d.code);
    setDesJenis(d.jenis);
    setDesSatuan(d.satuan);
    setDesHarga(String(d.hargaSatuan));
    setDesHargaMaterial(d.hargaMaterial ? String(d.hargaMaterial) : "");
    setDesHargaJasa(d.hargaJasa ? String(d.hargaJasa) : "");
    setDesDialogOpen(true);
  }

  async function handleCloneDesignators(e: FormEvent) {
    e.preventDefault();
    if (!effectiveScope || effectiveScope === SCOPE_ALL) return;
    const targetKontrakId = effectiveScope === SCOPE_UMUM ? "" : effectiveScope;
    const fromKontrakId = cloneSourceId === "NONE" ? "" : cloneSourceId;
    if (fromKontrakId === targetKontrakId) {
      toast.error("Pilih KHS sumber yang berbeda dari KHS tujuan.");
      return;
    }

    setCloning(true);
    try {
      const res = await fetch("/api/master-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cloneDesignators",
          entity: "designators",
          fromKontrakId,
          toKontrakId: targetKontrakId,
          overwriteExisting: cloneOverwrite,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        clonedCount?: number;
        updatedCount?: number;
        skippedCount?: number;
      };
      if (!res.ok) throw new Error(json.error || "Gagal menyalin designator.");
      toast.success(
        `Berhasil menyalin ${json.clonedCount ?? 0} designator` +
          (json.updatedCount ? `, ${json.updatedCount} diperbarui` : "") +
          (json.skippedCount ? `, ${json.skippedCount} dilewati (kode sudah ada)` : "") +
          "."
      );
      setCloneOpen(false);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyalin designator.");
    } finally {
      setCloning(false);
    }
  }

  const importTargetLabel = useMemo(() => {
    if (importTargetKontrakId === "NONE") return "Standar / Umum (Lintas KHS)";
    const k = kontrakMap.get(importTargetKontrakId);
    return k ? `${k.noKhs} — ${k.judul}` : "Standar / Umum (Lintas KHS)";
  }, [importTargetKontrakId, kontrakMap]);

  async function handleDownloadTemplate() {
    try {
      const khsLabel = activeKontrak?.noKhs
        ? activeKontrak.noKhs
        : effectiveScope === SCOPE_UMUM
          ? "standar"
          : "khs";
      const prefill =
        effectiveScope !== null && effectiveScope !== SCOPE_ALL ? scopedDesignators : [];
      await downloadDesignatorTemplateXlsx(khsLabel, prefill);
      toast.success("Template Excel Designator berhasil diunduh.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunduh template designator.");
    }
  }

  async function handlePickUploadFile(file: File | null) {
    if (!file) return;
    try {
      const result = await parseDesignatorImportFile(file);
      if (result.rows.length === 0) {
        toast.error(
          "Tidak ada baris valid. Pastikan terdapat kolom Designator, Uraian Designator, Harga Material, dan Harga Jasa."
        );
        return;
      }
      setImportFileName(file.name);
      setImportRows(result.rows);
      setImportSkipped(result.skipped);
      const defaultTarget =
        effectiveScope && effectiveScope !== SCOPE_UMUM && effectiveScope !== SCOPE_ALL
          ? effectiveScope
          : "NONE";
      setImportTargetKontrakId(defaultTarget);
      setImportOverwrite(true);
      setImportOpen(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membaca file template.");
    } finally {
      if (uploadInputRef.current) uploadInputRef.current.value = "";
    }
  }

  async function handleConfirmImport(e: FormEvent) {
    e.preventDefault();
    if (importRows.length === 0) return;
    const targetKontrakId = importTargetKontrakId === "NONE" ? "" : importTargetKontrakId;
    setImporting(true);
    try {
      const res = await fetch("/api/master-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "importDesignators",
          entity: "designators",
          kontrakId: targetKontrakId,
          overwriteExisting: importOverwrite,
          rows: importRows,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        createdCount?: number;
        updatedCount?: number;
        skippedCount?: number;
      };
      if (!res.ok) throw new Error(json.error || "Gagal mengimpor designator.");
      toast.success(
        `Upload selesai: ${json.createdCount ?? 0} ditambahkan` +
          (json.updatedCount ? `, ${json.updatedCount} diperbarui` : "") +
          (json.skippedCount ? `, ${json.skippedCount} dilewati` : "") +
          "."
      );
      setImportOpen(false);
      setSelectedScope(targetKontrakId || SCOPE_UMUM);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengimpor designator.");
    } finally {
      setImporting(false);
    }
  }

  const scopeTitle =
    effectiveScope === null
      ? "Master Data Designator KHS"
      : effectiveScope === SCOPE_UMUM
        ? "Designator Standar / Umum"
        : effectiveScope === SCOPE_ALL
          ? "Semua Designator Lintas KHS"
          : `Designator KHS — ${activeKontrak?.noKhs ?? ""}`;

  const scopeDescription =
    effectiveScope === null
      ? "Pilih Kontrak KHS terlebih dahulu untuk mengelola daftar designator dan harga satuan sesuai KHS tersebut."
      : effectiveScope === SCOPE_UMUM
        ? "Daftar designator standar default yang dipakai jika LOP belum memilih KHS atau KHS belum memiliki item khusus."
        : effectiveScope === SCOPE_ALL
          ? "Gabungan seluruh designator dari semua KHS dan standar umum."
          : activeKontrak?.judul || "Daftar designator dan harga satuan khusus Kontrak KHS ini.";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{scopeTitle}</h1>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          </div>
          <p className="text-sm text-muted-foreground">{scopeDescription}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={uploadInputRef}
            type="file"
            accept=".xlsx,.csv,.txt"
            className="hidden"
            onChange={(e) => void handlePickUploadFile(e.target.files?.[0] ?? null)}
          />
          {effectiveScope !== null ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedScope(null)}
            >
              <ArrowLeft className="mr-1.5 h-4 w-4" />
              Pilih KHS Lain
            </Button>
          ) : (
            <>
              <Link
                href="/master-data/kontrak"
                className={buttonVariants({ variant: "outline" })}
              >
                <FileText className="mr-1.5 h-4 w-4" />
                Kelola Kontrak KHS
              </Link>
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedScope(SCOPE_ALL)}
              >
                <Layers className="mr-1.5 h-4 w-4" />
                Semua Designator ({data.designators.length})
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleDownloadTemplate()}
          >
            <Download className="mr-1.5 h-4 w-4" />
            Unduh Template
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => uploadInputRef.current?.click()}
          >
            <Upload className="mr-1.5 h-4 w-4" />
            Upload Template
          </Button>
          <Button type="button" onClick={() => openCreateDialog()}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Designator
          </Button>
        </div>
      </div>

      {/* VIEW 1: PEMILIH KHS (TIDAK LANGSUNG TABEL) */}
      {effectiveScope === null && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={khsSearch}
                onChange={(e) => setKhsSearch(e.target.value)}
                placeholder="Cari nomor KHS atau judul kontrak..."
                className="pl-9"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Klik salah satu kartu KHS di bawah untuk melihat dan mengatur daftar designator &amp; harganya.
            </p>
          </div>

          <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {/* Kartu Standar / Umum */}
            <Card
              className="group cursor-pointer border-dashed transition hover:border-primary/60 hover:shadow-sm"
              onClick={() => setSelectedScope(SCOPE_UMUM)}
            >
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <Badge variant="secondary">Default / Standar</Badge>
                  <Badge variant="outline">{umumDesignators.length} Designator</Badge>
                </div>
                <CardTitle className="mt-2 text-base group-hover:text-primary">
                  Designator Standar (Umum)
                </CardTitle>
                <CardDescription className="text-xs">
                  Digunakan sebagai fallback untuk LOP tanpa kontrak KHS khusus atau KHS yang belum diatur.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 pt-1">
                {umumDesignators.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {umumDesignators.slice(0, 4).map((d) => (
                      <span
                        key={d.id}
                        className="rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px]"
                      >
                        {d.code}
                      </span>
                    ))}
                    {umumDesignators.length > 4 && (
                      <span className="text-[11px] text-muted-foreground">
                        +{umumDesignators.length - 4} lainnya
                      </span>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Belum ada designator umum.</p>
                )}
                <div className="flex items-center justify-between border-t pt-2.5 text-xs font-medium text-primary">
                  <span>Kelola Designator Standar</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </CardContent>
            </Card>

            {/* Kartu per Kontrak KHS */}
            {khsCards.map(({ kontrak, items, spCount, lopCount }) => (
              <Card
                key={kontrak.id}
                className="group cursor-pointer transition hover:border-primary/60 hover:shadow-sm"
                onClick={() => setSelectedScope(kontrak.id)}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <Badge variant="outline" className="font-mono">
                      KHS
                    </Badge>
                    <Badge variant={items.length > 0 ? "default" : "secondary"}>
                      {items.length} Designator
                    </Badge>
                  </div>
                  <CardTitle className="mt-2 line-clamp-1 font-mono text-base group-hover:text-primary">
                    {kontrak.noKhs}
                  </CardTitle>
                  <CardDescription className="line-clamp-2 text-xs">
                    {kontrak.judul}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-1">
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span>Tgl: {kontrak.tanggal || "-"}</span>
                    <span>•</span>
                    <span>{spCount} SP</span>
                    <span>•</span>
                    <span>{lopCount} LOP</span>
                  </div>
                  {items.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {items.slice(0, 4).map((d) => (
                        <span
                          key={d.id}
                          className="rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px]"
                        >
                          {d.code}
                        </span>
                      ))}
                      {items.length > 4 && (
                        <span className="text-[11px] text-muted-foreground">
                          +{items.length - 4} lainnya
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs italic text-muted-foreground">
                      Belum ada designator khusus — klik untuk tambah atau salin dari KHS/Standar.
                    </p>
                  )}
                  <div className="flex items-center justify-between border-t pt-2.5 text-xs font-medium text-primary">
                    <span>Pilih KHS Ini</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </CardContent>
              </Card>
            ))}

            {data.kontraks.length === 0 && (
              <Card className="border-dashed bg-muted/20 md:col-span-1 lg:col-span-2">
                <CardContent className="flex flex-col items-start justify-center gap-2 py-8">
                  <p className="text-sm font-medium">Belum ada Kontrak KHS terdaftar</p>
                  <p className="text-xs text-muted-foreground">
                    Tambahkan nomor Kontrak KHS terlebih dahulu agar setiap KHS bisa memiliki daftar designator dan harga tersendiri.
                  </p>
                  <Link
                    href="/master-data/kontrak"
                    className={buttonVariants({ size: "sm", variant: "outline" })}
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Buat Kontrak KHS
                  </Link>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: TABEL DESIGNATOR UNTUK KHS TERPILIH */}
      {effectiveScope !== null && (
        <>
          <Card>
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                <span className="text-xs font-medium text-muted-foreground">
                  KHS Aktif:
                </span>
                <div className="w-full sm:w-80">
                  <Select
                    value={effectiveScope}
                    onValueChange={(v) => setSelectedScope(String(v || SCOPE_UMUM))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih KHS">{switcherLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SCOPE_UMUM}>
                        Standar / Umum (Tanpa KHS) — {umumDesignators.length} item
                      </SelectItem>
                      <SelectItem value={SCOPE_ALL}>
                        Semua KHS (Gabungan) — {data.designators.length} item
                      </SelectItem>
                      {data.kontraks.map((k) => {
                        const count = data.designators.filter(
                          (d) => (d.kontrakId || "") === k.id
                        ).length;
                        return (
                          <SelectItem key={k.id} value={k.id}>
                            {k.noKhs} — {k.judul} ({count} item)
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {effectiveScope !== SCOPE_ALL && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const defaultSource =
                      effectiveScope === SCOPE_UMUM
                        ? data.kontraks[0]?.id ?? "NONE"
                        : "NONE";
                    setCloneSourceId(defaultSource);
                    setCloneOverwrite(false);
                    setCloneOpen(true);
                  }}
                >
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  Salin dari KHS / Standar
                </Button>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {activeKontrak
                  ? `Daftar Designator ${activeKontrak.noKhs}`
                  : effectiveScope === SCOPE_UMUM
                    ? "Daftar Designator Standar / Umum"
                    : "Daftar Seluruh Designator"}
              </CardTitle>
              <CardDescription>
                Menampilkan {desTable.rows.length} designator.{" "}
                {activeKontrak && (
                  <>
                    Tanggal KHS: {activeKontrak.tanggal || "-"} ·{" "}
                    <Link
                      href={`/master-data/kontrak/${activeKontrak.id}`}
                      className="text-primary hover:underline"
                    >
                      Buka Detail Kontrak
                    </Link>
                  </>
                )}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <TableFilterBar
                value={desTable.search}
                onChange={desTable.setSearch}
                placeholder="Filter kode, jenis, atau satuan designator..."
                sort={desTable.sort}
                onSortChange={desTable.setSort}
                sortOptions={[
                  { key: "code", label: "Designator" },
                  { key: "jenis", label: "Jenis" },
                  { key: "satuan", label: "Satuan" },
                  { key: "hargaMaterial", label: "Material" },
                  { key: "hargaJasa", label: "Jasa" },
                  { key: "hargaSatuan", label: "Harga Standar" },
                ]}
              />

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {effectiveScope === SCOPE_ALL && <TableHead>KHS</TableHead>}
                      <SortableTableHead
                        label="Designator"
                        sortKey="code"
                        sort={desTable.sort}
                        onSort={desTable.toggleSort}
                      />
                      <SortableTableHead
                        label="Jenis"
                        sortKey="jenis"
                        sort={desTable.sort}
                        onSort={desTable.toggleSort}
                      />
                      <SortableTableHead
                        label="Satuan"
                        sortKey="satuan"
                        sort={desTable.sort}
                        onSort={desTable.toggleSort}
                      />
                      <SortableTableHead
                        label="Harga Material"
                        sortKey="hargaMaterial"
                        sort={desTable.sort}
                        onSort={desTable.toggleSort}
                        align="right"
                      />
                      <SortableTableHead
                        label="Harga Jasa"
                        sortKey="hargaJasa"
                        sort={desTable.sort}
                        onSort={desTable.toggleSort}
                        align="right"
                      />
                      <SortableTableHead
                        label="Harga Standar"
                        sortKey="hargaSatuan"
                        sort={desTable.sort}
                        onSort={desTable.toggleSort}
                        align="right"
                      />
                      <TableHead className="w-24 text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {desTable.pagedRows.length > 0 ? (
                      desTable.pagedRows.map((d) => {
                        const khs = d.kontrakId ? kontrakMap.get(d.kontrakId) : null;
                        return (
                          <TableRow key={d.id}>
                            {effectiveScope === SCOPE_ALL && (
                              <TableCell>
                                {khs ? (
                                  <Badge variant="outline" className="font-mono text-[11px]">
                                    {khs.noKhs}
                                  </Badge>
                                ) : (
                                  <Badge variant="secondary" className="text-[11px]">
                                    Standar/Umum
                                  </Badge>
                                )}
                              </TableCell>
                            )}
                            <TableCell className="font-mono font-medium">{d.code}</TableCell>
                            <TableCell>{d.jenis}</TableCell>
                            <TableCell>{d.satuan || "-"}</TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {d.hargaMaterial ? formatRp(d.hargaMaterial) : "-"}
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">
                              {d.hargaJasa ? formatRp(d.hargaJasa) : "-"}
                            </TableCell>
                            <TableCell className="text-right font-medium">
                              {formatRp(d.hargaSatuan)}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => openEditDialog(d)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => void deleteEntity("designators", d.id)}
                                >
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow>
                        <TableCell
                          colSpan={effectiveScope === SCOPE_ALL ? 8 : 7}
                          className="py-8 text-center text-muted-foreground"
                        >
                          Belum ada data Designator pada pilihan KHS ini. Klik{" "}
                          <strong>Tambah Designator</strong> atau{" "}
                          <strong>Salin dari KHS / Standar</strong>.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
                <TablePagination {...desTable.paginationProps} />
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {/* Dialog Tambah / Edit Designator */}
      <Dialog open={desDialogOpen} onOpenChange={setDesDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{desEditId ? "Edit Designator" : "Tambah Designator"}</DialogTitle>
            <DialogDescription>
              Atur kode, uraian, satuan, serta harga material &amp; jasa untuk Kontrak KHS terpilih.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const mat = Number(desHargaMaterial) || 0;
              const jasa = Number(desHargaJasa) || 0;
              const standar = Number(desHarga) || mat + jasa;
              void saveEntity(
                "designators",
                {
                  kontrakId: desKontrakId === "NONE" ? "" : desKontrakId,
                  code: desCode,
                  jenis: desJenis,
                  satuan: desSatuan.trim() || "-",
                  hargaSatuan: standar,
                  hargaMaterial: mat,
                  hargaJasa: jasa,
                },
                desEditId,
                () => {
                  setDesDialogOpen(false);
                  setDesEditId(null);
                }
              );
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label className="text-xs">Kontrak / KHS</Label>
              <Select
                value={desKontrakId}
                onValueChange={(v) => setDesKontrakId(String(v || "NONE"))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih KHS">{dialogKontrakLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Standar / Umum (Lintas KHS)</SelectItem>
                  {data.kontraks.map((k) => (
                    <SelectItem key={k.id} value={k.id}>
                      {k.noKhs} — {k.judul}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Kode Designator</Label>
              <Input
                placeholder="Contoh: PU-AS-7-150"
                value={desCode}
                onChange={(e) => setDesCode(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Jenis Pekerjaan</Label>
              <Input
                placeholder="Contoh: Pengadaan & Pemasangan Tiang Besi 7m"
                value={desJenis}
                onChange={(e) => setDesJenis(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Satuan (Opsional)</Label>
                <Input
                  placeholder="Meter / Batang / -"
                  value={desSatuan}
                  onChange={(e) => setDesSatuan(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Harga Standar (Rp)</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder="Otomatis Mat + Jasa"
                  value={desHarga}
                  onChange={(e) => setDesHarga(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Harga Material KHS (Opsional)</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={desHargaMaterial}
                  onChange={(e) => setDesHargaMaterial(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Harga Jasa KHS (Opsional)</Label>
                <Input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={desHargaJasa}
                  onChange={(e) => setDesHargaJasa(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDesDialogOpen(false)}>
                Batal
              </Button>
              <Button type="submit">
                <Save className="mr-1.5 h-4 w-4" />
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Salin Designator dari KHS / Standar */}
      <Dialog open={cloneOpen} onOpenChange={setCloneOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Salin Designator ke {activeKontrak ? activeKontrak.noKhs : "Standar"}</DialogTitle>
            <DialogDescription>
              Duplikasi daftar designator dari Standar atau KHS lain ke KHS ini lalu sesuaikan harganya.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCloneDesignators} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Sumber Designator</Label>
              <Select
                value={cloneSourceId}
                onValueChange={(v) => setCloneSourceId(String(v || "NONE"))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih KHS sumber">{cloneSourceLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {effectiveScope !== SCOPE_UMUM && (
                    <SelectItem value="NONE">
                      Standar / Umum ({umumDesignators.length} item)
                    </SelectItem>
                  )}
                  {data.kontraks
                    .filter((k) => k.id !== effectiveScope)
                    .map((k) => {
                      const count = data.designators.filter(
                        (d) => (d.kontrakId || "") === k.id
                      ).length;
                      return (
                        <SelectItem key={k.id} value={k.id}>
                          {k.noKhs} — {k.judul} ({count} item)
                        </SelectItem>
                      );
                    })}
                </SelectContent>
              </Select>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-xs">
              <Checkbox
                checked={cloneOverwrite}
                onCheckedChange={(v) => setCloneOverwrite(Boolean(v))}
              />
              <span>
                <strong className="block">Timpa jika kode sudah ada</strong>
                <span className="text-muted-foreground">
                  Jika dicentang, harga &amp; uraian untuk kode designator yang sama akan ditimpa mengikuti sumber.
                </span>
              </span>
            </label>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCloneOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={cloning}>
                {cloning ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Copy className="mr-1.5 h-4 w-4" />
                )}
                Salin Designator
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Preview Upload Template Designator */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Preview Upload Template Designator</DialogTitle>
            <DialogDescription>
              File: <span className="font-medium text-foreground">{importFileName}</span> ·{" "}
              {importRows.length} baris valid
              {importSkipped > 0 ? ` · ${importSkipped} baris dilewati` : ""}. Pilih Kontrak KHS tujuan lalu konfirmasi.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmImport} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">Simpan ke Kontrak / KHS</Label>
                <Select
                  value={importTargetKontrakId}
                  onValueChange={(v) => setImportTargetKontrakId(String(v || "NONE"))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Pilih KHS tujuan">{importTargetLabel}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Standar / Umum (Lintas KHS)</SelectItem>
                    {data.kontraks.map((k) => (
                      <SelectItem key={k.id} value={k.id}>
                        {k.noKhs} — {k.judul}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-xs">
                <Checkbox
                  checked={importOverwrite}
                  onCheckedChange={(v) => setImportOverwrite(Boolean(v))}
                />
                <span>
                  <strong className="block">Timpa kode designator yang sudah ada</strong>
                  <span className="text-muted-foreground">
                    Perbarui uraian &amp; harga material/jasa jika kode sudah terdaftar di KHS ini.
                  </span>
                </span>
              </label>
            </div>

            <div className="space-y-2">
              <Table containerClassName="max-h-72">
                <TableHeader>
                  <TableRow>
                    <TableHead>Designator</TableHead>
                    <TableHead>Uraian Designator</TableHead>
                    <TableHead className="text-right">Harga Material</TableHead>
                    <TableHead className="text-right">Harga Jasa</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {importRows.slice(0, 50).map((row, idx) => (
                    <TableRow key={`${row.code}-${idx}`}>
                      <TableCell className="font-mono text-xs font-medium">{row.code}</TableCell>
                      <TableCell className="text-xs">{row.jenis}</TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatRp(row.hargaMaterial)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums">
                        {formatRp(row.hargaJasa)}
                      </TableCell>
                      <TableCell className="text-right text-xs font-medium tabular-nums">
                        {formatRp(row.hargaMaterial + row.hargaJasa)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {importRows.length > 50 && (
                <p className="rounded-lg border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                  Menampilkan 50 baris pertama dari total {importRows.length} baris yang akan diimpor.
                </p>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={importing}>
                {importing ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-1.5 h-4 w-4" />
                )}
                Import {importRows.length} Designator
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
