"use client";

import { useRef, useState } from "react";
import { Download, FileText, Loader2, Trash2, Upload, ZoomIn } from "lucide-react";
import { toast } from "sonner";
import type { LopUploadedAsset } from "@/types/opname";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export function isImageAsset(asset: Pick<LopUploadedAsset, "mimeType" | "originalName" | "fileName">): boolean {
  if (asset.mimeType?.startsWith("image/")) return true;
  return /\.(png|jpe?g|webp|gif|bmp)$/i.test(asset.originalName || asset.fileName);
}

/**
 * Mengunggah satu atau beberapa file ke API lokal `/api/lop-upload`.
 */
export async function uploadLopFiles(
  lopId: string,
  bucket: string,
  files: FileList | File[],
  meta?: { caption?: string; lat?: string; lon?: string }
): Promise<LopUploadedAsset[]> {
  const formData = new FormData();
  formData.append("lopId", lopId);
  formData.append("bucket", bucket);
  if (meta?.caption) formData.append("caption", meta.caption);
  if (meta?.lat) formData.append("lat", meta.lat);
  if (meta?.lon) formData.append("lon", meta.lon);

  const list = Array.from(files);
  for (const file of list) {
    formData.append("files", file);
  }

  const res = await fetch("/api/lop-upload", {
    method: "POST",
    body: formData,
  });

  const payload = (await res.json()) as {
    ok?: boolean;
    error?: string;
    assets?: LopUploadedAsset[];
  };
  if (!res.ok || !payload.ok || !payload.assets) {
    throw new Error(payload.error || "Gagal mengunggah file.");
  }
  return payload.assets;
}

/**
 * Menghapus file fisik yang sudah tersimpan dari API lokal `/api/lop-upload`.
 */
export async function deleteLopUploadedFile(
  lopId: string,
  bucket: string,
  fileName: string
): Promise<void> {
  const query = new URLSearchParams({ lopId, bucket, fileName });
  const res = await fetch(`/api/lop-upload?${query.toString()}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || "Gagal menghapus file.");
  }
}

interface LopAssetGalleryProps {
  lopId: string;
  bucket: string;
  title: string;
  description: string;
  sectionLabel?: string;
  emptyText: string;
  accept?: string;
  assets: LopUploadedAsset[];
  onAssetsChange: (nextAssets: LopUploadedAsset[]) => Promise<void> | void;
}

/**
 * Galeri unggah/pratinjau/unduh/hapus file reusable untuk OTDR, KML, Mancore, Lampiran BOQ, Form OPM, ABD, NDE Uji Terima, dan Evidence foto.
 */
export function LopAssetGallery({
  lopId,
  bucket,
  title,
  description,
  sectionLabel,
  emptyText,
  accept = "image/*,.pdf,.kml,.kmz,.xlsx,.xls,.csv",
  assets,
  onAssetsChange,
}: LopAssetGalleryProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<LopUploadedAsset | null>(null);
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});
  const [savingCaptionId, setSavingCaptionId] = useState<string | null>(null);

  function getDisplayCaption(asset: LopUploadedAsset): string {
    if (captionDrafts[asset.id] !== undefined) return captionDrafts[asset.id];
    if (!asset.caption || asset.caption === asset.originalName) return "";
    return asset.caption;
  }

  async function handleSaveCaption(asset: LopUploadedAsset) {
    const raw = captionDrafts[asset.id];
    if (raw === undefined) return;
    const trimmed = raw.trim();
    const currentNormalized =
      !asset.caption || asset.caption === asset.originalName ? "" : asset.caption;
    if (trimmed === currentNormalized) {
      setCaptionDrafts((prev) => {
        const copy = { ...prev };
        delete copy[asset.id];
        return copy;
      });
      return;
    }
    setSavingCaptionId(asset.id);
    try {
      const next = assets.map((item) =>
        item.id === asset.id
          ? { ...item, caption: trimmed || item.originalName }
          : item
      );
      await onAssetsChange(next);
      setCaptionDrafts((prev) => {
        const copy = { ...prev };
        delete copy[asset.id];
        return copy;
      });
      toast.success("Deskripsi evidence disimpan.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan deskripsi."
      );
    } finally {
      setSavingCaptionId(null);
    }
  }

  async function handleFileSelect(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const uploaded = await uploadLopFiles(lopId, bucket, files);
      const next = [...assets, ...uploaded];
      await onAssetsChange(next);
      toast.success(`${uploaded.length} file berhasil diunggah ke ${title}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah file.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleDelete(asset: LopUploadedAsset) {
    setDeletingId(asset.id);
    try {
      await deleteLopUploadedFile(lopId, bucket, asset.fileName);
      const next = assets.filter((item) => item.id !== asset.id);
      await onAssetsChange(next);
      toast.success(`File ${asset.originalName} dihapus.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus file.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {sectionLabel && (
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {sectionLabel}
        </p>
      )}

      <Card className="gap-0 py-0">
        <CardContent className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold">{title}</h3>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
          <div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={accept}
              className="hidden"
              onChange={(e) => void handleFileSelect(e.target.files)}
            />
            <Button
              type="button"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-1.5 h-4 w-4" />
              )}
              Unggah File
            </Button>
          </div>
        </CardContent>
      </Card>

      {assets.length === 0 ? (
        <div className="py-10 text-center text-xs text-muted-foreground">{emptyText}</div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {assets.map((asset) => {
            const isImg = isImageAsset(asset);
            const busy = deletingId === asset.id;
            return (
              <div
                key={asset.id}
                className="group flex flex-col overflow-hidden rounded-lg border bg-card shadow-xs"
              >
                {isImg ? (
                  <button
                    type="button"
                    onClick={() => setPreviewAsset(asset)}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-muted/40"
                    title="Klik untuk memperbesar"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={asset.url}
                      alt={asset.originalName}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                    <span className="absolute right-2 bottom-2 inline-flex items-center rounded-md bg-black/60 px-1.5 py-1 text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <ZoomIn className="h-3.5 w-3.5" />
                    </span>
                  </button>
                ) : (
                  <a
                    href={asset.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-muted/20 text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                  >
                    <FileText className="h-7 w-7 stroke-[1.5]" />
                    <Download className="h-4 w-4 opacity-70" />
                  </a>
                )}

                <div className="space-y-1.5 border-t px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] text-muted-foreground" title={asset.originalName}>
                        {asset.originalName}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <a
                        href={asset.url}
                        download={asset.originalName}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        title="Unduh file"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busy}
                        onClick={() => void handleDelete(asset)}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        title="Hapus file"
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                  <Input
                    value={getDisplayCaption(asset)}
                    disabled={savingCaptionId === asset.id}
                    placeholder="Tambah deskripsi..."
                    onChange={(e) =>
                      setCaptionDrafts((prev) => ({
                        ...prev,
                        [asset.id]: e.target.value,
                      }))
                    }
                    onBlur={() => void handleSaveCaption(asset)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.currentTarget.blur();
                      }
                    }}
                    className="h-7 text-[11px]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(previewAsset)} onOpenChange={(open) => !open && setPreviewAsset(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="truncate text-sm">
              {previewAsset?.originalName ?? "Pratinjau Gambar"}
            </DialogTitle>
          </DialogHeader>
          {previewAsset && (
            <div className="flex max-h-[75vh] items-center justify-center overflow-auto rounded-md bg-muted/30 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewAsset.url}
                alt={previewAsset.originalName}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
