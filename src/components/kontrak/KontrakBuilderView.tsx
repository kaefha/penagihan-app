"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CreditCard,
  Download,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createDefaultKontrakDocument,
  KONTRAK_PAGE_META,
} from "@/lib/kontrak-defaults";
import { useMasterData } from "@/components/master-data/use-master-data";
import { KontrakSectionEditor } from "@/components/kontrak/KontrakSectionEditor";
import { DocxPreviewDialog } from "@/components/shared/DocxPreviewDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import type {
  KontrakDocType,
  KontrakDocumentRecord,
  KontrakSectionConfig,
} from "@/types/opname";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function formatShortDate(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export function KontrakBuilderView({ docType }: { docType: KontrakDocType }) {
  const meta = KONTRAK_PAGE_META[docType];
  const { data: masterData } = useMasterData();

  const [loading, setLoading] = useState(true);
  const [docs, setDocs] = useState<KontrakDocumentRecord[]>([]);
  const [draft, setDraft] = useState<KontrakDocumentRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingKtp, setUploadingKtp] = useState(false);
  const [uploadingSigIdx, setUploadingSigIdx] = useState<number | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ id: string; title: string } | null>(null);
  const ktpInputRef = useRef<HTMLInputElement | null>(null);
  const sigInputsRef = useRef<Record<number, HTMLInputElement | null>>({});

  const loadDocs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/kontrak?type=${encodeURIComponent(docType)}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as { docs?: KontrakDocumentRecord[] };
      setDocs(Array.isArray(json.docs) ? json.docs : []);
    } catch {
      toast.error("Gagal memuat daftar dokumen kontrak.");
    } finally {
      setLoading(false);
    }
  }, [docType]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  const activeLetterMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!draft) return map;
    let letterIdx = 0;
    for (const sec of draft.sections) {
      if (sec.enabled) {
        map.set(sec.id, LETTERS[letterIdx++] ?? String(letterIdx));
      }
    }
    return map;
  }, [draft]);

  function handleStartNew() {
    setDraft(createDefaultKontrakDocument(docType));
  }

  function handleSelectMandor(mandorId: string) {
    if (!draft) return;
    const m = masterData.mandors.find((x) => x.id === mandorId);
    if (!m) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const nextSigners = prev.signers.map((s) =>
        s.role.toUpperCase() === "MANDOR" ? { ...s, name: m.name } : s
      );
      return {
        ...prev,
        mandorId: m.id,
        mandorName: m.name,
        mandorKtp: m.noKtp || prev.mandorKtp,
        mandorTelpEmail: m.noTelp || prev.mandorTelpEmail,
        mandorRek: m.noRek || prev.mandorRek,
        title: `${meta.pageTitle} - ${m.name}`,
        signers: nextSigners,
      };
    });
  }

  async function handleUploadKtp(file: File | undefined) {
    if (!file || !draft) return;
    setUploadingKtp(true);
    try {
      const fd = new FormData();
      fd.append("docId", draft.id);
      fd.append("kind", "ktp");
      fd.append("file", file);
      const res = await fetch("/api/kontrak/upload", { method: "POST", body: fd });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Gagal mengunggah foto KTP.");
      }
      setDraft((prev) => (prev ? { ...prev, ktpImagePath: json.url } : prev));
      toast.success("Foto KTP Mandor berhasil diunggah.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah foto KTP.");
    } finally {
      setUploadingKtp(false);
      if (ktpInputRef.current) ktpInputRef.current.value = "";
    }
  }

  async function handleUploadSignature(idx: number, file: File | undefined) {
    if (!file || !draft) return;
    setUploadingSigIdx(idx);
    try {
      const fd = new FormData();
      fd.append("docId", draft.id);
      fd.append("kind", `ttd-${idx}`);
      fd.append("file", file);
      const res = await fetch("/api/kontrak/upload", { method: "POST", body: fd });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Gagal mengunggah tanda tangan.");
      }
      setDraft((prev) => {
        if (!prev) return prev;
        const next = [...prev.signers];
        const cur = next[idx];
        if (!cur) return prev;
        next[idx] = {
          ...cur,
          signatureImagePath: json.url,
          signatureWidthCm: cur.signatureWidthCm ?? 3.5,
        };
        return { ...prev, signers: next };
      });
      toast.success("Tanda tangan berhasil diunggah.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunggah tanda tangan.");
    } finally {
      setUploadingSigIdx(null);
      const input = sigInputsRef.current[idx];
      if (input) input.value = "";
    }
  }

  async function saveDraftToServer(record: KontrakDocumentRecord): Promise<KontrakDocumentRecord | null> {
    setSaving(true);
    try {
      const res = await fetch("/api/kontrak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record),
      });
      const json = (await res.json()) as { ok?: boolean; doc?: KontrakDocumentRecord; error?: string };
      if (!res.ok || !json.doc) {
        throw new Error(json.error || "Gagal menyimpan draft kontrak.");
      }
      setDraft(json.doc);
      await loadDocs();
      toast.success("Draft dokumen kontrak tersimpan.");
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
    setPreviewDoc({ id: saved.id, title: saved.title || saved.mandorName || meta.pageTitle });
  }

  async function handleDownloadDocx(targetId?: string) {
    let idToExport = targetId;
    if (!idToExport && draft) {
      const saved = await saveDraftToServer(draft);
      if (!saved) return;
      idToExport = saved.id;
    }
    if (!idToExport) return;
    window.location.href = `/api/kontrak/export?id=${encodeURIComponent(idToExport)}`;
  }

  async function handleDeleteDoc(id: string, title: string) {
    if (!window.confirm(`Hapus draft "${title}"?`)) return;
    try {
      const res = await fetch(`/api/kontrak?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Gagal menghapus dokumen.");
      toast.success("Draft dihapus.");
      await loadDocs();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus.");
    }
  }

  function updateSection(idx: number, next: KontrakSectionConfig) {
    if (!draft) return;
    const nextSections = [...draft.sections];
    nextSections[idx] = next;
    setDraft({ ...draft, sections: nextSections });
  }

  function moveSection(idx: number, dir: -1 | 1) {
    if (!draft) return;
    const to = idx + dir;
    if (to < 0 || to >= draft.sections.length) return;
    const copy = [...draft.sections];
    const [moved] = copy.splice(idx, 1);
    copy.splice(to, 0, moved);
    setDraft({ ...draft, sections: copy });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{meta.pageTitle}</h1>
          <p className="text-sm text-muted-foreground">{meta.pageDescription}</p>
        </div>

        {!draft ? (
          <Button type="button" onClick={handleStartNew}>
            <Plus />
            Buat Draft Baru
          </Button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>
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
              Preview .docx
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => void handleDownloadDocx()}
            >
              <Download />
              Download .docx
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void saveDraftToServer(draft)}
            >
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              Simpan Draft
            </Button>
          </div>
        )}
      </div>

      {/* Mode 1: Daftar Draft Tersimpan */}
      {!draft && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Daftar {meta.pageTitle}</CardTitle>
            <CardDescription>
              Pilih draft yang sudah tersimpan untuk diedit, dipratinjau, atau diekspor ke Word (.docx).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Memuat data...
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Judul / Mandor</TableHead>
                    <TableHead>No. KTP</TableHead>
                    <TableHead>Jumlah LOP</TableHead>
                    <TableHead>Slot KTP</TableHead>
                    <TableHead>Diperbarui</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {docs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-28 text-center text-muted-foreground">
                        <div className="flex flex-col items-center gap-2 py-3">
                          <FileText className="h-6 w-6 text-muted-foreground/70" />
                          <p className="text-sm font-medium text-foreground">
                            Belum ada draft {meta.pageTitle}.
                          </p>
                          <Button type="button" size="sm" onClick={handleStartNew}>
                            <Plus />
                            Buat Draft Baru
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    docs.map((d) => {
                      const lopSec = d.sections.find((s) => s.kind === "lop_list");
                      const lopCount = lopSec ? lopSec.items.filter((x) => x.trim()).length : 0;
                      return (
                        <TableRow key={d.id}>
                          <TableCell>
                            <div className="font-medium">{d.title}</div>
                            <div className="text-xs text-muted-foreground">
                              {d.mandorName || "Mandor belum diisi"}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{d.mandorKtp || "-"}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{lopCount} LOP</Badge>
                          </TableCell>
                          <TableCell>
                            {d.ktpImagePath ? (
                              <Badge variant="secondary">KTP Terupload</Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">Belum</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatShortDate(d.updatedAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setDraft(d)}
                              >
                                <Pencil />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setPreviewDoc({ id: d.id, title: d.title })}
                              >
                                <Eye />
                                Preview
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void handleDownloadDocx(d.id)}
                              >
                                <Download />
                                .docx
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() => void handleDeleteDoc(d.id, d.title)}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Mode 2: Editor Kontrak */}
      {draft && (
        <div className="space-y-5">
          {/* Identitas Mandor + Slot Upload KTP */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">1. Identitas Mandor &amp; Upload KTP</CardTitle>
              <CardDescription>
                Pilih dari Master Mandor untuk pengisian otomatis, lalu unggah foto/scan KTP Mandor.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 lg:grid-cols-3">
              <div className="space-y-3 lg:col-span-2">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Ambil dari Master Mandor</Label>
                    <Select
                      value={draft.mandorId || ""}
                      onValueChange={(v) => v && handleSelectMandor(v)}
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue placeholder="Pilih Mandor..." />
                      </SelectTrigger>
                      <SelectContent>
                        {masterData.mandors.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name} ({m.noKtp || "tanpa KTP"})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Nama Draft / Judul Dokumen</Label>
                    <Input
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Nama Mandor</Label>
                    <Input
                      value={draft.mandorName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraft({
                          ...draft,
                          mandorName: val,
                          signers: draft.signers.map((s) =>
                            s.role.toUpperCase() === "MANDOR" ? { ...s, name: val } : s
                          ),
                        });
                      }}
                      className="h-9 text-xs"
                      placeholder="Nama lengkap sesuai KTP"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">No. KTP</Label>
                    <Input
                      value={draft.mandorKtp}
                      onChange={(e) => setDraft({ ...draft, mandorKtp: e.target.value })}
                      className="h-9 font-mono text-xs"
                      placeholder="16 digit NIK"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">No. Telp / Email</Label>
                    <Input
                      value={draft.mandorTelpEmail}
                      onChange={(e) => setDraft({ ...draft, mandorTelpEmail: e.target.value })}
                      className="h-9 text-xs"
                      placeholder="08xx / email@..."
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">No. Rekening</Label>
                    <Input
                      value={draft.mandorRek}
                      onChange={(e) => setDraft({ ...draft, mandorRek: e.target.value })}
                      className="h-9 text-xs"
                      placeholder="No. Rekening BANK A.N ..."
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Alamat Mandor</Label>
                    <Textarea
                      rows={2}
                      value={draft.mandorAlamat}
                      onChange={(e) => setDraft({ ...draft, mandorAlamat: e.target.value })}
                      className="text-xs"
                      placeholder="Alamat lengkap sesuai domisili/KTP"
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="text-xs">Kalimat Pengantar</Label>
                    <Input
                      value={draft.introText}
                      onChange={(e) => setDraft({ ...draft, introText: e.target.value })}
                      className="h-9 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Slot Upload Foto / Scan KTP Mandor */}
              <div className="flex flex-col justify-between rounded-xl border border-dashed bg-muted/20 p-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <CreditCard className="h-4 w-4 text-primary" />
                    Slot Foto / Scan KTP Mandor
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Foto KTP ini akan disematkan otomatis pada tabel identitas mandor di dokumen Word.
                  </p>
                </div>

                <div className="my-3 flex min-h-40 items-center justify-center overflow-hidden rounded-lg border bg-background p-2">
                  {draft.ktpImagePath ? (
                    <img
                      src={draft.ktpImagePath}
                      alt="KTP Mandor"
                      style={{
                        width: `${Math.min(100, Math.round(((draft.ktpWidthCm ?? 8) / 14) * 100))}%`,
                      }}
                      className="max-h-56 object-contain transition-all"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1.5 p-4 text-center text-xs text-muted-foreground">
                      <ImagePlus className="h-7 w-7 opacity-60" />
                      <span>Belum ada foto KTP diunggah</span>
                    </div>
                  )}
                </div>

                {draft.ktpImagePath && (
                  <div className="mb-3 space-y-1.5 rounded-lg border bg-background px-3 py-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-muted-foreground">
                        Ukuran Foto KTP di Dokumen
                      </span>
                      <span className="font-semibold tabular-nums">
                        {(draft.ktpWidthCm ?? 8).toFixed(1)} cm
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={14}
                      step={0.5}
                      value={draft.ktpWidthCm ?? 8}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          ktpWidthCm: Number(e.target.value),
                        })
                      }
                      className="h-1.5 w-full cursor-pointer accent-primary"
                    />
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    ref={ktpInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleUploadKtp(e.target.files?.[0])}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={uploadingKtp}
                    onClick={() => ktpInputRef.current?.click()}
                  >
                    {uploadingKtp ? <Loader2 className="animate-spin" /> : <ImagePlus />}
                    {draft.ktpImagePath ? "Ganti Foto KTP" : "Upload Foto KTP"}
                  </Button>
                  {draft.ktpImagePath && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDraft({ ...draft, ktpImagePath: "" })}
                      title="Hapus foto KTP"
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* 2. Susunan Poin Dokumen (A, B, C...) */}
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-medium">2. Susunan Poin &amp; Sub-Poin Dokumen</h2>
              <p className="text-xs text-muted-foreground">
                Atur urutan poin, tampilkan atau sembunyikan poin (huruf A, B, C... menyesuaikan otomatis), serta edit/tambah sub-poin di dalamnya.
              </p>
            </div>

            {draft.sections.map((sec, sIdx) => (
              <KontrakSectionEditor
                key={sec.id}
                section={sec}
                sectionIndex={sIdx}
                totalSections={draft.sections.length}
                activeLetter={activeLetterMap.get(sec.id) ?? null}
                docId={draft.id}
                lops={masterData.lops}
                designators={masterData.designators}
                kontraks={masterData.kontraks}
                onChange={(next) => updateSection(sIdx, next)}
                onMove={(dir) => moveSection(sIdx, dir)}
              />
            ))}
          </div>

          {/* 3. Penutup & Penandatangan */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">3. Penutup &amp; Penandatangan</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label className="text-xs">Tempat &amp; Tanggal</Label>
                  <Input
                    value={draft.placeAndDate}
                    onChange={(e) => setDraft({ ...draft, placeAndDate: e.target.value })}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Kalimat Penutup</Label>
                  <Textarea
                    rows={3}
                    value={draft.closingText}
                    onChange={(e) => setDraft({ ...draft, closingText: e.target.value })}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {draft.signers.map((sig, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted-foreground">
                        Penandatangan {idx + 1}
                      </span>
                      {draft.signers.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="text-destructive"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              signers: draft.signers.filter((_, i) => i !== idx),
                            })
                          }
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                    <Input
                      value={sig.header ?? ""}
                      onChange={(e) => {
                        const next = [...draft.signers];
                        next[idx] = { ...sig, header: e.target.value };
                        setDraft({ ...draft, signers: next });
                      }}
                      placeholder="Header (mis. PT Mitra Akses Insani / Penerima Tugas)"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={sig.name}
                      onChange={(e) => {
                        const next = [...draft.signers];
                        next[idx] = { ...sig, name: e.target.value };
                        setDraft({ ...draft, signers: next });
                      }}
                      placeholder="Nama penandatangan"
                      className="h-8 text-xs"
                    />
                    <Input
                      value={sig.role}
                      onChange={(e) => {
                        const next = [...draft.signers];
                        next[idx] = { ...sig, role: e.target.value };
                        setDraft({ ...draft, signers: next });
                      }}
                      placeholder="Jabatan"
                      className="h-8 text-xs"
                    />

                    <div className="space-y-2 rounded-md border border-dashed bg-muted/20 p-2">
                      <div className="flex min-h-16 items-center justify-center overflow-hidden rounded border bg-background p-1.5">
                        {sig.signatureImagePath ? (
                          <img
                            src={sig.signatureImagePath}
                            alt={`TTD ${sig.name || `Penandatangan ${idx + 1}`}`}
                            style={{
                              width: `${Math.min(100, Math.round(((sig.signatureWidthCm ?? 3.5) / 6) * 100))}%`,
                              transform: `translate(${(sig.signatureOffsetXCm ?? 0) * 10}px, ${(sig.signatureOffsetYCm ?? 0) * 10}px)`,
                            }}
                            className="max-h-20 object-contain transition-all"
                          />
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            Belum ada tanda tangan
                          </span>
                        )}
                      </div>

                      {sig.signatureImagePath && (
                        <div className="space-y-1.5">
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-muted-foreground">Ukuran TTD</span>
                              <span className="font-semibold tabular-nums">
                                {(sig.signatureWidthCm ?? 3.5).toFixed(1)} cm
                              </span>
                            </div>
                            <input
                              type="range"
                              min={1.5}
                              max={6}
                              step={0.2}
                              value={sig.signatureWidthCm ?? 3.5}
                              onChange={(e) => {
                                const next = [...draft.signers];
                                next[idx] = {
                                  ...sig,
                                  signatureWidthCm: Number(e.target.value),
                                };
                                setDraft({ ...draft, signers: next });
                              }}
                              className="h-1.5 w-full cursor-pointer accent-primary"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="text-muted-foreground">Geser X</span>
                                <span className="font-medium tabular-nums">
                                  {(sig.signatureOffsetXCm ?? 0) >= 0 ? "+" : ""}
                                  {(sig.signatureOffsetXCm ?? 0).toFixed(1)} cm
                                </span>
                              </div>
                              <input
                                type="range"
                                min={-2.5}
                                max={2.5}
                                step={0.1}
                                value={sig.signatureOffsetXCm ?? 0}
                                onChange={(e) => {
                                  const next = [...draft.signers];
                                  next[idx] = {
                                    ...sig,
                                    signatureOffsetXCm: Number(e.target.value),
                                  };
                                  setDraft({ ...draft, signers: next });
                                }}
                                className="h-1.5 w-full cursor-pointer accent-primary"
                              />
                            </div>

                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between text-[10px]">
                                <span className="text-muted-foreground">Geser Y</span>
                                <span className="font-medium tabular-nums">
                                  {(sig.signatureOffsetYCm ?? 0) >= 0 ? "+" : ""}
                                  {(sig.signatureOffsetYCm ?? 0).toFixed(1)} cm
                                </span>
                              </div>
                              <input
                                type="range"
                                min={-2}
                                max={2}
                                step={0.1}
                                value={sig.signatureOffsetYCm ?? 0}
                                onChange={(e) => {
                                  const next = [...draft.signers];
                                  next[idx] = {
                                    ...sig,
                                    signatureOffsetYCm: Number(e.target.value),
                                  };
                                  setDraft({ ...draft, signers: next });
                                }}
                                className="h-1.5 w-full cursor-pointer accent-primary"
                              />
                            </div>
                          </div>

                          {((sig.signatureOffsetXCm ?? 0) !== 0 ||
                            (sig.signatureOffsetYCm ?? 0) !== 0) && (
                            <button
                              type="button"
                              onClick={() => {
                                const next = [...draft.signers];
                                next[idx] = {
                                  ...sig,
                                  signatureOffsetXCm: 0,
                                  signatureOffsetYCm: 0,
                                };
                                setDraft({ ...draft, signers: next });
                              }}
                              className="text-[10px] text-primary hover:underline"
                            >
                              Reset posisi TTD
                            </button>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        <input
                          ref={(el) => {
                            sigInputsRef.current[idx] = el;
                          }}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) =>
                            void handleUploadSignature(idx, e.target.files?.[0])
                          }
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 flex-1 text-[11px]"
                          disabled={uploadingSigIdx === idx}
                          onClick={() => sigInputsRef.current[idx]?.click()}
                        >
                          {uploadingSigIdx === idx ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3 w-3" />
                          )}
                          {sig.signatureImagePath ? "Ganti TTD" : "Upload TTD"}
                        </Button>
                        {sig.signatureImagePath && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            className="text-destructive hover:text-destructive"
                            title="Hapus tanda tangan"
                            onClick={() => {
                              const next = [...draft.signers];
                              next[idx] = { ...sig, signatureImagePath: "" };
                              setDraft({ ...draft, signers: next });
                            }}
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setDraft({
                    ...draft,
                    signers: [...draft.signers, { header: "", name: "", role: "" }],
                  })
                }
              >
                <Plus />
                Tambah Penandatangan
              </Button>

              {/* Preview Langsung Blok Penandatangan (Skala 1 cm = 36 px) */}
              <div className="space-y-1.5 rounded-lg border bg-muted/20 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium">
                    Preview Blok Penandatangan (Skala Dokumen)
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Seret tanda tangan langsung di sini atau gunakan slider X/Y di atas.
                  </p>
                </div>

                <div className="overflow-x-auto rounded-md border bg-white p-5 text-zinc-900 shadow-xs">
                  <div
                    className="mx-auto"
                    style={{ width: "594px" }}
                  >
                    <p className="mb-3 text-justify text-[12px] leading-snug">
                      {draft.closingText || "-"}
                    </p>
                    <div
                      className="grid gap-0"
                      style={{
                        gridTemplateColumns: `repeat(${Math.max(1, draft.signers.length)}, minmax(0, 1fr))`,
                      }}
                    >
                      {draft.signers.map((sig, idx) => {
                        const pxPerCm = 36;
                        const sigW = (sig.signatureWidthCm ?? 3.5) * pxPerCm;
                        const offX = (sig.signatureOffsetXCm ?? 0) * pxPerCm;
                        const offY = (sig.signatureOffsetYCm ?? 0) * pxPerCm;
                        const displayName =
                          sig.name || (sig.role === "MANDOR" ? draft.mandorName || "-" : "-");

                        return (
                          <div
                            key={idx}
                            className="flex flex-col items-center px-1 text-center select-none"
                          >
                            <div className="min-h-[18px] text-[12px] leading-tight">
                              {idx === 0 ? draft.placeAndDate : ""}
                            </div>
                            <div className="min-h-[18px] text-[12px] leading-tight">
                              {sig.header || ""}
                            </div>
                            <div className="relative h-[46px] w-full overflow-visible">
                              {sig.signatureImagePath && (
                                <img
                                  src={sig.signatureImagePath}
                                  alt={`Preview TTD ${idx + 1}`}
                                  draggable={false}
                                  onPointerDown={(e) => {
                                    e.preventDefault();
                                    const startX = e.clientX;
                                    const startY = e.clientY;
                                    const baseX = sig.signatureOffsetXCm ?? 0;
                                    const baseY = sig.signatureOffsetYCm ?? 0;

                                    const onMove = (ev: PointerEvent) => {
                                      const dxCm = Math.round(((ev.clientX - startX) / pxPerCm) * 10) / 10;
                                      const dyCm = Math.round(((ev.clientY - startY) / pxPerCm) * 10) / 10;
                                      const clampedX = Math.max(-2.5, Math.min(2.5, baseX + dxCm));
                                      const clampedY = Math.max(-2, Math.min(2, baseY + dyCm));
                                      setDraft((prev) => {
                                        if (!prev) return prev;
                                        const next = [...prev.signers];
                                        if (!next[idx]) return prev;
                                        next[idx] = {
                                          ...next[idx],
                                          signatureOffsetXCm: clampedX,
                                          signatureOffsetYCm: clampedY,
                                        };
                                        return { ...prev, signers: next };
                                      });
                                    };

                                    const onUp = () => {
                                      window.removeEventListener("pointermove", onMove);
                                      window.removeEventListener("pointerup", onUp);
                                    };

                                    window.addEventListener("pointermove", onMove);
                                    window.addEventListener("pointerup", onUp);
                                  }}
                                  style={{
                                    width: `${sigW}px`,
                                    left: "50%",
                                    top: "0px",
                                    transform: `translate(calc(-50% + ${offX}px), ${offY}px)`,
                                  }}
                                  className="absolute z-10 cursor-move object-contain"
                                  title="Seret untuk mengatur posisi TTD"
                                />
                              )}
                            </div>
                            <div className="text-[12px] font-bold underline leading-tight">
                              {displayName}
                            </div>
                            <div className="text-[11px] leading-tight">
                              {sig.role || ""}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <DocxPreviewDialog
        open={Boolean(previewDoc)}
        onOpenChange={(open) => !open && setPreviewDoc(null)}
        title={previewDoc ? `Preview ${previewDoc.title}` : "Preview Kontrak"}
        subtitle="Pratinjau visual dokumen Word (.docx) sesuai susunan poin & lampiran."
        docxUrl={
          previewDoc ? `/api/kontrak/export?id=${encodeURIComponent(previewDoc.id)}` : null
        }
      />
    </div>
  );
}
