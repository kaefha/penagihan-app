"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  MapPin,
  MoreHorizontal,
  PenTool,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { StripmapDocumentRecord, StripmapStation } from "@/types/opname";
import { DocxPreviewDialog } from "@/components/shared/DocxPreviewDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

function createStation(km = ""): StripmapStation {
  return {
    id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    km,
    jarakInstalasiL: "",
    drainaseL: "3.5",
    bahuJalanL: "2.0",
    aspal: "6.0",
    bahuJalanR: "2.0",
    drainaseR: "3.5",
    jarakInstalasiR: "3,5",
    fotoPath: "",
    catatan: "Galian Open Cut\ndengan kedalaman 120-150 cm",
  };
}

function createDefaultStripmapDoc(): StripmapDocumentRecord {
  const now = new Date().toISOString();
  return {
    id: `stripmap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: "Stripmap Ruas Jalan Nasional",
    noRuasJalan: "4.2",
    namaRuasJalan: "",
    kabupatenKota: "",
    lokasiSurvey: "Perkotaan/Perkampungan/Perbukian/Pegunungan/Persawahan",
    pekerjaan: "Penggalian dan Penempatan Kabel Fiber Optik",
    tanggal: new Date().toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "2-digit",
    }),
    koordinat: "",
    signerTitle: "MENGETAHUI/MENYETUJUI",
    signerName: "",
    signerRole: "PMO Officer",
    signerSignaturePath: "",
    stations: [createStation("0"), createStation("100"), createStation("200")],
    createdAt: now,
    updatedAt: now,
  };
}

export function StripmapBuilderView() {
  const [loading, setLoading] = useState(true);
  const [docs, setDocs] = useState<StripmapDocumentRecord[]>([]);
  const [draft, setDraft] = useState<StripmapDocumentRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingStationId, setUploadingStationId] = useState<string | null>(
    null
  );
  const [uploadingSig, setUploadingSig] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [activeSection, setActiveSection] = useState<
    "info" | "stations" | "signer"
  >("info");
  const [collapsedCards, setCollapsedCards] = useState<Record<string, boolean>>({});
  const toggleCard = (key: string) =>
    setCollapsedCards((prev) => ({ ...prev, [key]: !prev[key] }));
  const stationInputsRef = useRef<Record<string, HTMLInputElement | null>>({});
  const sigInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/stripmap", { cache: "no-store" });
      const json = (await res.json()) as { docs?: StripmapDocumentRecord[] };
      setDocs(json.docs ?? []);
    } catch {
      toast.error("Gagal memuat daftar Stripmap PU.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  async function saveDraftToServer(
    record: StripmapDocumentRecord
  ): Promise<StripmapDocumentRecord | null> {
    setSaving(true);
    try {
      const res = await fetch("/api/stripmap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc: record }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        doc?: StripmapDocumentRecord;
      };
      if (!res.ok || !json.ok || !json.doc) {
        throw new Error(json.error || "Gagal menyimpan Stripmap.");
      }
      setDraft(json.doc);
      await loadDocs();
      toast.success("Dokumen Stripmap PU tersimpan.");
      return json.doc;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handlePreviewCurrent() {
    if (!draft) return;
    const saved = await saveDraftToServer(draft);
    if (!saved) return;
    setPreviewDoc({
      id: saved.id,
      title: saved.title || saved.namaRuasJalan || "Stripmap PU",
    });
  }

  async function handleDownload(format: "pdf" | "docx", targetId?: string) {
    let idToExport = targetId;
    if (!idToExport && draft) {
      const saved = await saveDraftToServer(draft);
      if (!saved) return;
      idToExport = saved.id;
    }
    if (!idToExport) return;
    window.location.href = `/api/stripmap/export?id=${encodeURIComponent(idToExport)}&format=${format}`;
  }

  async function handleDeleteDoc(id: string, title: string) {
    if (!window.confirm(`Hapus dokumen Stripmap "${title}"?`)) return;
    try {
      const res = await fetch(`/api/stripmap?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Gagal menghapus.");
      toast.success("Dokumen dihapus.");
      await loadDocs();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus.");
    }
  }

  async function handleUploadStationPhoto(
    stationId: string,
    file: File | undefined
  ) {
    if (!file || !draft) return;
    setUploadingStationId(stationId);
    try {
      const fd = new FormData();
      fd.append("docId", draft.id);
      fd.append("kind", `km-${stationId}`);
      fd.append("file", file);
      const res = await fetch("/api/stripmap/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Gagal mengunggah foto.");
      }
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              stations: prev.stations.map((s) =>
                s.id === stationId ? { ...s, fotoPath: json.url } : s
              ),
            }
          : prev
      );
      toast.success("Foto dokumentasi berhasil diunggah.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengunggah foto."
      );
    } finally {
      setUploadingStationId(null);
      const input = stationInputsRef.current[stationId];
      if (input) input.value = "";
    }
  }

  async function handleUploadSignature(file: File | undefined) {
    if (!file || !draft) return;
    setUploadingSig(true);
    try {
      const fd = new FormData();
      fd.append("docId", draft.id);
      fd.append("kind", "ttd");
      fd.append("file", file);
      const res = await fetch("/api/stripmap/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Gagal mengunggah tanda tangan.");
      }
      setDraft((prev) =>
        prev ? { ...prev, signerSignaturePath: json.url } : prev
      );
      toast.success("Tanda tangan berhasil diunggah.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengunggah tanda tangan."
      );
    } finally {
      setUploadingSig(false);
      if (sigInputRef.current) sigInputRef.current.value = "";
    }
  }

  function updateStation(
    idx: number,
    patch: Partial<StripmapStation>
  ) {
    if (!draft) return;
    const next = [...draft.stations];
    next[idx] = { ...next[idx], ...patch };
    setDraft({ ...draft, stations: next });
  }

  function moveStation(idx: number, dir: -1 | 1) {
    if (!draft) return;
    const to = idx + dir;
    if (to < 0 || to >= draft.stations.length) return;
    const copy = [...draft.stations];
    const [moved] = copy.splice(idx, 1);
    copy.splice(to, 0, moved);
    setDraft({ ...draft, stations: copy });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Stripmap PU (Penempatan Utilitas Jalan)
          </h1>
          <p className="text-sm text-muted-foreground">
            Input data survei ruas jalan per KM, unggah foto dokumentasi, dan
            ekspor ke PDF format resmi PUPR (3 KM per halaman).
          </p>
        </div>

        {!draft ? (
          <Button
            type="button"
            onClick={() => setDraft(createDefaultStripmapDoc())}
          >
            <Plus />
            Buat Stripmap Baru
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDraft(null)}
            >
              <ArrowLeft />
              Kembali ke Daftar
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => void handlePreviewCurrent()}
            >
              <Eye />
              Preview PDF
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => void handleDownload("docx")}
            >
              <Download />
              .docx
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => void handleDownload("pdf")}
            >
              <Download />
              Export PDF
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void saveDraftToServer(draft)}
            >
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              Simpan
            </Button>
          </div>
        )}
      </div>

      {!draft ? (
        <Card className="bg-transparent py-0 shadow-none ring-0">
          <CardContent className="px-0">
            {loading ? (
              <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Memuat daftar Stripmap...
              </div>
            ) : docs.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-12 text-center">
                <FileSpreadsheet className="h-8 w-8 text-muted-foreground opacity-60" />
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Belum ada dokumen Stripmap PU
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Klik &quot;Buat Stripmap Baru&quot; untuk mulai mengisi data
                    ruas jalan dan foto dokumentasi per KM.
                  </p>
                </div>
              </div>
            ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Judul / Ruas</TableHead>
                      <TableHead>No. Ruas</TableHead>
                      <TableHead>Kabupaten/Kota</TableHead>
                      <TableHead>Titik KM</TableHead>
                      <TableHead>Tanggal</TableHead>
                      <TableHead className="text-right">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {docs.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-medium">
                          {d.title || d.namaRuasJalan || "-"}
                        </TableCell>
                        <TableCell>{d.noRuasJalan || "-"}</TableCell>
                        <TableCell>{d.kabupatenKota || "-"}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {d.stations.length} KM
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {d.tanggal || "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label="Aksi dokumen"
                                />
                              }
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40">
                              <DropdownMenuItem onClick={() => setDraft(d)}>
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  setPreviewDoc({
                                    id: d.id,
                                    title: d.title || d.namaRuasJalan || "Stripmap",
                                  })
                                }
                              >
                                <Eye className="h-3.5 w-3.5" />
                                <span>Preview</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => void handleDownload("pdf", d.id)}
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>Unduh PDF</span>
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() =>
                                  void handleDeleteDoc(
                                    d.id,
                                    d.title || d.namaRuasJalan || d.id
                                  )
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Hapus</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Side Menu */}
          <aside className="w-full shrink-0 lg:sticky lg:top-4 lg:w-64">
            <nav className="flex flex-col gap-1 rounded-xl border bg-card p-2">
              {(
                [
                  {
                    id: "info" as const,
                    label: "Informasi Ruas",
                    icon: MapPin,
                  },
                  {
                    id: "stations" as const,
                    label: "Data Titik & Evidence",
                    icon: Camera,
                    badge: `${draft.stations.length}`,
                  },
                  {
                    id: "signer" as const,
                    label: "Approver",
                    icon: PenTool,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                      isActive
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {"badge" in item && item.badge && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                          isActive
                            ? "bg-primary-foreground/20 text-primary-foreground"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>

          <div className="min-w-0 flex-1 space-y-6">
          {/* 1. Informasi Ruas & Survei */}
          {activeSection === "info" && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                1. Informasi Ruas Jalan &amp; Survei
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Judul Dokumen (Internal)</Label>
                <Input
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="Mis. Stripmap PPK 4.2"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">No. Ruas Jalan</Label>
                <Input
                  value={draft.noRuasJalan}
                  onChange={(e) =>
                    setDraft({ ...draft, noRuasJalan: e.target.value })
                  }
                  placeholder="Mis. 4.2"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tanggal</Label>
                <Input
                  value={draft.tanggal}
                  onChange={(e) =>
                    setDraft({ ...draft, tanggal: e.target.value })
                  }
                  placeholder="Mis. 20-Dec-26"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Nama Ruas Jalan</Label>
                <Input
                  value={draft.namaRuasJalan}
                  onChange={(e) =>
                    setDraft({ ...draft, namaRuasJalan: e.target.value })
                  }
                  placeholder="Jl. Trans Sumatera..."
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Kabupaten / Kota</Label>
                <Input
                  value={draft.kabupatenKota}
                  onChange={(e) =>
                    setDraft({ ...draft, kabupatenKota: e.target.value })
                  }
                  placeholder="Kab. Mandailing Natal"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-xs">Lokasi Survey</Label>
                <Input
                  value={draft.lokasiSurvey}
                  onChange={(e) =>
                    setDraft({ ...draft, lokasiSurvey: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Koordinat</Label>
                <Input
                  value={draft.koordinat}
                  onChange={(e) =>
                    setDraft({ ...draft, koordinat: e.target.value })
                  }
                  placeholder="Opsional"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1 sm:col-span-3">
                <Label className="text-xs">Pekerjaan</Label>
                <Input
                  value={draft.pekerjaan}
                  onChange={(e) =>
                    setDraft({ ...draft, pekerjaan: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
            </CardContent>
          </Card>
          )}

          {/* 2. Daftar Titik KM */}
          {activeSection === "stations" && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="text-base">
                  2. Data Titik KM &amp; Foto Dokumentasi ({draft.stations.length}{" "}
                  titik)
                </CardTitle>
                <CardDescription className="text-xs">
                  Setiap 3 titik KM akan dicetak menjadi 1 halaman PDF Landscape.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setDraft({
                    ...draft,
                    stations: [...draft.stations, createStation("")],
                  })
                }
              >
                <Plus className="mr-1 h-3.5 w-3.5" />
                Tambah Titik KM
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {draft.stations.map((st, idx) => {
                const isUploading = uploadingStationId === st.id;
                const isStCollapsed = Boolean(collapsedCards[`st:${st.id}`]);
                return (
                  <div
                    key={st.id}
                    className="space-y-3 rounded-lg border bg-muted/10 p-3.5"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleCard(`st:${st.id}`)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleCard(`st:${st.id}`);
                        }
                      }}
                      className={`flex cursor-pointer items-center justify-between gap-2 select-none ${
                        isStCollapsed ? "" : "border-b pb-2"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {isStCollapsed ? (
                          <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-muted-foreground" />
                        )}
                        <Badge variant="outline">#{idx + 1}</Badge>
                        <span className="text-sm font-semibold">
                          M {st.km || "-"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === 0}
                          onClick={() => moveStation(idx, -1)}
                        >
                          <ArrowUp />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          disabled={idx === draft.stations.length - 1}
                          onClick={() => moveStation(idx, 1)}
                        >
                          <ArrowDown />
                        </Button>
                        {draft.stations.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-destructive"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                stations: draft.stations.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </div>

                    {!isStCollapsed && (
                    <div className="grid gap-3 lg:grid-cols-3">
                      <div className="grid grid-cols-2 gap-2 lg:col-span-2 sm:grid-cols-4">
                        <div className="space-y-1">
                          <Label className="text-[11px]">M (Meter)</Label>
                          <Input
                            value={st.km}
                            onChange={(e) =>
                              updateStation(idx, { km: e.target.value })
                            }
                            placeholder="0"
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            Jarak Instalasi (L)
                          </Label>
                          <Input
                            value={st.jarakInstalasiL}
                            onChange={(e) =>
                              updateStation(idx, {
                                jarakInstalasiL: e.target.value,
                              })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Drainase (L)</Label>
                          <Input
                            value={st.drainaseL}
                            onChange={(e) =>
                              updateStation(idx, { drainaseL: e.target.value })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            Bahu Jalan (L)
                          </Label>
                          <Input
                            value={st.bahuJalanL}
                            onChange={(e) =>
                              updateStation(idx, { bahuJalanL: e.target.value })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            Aspal / Pavement
                          </Label>
                          <Input
                            value={st.aspal}
                            onChange={(e) =>
                              updateStation(idx, { aspal: e.target.value })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            Bahu Jalan (R)
                          </Label>
                          <Input
                            value={st.bahuJalanR}
                            onChange={(e) =>
                              updateStation(idx, { bahuJalanR: e.target.value })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">Drainase (R)</Label>
                          <Input
                            value={st.drainaseR}
                            onChange={(e) =>
                              updateStation(idx, { drainaseR: e.target.value })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px]">
                            Jarak Instalasi (R)
                          </Label>
                          <Input
                            value={st.jarakInstalasiR}
                            onChange={(e) =>
                              updateStation(idx, {
                                jarakInstalasiR: e.target.value,
                              })
                            }
                            className="h-8 text-xs"
                          />
                        </div>
                        <div className="col-span-2 space-y-1 sm:col-span-4">
                          <Label className="text-[11px]">Catatan</Label>
                          <Textarea
                            rows={2}
                            value={st.catatan}
                            onChange={(e) =>
                              updateStation(idx, { catatan: e.target.value })
                            }
                            className="text-xs"
                          />
                        </div>
                      </div>

                      {/* Foto Dokumentasi */}
                      <div className="flex flex-col justify-between rounded-md border border-dashed bg-background p-2.5">
                        <Label className="text-[11px]">
                          Foto Dokumentasi
                        </Label>
                        <div className="my-2 flex h-32 items-center justify-center overflow-hidden rounded bg-muted/30">
                          {st.fotoPath ? (
                            <img
                              src={st.fotoPath}
                              alt={`Foto KM ${st.km}`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-[11px] text-muted-foreground">
                              Belum ada foto
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={(el) => {
                              stationInputsRef.current[st.id] = el;
                            }}
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) =>
                              void handleUploadStationPhoto(
                                st.id,
                                e.target.files?.[0]
                              )
                            }
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 flex-1 text-xs"
                            disabled={isUploading}
                            onClick={() =>
                              stationInputsRef.current[st.id]?.click()
                            }
                          >
                            {isUploading ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <ImagePlus className="h-3 w-3" />
                            )}
                            {st.fotoPath ? "Ganti Foto" : "Upload Foto"}
                          </Button>
                          {st.fotoPath && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              className="text-destructive"
                              onClick={() => updateStation(idx, { fotoPath: "" })}
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
          )}

          {/* 3. Penandatangan */}
          {activeSection === "signer" && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                3. Mengetahui / Menyetujui
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Header</Label>
                <Input
                  value={draft.signerTitle}
                  onChange={(e) =>
                    setDraft({ ...draft, signerTitle: e.target.value })
                  }
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Nama Penandatangan</Label>
                <Input
                  value={draft.signerName}
                  onChange={(e) =>
                    setDraft({ ...draft, signerName: e.target.value })
                  }
                  placeholder="Mis. Muflih Fattah Herawanto"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Jabatan</Label>
                <Input
                  value={draft.signerRole}
                  onChange={(e) =>
                    setDraft({ ...draft, signerRole: e.target.value })
                  }
                  placeholder="Mis. PMO Officer"
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Tanda Tangan (Opsional)</Label>
                <div className="flex items-center gap-2">
                  <input
                    ref={sigInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      void handleUploadSignature(e.target.files?.[0])
                    }
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-9 flex-1 text-xs"
                    disabled={uploadingSig}
                    onClick={() => sigInputRef.current?.click()}
                  >
                    {uploadingSig ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    {draft.signerSignaturePath ? "Ganti TTD" : "Upload TTD"}
                  </Button>
                  {draft.signerSignaturePath && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive"
                      onClick={() =>
                        setDraft({ ...draft, signerSignaturePath: "" })
                      }
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
          )}
          </div>
        </div>
      )}

      <DocxPreviewDialog
        open={Boolean(previewDoc)}
        onOpenChange={(open) => !open && setPreviewDoc(null)}
        title={previewDoc ? `Preview ${previewDoc.title}` : "Preview Stripmap"}
        subtitle="Pratinjau PDF Landscape A4 sesuai Template Streetmap PUPR."
        docxUrl={
          previewDoc
            ? `/api/stripmap/export?id=${encodeURIComponent(previewDoc.id)}&format=docx`
            : null
        }
      />
    </div>
  );
}
