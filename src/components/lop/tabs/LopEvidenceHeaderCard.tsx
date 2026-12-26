"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Info, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type {
  LopEvidenceHeaderConfig,
  LopOpmExtraField,
  LopSectionEvidenceHeaderConfig,
  MasterKontrak,
  MasterLop,
  MasterSuratPesanan,
} from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

function createRowId(): string {
  return `hdr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
}

export function buildTifHeaderDefaults(
  lop: MasterLop,
  sp: MasterSuratPesanan | null,
  kontrak: MasterKontrak | null
): LopOpmExtraField[] {
  return [
    { id: "row-proyek", label: "Proyek", value: sp?.pekerjaan || "-" },
    {
      id: "row-kontrak",
      label: "Kontrak",
      value: kontrak
        ? `${kontrak.noKhs}${kontrak.tanggal ? `, Tanggal ${kontrak.tanggal}` : ""}`
        : "-",
    },
    {
      id: "row-nosp",
      label: "No. SP",
      value: sp ? `${sp.noSp}${sp.tanggalSp ? `, Tanggal ${sp.tanggalSp}` : ""}` : "-",
    },
    { id: "row-district", label: "District", value: lop.area || "-" },
    { id: "row-lokasi", label: "Lokasi / LOP", value: lop.name || "-" },
    { id: "row-pelaksana", label: "Pelaksana", value: lop.pelaksana || "PT Mitra Akses Insani" },
  ];
}

function HeaderInlineTable({
  header,
  tifRows,
  suratPesanans,
  kontraks,
  readOnly = false,
  onChange,
}: {
  header: LopEvidenceHeaderConfig;
  tifRows: LopOpmExtraField[];
  suratPesanans: MasterSuratPesanan[];
  kontraks: MasterKontrak[];
  readOnly?: boolean;
  onChange?: (next: LopEvidenceHeaderConfig) => void;
}) {
  const mode = header.mode === "custom" ? "custom" : "tif";
  const customRows =
    header.customRows.length > 0 ? header.customRows : tifRows;
  const extraFields = header.extraFields ?? [];

  function handleModeSwitch(nextMode: "tif" | "custom") {
    if (!onChange) return;
    if (nextMode === "custom" && header.customRows.length === 0) {
      onChange({ ...header, mode: "custom", customRows: tifRows });
      return;
    }
    onChange({ ...header, mode: nextMode });
  }

  function handleApplyMasterSp(spId: string) {
    if (!onChange) return;
    const pickedSp = suratPesanans.find((s) => s.id === spId);
    if (!pickedSp) return;
    const pickedKontrak = pickedSp.kontrakId
      ? kontraks.find((k) => k.id === pickedSp.kontrakId)
      : null;
    const nextNoSp = `${pickedSp.noSp}${pickedSp.tanggalSp ? `, Tanggal ${pickedSp.tanggalSp}` : ""}`;
    const nextKontrak = pickedKontrak
      ? `${pickedKontrak.noKhs}${pickedKontrak.tanggal ? `, Tanggal ${pickedKontrak.tanggal}` : ""}`
      : "-";

    const updated = customRows.map((r) => {
      const lower = r.label.trim().toLowerCase();
      if (lower === "proyek") return { ...r, value: pickedSp.pekerjaan || "-" };
      if (lower === "kontrak") return { ...r, value: nextKontrak };
      if (lower === "no. sp" || lower === "no sp") return { ...r, value: nextNoSp };
      return r;
    });
    onChange({ ...header, mode: "custom", customRows: updated });
    toast.success(`Header diisi dari SP ${pickedSp.noSp}.`);
  }

  function handleAddRow() {
    if (!onChange) return;
    const row: LopOpmExtraField = { id: createRowId(), label: "", value: "" };
    if (mode === "custom") {
      onChange({ ...header, customRows: [...customRows, row] });
    } else {
      onChange({ ...header, extraFields: [...extraFields, row] });
    }
  }

  function handleUpdateRow(
    listKey: "customRows" | "extraFields",
    id: string,
    field: "label" | "value",
    val: string
  ) {
    if (!onChange) return;
    const source = listKey === "customRows" ? customRows : extraFields;
    onChange({
      ...header,
      [listKey]: source.map((r) => (r.id === id ? { ...r, [field]: val } : r)),
    });
  }

  function handleRemoveRow(listKey: "customRows" | "extraFields", id: string) {
    if (!onChange) return;
    const source = listKey === "customRows" ? customRows : extraFields;
    onChange({
      ...header,
      [listKey]: source.filter((r) => r.id !== id),
    });
  }

  return (
    <div className="space-y-3">
      {!readOnly && onChange && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Tabs
            value={mode}
            onValueChange={(v) => handleModeSwitch(v === "custom" ? "custom" : "tif")}
          >
            <TabsList className="h-auto bg-muted/60 p-1">
              <TabsTrigger value="tif" className="px-3 py-1 text-xs">
                TIF
              </TabsTrigger>
              <TabsTrigger value="custom" className="px-3 py-1 text-xs">
                Custom
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2">
            {mode === "custom" && suratPesanans.length > 0 && (
              <div className="w-48">
                <Select
                  value=""
                  onValueChange={(v) => {
                    if (v) handleApplyMasterSp(String(v));
                  }}
                >
                  <SelectTrigger size="sm" className="h-7 text-xs">
                    <SelectValue placeholder="Muat dari No. SP..." />
                  </SelectTrigger>
                  <SelectContent>
                    {suratPesanans.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.noSp} — {s.pekerjaan}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {mode === "custom" && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => onChange({ ...header, customRows: tifRows })}
              >
                Sinkronkan Master
              </Button>
            )}
            <Button type="button" size="xs" variant="outline" onClick={handleAddRow}>
              <Plus className="h-3.5 w-3.5" />
              Tambah Baris
            </Button>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border">
        <table className="w-full table-fixed text-xs">
          <colgroup>
            <col className="w-36 sm:w-44" />
            <col className="w-4" />
            <col />
            {!readOnly && <col className="w-10" />}
          </colgroup>
          <tbody>
            {mode === "tif" ? (
              <>
                {tifRows.map((row) => (
                  <tr key={row.id} className="h-9 border-b last:border-b-0">
                    <td className="truncate bg-muted/35 px-3 py-1.5 font-medium text-muted-foreground">
                      {row.label}
                    </td>
                    <td className="bg-muted/35 py-1.5 text-center text-muted-foreground">
                      :
                    </td>
                    <td
                      className="truncate px-3 py-1.5 text-foreground"
                      colSpan={readOnly ? 1 : 2}
                    >
                      {row.value || "-"}
                    </td>
                  </tr>
                ))}
                {extraFields.map((field) => (
                  <tr key={field.id} className="h-9 border-b last:border-b-0">
                    <td className="bg-muted/35 px-2 py-1">
                      {readOnly ? (
                        <span className="block truncate px-1 font-medium text-muted-foreground">
                          {field.label || "-"}
                        </span>
                      ) : (
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) =>
                            handleUpdateRow("extraFields", field.id, "label", e.target.value)
                          }
                          placeholder="Label tambahan..."
                          className="h-7 w-full rounded bg-transparent px-1.5 text-xs font-medium text-muted-foreground outline-none hover:bg-background/60 focus:bg-background focus:ring-1 focus:ring-ring"
                        />
                      )}
                    </td>
                    <td className="bg-muted/35 py-1 text-center text-muted-foreground">
                      :
                    </td>
                    <td className="px-2 py-1">
                      {readOnly ? (
                        <span className="block truncate px-1 text-foreground">
                          {field.value || "-"}
                        </span>
                      ) : (
                        <input
                          type="text"
                          value={field.value}
                          onChange={(e) =>
                            handleUpdateRow("extraFields", field.id, "value", e.target.value)
                          }
                          placeholder="Isi nilai..."
                          className="h-7 w-full rounded bg-transparent px-1.5 text-xs text-foreground outline-none hover:bg-muted/40 focus:bg-background focus:ring-1 focus:ring-ring"
                        />
                      )}
                    </td>
                    {!readOnly && (
                      <td className="px-1 py-1 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => handleRemoveRow("extraFields", field.id)}
                          aria-label="Hapus baris"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </>
            ) : (
              customRows.map((row) => (
                <tr key={row.id} className="h-9 border-b last:border-b-0">
                  <td className="bg-muted/35 px-2 py-1">
                    {readOnly ? (
                      <span className="block truncate px-1 font-medium text-muted-foreground">
                        {row.label || "-"}
                      </span>
                    ) : (
                      <input
                        type="text"
                        value={row.label}
                        onChange={(e) =>
                          handleUpdateRow("customRows", row.id, "label", e.target.value)
                        }
                        placeholder="Nama baris..."
                        className="h-7 w-full rounded bg-transparent px-1.5 text-xs font-medium text-muted-foreground outline-none hover:bg-background/60 focus:bg-background focus:ring-1 focus:ring-ring"
                      />
                    )}
                  </td>
                  <td className="bg-muted/35 py-1 text-center text-muted-foreground">
                    :
                  </td>
                  <td className="px-2 py-1">
                    {readOnly ? (
                      <span className="block truncate px-1 text-foreground">
                        {row.value || "-"}
                      </span>
                    ) : (
                      <input
                        type="text"
                        value={row.value}
                        onChange={(e) =>
                          handleUpdateRow("customRows", row.id, "value", e.target.value)
                        }
                        placeholder="Isi nilai..."
                        className="h-7 w-full rounded bg-transparent px-1.5 text-xs text-foreground outline-none hover:bg-muted/40 focus:bg-background focus:ring-1 focus:ring-ring"
                      />
                    )}
                  </td>
                  {!readOnly && (
                    <td className="px-1 py-1 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => handleRemoveRow("customRows", row.id)}
                        aria-label="Hapus baris"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Halaman master "Info Evidence" di side-menu: mengatur Header Tabel Evidence utama yang dijadikan rujukan grup Evidence lain.
 */
export function LopInfoEvidenceTab({
  lop,
  sp,
  kontrak,
  suratPesanans,
  kontraks,
  infoHeader,
  onSaveInfoHeader,
}: {
  lop: MasterLop;
  sp: MasterSuratPesanan | null;
  kontrak: MasterKontrak | null;
  suratPesanans: MasterSuratPesanan[];
  kontraks: MasterKontrak[];
  infoHeader: LopEvidenceHeaderConfig;
  onSaveInfoHeader: (next: LopEvidenceHeaderConfig) => Promise<void>;
}) {
  const [draft, setDraft] = useState<LopEvidenceHeaderConfig>(infoHeader);
  const [saving, setSaving] = useState(false);
  const [prevProp, setPrevProp] = useState(infoHeader);
  if (infoHeader !== prevProp) {
    setPrevProp(infoHeader);
    setDraft(infoHeader);
  }

  const tifRows = buildTifHeaderDefaults(lop, sp, kontrak);

  async function handleSave() {
    setSaving(true);
    try {
      await onSaveInfoHeader(draft);
      toast.success("Info Evidence disimpan.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan Info Evidence.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="gap-0 py-0">
      <CardContent className="space-y-3 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Info Evidence</h3>
            <p className="text-xs text-muted-foreground">
              Header tabel utama untuk seluruh dokumen Evidence. Grup Evidence lain otomatis merujuk ke sini jika opsi &ldquo;Samakan Header dengan Info&rdquo; aktif.
            </p>
          </div>
          <Button type="button" size="sm" disabled={saving} onClick={() => void handleSave()}>
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Simpan Info
          </Button>
        </div>

        <HeaderInlineTable
          header={draft}
          tifRows={tifRows}
          suratPesanans={suratPesanans}
          kontraks={kontraks}
          onChange={setDraft}
        />
      </CardContent>
    </Card>
  );
}

/**
 * Header Tabel Evidence per grup Evidence dengan toggle "Samakan Header dengan Info".
 */
export function LopSectionEvidenceHeaderCard({
  sectionTitle,
  lop,
  sp,
  kontrak,
  suratPesanans,
  kontraks,
  infoHeader,
  sectionHeader,
  onSaveSectionHeader,
  onOpenInfoEvidence,
}: {
  sectionTitle: string;
  lop: MasterLop;
  sp: MasterSuratPesanan | null;
  kontrak: MasterKontrak | null;
  suratPesanans: MasterSuratPesanan[];
  kontraks: MasterKontrak[];
  infoHeader: LopEvidenceHeaderConfig;
  sectionHeader?: LopSectionEvidenceHeaderConfig;
  onSaveSectionHeader: (next: LopSectionEvidenceHeaderConfig) => Promise<void>;
  onOpenInfoEvidence: () => void;
}) {
  const initialConfig: LopSectionEvidenceHeaderConfig = sectionHeader ?? {
    useInfoEvidence: true,
    mode: infoHeader.mode,
    customRows: infoHeader.customRows,
    extraFields: infoHeader.extraFields,
  };

  const [draft, setDraft] = useState<LopSectionEvidenceHeaderConfig>(initialConfig);
  const [prevSectionHeader, setPrevSectionHeader] = useState(sectionHeader);
  if (sectionHeader !== prevSectionHeader) {
    setPrevSectionHeader(sectionHeader);
    setDraft(
      sectionHeader ?? {
        useInfoEvidence: true,
        mode: infoHeader.mode,
        customRows: infoHeader.customRows,
        extraFields: infoHeader.extraFields,
      }
    );
  }

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const tifRows = buildTifHeaderDefaults(lop, sp, kontrak);

  async function handleToggleSync(checked: boolean) {
    const next: LopSectionEvidenceHeaderConfig = {
      ...draft,
      useInfoEvidence: checked,
      ...(checked
        ? {}
        : draft.customRows.length === 0
          ? {
              mode: infoHeader.mode,
              customRows:
                infoHeader.customRows.length > 0 ? infoHeader.customRows : tifRows,
              extraFields: infoHeader.extraFields,
            }
          : {}),
    };
    setDraft(next);
    if (!checked) setOpen(true);
    setSaving(true);
    try {
      await onSaveSectionHeader(next);
      toast.success(
        checked
          ? `Header ${sectionTitle} disamakan dengan Info Evidence.`
          : `Header ${sectionTitle} menggunakan pengaturan khusus.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan header.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveCustom() {
    setSaving(true);
    try {
      await onSaveSectionHeader(draft);
      toast.success(`Header ${sectionTitle} disimpan.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan header.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="gap-0 py-0">
      <CardContent className="space-y-3 px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="flex items-center gap-2 text-left"
          >
            {open ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
            <span className="text-xs font-semibold">Header Tabel {sectionTitle}</span>
            <Badge variant={draft.useInfoEvidence ? "secondary" : "outline"} className="text-[10px]">
              {draft.useInfoEvidence ? "Ikuti Info Evidence" : `Khusus (${draft.mode.toUpperCase()})`}
            </Badge>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox
                checked={draft.useInfoEvidence}
                disabled={saving}
                onCheckedChange={(v) => void handleToggleSync(Boolean(v))}
              />
              <span>Samakan Header dengan Info</span>
            </label>
            {!draft.useInfoEvidence && open && (
              <Button
                type="button"
                size="xs"
                disabled={saving}
                onClick={() => void handleSaveCustom()}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Simpan Header
              </Button>
            )}
          </div>
        </div>

        {open && (
          <div className="space-y-2.5 border-t pt-3">
            {draft.useInfoEvidence ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    Header ini otomatis mengikuti pengaturan di menu <strong>Info Evidence</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={onOpenInfoEvidence}
                    className="font-medium text-primary hover:underline"
                  >
                    Ubah Info Evidence →
                  </button>
                </div>
                <HeaderInlineTable
                  header={infoHeader}
                  tifRows={tifRows}
                  suratPesanans={suratPesanans}
                  kontraks={kontraks}
                  readOnly
                />
              </>
            ) : (
              <HeaderInlineTable
                header={draft}
                tifRows={tifRows}
                suratPesanans={suratPesanans}
                kontraks={kontraks}
                onChange={(next) => setDraft({ ...next, useInfoEvidence: false })}
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
