"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Grid2x2,
  Loader2,
  Save,
  Trash2,
  Upload,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import type {
  LopOdpGroup,
  LopOpmConfig,
  LopUploadedAsset,
  MasterKontrak,
  MasterLop,
  MasterSuratPesanan,
} from "@/types/opname";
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
import { deleteLopUploadedFile, uploadLopFiles } from "./LopAssetGallery";

function buildNextOdpNames(startLabel: string, count: number): string[] {
  const trimmed = startLabel.trim() || "ODP-001";
  const match = trimmed.match(/^(.*?)(\d+)$/);
  if (!match) {
    return Array.from({ length: count }, (_, idx) =>
      `${trimmed}-${String(idx + 1).padStart(3, "0")}`
    );
  }
  const prefix = match[1];
  const startNum = Number(match[2]);
  const padLen = match[2].length;
  return Array.from({ length: count }, (_, idx) => {
    const numStr = String(startNum + idx).padStart(padLen, "0");
    return `${prefix}${numStr}`;
  });
}

interface LopOpmTabProps {
  lop: MasterLop;
  sp: MasterSuratPesanan | null;
  kontrak: MasterKontrak | null;
  opmConfig: LopOpmConfig;
  opmGroups: LopOdpGroup[];
  onSaveOpm: (config: LopOpmConfig, groups: LopOdpGroup[]) => Promise<void>;
}

/**
 * Tab 4 (OPM): Konfigurasi generator ODP/ODC/ODF dan manajemen foto Utama + Port per ODP.
 */
export function LopOpmTab({
  lop,
  sp,
  kontrak,
  opmConfig,
  opmGroups,
  onSaveOpm,
}: LopOpmTabProps) {
  const [config, setConfig] = useState<LopOpmConfig>(opmConfig);
  const [groups, setGroups] = useState<LopOdpGroup[]>(opmGroups);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [subTab, setSubTab] = useState<"konfigurasi" | "lanjutan">("konfigurasi");
  const [dataUmumMode, setDataUmumMode] = useState<"auto" | "manual">("auto");
  const [dataUmumOpen, setDataUmumOpen] = useState(true);
  const [colsCount, setColsCount] = useState<3 | 4>(3);
  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<LopUploadedAsset | null>(null);

  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    setConfig({
      ...opmConfig,
      odpAwal: opmConfig.odpAwal || `ODP-${lop.sto || "STO"}/001`,
      pelaksana: opmConfig.pelaksana || lop.pelaksana || "PT. TELKOM AKSES",
      judulKop:
        opmConfig.judulKop ||
        `EVIDENCE OPM — ${lop.name}`,
    });
    setGroups(opmGroups);
  }, [lop.id, lop.name, lop.pelaksana, lop.sto, opmConfig, opmGroups]);

  useEffect(() => {
    if (opmGroups.length > 0 && Object.keys(expandedIds).length === 0) {
      setExpandedIds({ [opmGroups[0].id]: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lop.id]);

  const totalPhotos = groups.reduce(
    (sum, g) => sum + (g.utamaPhoto ? 1 : 0) + g.portPhotos.length,
    0
  );

  const allExpanded =
    groups.length > 0 && groups.every((g) => Boolean(expandedIds[g.id]));

  function toggleAllExpand() {
    if (allExpanded) {
      setExpandedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const g of groups) next[g.id] = true;
      setExpandedIds(next);
    }
  }

  async function persist(nextConfig: LopOpmConfig, nextGroups: LopOdpGroup[]) {
    setSaving(true);
    try {
      await onSaveOpm(nextConfig, nextGroups);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan data OPM.");
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateOdp() {
    const count = Math.max(1, Math.min(200, Number(config.jumlahOdp || 1)));
    const names = buildNextOdpNames(config.odpAwal, count);
    const existingByName = new Map(groups.map((g) => [g.name, g]));

    const generated: LopOdpGroup[] = names.map((name, idx) => {
      const prev = existingByName.get(name);
      if (prev) {
        return {
          ...prev,
          kategori: config.kategori,
          kapasitas: config.kapasitas,
        };
      }
      return {
        id: `odp-${Date.now()}-${idx}`,
        name,
        kategori: config.kategori,
        kapasitas: config.kapasitas,
        utamaPhoto: null,
        portPhotos: [],
      };
    });

    setGroups(generated);
    if (generated[0]) {
      setExpandedIds({ [generated[0].id]: true });
    }
    await persist({ ...config, jumlahOdp: count }, generated);
    toast.success(`${generated.length} ${config.kategori} siap diisi foto OPM.`);
  }

  async function handleUploadUtama(groupId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingTarget(`${groupId}-utama`);
    try {
      const uploaded = await uploadLopFiles(lop.id, "opm", [files[0]]);
      const target = groups.find((g) => g.id === groupId);
      if (target?.utamaPhoto) {
        await deleteLopUploadedFile(lop.id, "opm", target.utamaPhoto.fileName).catch(
          () => {}
        );
      }
      const nextGroups = groups.map((g) =>
        g.id === groupId ? { ...g, utamaPhoto: uploaded[0] } : g
      );
      setGroups(nextGroups);
      await persist(config, nextGroups);
      toast.success("Foto ODP Utama diperbarui.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah foto.");
    } finally {
      setUploadingTarget(null);
    }
  }

  async function handleUploadPorts(groupId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingTarget(`${groupId}-ports`);
    try {
      const uploaded = await uploadLopFiles(lop.id, "opm", files);
      const nextGroups = groups.map((g) =>
        g.id === groupId
          ? { ...g, portPhotos: [...g.portPhotos, ...uploaded] }
          : g
      );
      setGroups(nextGroups);
      await persist(config, nextGroups);
      toast.success(`${uploaded.length} foto port OPM ditambahkan.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah foto.");
    } finally {
      setUploadingTarget(null);
    }
  }

  async function handleRemoveUtama(groupId: string) {
    const target = groups.find((g) => g.id === groupId);
    if (!target?.utamaPhoto) return;
    await deleteLopUploadedFile(lop.id, "opm", target.utamaPhoto.fileName).catch(
      () => {}
    );
    const nextGroups = groups.map((g) =>
      g.id === groupId ? { ...g, utamaPhoto: null } : g
    );
    setGroups(nextGroups);
    await persist(config, nextGroups);
  }

  async function handleRemovePortPhoto(groupId: string, asset: LopUploadedAsset) {
    await deleteLopUploadedFile(lop.id, "opm", asset.fileName).catch(() => {});
    const nextGroups = groups.map((g) =>
      g.id === groupId
        ? { ...g, portPhotos: g.portPhotos.filter((p) => p.id !== asset.id) }
        : g
    );
    setGroups(nextGroups);
    await persist(config, nextGroups);
  }

  async function handleDeleteGroup(group: LopOdpGroup) {
    if (group.utamaPhoto) {
      await deleteLopUploadedFile(lop.id, "opm", group.utamaPhoto.fileName).catch(
        () => {}
      );
    }
    for (const p of group.portPhotos) {
      await deleteLopUploadedFile(lop.id, "opm", p.fileName).catch(() => {});
    }
    const nextGroups = groups.filter((g) => g.id !== group.id);
    setGroups(nextGroups);
    await persist(config, nextGroups);
    toast.success(`${group.name} dihapus.`);
  }

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <Card className="gap-0 py-0">
        <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">Evidence ODP</h3>
            <Badge variant="secondary">
              {totalPhotos} foto / {groups.length} ODP
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={toggleAllExpand}>
              {allExpanded ? "Tutup Semua" : "Buka Semua"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setColsCount((c) => (c === 3 ? 4 : 3))}
            >
              <Grid2x2 className="mr-1.5 h-3.5 w-3.5" />
              Grid {colsCount}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={saving}
              onClick={() => void persist(config, groups)}
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              Save
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Data Umum / Kop OPM */}
      <Card className="gap-0 py-0">
        <CardContent className="space-y-3 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setDataUmumOpen((o) => !o)}
            className="flex w-full items-center justify-between text-left"
          >
            <div>
              <p className="text-xs font-semibold">Data Umum</p>
              <p className="text-[11px] text-muted-foreground">
                Kop Proyek, Pelaksana &amp; Lokasi (Auto sinkron dari LOP &amp; SP)
              </p>
            </div>
            {dataUmumOpen ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
          </button>

          {dataUmumOpen && (
            <div className="space-y-3 border-t pt-3">
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={dataUmumMode === "auto" ? "default" : "outline"}
                  onClick={() => setDataUmumMode("auto")}
                >
                  Auto (SP &amp; LOP)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={dataUmumMode === "manual" ? "default" : "outline"}
                  onClick={() => setDataUmumMode("manual")}
                >
                  Manual
                </Button>
              </div>

              <div className="grid gap-2 text-xs sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Judul</Label>
                  <Input
                    readOnly={dataUmumMode === "auto"}
                    value={
                      dataUmumMode === "auto"
                        ? `EVIDENCE OPM — ${lop.name}`
                        : (config.judulKop ?? "")
                    }
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, judulKop: e.target.value }))
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Pelaksana</Label>
                  <Input
                    readOnly={dataUmumMode === "auto"}
                    value={
                      dataUmumMode === "auto"
                        ? lop.pelaksana || "PT. TELKOM AKSES"
                        : (config.pelaksana ?? "")
                    }
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, pelaksana: e.target.value }))
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Proyek</Label>
                  <Input
                    readOnly
                    value={sp?.pekerjaan || "-"}
                    className="h-8 bg-muted/30 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Kontrak / No. SP</Label>
                  <Input
                    readOnly
                    value={
                      kontrak
                        ? `${kontrak.noKhs}${sp ? ` / ${sp.noSp}` : ""}`
                        : (sp?.noSp || "-")
                    }
                    className="h-8 bg-muted/30 text-xs"
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Sub-tab Strip */}
      <div className="grid grid-cols-2 border-b text-xs">
        <button
          type="button"
          onClick={() => setSubTab("konfigurasi")}
          className={`border-b-2 py-2 text-center font-medium transition-colors ${
            subTab === "konfigurasi"
              ? "border-foreground text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Konfigurasi ODP
        </button>
        <button
          type="button"
          onClick={() => setSubTab("lanjutan")}
          className={`border-b-2 py-2 text-center font-medium transition-colors ${
            subTab === "lanjutan"
              ? "border-foreground text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Informasi Lahan (Lanjutan)
        </button>
      </div>

      {subTab === "konfigurasi" ? (
        <Card className="gap-0 py-0">
          <CardContent className="space-y-4 px-4 py-3.5">
            <h4 className="text-xs font-semibold">Konfigurasi ODP</h4>

            <div className="flex flex-wrap gap-6 text-xs">
              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">Status Pekerjaan</p>
                <div className="flex gap-1.5">
                  {(["BARU", "EXISTING"] as const).map((t) => (
                    <Button
                      key={t}
                      type="button"
                      size="sm"
                      variant={config.pekerjaanType === t ? "default" : "outline"}
                      onClick={() => setConfig((c) => ({ ...c, pekerjaanType: t }))}
                      className="h-7 px-3 text-[11px]"
                    >
                      {t}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">Kategori</p>
                <div className="flex gap-1.5">
                  {(["ODP", "ODC", "ODF"] as const).map((kat) => (
                    <Button
                      key={kat}
                      type="button"
                      size="sm"
                      variant={config.kategori === kat ? "default" : "outline"}
                      onClick={() => setConfig((c) => ({ ...c, kategori: kat }))}
                      className="h-7 px-3 text-[11px]"
                    >
                      {kat}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">Kapasitas</p>
                <div className="flex gap-1.5">
                  {(["8 Port", "16 Port"] as const).map((kap) => (
                    <Button
                      key={kap}
                      type="button"
                      size="sm"
                      variant={config.kapasitas === kap ? "default" : "outline"}
                      onClick={() => setConfig((c) => ({ ...c, kapasitas: kap }))}
                      className="h-7 px-3 text-[11px]"
                    >
                      {kap}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">Jumlah ODP</Label>
                <Input
                  type="number"
                  min={1}
                  max={200}
                  value={config.jumlahOdp}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      jumlahOdp: Math.max(1, Number(e.target.value || 1)),
                    }))
                  }
                  className="h-7 w-28 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1 space-y-1">
                <Label className="text-[11px] text-muted-foreground">ODP Awal</Label>
                <Input
                  value={config.odpAwal}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, odpAwal: e.target.value }))
                  }
                  placeholder={`mis. ODP-${lop.sto || "PBD"}-FN/025`}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleGenerateOdp()}
                className="h-8 px-5 text-xs"
              >
                Generate ODP
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 py-0">
          <CardContent className="space-y-3 px-4 py-3.5">
            <Label className="text-xs font-semibold">Catatan / Informasi Lahan Lanjutan</Label>
            <textarea
              rows={3}
              value={config.catatan ?? ""}
              onChange={(e) => setConfig((c) => ({ ...c, catatan: e.target.value }))}
              placeholder="Catatan tambahan terkait akses lokasi ODP, koordinat feeder, atau catatan teknis OPM..."
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => void persist(config, groups)}
              >
                Simpan Catatan
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* List Collapsible ODP Cards */}
      {groups.length === 0 ? (
        <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
          Belum ada daftar ODP. Atur <strong>ODP Awal</strong> dan <strong>Jumlah ODP</strong> di atas lalu klik <strong>Generate ODP</strong>.
        </div>
      ) : (
        <div className="space-y-1.5">
          {groups.map((group) => {
            const isOpen = Boolean(expandedIds[group.id]);
            const countPhotos = (group.utamaPhoto ? 1 : 0) + group.portPhotos.length;
            const utamaInputKey = `${group.id}-utama`;
            const portsInputKey = `${group.id}-ports`;

            return (
              <Card key={group.id} className="gap-0 overflow-hidden py-0">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({
                        ...prev,
                        [group.id]: !isOpen,
                      }))
                    }
                    className="flex items-center gap-2 text-left text-xs font-semibold"
                  >
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="font-mono">{group.name}</span>
                    <span className="font-normal text-muted-foreground">
                      ({countPhotos} foto)
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {group.kategori} · {group.kapasitas}
                    </Badge>
                  </button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => void handleDeleteGroup(group)}
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    title={`Hapus ${group.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {isOpen && (
                  <CardContent className="space-y-4 border-t bg-muted/10 px-3.5 py-3">
                    {/* Foto ODP Utama */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">Upload Foto ODP Utama</span>
                        <div>
                          <input
                            ref={(el) => {
                              fileInputsRef.current[utamaInputKey] = el;
                            }}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              void handleUploadUtama(group.id, e.target.files)
                            }
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={uploadingTarget === utamaInputKey}
                            onClick={() => fileInputsRef.current[utamaInputKey]?.click()}
                            className="h-7 text-xs"
                          >
                            {uploadingTarget === utamaInputKey ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Unggah Foto Utama
                          </Button>
                        </div>
                      </div>

                      {group.utamaPhoto && (
                        <div className="mx-auto max-w-xs overflow-hidden rounded-lg border bg-card shadow-xs">
                          <button
                            type="button"
                            onClick={() => setPreviewAsset(group.utamaPhoto ?? null)}
                            className="relative block aspect-[3/4] w-full overflow-hidden bg-muted/30"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={group.utamaPhoto.url}
                              alt={`Foto Utama ${group.name}`}
                              className="h-full w-full object-cover"
                            />
                          </button>
                          <div className="flex items-center justify-between border-t px-3 py-1.5 text-[11px]">
                            <span className="font-medium text-muted-foreground">Foto ODP Utama</span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => void handleRemoveUtama(group.id)}
                              className="h-6 w-6 text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Foto Port OPM */}
                    <div className="space-y-2.5 border-t pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium">
                          Foto Pengukuran Port ({group.portPhotos.length})
                        </span>
                        <div>
                          <input
                            ref={(el) => {
                              fileInputsRef.current[portsInputKey] = el;
                            }}
                            type="file"
                            multiple
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              void handleUploadPorts(group.id, e.target.files)
                            }
                          />
                          <Button
                            type="button"
                            size="sm"
                            disabled={uploadingTarget === portsInputKey}
                            onClick={() => fileInputsRef.current[portsInputKey]?.click()}
                            className="h-7 text-xs"
                          >
                            {uploadingTarget === portsInputKey ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Unggah Foto Port
                          </Button>
                        </div>
                      </div>

                      {group.portPhotos.length > 0 && (
                        <div
                          className={
                            colsCount === 4
                              ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
                              : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                          }
                        >
                          {group.portPhotos.map((photo, idx) => (
                            <div
                              key={photo.id}
                              className="group overflow-hidden rounded-lg border bg-card shadow-xs"
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewAsset(photo)}
                                className="relative block aspect-[4/3] w-full overflow-hidden bg-muted/30"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={photo.url}
                                  alt={photo.originalName}
                                  className="h-full w-full object-cover"
                                />
                                <span className="absolute right-2 bottom-2 rounded bg-black/60 p-1 text-white opacity-0 group-hover:opacity-100">
                                  <ZoomIn className="h-3.5 w-3.5" />
                                </span>
                              </button>
                              <div className="flex items-center justify-between border-t bg-primary px-2.5 py-1 text-[11px] text-primary-foreground">
                                <span className="truncate font-medium">
                                  {group.name} · Port {idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleRemovePortPhoto(group.id, photo)}
                                  className="ml-2 shrink-0 opacity-85 hover:opacity-100"
                                  title="Hapus foto port"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(previewAsset)} onOpenChange={(open) => !open && setPreviewAsset(null)}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="truncate text-sm">
              {previewAsset?.originalName ?? "Pratinjau Foto OPM"}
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
