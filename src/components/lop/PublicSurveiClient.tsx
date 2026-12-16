"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronDown,
  ChevronRight,
  FileText,
  Loader2,
  MapPin,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type { LopUploadedAsset } from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

interface PublicLopInfo {
  id: string;
  name: string;
  idIhld: string;
  area: string;
  region: string;
  sto: string;
}

type PublicBucketKey =
  | "survei-lingkungan"
  | "survei-tiang-existing"
  | "survei-odp"
  | "survei-tower"
  | "survei-odc"
  | "survei-catuan"
  | "kml-plan"
  | "kml";

const SECTION_CONFIGS: Array<{
  bucket: PublicBucketKey;
  title: string;
  description: string;
  accept: string;
}> = [
  {
    bucket: "survei-lingkungan",
    title: "1. Evidence Lingkungan",
    description: "Foto kondisi lingkungan, titik catuan, dan akses jalur.",
    accept: "image/*,.pdf",
  },
  {
    bucket: "survei-tiang-existing",
    title: "2. Evidence Tiang Existing",
    description: "Foto tiang existing di lokasi survei.",
    accept: "image/*,.pdf",
  },
  {
    bucket: "survei-odp",
    title: "3. Upload ODP",
    description: "Foto / dokumentasi titik ODP.",
    accept: "image/*,.pdf",
  },
  {
    bucket: "survei-tower",
    title: "4. Tower",
    description: "Foto / data tower di lokasi survei.",
    accept: "image/*,.pdf",
  },
  {
    bucket: "survei-odc",
    title: "5. Upload ODC",
    description: "Foto / dokumentasi titik ODC.",
    accept: "image/*,.pdf",
  },
  {
    bucket: "survei-catuan",
    title: "6. Upload Catuan",
    description: "Foto / dokumentasi titik catuan.",
    accept: "image/*,.pdf",
  },
  {
    bucket: "kml-plan",
    title: "7. KML Plan",
    description: "Screenshot/berkas jalur KML Plan.",
    accept: "image/*,.pdf,.kml,.kmz",
  },
  {
    bucket: "kml",
    title: "8. KML Survei",
    description: "Screenshot/berkas jalur KML hasil survei.",
    accept: "image/*,.pdf,.kml,.kmz",
  },
];

function isImage(asset: LopUploadedAsset): boolean {
  if (asset.mimeType?.startsWith("image/")) return true;
  return /\.(png|jpe?g|webp|gif|bmp)$/i.test(
    asset.originalName || asset.fileName
  );
}

/**
 * Halaman publik untuk tim lapangan mengunggah evidence survei tanpa login admin.
 */
export function PublicSurveiClient({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lop, setLop] = useState<PublicLopInfo | null>(null);
  const [sections, setSections] = useState<
    Record<PublicBucketKey, LopUploadedAsset[]>
  >({
    "survei-lingkungan": [],
    "survei-tiang-existing": [],
    "survei-odp": [],
    "survei-tower": [],
    "survei-odc": [],
    "survei-catuan": [],
    "kml-plan": [],
    kml: [],
  });
  const [uploadingBucket, setUploadingBucket] =
    useState<PublicBucketKey | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});
  const [savingCaptionId, setSavingCaptionId] = useState<string | null>(null);
  const [openMap, setOpenMap] = useState<Record<PublicBucketKey, boolean>>({
    "survei-lingkungan": true,
    "survei-tiang-existing": false,
    "survei-odp": false,
    "survei-tower": false,
    "survei-odc": false,
    "survei-catuan": false,
    "kml-plan": false,
    kml: false,
  });
  const inputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/public/survei/${encodeURIComponent(token)}`,
        { cache: "no-store" }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        lop?: PublicLopInfo;
        sections?: Record<PublicBucketKey, LopUploadedAsset[]>;
      };
      if (!res.ok || !json.ok || !json.lop || !json.sections) {
        throw new Error(json.error || "Link survei tidak valid.");
      }
      setLop(json.lop);
      setSections(json.sections);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memuat data survei."
      );
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleUpload(bucket: PublicBucketKey, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingBucket(bucket);
    try {
      const fd = new FormData();
      fd.append("bucket", bucket);
      for (const f of Array.from(files)) {
        fd.append("files", f);
      }
      const res = await fetch(
        `/api/public/survei/${encodeURIComponent(token)}`,
        { method: "POST", body: fd }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        assets?: LopUploadedAsset[];
      };
      if (!res.ok || !json.ok || !json.assets) {
        throw new Error(json.error || "Gagal mengunggah file.");
      }
      setSections((prev) => ({ ...prev, [bucket]: json.assets! }));
      toast.success("Evidence berhasil diunggah.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengunggah file."
      );
    } finally {
      setUploadingBucket(null);
      const input = inputsRef.current[bucket];
      if (input) input.value = "";
    }
  }

  async function handleDelete(bucket: PublicBucketKey, asset: LopUploadedAsset) {
    const key = `${bucket}:${asset.id}`;
    setDeletingKey(key);
    try {
      const query = new URLSearchParams({ bucket, fileName: asset.fileName });
      const res = await fetch(
        `/api/public/survei/${encodeURIComponent(token)}?${query.toString()}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        assets?: LopUploadedAsset[];
      };
      if (!res.ok || !json.ok || !json.assets) {
        throw new Error(json.error || "Gagal menghapus file.");
      }
      setSections((prev) => ({ ...prev, [bucket]: json.assets! }));
      toast.success(`"${asset.originalName}" dihapus.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus file.");
    } finally {
      setDeletingKey(null);
    }
  }

  function getDisplayCaption(asset: LopUploadedAsset): string {
    if (captionDrafts[asset.id] !== undefined) return captionDrafts[asset.id];
    if (!asset.caption || asset.caption === asset.originalName) return "";
    return asset.caption;
  }

  async function handleSaveCaption(
    bucket: PublicBucketKey,
    asset: LopUploadedAsset
  ) {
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
      const res = await fetch(
        `/api/public/survei/${encodeURIComponent(token)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bucket,
            assetId: asset.id,
            caption: trimmed,
          }),
        }
      );
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        assets?: LopUploadedAsset[];
      };
      if (!res.ok || !json.ok || !json.assets) {
        throw new Error(json.error || "Gagal menyimpan deskripsi.");
      }
      setSections((prev) => ({ ...prev, [bucket]: json.assets! }));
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

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Memuat formulir survei lapangan...
      </div>
    );
  }

  if (errorMsg || !lop) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <CardContent className="space-y-2 py-8 text-center">
            <p className="text-sm font-semibold text-destructive">
              Link Tidak Valid
            </p>
            <p className="text-xs text-muted-foreground">
              {errorMsg || "Link survei tidak ditemukan atau sudah direset."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const allOpen = SECTION_CONFIGS.every((cfg) => openMap[cfg.bucket]);

  function setAllOpen(nextOpen: boolean) {
    setOpenMap({
      "survei-lingkungan": nextOpen,
      "survei-tiang-existing": nextOpen,
      "survei-odp": nextOpen,
      "survei-tower": nextOpen,
      "survei-odc": nextOpen,
      "survei-catuan": nextOpen,
      "kml-plan": nextOpen,
      kml: nextOpen,
    });
  }

  return (
    <div className="mx-auto min-h-screen max-w-3xl space-y-4 px-4 py-6">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2 text-xs font-medium text-primary">
            <Camera className="h-4 w-4" />
            Input Evidence Survei Lapangan
          </div>
          <CardTitle className="text-lg">{lop.name}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2 pt-0 text-xs text-muted-foreground">
          {lop.idIhld && (
            <Badge variant="outline">ID IHLD: {lop.idIhld}</Badge>
          )}
          {lop.sto && <Badge variant="outline">STO: {lop.sto}</Badge>}
          {(lop.area || lop.region) && (
            <Badge variant="secondary" className="gap-1">
              <MapPin className="h-3 w-3" />
              {[lop.area, lop.region].filter(Boolean).join(" / ")}
            </Badge>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          {SECTION_CONFIGS.filter((c) => (sections[c.bucket]?.length ?? 0) > 0).length}/
          {SECTION_CONFIGS.length} bagian terisi
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setAllOpen(!allOpen)}
        >
          {allOpen ? "Tutup Semua" : "Buka Semua"}
        </Button>
      </div>

      <div className="space-y-2.5">
        {SECTION_CONFIGS.map((cfg) => {
          const assets = sections[cfg.bucket] ?? [];
          const isUploading = uploadingBucket === cfg.bucket;
          const isOpen = openMap[cfg.bucket];
          return (
            <Card key={cfg.bucket} className="gap-0 overflow-hidden py-0">
              <Collapsible
                open={isOpen}
                onOpenChange={(next) =>
                  setOpenMap((prev) => ({ ...prev, [cfg.bucket]: next }))
                }
              >
                <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <h2 className="text-sm font-semibold">{cfg.title}</h2>
                      <p className="truncate text-xs text-muted-foreground">
                        {cfg.description}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={assets.length > 0 ? "default" : "secondary"}
                    className="shrink-0 font-normal"
                  >
                    {assets.length > 0 ? `${assets.length} file` : "Kosong"}
                  </Badge>
                </CollapsibleTrigger>

                <CollapsibleContent className="space-y-3 border-t bg-muted/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-muted-foreground">
                      {cfg.description}
                    </p>
                    <div>
                      <input
                        ref={(el) => {
                          inputsRef.current[cfg.bucket] = el;
                        }}
                        type="file"
                        multiple
                        accept={cfg.accept}
                        className="hidden"
                        onChange={(e) =>
                          void handleUpload(cfg.bucket, e.target.files)
                        }
                      />
                      <Button
                        type="button"
                        size="sm"
                        disabled={isUploading}
                        onClick={() => inputsRef.current[cfg.bucket]?.click()}
                      >
                        {isUploading ? (
                          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="mr-1.5 h-3.5 w-3.5" />
                        )}
                        Unggah
                      </Button>
                    </div>
                  </div>

                  {assets.length === 0 ? (
                    <p className="rounded-md border border-dashed bg-background py-4 text-center text-xs text-muted-foreground">
                      Belum ada file diunggah.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {assets.map((asset) => {
                        const isImg = isImage(asset);
                        const fileUrl = `/api/public/survei/${encodeURIComponent(token)}/file?bucket=${encodeURIComponent(cfg.bucket)}&fileName=${encodeURIComponent(asset.fileName)}`;
                        const isDeleting =
                          deletingKey === `${cfg.bucket}:${asset.id}`;
                        return (
                          <div
                            key={asset.id}
                            className="flex flex-col overflow-hidden rounded-md border bg-background"
                          >
                            {isImg ? (
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block h-28 w-full bg-muted/30"
                              >
                                <img
                                  src={fileUrl}
                                  alt={asset.originalName}
                                  className="h-full w-full object-cover"
                                />
                              </a>
                            ) : (
                              <a
                                href={fileUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex h-20 items-center justify-center gap-1.5 bg-muted/30 px-2 text-muted-foreground"
                              >
                                <FileText className="h-5 w-5 shrink-0" />
                                <span className="line-clamp-2 text-[11px]">
                                  {asset.originalName}
                                </span>
                              </a>
                            )}
                            <div className="space-y-1.5 border-t px-2 py-1.5">
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="truncate text-[11px]"
                                  title={asset.originalName}
                                >
                                  {asset.originalName}
                                </span>
                                <button
                                  type="button"
                                  disabled={isDeleting}
                                  onClick={() =>
                                    void handleDelete(cfg.bucket, asset)
                                  }
                                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-destructive hover:bg-destructive/10 disabled:opacity-50"
                                  title="Hapus"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3 w-3" />
                                  )}
                                </button>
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
                                onBlur={() =>
                                  void handleSaveCaption(cfg.bucket, asset)
                                }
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
                </CollapsibleContent>
              </Collapsible>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
