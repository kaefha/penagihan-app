"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type {
  KontrakDesignatorRow,
  KontrakSectionConfig,
  KontrakSupportCostRow,
  MasterDesignator,
  MasterKontrak,
  MasterLop,
} from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RichTextSubPointEditor } from "@/components/kontrak/RichTextSubPointEditor";
import { Textarea } from "@/components/ui/textarea";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function moveArrayItem<T>(arr: T[], fromIdx: number, toIdx: number): T[] {
  if (toIdx < 0 || toIdx >= arr.length) return arr;
  const copy = [...arr];
  const [item] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, item);
  return copy;
}

interface KontrakSectionEditorProps {
  section: KontrakSectionConfig;
  sectionIndex: number;
  totalSections: number;
  activeLetter: string | null;
  docId: string;
  lops: MasterLop[];
  designators: MasterDesignator[];
  kontraks: MasterKontrak[];
  onChange: (next: KontrakSectionConfig) => void;
  onMove: (direction: -1 | 1) => void;
}

export function KontrakSectionEditor({
  section,
  sectionIndex,
  totalSections,
  activeLetter,
  docId,
  lops,
  designators,
  kontraks,
  onChange,
  onMove,
}: KontrakSectionEditorProps) {
  const [selectedLopId, setSelectedLopId] = useState("");
  const [selectedKhsFilter, setSelectedKhsFilter] = useState("ALL");
  const [selectedDesignatorId, setSelectedDesignatorId] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const filteredDesignators = designators.filter((d) =>
    selectedKhsFilter === "ALL"
      ? true
      : selectedKhsFilter === "UMUM"
        ? !d.kontrakId
        : d.kontrakId === selectedKhsFilter
  );

  function updateItem(idx: number, value: string) {
    const next = [...section.items];
    next[idx] = value;
    onChange({ ...section, items: next });
  }

  function addItem(initial = "") {
    onChange({ ...section, items: [...section.items, initial] });
  }

  function removeItem(idx: number) {
    onChange({ ...section, items: section.items.filter((_, i) => i !== idx) });
  }

  function moveItem(idx: number, dir: -1 | 1) {
    onChange({ ...section, items: moveArrayItem(section.items, idx, idx + dir) });
  }

  function handleAddLopFromMaster() {
    if (!selectedLopId) return;
    const lop = lops.find((l) => l.id === selectedLopId);
    if (!lop) return;
    if (section.items.includes(lop.name)) {
      toast.info("LOP tersebut sudah ada dalam daftar.");
      return;
    }
    onChange({ ...section, items: [...section.items, lop.name] });
    setSelectedLopId("");
  }

  function handleAddDesignatorRow() {
    const pricingMode = section.designatorPricingMode ?? "adjustment";
    const pct = section.adjustmentPercent ?? 70;
    const found = selectedDesignatorId
      ? designators.find((d) => d.id === selectedDesignatorId)
      : undefined;
    const hargaTif = found ? found.hargaJasa || found.hargaSatuan || 0 : 0;
    const newRow: KontrakDesignatorRow = {
      id: `des-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      designator: found ? found.code : "",
      satuan: found ? found.satuan : "meter",
      hargaTif,
      hargaMandor:
        pricingMode === "fixed" ? hargaTif : Math.round((hargaTif * pct) / 100),
    };
    onChange({
      ...section,
      designatorRows: [...(section.designatorRows ?? []), newRow],
    });
    setSelectedDesignatorId("");
  }

  function handleRecalculateDesignators(nextPct: number) {
    const rows = (section.designatorRows ?? []).map((r) => ({
      ...r,
      hargaMandor: Math.round((r.hargaTif * nextPct) / 100),
    }));
    onChange({ ...section, adjustmentPercent: nextPct, designatorRows: rows });
  }

  function handleAddUpahDesignator() {
    if (!selectedDesignatorId) return;
    const d = designators.find((x) => x.id === selectedDesignatorId);
    if (!d) return;
    const harga = d.hargaJasa || d.hargaSatuan || 0;
    const line = `${d.code}, ${d.jenis || d.code} = Rp ${harga.toLocaleString("id-ID")}/${d.satuan || "unit"}`;
    onChange({ ...section, items: [...section.items, line] });
    setSelectedDesignatorId("");
  }

  function updateSupportRow(idx: number, patch: Partial<KontrakSupportCostRow>) {
    const rows = [...(section.supportRows ?? [])];
    rows[idx] = { ...rows[idx], ...patch };
    onChange({ ...section, supportRows: rows });
  }

  function addSupportRow() {
    const rows = section.supportRows ?? [];
    onChange({
      ...section,
      supportRows: [
        ...rows,
        {
          id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          uraian: "",
          nilai: 0,
        },
      ],
    });
  }

  async function handleUploadGudangPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingPhoto(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("docId", docId);
        fd.append("kind", "gudang");
        fd.append("file", file);
        const res = await fetch("/api/kontrak/upload", { method: "POST", body: fd });
        const json = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !json.url) {
          throw new Error(json.error || "Gagal mengunggah foto gudang.");
        }
        uploadedUrls.push(json.url);
      }
      const prev = section.gudangDetail ?? {
        alamat: "",
        googleMapsUrl: "",
        fotoNote: "Di halaman berikutnya",
        photoPaths: [],
      };
      onChange({
        ...section,
        gudangDetail: {
          ...prev,
          photoPaths: [...prev.photoPaths, ...uploadedUrls],
        },
      });
      toast.success(`${uploadedUrls.length} foto gudang berhasil diunggah.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah foto.");
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  }

  return (
    <Card className={section.enabled ? "" : "opacity-65 bg-muted/20"}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <Badge variant={section.enabled ? "default" : "secondary"} className="shrink-0 font-mono">
              {section.enabled && activeLetter ? `Poin ${activeLetter}` : "Disembunyikan"}
            </Badge>
            <Input
              value={section.title}
              onChange={(e) => onChange({ ...section, title: e.target.value })}
              className="h-8 font-medium"
              placeholder="Judul poin bagian..."
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground select-none">
              <Checkbox
                checked={section.enabled}
                onCheckedChange={(v) => onChange({ ...section, enabled: Boolean(v) })}
              />
              <span>Tampilkan</span>
            </label>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                disabled={sectionIndex === 0}
                onClick={() => onMove(-1)}
                title="Geser poin ke atas"
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                disabled={sectionIndex === totalSections - 1}
                onClick={() => onMove(1)}
                title="Geser poin ke bawah"
              >
                <ArrowDown />
              </Button>
            </div>
          </div>
        </div>
      </CardHeader>

      {section.enabled && (
        <CardContent className="space-y-3 pt-1">
          {/* Picker Master LOP */}
          {section.kind === "lop_list" && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-2.5">
              <div className="min-w-[220px] flex-1">
                <Select value={selectedLopId} onValueChange={(v) => setSelectedLopId(v ?? "")}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Pilih LOP dari Master Data..." />
                  </SelectTrigger>
                  <SelectContent>
                    {lops.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!selectedLopId}
                onClick={handleAddLopFromMaster}
              >
                <Plus />
                Tambah dari Master LOP
              </Button>
            </div>
          )}

          {/* Sub-poin List (LOP / Numbered / Alpha / Text / Upah / Intro Designator) */}
          {(section.kind === "lop_list" ||
            section.kind === "numbered_list" ||
            section.kind === "alpha_list" ||
            section.kind === "text_block" ||
            section.kind === "upah_designator_list" ||
            section.kind === "designator_table") && (
            <div className="space-y-2">
              {section.kind === "upah_designator_list" && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-2.5">
                  <div className="min-w-[220px] flex-1">
                    <Select
                      value={selectedDesignatorId}
                      onValueChange={(v) => setSelectedDesignatorId(v ?? "")}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Ambil Designator dari Master..." />
                      </SelectTrigger>
                      <SelectContent>
                        {designators.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.code} — {d.jenis || d.satuan}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={!selectedDesignatorId}
                    onClick={handleAddUpahDesignator}
                  >
                    <Plus />
                    Masukkan Designator
                  </Button>
                </div>
              )}

              {section.items.map((item, idx) => {
                const label =
                  section.kind === "alpha_list"
                    ? `${LETTERS[idx % LETTERS.length].toLowerCase()}.`
                    : section.kind === "text_block"
                      ? `¶${idx + 1}`
                      : `${idx + 1}.`;
                return (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="mt-2 w-6 shrink-0 text-right font-mono text-xs text-muted-foreground">
                      {label}
                    </span>
                    {section.kind === "lop_list" ? (
                      <Input
                        value={item}
                        onChange={(e) => updateItem(idx, e.target.value)}
                        placeholder="Nama LOP..."
                        className="h-8 text-xs"
                      />
                    ) : (
                      <RichTextSubPointEditor
                        value={item}
                        onChange={(val) => updateItem(idx, val)}
                        placeholder="Isi sub-poin (Ctrl+B tebal, Ctrl+I miring, Ctrl+U garis bawah)..."
                      />
                    )}
                    <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === 0}
                        onClick={() => moveItem(idx, -1)}
                        title="Naik"
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={idx === section.items.length - 1}
                        onClick={() => moveItem(idx, 1)}
                        title="Turun"
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="text-destructive hover:text-destructive"
                        onClick={() => removeItem(idx)}
                        title="Hapus sub-poin"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                );
              })}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addItem("")}
              >
                <Plus />
                Tambah Sub-Poin
              </Button>
            </div>
          )}

          {/* Tabel Harga Designator + Adjustment % / Saklek */}
          {section.kind === "designator_table" && (() => {
            const pricingMode = section.designatorPricingMode ?? "adjustment";
            return (
            <div className="space-y-2.5 border-t pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/20 px-3 py-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium">Konsep Perhitungan Harga</p>
                  <p className="text-[11px] text-muted-foreground">
                    {pricingMode === "fixed"
                      ? "Konsep Saklek: isi designator dan harga satuan langsung tanpa adjustment."
                      : "Konsep Adjustment: harga mandor dihitung berdasarkan persentase dari Harga Jasa TIF."}
                  </p>
                </div>
                <div className="inline-flex rounded-md border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ ...section, designatorPricingMode: "adjustment" })
                    }
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      pricingMode === "adjustment"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Adjustment (%)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ ...section, designatorPricingMode: "fixed" })
                    }
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      pricingMode === "fixed"
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Saklek (Harga Langsung)
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="flex flex-wrap items-end gap-2">
                  {pricingMode === "adjustment" && (
                    <div className="w-28 space-y-1">
                      <Label className="text-xs">Adjustment (%)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={section.adjustmentPercent ?? 70}
                        onChange={(e) =>
                          handleRecalculateDesignators(Number(e.target.value || 70))
                        }
                        className="h-8 text-xs"
                      />
                    </div>
                  )}
                  <div className="w-48 space-y-1">
                    <Label className="text-xs">Filter Kontrak KHS</Label>
                    <Select
                      value={selectedKhsFilter}
                      onValueChange={(v) => setSelectedKhsFilter(v ?? "ALL")}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL">Semua KHS &amp; Umum</SelectItem>
                        <SelectItem value="UMUM">Standar (Umum)</SelectItem>
                        {kontraks.map((k) => (
                          <SelectItem key={k.id} value={k.id}>
                            {k.noKhs}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-56 space-y-1">
                    <Label className="text-xs">Ambil Designator</Label>
                    <Select
                      value={selectedDesignatorId}
                      onValueChange={(v) => setSelectedDesignatorId(v ?? "")}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue placeholder="Pilih designator..." />
                      </SelectTrigger>
                      <SelectContent>
                        {filteredDesignators.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.code} ({d.satuan})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleAddDesignatorRow}
                  >
                    <Plus />
                    {selectedDesignatorId ? "Tambah Designator" : "Baris Kosong"}
                  </Button>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50 text-left">
                    <tr>
                      <th className="w-10 px-2 py-1.5 text-center">No</th>
                      <th className="px-2 py-1.5">Designator</th>
                      <th className="w-24 px-2 py-1.5">Satuan</th>
                      {pricingMode === "adjustment" && (
                        <th className="w-36 px-2 py-1.5">Harga Jasa TIF</th>
                      )}
                      <th className="w-36 px-2 py-1.5">
                        {pricingMode === "fixed"
                          ? "Harga Satuan (Saklek)"
                          : `Adjustment ${section.adjustmentPercent ?? 70}%`}
                      </th>
                      <th className="w-24 px-2 py-1.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(section.designatorRows ?? []).map((row, rIdx) => (
                      <tr key={row.id}>
                        <td className="px-2 py-1 text-center text-muted-foreground">
                          {rIdx + 1}
                        </td>
                        <td className="px-2 py-1">
                          <Input
                            value={row.designator}
                            onChange={(e) => {
                              const next = [...(section.designatorRows ?? [])];
                              next[rIdx] = { ...row, designator: e.target.value };
                              onChange({ ...section, designatorRows: next });
                            }}
                            className="h-7 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1">
                          <Input
                            value={row.satuan}
                            onChange={(e) => {
                              const next = [...(section.designatorRows ?? [])];
                              next[rIdx] = { ...row, satuan: e.target.value };
                              onChange({ ...section, designatorRows: next });
                            }}
                            className="h-7 text-xs"
                          />
                        </td>
                        {pricingMode === "adjustment" && (
                          <td className="px-2 py-1">
                            <Input
                              type="number"
                              value={row.hargaTif}
                              onChange={(e) => {
                                const val = Number(e.target.value || 0);
                                const pct = section.adjustmentPercent ?? 70;
                                const next = [...(section.designatorRows ?? [])];
                                next[rIdx] = {
                                  ...row,
                                  hargaTif: val,
                                  hargaMandor: Math.round((val * pct) / 100),
                                };
                                onChange({ ...section, designatorRows: next });
                              }}
                              className="h-7 text-xs"
                            />
                          </td>
                        )}
                        <td className="px-2 py-1">
                          <Input
                            type="number"
                            value={row.hargaMandor}
                            onChange={(e) => {
                              const next = [...(section.designatorRows ?? [])];
                              next[rIdx] = {
                                ...row,
                                hargaMandor: Number(e.target.value || 0),
                              };
                              onChange({ ...section, designatorRows: next });
                            }}
                            className="h-7 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1 text-right">
                          <div className="inline-flex items-center gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              disabled={rIdx === 0}
                              onClick={() =>
                                onChange({
                                  ...section,
                                  designatorRows: moveArrayItem(
                                    section.designatorRows ?? [],
                                    rIdx,
                                    rIdx - 1
                                  ),
                                })
                              }
                            >
                              <ArrowUp />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              disabled={rIdx === (section.designatorRows?.length ?? 0) - 1}
                              onClick={() =>
                                onChange({
                                  ...section,
                                  designatorRows: moveArrayItem(
                                    section.designatorRows ?? [],
                                    rIdx,
                                    rIdx + 1
                                  ),
                                })
                              }
                            >
                              <ArrowDown />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              className="text-destructive"
                              onClick={() =>
                                onChange({
                                  ...section,
                                  designatorRows: (section.designatorRows ?? []).filter(
                                    (_, i) => i !== rIdx
                                  ),
                                })
                              }
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            );
          })()}

          {/* Tabel Biaya Support (Survei / Gudang) */}
          {section.kind === "support_cost_table" && (
            <div className="space-y-2">
              {(section.supportRows ?? []).map((row, idx) => (
                <div key={row.id} className="flex items-center gap-2">
                  <span className="w-6 text-right font-mono text-xs text-muted-foreground">
                    {idx + 1}.
                  </span>
                  <Input
                    value={row.uraian}
                    onChange={(e) => updateSupportRow(idx, { uraian: e.target.value })}
                    placeholder="Uraian biaya..."
                    className="h-8 flex-1 text-xs"
                  />
                  <Input
                    type="number"
                    value={row.nilai}
                    onChange={(e) =>
                      updateSupportRow(idx, { nilai: Number(e.target.value || 0) })
                    }
                    placeholder="Nominal (Rp)"
                    className="h-8 w-40 text-xs"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={idx === 0}
                    onClick={() =>
                      onChange({
                        ...section,
                        supportRows: moveArrayItem(section.supportRows ?? [], idx, idx - 1),
                      })
                    }
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={idx === (section.supportRows?.length ?? 0) - 1}
                    onClick={() =>
                      onChange({
                        ...section,
                        supportRows: moveArrayItem(section.supportRows ?? [], idx, idx + 1),
                      })
                    }
                  >
                    <ArrowDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="text-destructive"
                    onClick={() =>
                      onChange({
                        ...section,
                        supportRows: (section.supportRows ?? []).filter((_, i) => i !== idx),
                      })
                    }
                  >
                    <Trash2 />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addSupportRow}>
                <Plus />
                Tambah Item Biaya
              </Button>
            </div>
          )}

          {/* Detil Gudang + Lampiran Foto */}
          {section.kind === "gudang_detail" && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Alamat Gudang</Label>
                  <Textarea
                    rows={2}
                    value={section.gudangDetail?.alamat ?? ""}
                    onChange={(e) =>
                      onChange({
                        ...section,
                        gudangDetail: {
                          alamat: e.target.value,
                          googleMapsUrl: section.gudangDetail?.googleMapsUrl ?? "",
                          fotoNote: section.gudangDetail?.fotoNote ?? "Di halaman berikutnya",
                          photoPaths: section.gudangDetail?.photoPaths ?? [],
                        },
                      })
                    }
                    placeholder="Alamat lengkap lokasi gudang / homebase..."
                    className="text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Link Google Maps</Label>
                  <Input
                    value={section.gudangDetail?.googleMapsUrl ?? ""}
                    onChange={(e) =>
                      onChange({
                        ...section,
                        gudangDetail: {
                          alamat: section.gudangDetail?.alamat ?? "",
                          googleMapsUrl: e.target.value,
                          fotoNote: section.gudangDetail?.fotoNote ?? "Di halaman berikutnya",
                          photoPaths: section.gudangDetail?.photoPaths ?? [],
                        },
                      })
                    }
                    placeholder="https://maps.app.goo.gl/..."
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Keterangan Lampiran Foto</Label>
                  <Input
                    value={section.gudangDetail?.fotoNote ?? "Di halaman berikutnya"}
                    onChange={(e) =>
                      onChange({
                        ...section,
                        gudangDetail: {
                          alamat: section.gudangDetail?.alamat ?? "",
                          googleMapsUrl: section.gudangDetail?.googleMapsUrl ?? "",
                          fotoNote: e.target.value,
                          photoPaths: section.gudangDetail?.photoPaths ?? [],
                        },
                      })
                    }
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Lampiran Foto Gudang</Label>
                  <div>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => void handleUploadGudangPhotos(e.target.files)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploadingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <ImagePlus />
                      )}
                      Upload Foto Gudang
                    </Button>
                  </div>
                </div>
                {(section.gudangDetail?.photoPaths?.length ?? 0) > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {section.gudangDetail?.photoPaths.map((url, pIdx) => (
                      <div key={url} className="group relative overflow-hidden rounded-lg border bg-muted/30">
                        <img
                          src={url}
                          alt={`Foto Gudang ${pIdx + 1}`}
                          className="h-32 w-full object-cover"
                        />
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon-xs"
                          className="absolute top-1.5 right-1.5 opacity-90"
                          onClick={() =>
                            onChange({
                              ...section,
                              gudangDetail: {
                                ...(section.gudangDetail ?? {
                                  alamat: "",
                                  googleMapsUrl: "",
                                  fotoNote: "Di halaman berikutnya",
                                  photoPaths: [],
                                }),
                                photoPaths: (section.gudangDetail?.photoPaths ?? []).filter(
                                  (_, i) => i !== pIdx
                                ),
                              },
                            })
                          }
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Outro paragraph opsional (seperti pada LOP Pengajuan Gudang & Harga Pengajuan Upah) */}
          {section.outroParagraph !== undefined && (
            <div className="space-y-1 border-t pt-2.5">
              <Label className="text-xs text-muted-foreground">Paragraf Penutup Bagian</Label>
              <RichTextSubPointEditor
                value={section.outroParagraph}
                onChange={(val) => onChange({ ...section, outroParagraph: val })}
                placeholder="Paragraf penutup bagian..."
              />
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
