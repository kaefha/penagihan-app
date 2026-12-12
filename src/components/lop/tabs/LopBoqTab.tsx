"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type {
  LopAanwijzingType,
  LopBoqRow,
  LopBoqSummaryConfig,
  LopCommcaseItem,
  LopUploadedAsset,
  MasterDesignator,
  MasterKontrak,
} from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatRp } from "@/components/master-data/master-helpers";
import { TablePagination, usePagination } from "@/components/shared/TableSortFilter";
import {
  buildAanwijzingSummary,
  computeBoqDrmTotals,
  computeBoqTotals,
  downloadBoqTemplateCsv,
  parseBoqImportFile,
  resolveDesignatorPrices,
  resolveDesignatorsForKontrak,
} from "../boq-io";
import { Label } from "@/components/ui/label";
import { LopAssetGallery } from "./LopAssetGallery";

interface LopBoqTabProps {
  lopId: string;
  lopName: string;
  idIhld?: string;
  kontrak?: MasterKontrak | null;
  kontraks?: MasterKontrak[];
  boqKontrakId?: string;
  onChangeBoqKontrakId?: (nextId: string) => void;
  designators: MasterDesignator[];
  boqRows: LopBoqRow[];
  boqAttachments: LopUploadedAsset[];
  commcaseItems?: LopCommcaseItem[];
  boqSummaryConfig?: LopBoqSummaryConfig;
  onSaveBoqRows: (rows: LopBoqRow[]) => Promise<void>;
  onSaveBoqAttachments: (assets: LopUploadedAsset[]) => Promise<void>;
  onSaveBoqSummaryConfig?: (config: LopBoqSummaryConfig) => Promise<void>;
  onOpenCommcase?: () => void;
}

/**
 * Tab 8 (BOQ): BoQ Terstruktur dengan tambah designator KHS, DRM vs AKTUAL, Unduh Template & Import Excel/CSV, plus Lampiran BOQ.
 */
export function LopBoqTab({
  lopId,
  lopName,
  idIhld,
  kontrak,
  kontraks = [],
  boqKontrakId = "",
  onChangeBoqKontrakId,
  designators,
  boqRows,
  boqAttachments,
  commcaseItems = [],
  boqSummaryConfig,
  onSaveBoqRows,
  onSaveBoqAttachments,
  onSaveBoqSummaryConfig,
  onOpenCommcase,
}: LopBoqTabProps) {
  const [draftRows, setDraftRows] = useState<LopBoqRow[]>(boqRows);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [includeUmum, setIncludeUmum] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [summaryType, setSummaryType] = useState<LopAanwijzingType>(
    boqSummaryConfig?.type ?? "FBB"
  );
  const [portPlan, setPortPlan] = useState<number>(
    boqSummaryConfig?.portPlan ?? 0
  );
  const [portAanwijzing, setPortAanwijzing] = useState<number>(
    boqSummaryConfig?.portAanwijzing ?? 0
  );
  const [savingSummary, setSavingSummary] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    setDraftRows(boqRows);
    setDirty(false);
  }, [boqRows, lopId]);

  useEffect(() => {
    setSummaryType(boqSummaryConfig?.type ?? "FBB");
    setPortPlan(boqSummaryConfig?.portPlan ?? 0);
    setPortAanwijzing(boqSummaryConfig?.portAanwijzing ?? 0);
  }, [boqSummaryConfig, lopId]);

  const effectiveKontrak = useMemo(() => {
    if (boqKontrakId === "__UMUM__") return null;
    if (boqKontrakId) {
      return kontraks.find((k) => k.id === boqKontrakId) ?? kontrak ?? null;
    }
    return kontrak ?? null;
  }, [boqKontrakId, kontraks, kontrak]);

  const khsResolution = useMemo(
    () => resolveDesignatorsForKontrak(designators, effectiveKontrak?.id),
    [designators, effectiveKontrak?.id]
  );

  const pickerDesignators = useMemo(() => {
    if (khsResolution.hasKhsSpecific && !includeUmum) {
      return khsResolution.khsDesignators;
    }
    return khsResolution.effectiveDesignators;
  }, [khsResolution, includeUmum]);

  const matchingDesignators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pickerDesignators.slice(0, 12);
    return pickerDesignators
      .filter(
        (d) =>
          d.code.toLowerCase().includes(q) || d.jenis.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [pickerDesignators, searchQuery]);

  const totals = useMemo(() => computeBoqTotals(draftRows), [draftRows]);
  const drmTotals = useMemo(() => computeBoqDrmTotals(draftRows), [draftRows]);
  const aanwijzingSummary = useMemo(
    () =>
      buildAanwijzingSummary({
        type: summaryType,
        idIhld,
        lopName,
        nilaiAwal: drmTotals.total,
        nilaiAanwijzing: totals.total,
        portPlan,
        portAanwijzing,
        commcaseItems,
      }),
    [
      summaryType,
      idIhld,
      lopName,
      drmTotals.total,
      totals.total,
      portPlan,
      portAanwijzing,
      commcaseItems,
    ]
  );
  const boqPage = usePagination(draftRows, 10);

  async function persistSummaryConfig(next: LopBoqSummaryConfig) {
    if (!onSaveBoqSummaryConfig) return;
    setSavingSummary(true);
    try {
      await onSaveBoqSummaryConfig(next);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan konfigurasi."
      );
    } finally {
      setSavingSummary(false);
    }
  }

  async function handleCopySummary() {
    try {
      await navigator.clipboard.writeText(aanwijzingSummary.copyText);
      setCopiedSummary(true);
      toast.success(`Ringkasan ${summaryType} berhasil disalin.`);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      toast.error("Gagal menyalin ke clipboard.");
    }
  }

  function addDesignatorRow(designator: MasterDesignator) {
    const prices = resolveDesignatorPrices(designator);
    const newRow: LopBoqRow = {
      id: `boq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      designatorId: designator.id,
      code: designator.code,
      uraian: designator.jenis,
      satuan: designator.satuan,
      hargaMaterial: prices.hargaMaterial,
      hargaJasa: prices.hargaJasa,
      drm: 0,
      aktual: 0,
    };
    setDraftRows((prev) => [...prev, newRow]);
    boqPage.setPage(Math.max(1, Math.ceil((draftRows.length + 1) / boqPage.pageSize)));
    setDirty(true);
    setSearchQuery("");
    setShowSuggestions(false);
  }

  function handleQuickAdd() {
    if (matchingDesignators.length > 0) {
      addDesignatorRow(matchingDesignators[0]);
    } else {
      toast.error("Pilih atau ketik kode Designator KHS terlebih dahulu.");
    }
  }

  function updateRowNumber(rowId: string, field: "drm" | "aktual", rawValue: string) {
    const num = Math.max(0, Number(rawValue || 0));
    setDraftRows((prev) =>
      prev.map((r) =>
        r.id === rowId ? { ...r, [field]: Number.isFinite(num) ? num : 0 } : r
      )
    );
    setDirty(true);
  }

  function removeRow(rowId: string) {
    setDraftRows((prev) => prev.filter((r) => r.id !== rowId));
    setDirty(true);
  }

  async function handleSaveRows() {
    setSaving(true);
    try {
      await onSaveBoqRows(draftRows);
      setDirty(false);
      toast.success("Perubahan BoQ Terstruktur disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan BoQ.");
    } finally {
      setSaving(false);
    }
  }

  async function handleImportFile(file: File | null) {
    if (!file) return;
    try {
      const result = await parseBoqImportFile(file, khsResolution.effectiveDesignators);
      if (result.rows.length === 0) {
        toast.error("Tidak ada baris BoQ valid di dalam file tersebut.");
        return;
      }
      setDraftRows(result.rows);
      boqPage.setPage(1);
      setDirty(true);
      toast.success(
        `${result.rows.length} baris BoQ diimpor. Klik Simpan Perubahan untuk menyimpan.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membaca file BoQ.");
    } finally {
      if (importInputRef.current) importInputRef.current.value = "";
    }
  }

  function handleSyncMasterPrices() {
    if (draftRows.length === 0) return;
    const byId = new Map<string, MasterDesignator>();
    const byCode = new Map<string, MasterDesignator>();
    for (const d of khsResolution.effectiveDesignators) {
      byId.set(d.id, d);
      const key = d.code.trim().toLowerCase();
      if (!byCode.has(key)) byCode.set(key, d);
    }
    let updatedCount = 0;
    const nextRows = draftRows.map((row) => {
      const matched =
        (row.designatorId ? byId.get(row.designatorId) : undefined) ??
        byCode.get(row.code.trim().toLowerCase());
      if (!matched) return row;
      const prices = resolveDesignatorPrices(matched);
      if (
        row.designatorId === matched.id &&
        row.code === matched.code &&
        row.uraian === matched.jenis &&
        row.satuan === matched.satuan &&
        row.hargaMaterial === prices.hargaMaterial &&
        row.hargaJasa === prices.hargaJasa
      ) {
        return row;
      }
      updatedCount += 1;
      return {
        ...row,
        designatorId: matched.id,
        code: matched.code,
        uraian: matched.jenis,
        satuan: matched.satuan,
        hargaMaterial: prices.hargaMaterial,
        hargaJasa: prices.hargaJasa,
      };
    });
    if (updatedCount === 0) {
      toast.info("Semua baris BOQ sudah sesuai dengan Master Designator.");
      return;
    }
    setDraftRows(nextRows);
    setDirty(true);
    toast.success(
      `${updatedCount} baris BOQ disinkronkan dengan harga Master Designator. Klik Simpan Perubahan untuk menyimpan.`
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {/* Header Bar */}
        <Card className="gap-0 py-0">
          <CardContent className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold">BoQ Terstruktur</h3>
              <p className="text-xs text-muted-foreground">
                {draftRows.length} baris · Edit DRM/AKTUAL lalu klik Simpan Perubahan · Aktual:{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {formatRp(totals.total)}
                </span>{" "}
                <span className="text-[11px]">
                  (Mat: {formatRp(totals.material)} · Jasa: {formatRp(totals.jasa)})
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadBoqTemplateCsv(lopName, draftRows, pickerDesignators)}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Unduh Template
              </Button>

              <input
                ref={importInputRef}
                type="file"
                accept=".xlsx,.csv,.txt"
                className="hidden"
                onChange={(e) => void handleImportFile(e.target.files?.[0] ?? null)}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSyncMasterPrices}
                disabled={draftRows.length === 0}
                title="Perbarui uraian & harga material/jasa dari Master Designator KHS"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Sinkronkan Harga
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => importInputRef.current?.click()}
              >
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                Import Excel
              </Button>

              <Button
                type="button"
                size="sm"
                variant={dirty ? "default" : "secondary"}
                disabled={saving || !dirty}
                onClick={() => void handleSaveRows()}
              >
                {saving ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-3.5 w-3.5" />
                )}
                Simpan Perubahan
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Designator KHS Picker */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                KHS / Daftar Harga:
              </span>
              <div className="w-64">
                <Select
                  value={boqKontrakId || "AUTO"}
                  onValueChange={(v) => {
                    const val = String(v || "AUTO");
                    const nextId = val === "AUTO" ? "" : val;
                    onChangeBoqKontrakId?.(nextId);
                    if (draftRows.length > 0) {
                      const label =
                        nextId === "__UMUM__"
                          ? "Standar / Umum"
                          : nextId
                            ? kontraks.find((k) => k.id === nextId)?.noKhs || "KHS terpilih"
                            : kontrak
                              ? `Kontrak LOP (${kontrak.noKhs})`
                              : "Standar / Umum";
                      toast.info(
                        `Daftar harga diubah ke ${label}. Klik "Sinkronkan Harga" jika ingin memperbarui harga baris BOQ yang sudah ada.`
                      );
                    }
                  }}
                >
                  <SelectTrigger size="sm" className="h-7 bg-background text-xs">
                    <SelectValue>
                      {boqKontrakId === "__UMUM__"
                        ? "Standar / Umum (Tanpa KHS)"
                        : boqKontrakId
                          ? (() => {
                              const k = kontraks.find((x) => x.id === boqKontrakId);
                              return k ? `${k.noKhs} — ${k.judul}` : "KHS Terpilih";
                            })()
                          : `Ikuti Kontrak LOP (${kontrak ? kontrak.noKhs : "Standar/Umum"})`}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AUTO">
                      Ikuti Kontrak LOP ({kontrak ? kontrak.noKhs : "Standar/Umum"})
                    </SelectItem>
                    <SelectItem value="__UMUM__">
                      Standar / Umum ({khsResolution.umumDesignators.length} item)
                    </SelectItem>
                    {kontraks.map((k) => {
                      const count = designators.filter((d) => (d.kontrakId || "") === k.id).length;
                      return (
                        <SelectItem key={k.id} value={k.id}>
                          {k.noKhs} — {k.judul} ({count} item)
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              {effectiveKontrak && (
                <>
                  <Badge variant={khsResolution.hasKhsSpecific ? "secondary" : "outline"}>
                    {khsResolution.hasKhsSpecific
                      ? `Harga KHS ${effectiveKontrak.noKhs} (${khsResolution.khsDesignators.length} item)`
                      : `KHS ${effectiveKontrak.noKhs} belum punya daftar khusus (pakai Standar/Umum)`}
                  </Badge>
                  <Link
                    href={`/master-data/designator?khs=${encodeURIComponent(effectiveKontrak.id)}`}
                    className="text-[11px] text-primary hover:underline"
                  >
                    Atur Designator KHS
                  </Link>
                </>
              )}
            </div>
            {khsResolution.hasKhsSpecific && khsResolution.umumDesignators.length > 0 && (
              <button
                type="button"
                onClick={() => setIncludeUmum((prev) => !prev)}
                className="text-[11px] text-primary hover:underline"
              >
                {includeUmum ? "Hanya tampilkan KHS ini" : "Sertakan Designator Standar"}
              </button>
            )}
          </div>

          <div className="relative">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => {
                  setTimeout(() => setShowSuggestions(false), 180);
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleQuickAdd();
                  }
                }}
                placeholder="Cari designator KHS untuk tambah baris..."
                className="pl-8 text-xs"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleQuickAdd}
              title="Tambah baris terpilih"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          {showSuggestions && matchingDesignators.length > 0 && (
            <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-popover p-1 shadow-md">
              {matchingDesignators.map((d) => {
                const prices = resolveDesignatorPrices(d);
                function handleSyncMasterPrices() {
    if (draftRows.length === 0) return;
    const byId = new Map<string, MasterDesignator>();
    const byCode = new Map<string, MasterDesignator>();
    for (const d of khsResolution.effectiveDesignators) {
      byId.set(d.id, d);
      const key = d.code.trim().toLowerCase();
      if (!byCode.has(key)) byCode.set(key, d);
    }
    let updatedCount = 0;
    const nextRows = draftRows.map((row) => {
      const matched =
        (row.designatorId ? byId.get(row.designatorId) : undefined) ??
        byCode.get(row.code.trim().toLowerCase());
      if (!matched) return row;
      const prices = resolveDesignatorPrices(matched);
      if (
        row.designatorId === matched.id &&
        row.code === matched.code &&
        row.uraian === matched.jenis &&
        row.satuan === matched.satuan &&
        row.hargaMaterial === prices.hargaMaterial &&
        row.hargaJasa === prices.hargaJasa
      ) {
        return row;
      }
      updatedCount += 1;
      return {
        ...row,
        designatorId: matched.id,
        code: matched.code,
        uraian: matched.jenis,
        satuan: matched.satuan,
        hargaMaterial: prices.hargaMaterial,
        hargaJasa: prices.hargaJasa,
      };
    });
    if (updatedCount === 0) {
      toast.info("Semua baris BOQ sudah sesuai dengan Master Designator.");
      return;
    }
    setDraftRows(nextRows);
    setDirty(true);
    toast.success(
      `${updatedCount} baris BOQ disinkronkan dengan harga Master Designator. Klik Simpan Perubahan untuk menyimpan.`
    );
  }

  return (
                  <button
                    key={d.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => addDesignatorRow(d)}
                    className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-xs hover:bg-accent"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-semibold">{d.code}</span>
                      {!d.kontrakId && effectiveKontrak && khsResolution.hasKhsSpecific && (
                        <span className="ml-1.5 rounded bg-muted px-1 py-0.5 text-[10px] text-muted-foreground">
                          Standar
                        </span>
                      )}
                      <span className="mx-2 text-muted-foreground">·</span>
                      <span className="truncate text-muted-foreground">{d.jenis}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                      {d.satuan} · Mat {formatRp(prices.hargaMaterial)} / Jasa {formatRp(prices.hargaJasa)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        </div>

        {/* Tabel BOQ */}
        <Card className="gap-0 py-0">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b bg-muted/20 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                    <th className="w-10 px-3 py-2.5 text-center">No</th>
                    <th className="px-3 py-2.5 text-left">Designator</th>
                    <th className="px-3 py-2.5 text-left">Uraian</th>
                    <th className="w-20 px-3 py-2.5 text-left">Satuan</th>
                    <th className="w-28 px-3 py-2.5 text-center">DRM</th>
                    <th className="w-28 px-3 py-2.5 text-center">Aktual</th>
                    <th className="w-20 px-3 py-2.5 text-right">Tambah</th>
                    <th className="w-20 px-3 py-2.5 text-right">Kurang</th>
                    <th className="w-10 px-2 py-2.5 text-center" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {draftRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-8 text-center text-xs text-muted-foreground"
                      >
                        Belum ada baris BOQ terstruktur. Cari designator di atas atau gunakan tombol Import Excel.
                      </td>
                    </tr>
                  ) : (
                    boqPage.pagedRows.map((row, index) => {
                      const drm = Number(row.drm || 0);
                      const aktual = Number(row.aktual || 0);
                      const tambah = aktual > drm ? aktual - drm : 0;
                      const kurang = drm > aktual ? drm - aktual : 0;

                      function handleSyncMasterPrices() {
    if (draftRows.length === 0) return;
    const byId = new Map<string, MasterDesignator>();
    const byCode = new Map<string, MasterDesignator>();
    for (const d of khsResolution.effectiveDesignators) {
      byId.set(d.id, d);
      const key = d.code.trim().toLowerCase();
      if (!byCode.has(key)) byCode.set(key, d);
    }
    let updatedCount = 0;
    const nextRows = draftRows.map((row) => {
      const matched =
        (row.designatorId ? byId.get(row.designatorId) : undefined) ??
        byCode.get(row.code.trim().toLowerCase());
      if (!matched) return row;
      const prices = resolveDesignatorPrices(matched);
      if (
        row.designatorId === matched.id &&
        row.code === matched.code &&
        row.uraian === matched.jenis &&
        row.satuan === matched.satuan &&
        row.hargaMaterial === prices.hargaMaterial &&
        row.hargaJasa === prices.hargaJasa
      ) {
        return row;
      }
      updatedCount += 1;
      return {
        ...row,
        designatorId: matched.id,
        code: matched.code,
        uraian: matched.jenis,
        satuan: matched.satuan,
        hargaMaterial: prices.hargaMaterial,
        hargaJasa: prices.hargaJasa,
      };
    });
    if (updatedCount === 0) {
      toast.info("Semua baris BOQ sudah sesuai dengan Master Designator.");
      return;
    }
    setDraftRows(nextRows);
    setDirty(true);
    toast.success(
      `${updatedCount} baris BOQ disinkronkan dengan harga Master Designator. Klik Simpan Perubahan untuk menyimpan.`
    );
  }

  return (
                        <tr key={row.id} className="hover:bg-muted/20">
                          <td className="px-3 py-2 text-center text-muted-foreground tabular-nums">
                            {(boqPage.page - 1) * boqPage.pageSize + index + 1}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] font-medium whitespace-nowrap">
                            {row.code}
                          </td>
                          <td className="max-w-xs truncate px-3 py-2" title={row.uraian}>
                            {row.uraian}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">{row.satuan}</td>
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              value={row.drm}
                              onChange={(e) => updateRowNumber(row.id, "drm", e.target.value)}
                              className="h-7 w-24 text-center text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              value={row.aktual}
                              onChange={(e) =>
                                updateRowNumber(row.id, "aktual", e.target.value)
                              }
                              className="h-7 w-24 text-center text-xs tabular-nums"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-medium tabular-nums">
                            {tambah > 0 ? (
                              <span className="text-emerald-600">{tambah}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-medium tabular-nums">
                            {kurang > 0 ? (
                              <span className="text-foreground">{kurang}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                          <td className="px-2 py-2 text-center">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeRow(row.id)}
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              title="Hapus baris"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <TablePagination {...boqPage.paginationProps} />
      </div>

      {/* Kenaikan Nilai PO (DRM) vs Survei (Aktual) & Detail Commcase */}
      <Card className="gap-0 py-0">
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-3 border-b pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">
                  Kenaikan Nilai PO (DRM) vs Survei (Aktual)
                </h3>
                <Badge variant="outline" className="text-[11px]">
                  {summaryType}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Nilai Awal diambil dari total BOQ DRM, Hasil Aanwijzing dari total
                BOQ Aktual, dan Biaya Preliminary dari tab Commcase.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
                {(["FBB", "MBB"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={savingSummary}
                    onClick={() => {
                      setSummaryType(mode);
                      void persistSummaryConfig({
                        type: mode,
                        portPlan,
                        portAanwijzing,
                      });
                    }}
                    className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                      summaryType === mode
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <Button
                type="button"
                size="sm"
                onClick={() => void handleCopySummary()}
              >
                {copiedSummary ? (
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                ) : (
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                )}
                {copiedSummary ? "Tersalin" : `Copy ${summaryType}`}
              </Button>
            </div>
          </div>

          {summaryType === "FBB" && (
            <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="boq-port-plan" className="text-xs">
                  Port Plan
                </Label>
                <Input
                  id="boq-port-plan"
                  type="number"
                  min={0}
                  value={portPlan || ""}
                  placeholder="0"
                  onChange={(e) =>
                    setPortPlan(Math.max(0, Math.round(Number(e.target.value) || 0)))
                  }
                  onBlur={() =>
                    void persistSummaryConfig({
                      type: summaryType,
                      portPlan,
                      portAanwijzing,
                    })
                  }
                  className="h-8 text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="boq-port-aanwijzing" className="text-xs">
                  Port Aanwijzing
                </Label>
                <Input
                  id="boq-port-aanwijzing"
                  type="number"
                  min={0}
                  value={portAanwijzing || ""}
                  placeholder="0"
                  onChange={(e) =>
                    setPortAanwijzing(
                      Math.max(0, Math.round(Number(e.target.value) || 0))
                    )
                  }
                  onBlur={() =>
                    void persistSummaryConfig({
                      type: summaryType,
                      portPlan,
                      portAanwijzing,
                    })
                  }
                  className="h-8 text-xs tabular-nums"
                />
              </div>
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-md border bg-muted/20 p-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Nilai Awal (PO / DRM)
                  </p>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {formatRp(aanwijzingSummary.nilaiAwal)}
                  </p>
                </div>
                <div className="rounded-md border bg-muted/20 p-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Nilai Hasil Aanwijzing (Survei / Aktual)
                  </p>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {formatRp(aanwijzingSummary.nilaiAanwijzing)}
                  </p>
                </div>
                {summaryType === "FBB" && (
                  <>
                    <div className="rounded-md border bg-muted/20 p-2.5">
                      <p className="text-[11px] text-muted-foreground">
                        CPP Plan
                      </p>
                      <p className="mt-0.5 font-semibold tabular-nums">
                        {formatRp(aanwijzingSummary.cppPlan)}
                      </p>
                    </div>
                    <div className="rounded-md border bg-muted/20 p-2.5">
                      <p className="text-[11px] text-muted-foreground">
                        Nilai CPP Aanwijzing
                      </p>
                      <p className="mt-0.5 font-semibold tabular-nums">
                        {formatRp(aanwijzingSummary.cppAanwijzing)}
                      </p>
                    </div>
                  </>
                )}
                <div className="rounded-md border bg-muted/20 p-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Total Preliminary (Commcase)
                  </p>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {formatRp(aanwijzingSummary.totalPreliminary)}
                  </p>
                </div>
                <div className="rounded-md border bg-muted/20 p-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    BoQ Total Aanwijzing
                  </p>
                  <p className="mt-0.5 font-semibold text-primary tabular-nums">
                    {formatRp(aanwijzingSummary.boqTotalAanwijzing)}
                  </p>
                </div>
                <div className="rounded-md border bg-muted/20 p-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Nominal Kenaikan
                  </p>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {formatRp(aanwijzingSummary.nominalKenaikan)}
                  </p>
                </div>
                <div className="rounded-md border bg-muted/20 p-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    Kenaikan RAB
                  </p>
                  <p className="mt-0.5 font-semibold tabular-nums">
                    {aanwijzingSummary.nominalKenaikan < 0 ? "Turun 🔻" : "Naik 🔺"}
                    {Math.abs(aanwijzingSummary.persenKenaikan)}%
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 rounded-md border p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold">
                    Rincian Commcase / Biaya Preliminary ({commcaseItems.length})
                  </p>
                  {onOpenCommcase && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px]"
                      onClick={onOpenCommcase}
                    >
                      <ExternalLink className="mr-1 h-3 w-3" />
                      Kelola Commcase
                    </Button>
                  )}
                </div>
                {commcaseItems.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Belum ada data Commcase di LOP ini.
                  </p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {commcaseItems.map((item, idx) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate text-muted-foreground">
                          {idx + 1}. {item.judul.trim() || `Commcase ${idx + 1}`}
                        </span>
                        <span className="shrink-0 font-medium tabular-nums">
                          {formatRp(item.nominal || 0)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Preview Teks Copy ({summaryType})</Label>
              <pre className="max-h-80 overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {aanwijzingSummary.copyText}
              </pre>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Lampiran BOQ (Lama) */}
      <LopAssetGallery
        lopId={lopId}
        bucket="boq"
        sectionLabel="Lampiran BOQ (Lama)"
        title="Lampiran BOQ"
        description="File gambar/PDF BOQ lama — fallback untuk lokasi tanpa data terstruktur."
        emptyText='Belum ada file BOQ. Klik "Unggah File".'
        assets={boqAttachments}
        onAssetsChange={onSaveBoqAttachments}
      />
    </div>
  );
}
