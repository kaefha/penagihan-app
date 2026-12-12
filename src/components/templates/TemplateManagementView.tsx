"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileUp,
  LayoutTemplate,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type {
  CustomDocToken,
  CustomTokenScope,
  DocTemplateVersion,
  TemplateDocType,
  TemplateManifestConfig,
} from "@/types/opname";
import { SYSTEM_TOKEN_GUIDE } from "@/lib/doc-tokens";
import { normalizeSurveyEvidenceSettings } from "@/lib/survey-evidence-settings";
import { useMasterData } from "@/components/master-data/use-master-data";
import { DocxPreviewDialog } from "@/components/shared/DocxPreviewDialog";
import { TablePagination, usePagination } from "@/components/shared/TableSortFilter";
import { SurveyEvidenceSettingsPanel } from "@/components/templates/SurveyEvidenceSettingsPanel";
import { TemplateCanvasEditorDialog } from "@/components/templates/TemplateCanvasEditorDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

const DOC_TYPE_LABELS: Record<TemplateDocType, string> = {
  "ba-survei": "BA Survei",
  bact: "LACT / BACT",
  baut: "BAUT",
  "perizinan-pu": "Perizinan PU",
  "perizinan-desa": "Perizinan Desa",
  "kontrak-mandor": "Kontrak Mandor",
  "pengajuan-upah": "Pengajuan Upah",
  "pengajuan-gudang": "Pengajuan Gudang",
};

const SCOPE_LABELS: Record<CustomTokenScope, string> = {
  ALL: "Semua Dokumen",
  "ba-survei": "BA Survei",
  bact: "BACT",
  baut: "BAUT",
  "bact-baut": "BACT & BAUT",
};

function formatShortDateIndo(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

/**
 * Halaman Manajemen Template (.docx versi terpadu, manifest lampiran, panduan token, dan token kustom).
 */
export function TemplateManagementView() {
  const { data: masterData } = useMasterData();

  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<DocTemplateVersion[]>([]);
  const [customTokens, setCustomTokens] = useState<CustomDocToken[]>([]);
  const [docTypeFilter, setDocTypeFilter] = useState<"ALL" | TemplateDocType>("ALL");

  // Form upload template baru
  const [uploadDocType, setUploadDocType] = useState<TemplateDocType>("ba-survei");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Form token kustom
  const [editingTokenId, setEditingTokenId] = useState<string | null>(null);
  const [tokenKeyInput, setTokenKeyInput] = useState("");
  const [tokenValInput, setTokenValInput] = useState("");
  const [tokenScope, setTokenScope] = useState<CustomTokenScope>("ALL");
  const [tokenDescInput, setTokenDescInput] = useState("");
  const [savingToken, setSavingToken] = useState(false);

  // Dialog Panduan Token & Atur Manifest
  const [guideOpen, setGuideOpen] = useState(false);
  const [manifestTarget, setManifestTarget] = useState<DocTemplateVersion | null>(null);
  const [manifestDraft, setManifestDraft] = useState<TemplateManifestConfig>({
    includeKop: true,
    includeBoq: true,
    includeSigners: true,
    includeEvidence: true,
    notes: "",
  });
  const [savingManifest, setSavingManifest] = useState(false);

  // Dialog Preview Dokumen & Editor Canvas
  const [previewTarget, setPreviewTarget] = useState<DocTemplateVersion | null>(null);
  const [previewLopId, setPreviewLopId] = useState("NONE");
  const [canvasTarget, setCanvasTarget] = useState<DocTemplateVersion | null>(null);

  // Dialog Konfirmasi Hapus Template
  const [deleteTarget, setDeleteTarget] = useState<DocTemplateVersion | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState(false);

  const fetchTemplatesData = useCallback(async () => {
    const res = await fetch("/api/templates", { cache: "no-store" });
    if (!res.ok) throw new Error("Gagal memuat daftar template.");
    return (await res.json()) as {
      templates?: DocTemplateVersion[];
      customTokens?: CustomDocToken[];
    };
  }, []);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const json = await fetchTemplatesData();
      setTemplates(json.templates ?? []);
      setCustomTokens(json.customTokens ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat data template.");
    } finally {
      setLoading(false);
    }
  }, [fetchTemplatesData]);

  useEffect(() => {
    let cancelled = false;
    fetchTemplatesData()
      .then((json) => {
        if (cancelled) return;
        setTemplates(json.templates ?? []);
        setCustomTokens(json.customTokens ?? []);
      })
      .catch((err) => {
        if (cancelled) return;
        toast.error(err instanceof Error ? err.message : "Gagal memuat data template.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchTemplatesData]);

  const filteredTemplates = useMemo(() => {
    const typeOrder: Record<TemplateDocType, number> = {
      "ba-survei": 1,
      bact: 2,
      baut: 3,
      "perizinan-pu": 4,
      "perizinan-desa": 5,
      "kontrak-mandor": 6,
      "pengajuan-upah": 7,
      "pengajuan-gudang": 8,
    };
    return templates
      .filter((t) => docTypeFilter === "ALL" || t.docType === docTypeFilter)
      .sort((a, b) => {
        if (a.docType !== b.docType) {
          return typeOrder[a.docType] - typeOrder[b.docType];
        }
        return b.version - a.version;
      });
  }, [templates, docTypeFilter]);

  const tplPage = usePagination(filteredTemplates, 10);
  const tokPage = usePagination(customTokens, 10);

  async function handleUploadTemplate() {
    if (!selectedFile) {
      toast.error("Pilih file template .docx terlebih dahulu.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("docType", uploadDocType);
      fd.append("file", selectedFile);

      const res = await fetch("/api/templates", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        template?: DocTemplateVersion;
      };
      if (!res.ok || !json.ok || !json.template) {
        throw new Error(json.error || "Gagal mengunggah template.");
      }

      toast.success(
        `Template ${DOC_TYPE_LABELS[uploadDocType]} v${json.template.version} diunggah (${json.template.tokens.length} token terdeteksi).`
      );
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah template.");
    } finally {
      setUploading(false);
    }
  }

  async function handleActivateTemplate(id: string) {
    try {
      const res = await fetch("/api/templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "activate", id }),
      });
      if (!res.ok) throw new Error("Gagal mengaktifkan template.");
      toast.success("Versi template diaktifkan.");
      await loadTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengaktifkan template.");
    }
  }

  async function handleDeleteTemplate(tpl: DocTemplateVersion) {
    setDeletingTemplate(true);
    try {
      const res = await fetch(
        `/api/templates?entity=template&id=${encodeURIComponent(tpl.id)}`,
        { method: "DELETE" }
      );
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(json.error || "Gagal menghapus template.");
      toast.success(`Template ${tpl.originalName} (v${tpl.version}) dihapus.`);
      setDeleteTarget(null);
      if (previewTarget?.id === tpl.id) setPreviewTarget(null);
      if (manifestTarget?.id === tpl.id) setManifestTarget(null);
      await loadTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus template.");
    } finally {
      setDeletingTemplate(false);
    }
  }

  function openTemplatePreview(tpl: DocTemplateVersion, lopId: string) {
    setPreviewTarget(tpl);
    setPreviewLopId(lopId);
  }

  function openManifestDialog(tpl: DocTemplateVersion) {
    setManifestTarget(tpl);
    setManifestDraft({
      includeKop: tpl.manifest?.includeKop ?? true,
      includeBoq: tpl.manifest?.includeBoq ?? true,
      includeSigners: tpl.manifest?.includeSigners ?? true,
      includeEvidence: tpl.manifest?.includeEvidence ?? true,
      notes: tpl.manifest?.notes ?? "",
      surveyEvidence:
        tpl.docType === "ba-survei"
          ? normalizeSurveyEvidenceSettings(tpl.manifest?.surveyEvidence)
          : undefined,
    });
  }

  async function handleSaveManifest() {
    if (!manifestTarget) return;
    setSavingManifest(true);
    try {
      const res = await fetch("/api/templates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manifest",
          id: manifestTarget.id,
          manifest: manifestDraft,
        }),
      });
      if (!res.ok) throw new Error("Gagal menyimpan manifest template.");
      toast.success("Manifest template diperbarui.");
      setManifestTarget(null);
      await loadTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan manifest.");
    } finally {
      setSavingManifest(false);
    }
  }

  function resetTokenForm() {
    setEditingTokenId(null);
    setTokenKeyInput("");
    setTokenValInput("");
    setTokenScope("ALL");
    setTokenDescInput("");
  }

  async function handleSubmitToken() {
    if (!tokenKeyInput.trim() || !tokenValInput.trim()) {
      toast.error("Nama token dan nilai token wajib diisi.");
      return;
    }
    setSavingToken(true);
    try {
      const res = await fetch("/api/templates", {
        method: editingTokenId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingTokenId
            ? {
                action: "updateToken",
                id: editingTokenId,
                tokenKey: tokenKeyInput,
                value: tokenValInput,
                appliesTo: tokenScope,
                description: tokenDescInput,
              }
            : {
                tokenKey: tokenKeyInput,
                value: tokenValInput,
                appliesTo: tokenScope,
                description: tokenDescInput,
              }
        ),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Gagal menyimpan token kustom.");
      }
      toast.success(editingTokenId ? "Token kustom diperbarui." : "Token kustom ditambahkan.");
      resetTokenForm();
      await loadTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan token.");
    } finally {
      setSavingToken(false);
    }
  }

  async function handleDeleteToken(id: string) {
    try {
      const res = await fetch(`/api/templates?entity=token&id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Gagal menghapus token.");
      toast.success("Token kustom dihapus.");
      if (editingTokenId === id) resetTokenForm();
      await loadTemplates();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus token.");
    }
  }

  async function copyTokenToClipboard(tokenKey: string) {
    const wrapped = `{{${tokenKey}}}`;
    await navigator.clipboard?.writeText(wrapped).catch(() => {});
    toast.success(`${wrapped} disalin.`);
  }

  const groupedGuide = useMemo(() => {
    const groups = new Map<string, typeof SYSTEM_TOKEN_GUIDE>();
    for (const item of SYSTEM_TOKEN_GUIDE) {
      const arr = groups.get(item.category) ?? [];
      arr.push(item);
      groups.set(item.category, arr);
    }
    return Array.from(groups.entries());
  }, []);

  if (loading && templates.length === 0 && customTokens.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat manajemen template...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Manajemen Template</h1>
          <p className="text-sm text-muted-foreground">
            Kelola versi template Word (.docx), atur manifest dokumen, dan tambah token kustom.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setGuideOpen(true)}>
          <BookOpen className="mr-1.5 h-3.5 w-3.5" />
          Panduan Token
        </Button>
      </div>

      {/* Section 1: Upload Template Baru (single flat bar tanpa outline bertumpuk) */}
      <section className="space-y-2.5">
        <div>
          <h2 className="text-base font-medium">Upload Template Baru</h2>
          <p className="text-xs text-muted-foreground">
            Unggah file Word (.docx) berisi token {"{{...}}"} untuk menggantikan generator standar saat ekspor.
          </p>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3.5 sm:flex-row sm:items-end">
          <div className="space-y-1.5 sm:w-44">
            <Label className="text-xs font-medium">Jenis Dokumen</Label>
            <Select
              value={uploadDocType}
              onValueChange={(v) => setUploadDocType((v as TemplateDocType) || "ba-survei")}
            >
              <SelectTrigger className="h-9 text-xs data-[size=default]:h-9">
                <SelectValue>{DOC_TYPE_LABELS[uploadDocType]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ba-survei">BA Survei</SelectItem>
                <SelectItem value="bact">LACT / BACT</SelectItem>
                <SelectItem value="baut">BAUT</SelectItem>
                <SelectItem value="perizinan-pu">Perizinan PU</SelectItem>
                <SelectItem value="perizinan-desa">Perizinan Desa</SelectItem>
                <SelectItem value="kontrak-mandor">Kontrak Pekerjaan Mandor</SelectItem>
                <SelectItem value="pengajuan-upah">Kontrak Pengajuan Upah</SelectItem>
                <SelectItem value="pengajuan-gudang">Kontrak Pengajuan Gudang</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 space-y-1.5">
            <Label className="text-xs font-medium">File Template (.docx)</Label>
            <div className="flex h-9 items-center gap-2 rounded-lg border border-input bg-muted/30 px-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".docx"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileUp className="h-3.5 w-3.5" />
                Pilih File
              </Button>
              <span className="truncate text-xs text-muted-foreground">
                {selectedFile ? selectedFile.name : "Belum ada file dipilih (.docx)"}
              </span>
            </div>
          </div>

          <Button
            type="button"
            disabled={uploading || !selectedFile}
            onClick={() => void handleUploadTemplate()}
            className="text-xs"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Upload className="h-3.5 w-3.5" />
            )}
            Upload Template
          </Button>
        </div>
      </section>

      {/* Section 2: Tabel Terpadu Versi Template (.docx) */}
      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-medium">Daftar Template (.docx)</h2>
            <p className="text-xs text-muted-foreground">
              Menampilkan seluruh versi template BA Survei, BACT, dan BAUT beserta status aktifnya.
            </p>
          </div>

          <Tabs
            value={docTypeFilter}
            onValueChange={(v) => {
              setDocTypeFilter((v as "ALL" | TemplateDocType) || "ALL");
              tplPage.setPage(1);
            }}
          >
            <TabsList className="h-auto flex-wrap bg-muted/60 p-1">
              <TabsTrigger value="ALL" className="px-3 py-1 text-xs">
                Semua ({templates.length})
              </TabsTrigger>
              {(
                [
                  "ba-survei",
                  "bact",
                  "baut",
                  "perizinan-pu",
                  "perizinan-desa",
                  "kontrak-mandor",
                  "pengajuan-upah",
                  "pengajuan-gudang",
                ] as const
              ).map((dt) => (
                <TabsTrigger key={dt} value={dt} className="px-3 py-1 text-xs">
                  {DOC_TYPE_LABELS[dt]} ({templates.filter((t) => t.docType === dt).length})
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-px whitespace-nowrap">Jenis Dokumen</TableHead>
              <TableHead className="w-16">Versi</TableHead>
              <TableHead className="w-72">Nama File</TableHead>
              <TableHead className="w-40">Token Terdeteksi</TableHead>
              <TableHead className="w-28">Status</TableHead>
              <TableHead className="w-32">Diunggah</TableHead>
              <TableHead className="w-28 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredTemplates.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="h-20 text-center text-xs text-muted-foreground">
                  Belum ada file template diunggah. Saat ekspor akan memakai generator bawaan sistem.
                </TableCell>
              </TableRow>
            ) : (
              tplPage.pagedRows.map((tpl) => {
                const tokenSummary =
                  tpl.tokens.length > 0 ? tpl.tokens.join(", ") : "—";

                return (
                  <TableRow key={tpl.id}>
                    <TableCell className="whitespace-nowrap text-xs font-semibold">
                      {DOC_TYPE_LABELS[tpl.docType]}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-medium">
                      v{tpl.version}
                    </TableCell>
                    <TableCell
                      className="max-w-[260px] truncate text-xs font-medium sm:max-w-[320px]"
                      title={tpl.originalName}
                    >
                      {tpl.originalName}
                    </TableCell>
                    <TableCell
                      className="max-w-[130px] truncate font-mono text-xs text-muted-foreground sm:max-w-[160px]"
                      title={tokenSummary}
                    >
                      {tokenSummary}
                    </TableCell>
                    <TableCell>
                      {tpl.active ? (
                        <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Aktif
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Nonaktif</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatShortDateIndo(tpl.uploadedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setCanvasTarget(tpl)}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          aria-label={`Edit di canvas ${tpl.originalName}`}
                          title="Edit & atur di canvas"
                        >
                          <LayoutTemplate className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(tpl)}
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          aria-label={`Hapus template ${tpl.originalName}`}
                          title="Hapus template"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={`Aksi template ${tpl.originalName}`}
                              />
                            }
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem
                              onClick={() => setCanvasTarget(tpl)}
                            >
                              <LayoutTemplate />
                              <span>Edit di Canvas</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => openTemplatePreview(tpl, "NONE")}
                            >
                              <Eye />
                              <span>Preview Dokumen</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              render={
                                <a href={`/api/templates/file?id=${encodeURIComponent(tpl.id)}`} />
                              }
                            >
                              <Download />
                              <span>Unduh Template</span>
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openManifestDialog(tpl)}>
                              <Settings2 />
                              <span>Atur Manifest</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {!tpl.active && (
                              <DropdownMenuItem
                                onClick={() => void handleActivateTemplate(tpl.id)}
                              >
                                <CheckCircle2 />
                                <span>Aktifkan Versi Ini</span>
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setDeleteTarget(tpl)}
                            >
                              <Trash2 />
                              <span>Hapus Template</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

        <TablePagination {...tplPage.paginationProps} />
      </section>

      {/* Section 3: Token Kustom (tabel langsung tanpa double Card + wrapper border) */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-medium">Token Kustom</h2>
          <p className="text-xs text-muted-foreground">
            Tambahkan token statis tambahan (<code className="font-mono text-foreground">{"{{nama_token}}"}</code>) yang akan diisi otomatis saat dokumen digenerate. Token per-lokasi sudah tersedia di Panduan Token.
          </p>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Token</TableHead>
              <TableHead>Nilai</TableHead>
              <TableHead>Berlaku</TableHead>
              <TableHead>Keterangan</TableHead>
              <TableHead className="w-24 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {customTokens.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-16 text-center text-xs text-muted-foreground">
                  Belum ada token kustom. Tambahkan melalui form di bawah.
                </TableCell>
              </TableRow>
            ) : (
              tokPage.pagedRows.map((tok) => (
                <TableRow key={tok.id}>
                  <TableCell className="font-mono text-xs font-medium">
                    {`{{${tok.tokenKey}}}`}
                  </TableCell>
                  <TableCell className="text-xs">{tok.value}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {SCOPE_LABELS[tok.appliesTo] ?? tok.appliesTo}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {tok.description || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingTokenId(tok.id);
                          setTokenKeyInput(tok.tokenKey);
                          setTokenValInput(tok.value);
                          setTokenScope(tok.appliesTo);
                          setTokenDescInput(tok.description ?? "");
                        }}
                        className="h-7 w-7 text-muted-foreground"
                        title="Edit token"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => void handleDeleteToken(tok.id)}
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        title="Hapus token"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <TablePagination {...tokPage.paginationProps} />

        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs font-medium">Nama token</Label>
              <Input
                value={tokenKeyInput}
                onChange={(e) => setTokenKeyInput(e.target.value)}
                placeholder="mis. catatan_kaki"
                className="h-9 font-mono text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">Nilai</Label>
              <Input
                value={tokenValInput}
                onChange={(e) => setTokenValInput(e.target.value)}
                placeholder="teks yang akan tercetak"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">Berlaku untuk</Label>
              <Select
                value={tokenScope}
                onValueChange={(v) => setTokenScope((v as CustomTokenScope) || "ALL")}
              >
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue>{SCOPE_LABELS[tokenScope]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Dokumen</SelectItem>
                  <SelectItem value="ba-survei">BA Survei</SelectItem>
                  <SelectItem value="bact">BACT</SelectItem>
                  <SelectItem value="baut">BAUT</SelectItem>
                  <SelectItem value="bact-baut">BACT &amp; BAUT</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-medium">Keterangan (opsional)</Label>
              <Input
                value={tokenDescInput}
                onChange={(e) => setTokenDescInput(e.target.value)}
                placeholder="untuk apa token ini"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              disabled={savingToken}
              onClick={() => void handleSubmitToken()}
              className="h-9 text-xs"
            >
              {savingToken ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="mr-1.5 h-3.5 w-3.5" />
              )}
              {editingTokenId ? "Simpan Perubahan Token" : "Tambah Token"}
            </Button>
            {editingTokenId && (
              <Button type="button" variant="outline" size="sm" onClick={resetTokenForm}>
                Batal Edit
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Dialog Atur Manifest */}
      <Dialog
        open={Boolean(manifestTarget)}
        onOpenChange={(open) => !open && setManifestTarget(null)}
      >
        <DialogContent
          className={
            manifestTarget?.docType === "ba-survei"
              ? "flex max-h-[88vh] max-w-2xl flex-col overflow-hidden"
              : "max-w-lg"
          }
        >
          <DialogHeader className="shrink-0">
            <DialogTitle className="text-base">
              Atur Manifest Template ({manifestTarget ? `v${manifestTarget.version}` : ""})
            </DialogTitle>
            <DialogDescription className="text-xs">
              {manifestTarget?.originalName} — Konfigurasi komponen dokumen dan daftar token yang terdeteksi.
            </DialogDescription>
          </DialogHeader>

          {manifestTarget && (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 text-xs">
              <div className="space-y-2 rounded-lg bg-muted/30 p-3">
                <p className="font-semibold">Komponen Lampiran Manifest</p>
                {[
                  ["includeKop", "Sertakan Kop Proyek, SP & Kontrak KHS"],
                  ["includeBoq", "Sertakan Rincian Tabel BOQ Aktual"],
                  ["includeSigners", "Sertakan Slot Penandatangan dari Master Data"],
                  ["includeEvidence", "Sertakan Lampiran Foto Evidence Lapangan"],
                ].map(([key, label]) => {
                  const k = key as keyof Pick<
                    TemplateManifestConfig,
                    "includeKop" | "includeBoq" | "includeSigners" | "includeEvidence"
                  >;
                  return (
                    <label key={key} className="flex cursor-pointer items-center gap-2">
                      <Checkbox
                        checked={manifestDraft[k]}
                        onCheckedChange={(val) =>
                          setManifestDraft((d) => ({ ...d, [k]: val === true }))
                        }
                      />
                      <span>{label}</span>
                    </label>
                  );
                })}
              </div>

              {manifestTarget.docType === "ba-survei" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Setting Prototype &amp; Simulasi Evidence Survei
                  </Label>
                  <SurveyEvidenceSettingsPanel
                    value={normalizeSurveyEvidenceSettings(manifestDraft.surveyEvidence)}
                    onChange={(next) =>
                      setManifestDraft((d) => ({ ...d, surveyEvidence: next }))
                    }
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">
                  Token Terdeteksi ({manifestTarget.tokens.length})
                </Label>
                {manifestTarget.tokens.length === 0 ? (
                  <p className="text-muted-foreground">
                    Tidak ada pola {"{{token}}"} ditemukan di dalam file Word ini.
                  </p>
                ) : (
                  <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg bg-muted/30 p-2.5">
                    {manifestTarget.tokens.map((tk) => (
                      <Badge key={tk} variant="secondary" className="font-mono text-[11px]">
                        {`{{${tk}}}`}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Catatan Manifest</Label>
                <Input
                  value={manifestDraft.notes ?? ""}
                  onChange={(e) =>
                    setManifestDraft((d) => ({ ...d, notes: e.target.value }))
                  }
                  placeholder="Catatan penggunaan versi template ini..."
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}

          <DialogFooter className="shrink-0">
            <Button type="button" variant="outline" onClick={() => setManifestTarget(null)}>
              Tutup
            </Button>
            <Button
              type="button"
              disabled={savingManifest}
              onClick={() => void handleSaveManifest()}
            >
              {savingManifest && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Simpan Manifest
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Panduan Token */}
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">Panduan Token Template Word (.docx)</DialogTitle>
            <DialogDescription className="text-xs">
              Klik token di bawah untuk menyalin sintaks {"{{...}}"} lalu tempel ke dokumen Word template Anda.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1 text-xs">
            {groupedGuide.map(([category, items]) => (
              <div key={category} className="space-y-1.5">
                <h4 className="font-semibold text-foreground">{category}</h4>
                <div className="divide-y rounded-lg border">
                  {items.map((item) => (
                    <div
                      key={item.token}
                      className="flex items-center justify-between gap-3 px-3 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => void copyTokenToClipboard(item.token)}
                        className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium hover:bg-muted/80"
                        title="Klik untuk salin"
                      >
                        {`{{${item.token}}}`}
                        <Copy className="h-2.5 w-2.5 text-muted-foreground" />
                      </button>
                      <span className="flex-1 text-right text-muted-foreground">
                        {item.description}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <div className="space-y-1.5">
              <h4 className="font-semibold text-foreground">
                Penandatangan (Otomatis dari Master Penandatangan)
              </h4>
              {masterData.penandatangans.length === 0 ? (
                <p className="rounded-lg border px-3 py-2 text-muted-foreground">
                  Belum ada slot Penandatangan di Master Data.
                </p>
              ) : (
                <div className="divide-y rounded-lg border">
                  {masterData.penandatangans.map((slot) => (
                    <div key={slot.id} className="space-y-1 px-3 py-2">
                      <p className="font-medium">{slot.slot}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {["nama", "nik", "jabatan"].map((prefix) => {
                          const tk = `${prefix}_${slot.tokenKey}`;
                          return (
                            <button
                              key={tk}
                              type="button"
                              onClick={() => void copyTokenToClipboard(tk)}
                              className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] hover:bg-muted/80"
                            >
                              {`{{${tk}}}`}
                              <Copy className="h-2.5 w-2.5 text-muted-foreground" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="shrink-0">
            <Button type="button" variant="outline" onClick={() => setGuideOpen(false)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Preview Dokumen Template */}
      <DocxPreviewDialog
        open={Boolean(previewTarget)}
        onOpenChange={(open) => !open && setPreviewTarget(null)}
        title={
          previewTarget
            ? `Preview ${DOC_TYPE_LABELS[previewTarget.docType]} — ${previewTarget.originalName} (v${previewTarget.version})`
            : "Preview Template"
        }
        subtitle={
          previewLopId !== "NONE"
            ? "Simulasi hasil dokumen dengan token terisi dari data LOP terpilih."
            : "Pratinjau visual sesuai layout asli dokumen Word (.docx)."
        }
        docxUrl={
          previewTarget
            ? previewLopId !== "NONE"
              ? `/api/templates/file?id=${encodeURIComponent(
                  previewTarget.id
                )}&lopId=${encodeURIComponent(previewLopId)}`
              : `/api/templates/file?id=${encodeURIComponent(previewTarget.id)}`
            : null
        }
        headerExtra={
          previewTarget && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const current = previewTarget;
                  setPreviewTarget(null);
                  setCanvasTarget(current);
                }}
                className="h-8 text-xs"
              >
                <LayoutTemplate className="mr-1.5 h-3.5 w-3.5" />
                Edit di Canvas
              </Button>
              <Select
                value={previewLopId}
                onValueChange={(v) => {
                  const next = String(v || "NONE");
                  openTemplatePreview(previewTarget, next);
                }}
              >
                <SelectTrigger className="h-8 w-52 text-xs" aria-label="Simulasi data LOP">
                  <SelectValue>
                    {previewLopId === "NONE"
                      ? "Mode: Template Asli ({{token}})"
                      : `LOP: ${
                          masterData.lops.find((l) => l.id === previewLopId)?.name ?? previewLopId
                        }`}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">Mode: Template Asli ({"{{token}}"})</SelectItem>
                  {masterData.lops.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )
        }
      />

      {/* Editor Canvas Template (.docx) */}
      <TemplateCanvasEditorDialog
        key={canvasTarget?.id ?? "closed"}
        template={canvasTarget}
        lops={masterData.lops}
        penandatangans={masterData.penandatangans}
        customTokens={customTokens}
        onOpenChange={(open) => !open && setCanvasTarget(null)}
        onSaved={async (savedTpl) => {
          setCanvasTarget(savedTpl);
          await loadTemplates();
        }}
        onOpenWordPreview={(tpl, lopId) => {
          setCanvasTarget(null);
          openTemplatePreview(tpl, lopId);
        }}
      />

      {/* Dialog Konfirmasi Hapus Template */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletingTemplate) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Template</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `Hapus template ${DOC_TYPE_LABELS[deleteTarget.docType]} versi v${deleteTarget.version} (${deleteTarget.originalName})? File .docx ini akan dihapus permanen.`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {deleteTarget?.active && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
              {templates.some(
                (t) => t.docType === deleteTarget.docType && t.id !== deleteTarget.id
              )
                ? "Versi ini sedang aktif. Setelah dihapus, versi terbaru lainnya akan otomatis diaktifkan."
                : "Versi ini sedang aktif dan merupakan satu-satunya versi. Setelah dihapus, ekspor dokumen akan kembali memakai template bawaan sistem."}
            </div>
          )}

          <DialogFooter className="shrink-0">
            <Button
              type="button"
              variant="outline"
              disabled={deletingTemplate}
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deletingTemplate || !deleteTarget}
              onClick={() => deleteTarget && void handleDeleteTemplate(deleteTarget)}
            >
              {deletingTemplate && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
              Hapus Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
