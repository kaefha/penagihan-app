"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import type { LopEvidentGroup, LopUploadedAsset } from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { deleteLopUploadedFile, uploadLopFiles } from "./LopAssetGallery";

function PhotoPreviewDialog({
  asset,
  onClose,
}: {
  asset: LopUploadedAsset | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(asset)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="truncate text-sm">
            {asset?.originalName ?? "Pratinjau Foto"}
          </DialogTitle>
        </DialogHeader>
        {asset && (
          <div className="flex max-h-[75vh] items-center justify-center overflow-auto rounded-md bg-muted/30 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={asset.url}
              alt={asset.originalName}
              className="max-h-[70vh] w-auto object-contain"
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Panel daftar task collapsible bernomor untuk sub-tab Evident Pekerjaan.
 */
function EvidentPekerjaanTasksPanel({
  lopId,
  tasks,
  onSaveTasks,
  activeTaskId,
  onTaskDeleted,
}: {
  lopId: string;
  tasks: LopEvidentGroup[];
  onSaveTasks: (nextTasks: LopEvidentGroup[]) => Promise<void>;
  activeTaskId?: string;
  onTaskDeleted?: (remaining: LopEvidentGroup[]) => void;
}) {
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [newTaskName, setNewTaskName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState("");
  const [uploadingTaskId, setUploadingTaskId] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<LopUploadedAsset | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  async function handleAddTask() {
    const label = newTaskName.trim();
    if (!label) {
      toast.error("Masukkan nama task terlebih dahulu.");
      return;
    }
    const created: LopEvidentGroup = {
      id: `pekerjaan-task-${Date.now()}`,
      label,
      sequentialNumbering: true,
      photos: [],
    };
    const next = [...tasks, created];
    setNewTaskName("");
    setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
    await onSaveTasks(next);
    toast.success(`Task "${label}" ditambahkan.`);
  }

  async function handleMoveTask(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= tasks.length) return;
    const next = [...tasks];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    await onSaveTasks(next);
  }

  async function handleCommitEdit(taskId: string) {
    const label = editingLabel.trim();
    if (!label) {
      toast.error("Nama task tidak boleh kosong.");
      return;
    }
    const next = tasks.map((t) => (t.id === taskId ? { ...t, label } : t));
    setEditingId(null);
    setEditingLabel("");
    await onSaveTasks(next);
  }

  async function handleDeleteTask(task: LopEvidentGroup) {
    for (const p of task.photos) {
      await deleteLopUploadedFile(lopId, "evident-pekerjaan", p.fileName).catch(() => {});
    }
    const next = tasks.filter((t) => t.id !== task.id);
    await onSaveTasks(next);
    toast.success(`Task "${task.label}" dihapus.`);
    onTaskDeleted?.(next);
  }

  async function handleUploadPhotos(taskId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingTaskId(taskId);
    try {
      const uploaded = await uploadLopFiles(lopId, "evident-pekerjaan", files);
      const next = tasks.map((t) =>
        t.id === taskId ? { ...t, photos: [...t.photos, ...uploaded] } : t
      );
      await onSaveTasks(next);
      toast.success(`${uploaded.length} foto diunggah ke task.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah foto.");
    } finally {
      setUploadingTaskId(null);
      if (fileInputsRef.current[taskId]) {
        fileInputsRef.current[taskId]!.value = "";
      }
    }
  }

  async function handleDeletePhoto(taskId: string, photo: LopUploadedAsset) {
    await deleteLopUploadedFile(lopId, "evident-pekerjaan", photo.fileName).catch(() => {});
    const next = tasks.map((t) =>
      t.id === taskId
        ? { ...t, photos: t.photos.filter((p) => p.id !== photo.id) }
        : t
    );
    await onSaveTasks(next);
  }

  const singleTask = activeTaskId
    ? tasks.find((t) => t.id === activeTaskId) ?? tasks[0] ?? null
    : null;
  const visibleTasks = activeTaskId
    ? singleTask
      ? [singleTask]
      : []
    : tasks;

  return (
    <div className="space-y-3">
      {visibleTasks.length === 0 ? (
        <div className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
          Belum ada task Evidence Pekerjaan. Tambahkan task baru di bawah.
        </div>
      ) : (
        <div className="space-y-1.5">
          {visibleTasks.map((task) => {
            const idx = tasks.findIndex((t) => t.id === task.id);
            const isOpen = activeTaskId ? true : Boolean(expandedIds[task.id]);
            const isEditing = editingId === task.id;
            const uploading = uploadingTaskId === task.id;

            return (
              <Card key={task.id} className="gap-0 overflow-hidden py-0">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-2">
                      <span className="text-xs font-semibold text-muted-foreground">
                        {idx + 1}.
                      </span>
                      <Input
                        value={editingLabel}
                        onChange={(e) => setEditingLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleCommitEdit(task.id);
                          } else if (e.key === "Escape") {
                            setEditingId(null);
                          }
                        }}
                        autoFocus
                        className="h-7 max-w-sm text-xs"
                      />
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => void handleCommitEdit(task.id)}
                        className="h-7 w-7 text-emerald-600"
                        title="Simpan"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                        className="h-7 w-7 text-muted-foreground"
                        title="Batal"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [task.id]: !isOpen,
                        }))
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-semibold"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate">
                        {idx + 1}. {task.label}
                      </span>
                      {task.photos.length > 0 && (
                        <span className="shrink-0 font-normal text-muted-foreground">
                          ({task.photos.length} foto)
                        </span>
                      )}
                    </button>
                  )}

                  {!isEditing && (
                    <div className="flex shrink-0 items-center gap-1">
                    {!activeTaskId && (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={idx === 0}
                          onClick={() => void handleMoveTask(idx, -1)}
                          className="h-7 w-7 text-muted-foreground"
                          title="Naikkan urutan"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={idx === tasks.length - 1}
                          onClick={() => void handleMoveTask(idx, 1)}
                          className="h-7 w-7 text-muted-foreground"
                          title="Turunkan urutan"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setEditingId(task.id);
                        setEditingLabel(task.label);
                      }}
                      className="h-7 w-7 text-muted-foreground"
                      title="Ubah nama task"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleDeleteTask(task)}
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      title="Hapus task"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                    </div>
                  )}
                </div>

                {isOpen && (
                  <CardContent className="space-y-3 border-t bg-muted/10 px-3.5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        Dokumentasi foto task {idx + 1}: {task.label}
                      </span>
                      <div>
                        <input
                          ref={(el) => {
                            fileInputsRef.current[task.id] = el;
                          }}
                          type="file"
                          multiple
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            void handleUploadPhotos(task.id, e.target.files)
                          }
                        />
                        <Button
                          type="button"
                          size="sm"
                          disabled={uploading}
                          onClick={() => fileInputsRef.current[task.id]?.click()}
                          className="h-8 text-xs"
                        >
                          {uploading ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Unggah Foto
                        </Button>
                      </div>
                    </div>

                    {task.photos.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        Belum ada foto pada task ini. Klik &ldquo;Unggah Foto&rdquo;.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {task.photos.map((photo, photoIdx) => (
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
                              <Badge className="absolute top-2 left-2 bg-black/70 text-[10px] text-white">
                                #{photoIdx + 1}
                              </Badge>
                              <span className="absolute right-2 bottom-2 rounded bg-black/60 p-1 text-white opacity-0 group-hover:opacity-100">
                                <ZoomIn className="h-3.5 w-3.5" />
                              </span>
                            </button>

                            <div className="flex items-center justify-between gap-2 border-t px-2.5 py-1.5 text-[11px]">
                              <span className="truncate text-muted-foreground" title={photo.originalName}>
                                {photo.originalName}
                              </span>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <a
                                  href={photo.url}
                                  download={photo.originalName}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                                  title="Unduh foto"
                                >
                                  <Download className="h-3 w-3" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePhoto(task.id, photo)}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-destructive"
                                  title="Hapus foto"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Bar Tambah Task Baru */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Input
          value={newTaskName}
          onChange={(e) => setNewTaskName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleAddTask();
            }
          }}
          placeholder="Nama task baru (mis. Testing OTDR)"
          className="h-9 w-full max-w-xs text-xs"
        />
        <Button
          type="button"
          onClick={() => void handleAddTask()}
          className="h-9 px-4 text-xs"
        >
          <Plus className="mr-1.5 h-3.5 w-3.5" />
          Tambah task
        </Button>
      </div>

      <PhotoPreviewDialog asset={previewAsset} onClose={() => setPreviewAsset(null)} />
    </div>
  );
}

/**
 * Panel item-label foto collapsible dengan GPS & Grid layout yang dipakai bersama oleh Evident Pasca Pekerjaan dan Evident Uji Terima.
 */
function LabeledEvidentGroupsPanel({
  lopId,
  bucket,
  exportNote,
  emptyText,
  showGps,
  gridCols,
  gridRows,
  groups,
  onSavePatch,
}: {
  lopId: string;
  bucket: "evident-pasca" | "evident-ut";
  exportNote?: string;
  emptyText: string;
  showGps: boolean;
  gridCols: number;
  gridRows: number;
  groups: LopEvidentGroup[];
  onSavePatch: (patch: {
    showGps?: boolean;
    gridCols?: number;
    gridRows?: number;
    groups?: LopEvidentGroup[];
  }) => Promise<void>;
}) {
  const [newLabel, setNewLabel] = useState("");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [uploadingGroupId, setUploadingGroupId] = useState<string | null>(null);
  const [defaultLat, setDefaultLat] = useState("");
  const [defaultLon, setDefaultLon] = useState("");
  const [previewAsset, setPreviewAsset] = useState<LopUploadedAsset | null>(null);
  const fileInputsRef = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (groups.length > 0 && Object.keys(expandedIds).length === 0) {
      setExpandedIds({ [groups[0].id]: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lopId, bucket]);

  const totalPhotos = groups.reduce((sum, g) => sum + g.photos.length, 0);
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

  async function handleAddLabel() {
    const label = newLabel.trim();
    if (!label) {
      toast.error("Masukkan nama item label terlebih dahulu.");
      return;
    }
    const created: LopEvidentGroup = {
      id: `${bucket}-grp-${Date.now()}`,
      label,
      sequentialNumbering: true,
      photos: [],
    };
    const nextGroups = [...groups, created];
    setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
    setNewLabel("");
    await onSavePatch({ groups: nextGroups });
    toast.success(`Item label "${created.label}" ditambahkan.`);
  }

  async function handleUploadGroupPhotos(groupId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingGroupId(groupId);
    try {
      const uploaded = await uploadLopFiles(lopId, bucket, files, {
        lat: showGps && defaultLat.trim() ? defaultLat.trim() : undefined,
        lon: showGps && defaultLon.trim() ? defaultLon.trim() : undefined,
      });
      const nextGroups = groups.map((g) =>
        g.id === groupId ? { ...g, photos: [...g.photos, ...uploaded] } : g
      );
      await onSavePatch({ groups: nextGroups });
      toast.success(`${uploaded.length} foto berhasil diunggah.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah foto.");
    } finally {
      setUploadingGroupId(null);
      if (fileInputsRef.current[groupId]) {
        fileInputsRef.current[groupId]!.value = "";
      }
    }
  }

  async function handleDeletePhoto(groupId: string, photo: LopUploadedAsset) {
    await deleteLopUploadedFile(lopId, bucket, photo.fileName).catch(() => {});
    const nextGroups = groups.map((g) =>
      g.id === groupId
        ? { ...g, photos: g.photos.filter((p) => p.id !== photo.id) }
        : g
    );
    await onSavePatch({ groups: nextGroups });
  }

  async function handleDeleteGroup(group: LopEvidentGroup) {
    for (const p of group.photos) {
      await deleteLopUploadedFile(lopId, bucket, p.fileName).catch(() => {});
    }
    const nextGroups = groups.filter((g) => g.id !== group.id);
    await onSavePatch({ groups: nextGroups });
    toast.success(`Item label "${group.label}" dihapus.`);
  }

  return (
    <div className="space-y-4">
      {/* Bar atas: Tutup semua & Ringkasan */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" onClick={toggleAllExpand}>
          {allExpanded ? "Tutup semua" : "Buka semua"}
        </Button>
        <span className="text-xs text-muted-foreground tabular-nums">
          {totalPhotos} foto · {groups.length} item label
        </span>
      </div>

      {/* Pengaturan GPS & Grid */}
      <Card className="gap-0 py-0">
        <CardContent className="space-y-2 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex cursor-pointer items-center gap-2 font-medium">
              <Checkbox
                checked={showGps}
                onCheckedChange={(val) =>
                  void onSavePatch({ showGps: val === true })
                }
              />
              <span>Tampilkan GPS (lat/lon)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground">Grid</span>
              <Input
                type="number"
                min={1}
                max={6}
                value={gridCols}
                onChange={(e) =>
                  void onSavePatch({
                    gridCols: Math.max(1, Math.min(6, Number(e.target.value || 3))),
                  })
                }
                className="h-7 w-14 text-center text-xs tabular-nums"
              />
              <span className="text-muted-foreground">×</span>
              <Input
                type="number"
                min={1}
                max={6}
                value={gridRows}
                onChange={(e) =>
                  void onSavePatch({
                    gridRows: Math.max(1, Math.min(6, Number(e.target.value || 4))),
                  })
                }
                className="h-7 w-14 text-center text-xs tabular-nums"
              />
              <Button
                type="button"
                size="sm"
                variant={gridCols === 3 && gridRows === 4 ? "default" : "outline"}
                onClick={() => void onSavePatch({ gridCols: 3, gridRows: 4 })}
                className="h-7 px-2 text-[11px]"
              >
                4×3 (12)
              </Button>
              <Button
                type="button"
                size="sm"
                variant={gridCols === 3 && gridRows === 3 ? "default" : "outline"}
                onClick={() => void onSavePatch({ gridCols: 3, gridRows: 3 })}
                className="h-7 px-2 text-[11px]"
              >
                3×3 (9)
              </Button>
            </div>

            {showGps && (
              <div className="flex flex-wrap items-center gap-2 border-l pl-4">
                <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={defaultLat}
                  onChange={(e) => setDefaultLat(e.target.value)}
                  placeholder="Lat default (opsional)"
                  className="h-7 w-32 text-xs"
                />
                <Input
                  value={defaultLon}
                  onChange={(e) => setDefaultLon(e.target.value)}
                  placeholder="Lon default (opsional)"
                  className="h-7 w-32 text-xs"
                />
              </div>
            )}
          </div>

          {exportNote && (
            <p className="text-[11px] text-muted-foreground">{exportNote}</p>
          )}
        </CardContent>
      </Card>

      {/* Tambah Item Label Baru */}
      <div className="space-y-1.5">
        <Label className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
          Item Label Baru
        </Label>
        <div className="flex flex-wrap gap-2">
          <Input
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleAddLabel();
              }
            }}
            placeholder="mis. PU-S7 / AKSESORIS"
            className="h-9 max-w-xs text-xs"
          />
          <Button
            type="button"
            onClick={() => void handleAddLabel()}
            className="h-9 text-xs"
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Tambah
          </Button>
        </div>
      </div>

      {/* Daftar Item Label */}
      {groups.length === 0 ? (
        <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-1.5">
          {groups.map((group) => {
            const isOpen = Boolean(expandedIds[group.id]);
            const uploading = uploadingGroupId === group.id;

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
                    <span>{group.label}</span>
                    <span className="font-normal text-muted-foreground">
                      ({group.photos.length} foto)
                    </span>
                  </button>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                      <Checkbox
                        checked={group.sequentialNumbering}
                        onCheckedChange={(val) => {
                          const nextGroups = groups.map((g) =>
                            g.id === group.id
                              ? { ...g, sequentialNumbering: val === true }
                              : g
                          );
                          void onSavePatch({ groups: nextGroups });
                        }}
                      />
                      <span>Penomoran berurut</span>
                    </label>

                    <input
                      ref={(el) => {
                        fileInputsRef.current[group.id] = el;
                      }}
                      type="file"
                      multiple
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        void handleUploadGroupPhotos(group.id, e.target.files)
                      }
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={uploading}
                      onClick={() => fileInputsRef.current[group.id]?.click()}
                      className="h-8 text-xs"
                    >
                      {uploading ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Unggah Foto
                    </Button>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleDeleteGroup(group)}
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      title={`Hapus label ${group.label}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <CardContent className="border-t px-3.5 py-3">
                    {group.photos.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        Belum ada foto pada item label ini. Klik &ldquo;Unggah Foto&rdquo;.
                      </p>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {group.photos.map((photo, idx) => (
                          <div
                            key={photo.id}
                            className="group relative overflow-hidden rounded-lg border bg-card shadow-xs"
                          >
                            <button
                              type="button"
                              onClick={() => setPreviewAsset(photo)}
                              className="relative block aspect-[3/4] w-full overflow-hidden bg-muted/30"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={photo.url}
                                alt={photo.originalName}
                                className="h-full w-full object-cover"
                              />
                              {group.sequentialNumbering && (
                                <Badge className="absolute top-2 left-2 bg-black/70 text-[10px] text-white">
                                  #{idx + 1}
                                </Badge>
                              )}
                              <span className="absolute right-2 bottom-2 rounded bg-black/60 p-1 text-white opacity-0 group-hover:opacity-100">
                                <ZoomIn className="h-3.5 w-3.5" />
                              </span>
                            </button>

                            <div className="flex items-center justify-between gap-2 border-t px-2.5 py-1.5 text-[11px]">
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-muted-foreground">
                                  {group.sequentialNumbering
                                    ? `${group.label} ke-${idx + 1}`
                                    : photo.originalName}
                                </p>
                                {showGps && (photo.lat || photo.lon) && (
                                  <p className="truncate font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                                    {photo.lat || "-"}, {photo.lon || "-"}
                                  </p>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <a
                                  href={photo.url}
                                  download={photo.originalName}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                                  title="Unduh foto"
                                >
                                  <Download className="h-3 w-3" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePhoto(group.id, photo)}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:text-destructive"
                                  title="Hapus foto"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <PhotoPreviewDialog asset={previewAsset} onClose={() => setPreviewAsset(null)} />
    </div>
  );
}

/**
 * Tab 3 (Evident): Sub-tab Evident Pekerjaan (daftar task collapsible bernomor) dan Evident Pasca Pekerjaan (item label collapsible + Grid/GPS).
 */
export function LopEvidentTab({
  lopId,
  pekerjaanTasks,
  pascaShowGps,
  pascaGridCols,
  pascaGridRows,
  pascaGroups,
  onSavePekerjaanTasks,
  onSavePasca,
}: {
  lopId: string;
  pekerjaanTasks: LopEvidentGroup[];
  pascaShowGps: boolean;
  pascaGridCols: number;
  pascaGridRows: number;
  pascaGroups: LopEvidentGroup[];
  onSavePekerjaanTasks: (tasks: LopEvidentGroup[]) => Promise<void>;
  onSavePasca: (patch: {
    evidentPascaShowGps?: boolean;
    evidentPascaGridCols?: number;
    evidentPascaGridRows?: number;
    evidentPascaGroups?: LopEvidentGroup[];
  }) => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<"pekerjaan" | "pasca">("pekerjaan");

  return (
    <Tabs
      value={subTab}
      onValueChange={(v) => setSubTab(v === "pasca" ? "pasca" : "pekerjaan")}
      className="space-y-4"
    >
      <TabsList className="h-auto w-fit gap-0.5 rounded-lg bg-muted/60 p-1">
        <TabsTrigger
          value="pekerjaan"
          className="px-3.5 py-1.5 text-xs font-medium text-muted-foreground data-active:bg-background data-active:text-foreground data-active:shadow-xs"
        >
          Evidence Pekerjaan
        </TabsTrigger>
        <TabsTrigger
          value="pasca"
          className="px-3.5 py-1.5 text-xs font-medium text-muted-foreground data-active:bg-background data-active:text-foreground data-active:shadow-xs"
        >
          Evidence Pasca Pekerjaan
        </TabsTrigger>
      </TabsList>

      <TabsContent value="pekerjaan">
        <EvidentPekerjaanTasksPanel
          lopId={lopId}
          tasks={pekerjaanTasks}
          onSaveTasks={onSavePekerjaanTasks}
        />
      </TabsContent>

      <TabsContent value="pasca">
        <LopEvidentPascaTab
          lopId={lopId}
          pascaShowGps={pascaShowGps}
          pascaGridCols={pascaGridCols}
          pascaGridRows={pascaGridRows}
          pascaGroups={pascaGroups}
          onSavePasca={onSavePasca}
        />
      </TabsContent>
    </Tabs>
  );
}

/**
 * Tampilan Evidence Pekerjaan (daftar task collapsible bernomor) untuk side-menu LOP.
 */
export function LopEvidentPekerjaanTab({
  lopId,
  pekerjaanTasks,
  onSavePekerjaanTasks,
}: {
  lopId: string;
  pekerjaanTasks: LopEvidentGroup[];
  onSavePekerjaanTasks: (tasks: LopEvidentGroup[]) => Promise<void>;
}) {
  return (
    <EvidentPekerjaanTasksPanel
      lopId={lopId}
      tasks={pekerjaanTasks}
      onSaveTasks={onSavePekerjaanTasks}
    />
  );
}

/**
 * Tampilan Evidence Pasca Pekerjaan untuk side-menu LOP.
 */
export function LopEvidentPascaTab({
  lopId,
  pascaShowGps,
  pascaGridCols,
  pascaGridRows,
  pascaGroups,
  onSavePasca,
}: {
  lopId: string;
  pascaShowGps: boolean;
  pascaGridCols: number;
  pascaGridRows: number;
  pascaGroups: LopEvidentGroup[];
  onSavePasca: (patch: {
    evidentPascaShowGps?: boolean;
    evidentPascaGridCols?: number;
    evidentPascaGridRows?: number;
    evidentPascaGroups?: LopEvidentGroup[];
  }) => Promise<void>;
}) {
  return (
    <LabeledEvidentGroupsPanel
      lopId={lopId}
      bucket="evident-pasca"
      exportNote="Setiap item dimulai dari halaman baru saat Export LACT, sisa cell grid tidak dicampur dengan item berikutnya."
      emptyText="Belum ada item label Evidence Pasca Pekerjaan. Tambahkan item label baru di atas (mis. ODP-Solid-PB-8 AS, PU-S7.0-400NM)."
      showGps={pascaShowGps}
      gridCols={pascaGridCols}
      gridRows={pascaGridRows}
      groups={pascaGroups}
      onSavePatch={(patch) =>
        onSavePasca({
          evidentPascaShowGps: patch.showGps,
          evidentPascaGridCols: patch.gridCols,
          evidentPascaGridRows: patch.gridRows,
          evidentPascaGroups: patch.groups,
        })
      }
    />
  );
}

/**
 * Tab 12 (Evident Uji Terima): Manajemen item label foto uji terima, pengaturan grid & GPS, dan penomoran berurut.
 */
export function LopEvidentUtTab({
  lopId,
  showGps,
  gridCols,
  gridRows,
  groups,
  onSaveEvidentUt,
}: {
  lopId: string;
  showGps: boolean;
  gridCols: number;
  gridRows: number;
  groups: LopEvidentGroup[];
  onSaveEvidentUt: (patch: {
    evidentUtShowGps?: boolean;
    evidentUtGridCols?: number;
    evidentUtGridRows?: number;
    evidentUtGroups?: LopEvidentGroup[];
  }) => Promise<void>;
}) {
  return (
    <LabeledEvidentGroupsPanel
      lopId={lopId}
      bucket="evident-ut"
      emptyText="Belum ada item label Evidence Uji Terima. Tambahkan item label di atas."
      showGps={showGps}
      gridCols={gridCols}
      gridRows={gridRows}
      groups={groups}
      onSavePatch={(patch) =>
        onSaveEvidentUt({
          evidentUtShowGps: patch.showGps,
          evidentUtGridCols: patch.gridCols,
          evidentUtGridRows: patch.gridRows,
          evidentUtGroups: patch.groups,
        })
      }
    />
  );
}
