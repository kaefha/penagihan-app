"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileText,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  Wallet,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import type { LopCommcaseItem, LopUploadedAsset } from "@/types/opname";
import { formatRp } from "@/components/master-data/master-helpers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteLopUploadedFile,
  isImageAsset,
  uploadLopFiles,
} from "./LopAssetGallery";

interface LopCommcaseTabProps {
  lopId: string;
  commcaseItems: LopCommcaseItem[];
  onSaveCommcaseItems: (items: LopCommcaseItem[]) => Promise<void>;
}

const EVIDENCE_ACCEPT =
  "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt";

function createEmptyCommcaseItem(): LopCommcaseItem {
  return {
    id: `commcase-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    judul: "",
    nominal: 0,
    tanggalPenyerahan: "",
    penanggungJawab: "",
    catatan: "",
    evidences: [],
  };
}

function normalizeCommcaseItems(items: LopCommcaseItem[]): LopCommcaseItem[] {
  return items.map((item) => ({
    ...item,
    judul: item.judul.trim(),
    nominal: Math.max(0, Math.round(Number(item.nominal) || 0)),
    tanggalPenyerahan: (item.tanggalPenyerahan ?? "").trim(),
    penanggungJawab: (item.penanggungJawab ?? "").trim(),
    catatan: item.catatan.trim(),
  }));
}

/**
 * Tab Commcase (Group Umum): input daftar biaya Commcase/Preliminary
 * lengkap dengan Judul, Nominal, Catatan, dan upload evidence foto/dokumen.
 */
export function LopCommcaseTab({
  lopId,
  commcaseItems,
  onSaveCommcaseItems,
}: LopCommcaseTabProps) {
  const [draftItems, setDraftItems] = useState<LopCommcaseItem[]>(commcaseItems);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [uploadingItemId, setUploadingItemId] = useState<string | null>(null);
  const [deletingAssetKey, setDeletingAssetKey] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<LopUploadedAsset | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    setDraftItems(commcaseItems);
    setDirty(false);
  }, [commcaseItems, lopId]);

  const totalNominal = useMemo(
    () =>
      draftItems.reduce(
        (sum, item) => sum + Math.max(0, Number(item.nominal) || 0),
        0
      ),
    [draftItems]
  );

  function handleAddItem() {
    setDraftItems((prev) => [...prev, createEmptyCommcaseItem()]);
    setDirty(true);
  }

  function handleUpdateField(
    id: string,
    field:
      | "judul"
      | "nominal"
      | "tanggalPenyerahan"
      | "penanggungJawab"
      | "catatan",
    value: string
  ) {
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (field === "nominal") {
          const digits = value.replace(/[^0-9]/g, "");
          return { ...item, nominal: digits ? Number(digits) : 0 };
        }
        return { ...item, [field]: value };
      })
    );
    setDirty(true);
  }

  async function handleSaveAll() {
    setSaving(true);
    try {
      await onSaveCommcaseItems(normalizeCommcaseItems(draftItems));
      setDirty(false);
      toast.success("Data Commcase berhasil disimpan.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan data Commcase."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveItem(target: LopCommcaseItem) {
    setSaving(true);
    try {
      for (const asset of target.evidences) {
        await deleteLopUploadedFile(lopId, "commcase", asset.fileName).catch(
          () => undefined
        );
      }
      const next = draftItems.filter((item) => item.id !== target.id);
      setDraftItems(next);
      await onSaveCommcaseItems(next);
      setDirty(false);
      toast.success("Item Commcase dihapus.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menghapus item Commcase."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleExportPdf() {
    setExportingPdf(true);
    try {
      if (dirty) {
        await onSaveCommcaseItems(normalizeCommcaseItems(draftItems));
        setDirty(false);
      }

      const res = await fetch(
        `/api/lop-detail/${encodeURIComponent(lopId)}/commcase-export?format=pdf`
      );
      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(errPayload.error || "Gagal mengekspor dokumen PDF.");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = /filename="([^"]+)"/i.exec(disposition);
      const fileName = match?.[1] ?? `Commcase_${lopId}.pdf`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Dokumen PDF Commcase berhasil diekspor.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor dokumen PDF."
      );
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleUploadEvidence(itemId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingItemId(itemId);
    try {
      const uploaded = await uploadLopFiles(lopId, "commcase", files);
      const next = draftItems.map((item) =>
        item.id === itemId
          ? { ...item, evidences: [...item.evidences, ...uploaded] }
          : item
      );
      setDraftItems(next);
      await onSaveCommcaseItems(next);
      setDirty(false);
      toast.success(`${uploaded.length} evidence berhasil diunggah.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengunggah evidence."
      );
    } finally {
      setUploadingItemId(null);
      const input = fileInputsRef.current[itemId];
      if (input) input.value = "";
    }
  }

  async function handleDeleteEvidence(itemId: string, asset: LopUploadedAsset) {
    const key = `${itemId}:${asset.id}`;
    setDeletingAssetKey(key);
    try {
      await deleteLopUploadedFile(lopId, "commcase", asset.fileName);
      const next = draftItems.map((item) =>
        item.id === itemId
          ? {
              ...item,
              evidences: item.evidences.filter((a) => a.id !== asset.id),
            }
          : item
      );
      setDraftItems(next);
      await onSaveCommcaseItems(next);
      setDirty(false);
      toast.success(`Evidence "${asset.originalName}" dihapus.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menghapus evidence."
      );
    } finally {
      setDeletingAssetKey(null);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="gap-0 py-0">
        <CardContent className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-semibold">
                Commcase (Biaya Preliminary)
              </h3>
              <Badge variant="secondary" className="text-[11px]">
                {draftItems.length} item
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Total Nominal Commcase:{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {formatRp(totalNominal)}
              </span>{" "}
              · Otomatis terhubung ke perhitungan kenaikan BOQ.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={exportingPdf || saving || draftItems.length === 0}
              onClick={() => void handleExportPdf()}
            >
              {exportingPdf ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="mr-1.5 h-3.5 w-3.5" />
              )}
              Export PDF
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddItem}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Tambah Commcase
            </Button>
            <Button
              type="button"
              size="sm"
              variant={dirty ? "default" : "secondary"}
              disabled={saving || !dirty}
              onClick={() => void handleSaveAll()}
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

      {draftItems.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">Belum ada data Commcase</p>
              <p className="text-xs text-muted-foreground">
                Tambahkan biaya commcase/preliminary (mis. Pihak Desa, Pihak
                Warga) beserta catatan dan evidence foto atau dokumen.
              </p>
            </div>
            <Button type="button" size="sm" onClick={handleAddItem}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Tambah Commcase Pertama
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {draftItems.map((item, idx) => {
            const isUploading = uploadingItemId === item.id;
            return (
              <Card key={item.id} className="gap-0 py-0">
                <CardContent className="space-y-4 p-4">
                  <div className="flex items-center justify-between gap-2 border-b pb-2.5">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[11px] tabular-nums">
                        #{idx + 1}
                      </Badge>
                      <span className="text-sm font-semibold">
                        {item.judul.trim() || `Commcase ${idx + 1}`}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={saving}
                      onClick={() => void handleRemoveItem(item)}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Hapus
                    </Button>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor={`commcase-judul-${item.id}`} className="text-xs">
                        Judul
                      </Label>
                      <Input
                        id={`commcase-judul-${item.id}`}
                        placeholder="Contoh: Pihak Desa / Pihak Warga Komp..."
                        value={item.judul}
                        onChange={(e) =>
                          handleUpdateField(item.id, "judul", e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor={`commcase-nominal-${item.id}`} className="text-xs">
                        Nominal Commcase (Rp)
                      </Label>
                      <div className="relative">
                        <Input
                          id={`commcase-nominal-${item.id}`}
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          className="pr-28 tabular-nums"
                          value={item.nominal ? String(item.nominal) : ""}
                          onChange={(e) =>
                            handleUpdateField(item.id, "nominal", e.target.value)
                          }
                        />
                        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground tabular-nums">
                          {formatRp(item.nominal || 0)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor={`commcase-tanggal-${item.id}`}
                        className="text-xs"
                      >
                        Tanggal Penyerahan
                      </Label>
                      <Input
                        id={`commcase-tanggal-${item.id}`}
                        type="date"
                        value={item.tanggalPenyerahan ?? ""}
                        onChange={(e) =>
                          handleUpdateField(
                            item.id,
                            "tanggalPenyerahan",
                            e.target.value
                          )
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor={`commcase-pj-${item.id}`}
                        className="text-xs"
                      >
                        Nama Penanggung Jawab
                      </Label>
                      <Input
                        id={`commcase-pj-${item.id}`}
                        placeholder="Nama penerima / penanggung jawab..."
                        value={item.penanggungJawab ?? ""}
                        onChange={(e) =>
                          handleUpdateField(
                            item.id,
                            "penanggungJawab",
                            e.target.value
                          )
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={`commcase-catatan-${item.id}`} className="text-xs">
                      Catatan
                    </Label>
                    <Textarea
                      id={`commcase-catatan-${item.id}`}
                      rows={2}
                      placeholder="Tambahkan catatan atau keterangan terkait commcase ini..."
                      value={item.catatan}
                      onChange={(e) =>
                        handleUpdateField(item.id, "catatan", e.target.value)
                      }
                    />
                  </div>

                  <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium">
                          Evidence (Foto & File Dokumen)
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {item.evidences.length} file terlampir · Mendukung
                          gambar, PDF, Word, Excel, CSV, TXT.
                        </p>
                      </div>
                      <div>
                        <input
                          ref={(el) => {
                            fileInputsRef.current[item.id] = el;
                          }}
                          type="file"
                          multiple
                          accept={EVIDENCE_ACCEPT}
                          className="hidden"
                          onChange={(e) =>
                            void handleUploadEvidence(item.id, e.target.files)
                          }
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isUploading}
                          onClick={() => fileInputsRef.current[item.id]?.click()}
                        >
                          {isUploading ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Unggah Evidence
                        </Button>
                      </div>
                    </div>

                    {item.evidences.length === 0 ? (
                      <p className="rounded-md border border-dashed py-4 text-center text-xs text-muted-foreground">
                        Belum ada evidence diunggah.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {item.evidences.map((asset) => {
                          const isImg = isImageAsset(asset);
                          const isDeleting =
                            deletingAssetKey === `${item.id}:${asset.id}`;
                          return (
                            <div
                              key={asset.id}
                              className="flex flex-col overflow-hidden rounded-md border bg-background"
                            >
                              {isImg ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewAsset(asset)}
                                  className="group relative h-28 w-full overflow-hidden bg-muted/40"
                                >
                                  <img
                                    src={asset.url}
                                    alt={asset.originalName}
                                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                  />
                                  <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                                    <ZoomIn className="h-2.5 w-2.5" />
                                    Lihat
                                  </span>
                                </button>
                              ) : (
                                <div className="flex h-20 items-center justify-center gap-2 bg-muted/30 px-3 text-muted-foreground">
                                  <FileText className="h-6 w-6 shrink-0" />
                                  <span className="line-clamp-2 text-[11px] font-medium">
                                    {asset.originalName}
                                  </span>
                                </div>
                              )}
                              <div className="flex items-center justify-between gap-1 border-t px-2.5 py-1.5">
                                <span
                                  className="truncate text-[11px] font-medium"
                                  title={asset.originalName}
                                >
                                  {asset.originalName}
                                </span>
                                <div className="flex shrink-0 items-center gap-1">
                                  <a
                                    href={asset.url}
                                    download={asset.originalName}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded border text-muted-foreground hover:bg-accent hover:text-foreground"
                                    title="Unduh"
                                  >
                                    <Download className="h-3 w-3" />
                                  </a>
                                  <button
                                    type="button"
                                    disabled={isDeleting}
                                    onClick={() =>
                                      void handleDeleteEvidence(item.id, asset)
                                    }
                                    className="inline-flex h-6 w-6 items-center justify-center rounded border text-destructive hover:bg-destructive/10 disabled:opacity-50"
                                    title="Hapus"
                                  >
                                    {isDeleting ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                      <Trash2 className="h-3 w-3" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(previewAsset)}
        onOpenChange={(open) => !open && setPreviewAsset(null)}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="truncate text-sm">
              {previewAsset?.originalName}
            </DialogTitle>
          </DialogHeader>
          {previewAsset && (
            <div className="flex max-h-[75vh] items-center justify-center overflow-auto rounded-md bg-muted/30 p-2">
              <img
                src={previewAsset.url}
                alt={previewAsset.originalName}
                className="max-h-[70vh] w-auto rounded object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
