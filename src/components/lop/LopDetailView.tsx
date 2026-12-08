"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Clock, FileText, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import type {
  LopBoqRow,
  LopProjectDetail,
  MasterLop,
} from "@/types/opname";
import { submitMasterEntity } from "@/components/master-data/master-helpers";
import { useMasterData } from "@/components/master-data/use-master-data";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LopFormDialog } from "./LopFormDialog";
import { computeBoqTotals } from "./boq-io";
import { createDefaultEvidentPekerjaanTasks } from "./lop-helpers";
import { LopAssetGallery } from "./tabs/LopAssetGallery";
import { LopBoqTab } from "./tabs/LopBoqTab";
import { LopChecklistTab } from "./tabs/LopChecklistTab";
import { LopDetailLocationTab } from "./tabs/LopDetailLocationTab";
import { LopEvidentTab, LopEvidentUtTab } from "./tabs/LopEvidentTabs";
import { LopOpmTab } from "./tabs/LopOpmTab";
import { LopSurveiTab } from "./tabs/LopSurveiTab";

const TAB_ITEMS = [
  { value: "detail-lokasi", label: "Detail Lokasi" },
  { value: "survei", label: "Survei" },
  { value: "checklist", label: "Checklist" },
  { value: "evident", label: "Evidence" },
  { value: "opm", label: "OPM" },
  { value: "otdr", label: "OTDR" },
  { value: "kml", label: "KML" },
  { value: "mancore", label: "MANCORE" },
  { value: "boq", label: "BOQ" },
  { value: "form-opm", label: "FORM OPM" },
  { value: "abd", label: "ABD" },
  { value: "nde-ut", label: "NDE Uji Terima" },
  { value: "evident-ut", label: "Evidence Uji Terima" },
  { value: "ba-kronologis", label: "BA Kronologis" },
] as const;

const GALLERY_TAB_CONFIGS = [
  {
    value: "otdr",
    bucket: "otdr",
    key: "otdrFiles" as const,
    title: "Evidence OTDR",
    description: "Unggah gambar/PDF hasil ukur OTDR untuk lokasi ini.",
    emptyText: 'Belum ada file OTDR. Klik "Unggah File".',
    accept: "image/*,.pdf",
  },
  {
    value: "kml",
    bucket: "kml",
    key: "kmlFiles" as const,
    title: "Evidence KML",
    description:
      "Unggah foto/screenshot peta KML atau berkas .kml/.kmz untuk lokasi ini — ikut diekspor ke PDF binder.",
    emptyText: 'Belum ada file KML. Klik "Unggah File".',
    accept: "image/*,.pdf,.kml,.kmz",
  },
  {
    value: "mancore",
    bucket: "mancore",
    key: "mancoreFiles" as const,
    title: "Mancore",
    description: "Unggah berkas/foto dokumen Mancore dan alokasi core untuk lokasi ini.",
    emptyText: 'Belum ada file Mancore. Klik "Unggah File".',
    accept: "image/*,.pdf",
  },
  {
    value: "form-opm",
    bucket: "form-opm",
    key: "formOpmFiles" as const,
    title: "Form OPM",
    description:
      "Unggah gambar/PDF form hasil ukur OPM (lembar tanda tangan) untuk lokasi ini.",
    emptyText: 'Belum ada file Form OPM. Klik "Unggah File".',
    accept: "image/*,.pdf",
  },
  {
    value: "abd",
    bucket: "abd",
    key: "abdFiles" as const,
    title: "As Build Drawing (ABD)",
    description:
      "Unggah gambar/PDF As Build Drawing — ikut dijilid di Export BAUT (lampiran BA ABD).",
    emptyText: 'Belum ada file ABD. Klik "Unggah File".',
    accept: "image/*,.pdf",
  },
  {
    value: "nde-ut",
    bucket: "nde-ut",
    key: "ndeUtFiles" as const,
    title: "Nota Dinas Evaluasi (NDE) Uji Terima",
    description: "Unggah berkas PDF NDE Uji Terima untuk lokasi ini.",
    emptyText: 'Belum ada file NDE_UT. Klik "Unggah File".',
    accept: "image/*,.pdf",
  },
] as const;

function createClientDefaultDetail(lopId: string): LopProjectDetail {
  return {
    lopId,
    opmConfig: {
      pekerjaanType: "BARU",
      kategori: "ODP",
      kapasitas: "8 Port",
      jumlahOdp: 1,
      odpAwal: "ODP-001",
      judulKop: "",
      pelaksana: "PT. TELKOM AKSES",
      catatan: "",
    },
    opmGroups: [],
    evidentPekerjaan: [],
    evidentPekerjaanTasks: createDefaultEvidentPekerjaanTasks(),
    evidentPasca: [],
    evidentPascaShowGps: false,
    evidentPascaGridCols: 3,
    evidentPascaGridRows: 2,
    evidentPascaGroups: [],
    surveiLingkunganFiles: [],
    otdrFiles: [],
    kmlFiles: [],
    mancoreFiles: [],
    boqRows: [],
    boqAttachments: [],
    formOpmFiles: [],
    abdFiles: [],
    ndeUtFiles: [],
    evidentUtShowGps: false,
    evidentUtGridCols: 3,
    evidentUtGridRows: 2,
    evidentUtGroups: [
      {
        id: "evident-ut-default",
        label: "EVIDENCE UJI TERIMA",
        sequentialNumbering: true,
        photos: [],
      },
    ],
  };
}

/**
 * Halaman detail 14-tab untuk satu LOP / Lokasi proyek.
 */
export function LopDetailView({ lopId }: { lopId: string }) {
  const { loading, data, reload, saveEntity } = useMasterData();
  const [editOpen, setEditOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string>("detail-lokasi");
  const [detail, setDetail] = useState<LopProjectDetail>(() =>
    createClientDefaultDetail(lopId)
  );
  const [detailLoading, setDetailLoading] = useState(true);
  const [savingLop, setSavingLop] = useState(false);

  const loadDetail = useCallback(async () => {
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/lop-detail/${encodeURIComponent(lopId)}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Gagal memuat detail bahan LOP.");
      const payload = (await res.json()) as { detail?: LopProjectDetail };
      if (payload.detail) {
        setDetail(payload.detail);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat detail LOP.");
    } finally {
      setDetailLoading(false);
    }
  }, [lopId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const lop = useMemo(
    () => data.lops.find((l) => l.id === lopId) ?? null,
    [data.lops, lopId]
  );

  const sp = useMemo(
    () => data.suratPesanans.find((s) => s.id === lop?.suratPesananId) ?? null,
    [data.suratPesanans, lop]
  );

  const kontrak = useMemo(
    () => (sp ? data.kontraks.find((k) => k.id === sp.kontrakId) ?? null : null),
    [data.kontraks, sp]
  );

  async function saveDetailPatch(patch: Partial<LopProjectDetail>) {
    const res = await fetch(`/api/lop-detail/${encodeURIComponent(lopId)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ detail: patch }),
    });
    const payload = (await res.json()) as {
      ok?: boolean;
      error?: string;
      detail?: LopProjectDetail;
    };
    if (!res.ok || !payload.ok || !payload.detail) {
      throw new Error(payload.error || "Gagal menyimpan detail LOP.");
    }
    setDetail(payload.detail);
  }

  async function handleUpdateLop(patch: Partial<MasterLop>) {
    if (!lop) return;
    setSavingLop(true);
    try {
      const ok = await submitMasterEntity(
        "lops",
        { ...lop, ...patch } as Record<string, unknown>,
        lop.id
      );
      if (ok) {
        await reload();
      }
    } finally {
      setSavingLop(false);
    }
  }

  async function handleSaveBoqRows(rows: LopBoqRow[]) {
    await saveDetailPatch({ boqRows: rows });
    const totals = computeBoqTotals(rows);
    if (lop && totals.total !== (lop.nilaiSp ?? 0)) {
      await handleUpdateLop({ nilaiSp: totals.total });
    }
  }

  if (loading && !lop && data.lops.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat detail lokasi LOP...
      </div>
    );
  }

  if (!lop) {
    return (
      <div className="space-y-4">
        <Link href="/lop" className={buttonVariants({ variant: "outline", size: "sm" })}>
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Kembali ke Manajemen Lokasi
        </Link>
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Data LOP tidak ditemukan atau sudah dihapus.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header Lokasi */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/lop"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Kembali ke Manajemen Lokasi"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">
            {lop.name}
          </h1>
          {detailLoading && (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
          )}
        </div>

        <Button type="button" variant="outline" size="sm" onClick={() => setEditOpen(true)}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" />
          Edit Lokasi
        </Button>
      </div>

      {/* 14 Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="overflow-x-auto pb-1">
          <TabsList className="h-auto w-max min-w-full justify-start gap-0.5 rounded-lg bg-muted/60 p-1">
            {TAB_ITEMS.map((tab) => (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="flex-none px-3 py-1.5 text-xs font-medium text-muted-foreground data-active:bg-background data-active:text-foreground data-active:shadow-xs"
              >
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="detail-lokasi">
          <LopDetailLocationTab
            lop={lop}
            sp={sp}
            kontrak={kontrak}
            personels={data.personels}
            penandatangans={data.penandatangans}
            detail={detail}
            savingLop={savingLop}
            onUpdateLop={handleUpdateLop}
          />
        </TabsContent>

        <TabsContent value="survei">
          <LopSurveiTab
            lopId={lop.id}
            lopName={lop.name}
            designators={data.designators}
            detail={detail}
            onSaveDetailPatch={saveDetailPatch}
            onSaveBoqRows={handleSaveBoqRows}
          />
        </TabsContent>

        <TabsContent value="checklist">
          <LopChecklistTab detail={detail} onSelectTab={setActiveTab} />
        </TabsContent>

        <TabsContent value="evident">
          <LopEvidentTab
            lopId={lop.id}
            pekerjaanTasks={detail.evidentPekerjaanTasks}
            pascaShowGps={detail.evidentPascaShowGps}
            pascaGridCols={detail.evidentPascaGridCols}
            pascaGridRows={detail.evidentPascaGridRows}
            pascaGroups={detail.evidentPascaGroups}
            onSavePekerjaanTasks={(evidentPekerjaanTasks) =>
              saveDetailPatch({ evidentPekerjaanTasks })
            }
            onSavePasca={(patch) => saveDetailPatch(patch)}
          />
        </TabsContent>

        <TabsContent value="opm">
          <LopOpmTab
            lop={lop}
            sp={sp}
            kontrak={kontrak}
            opmConfig={detail.opmConfig}
            opmGroups={detail.opmGroups}
            onSaveOpm={(opmConfig, opmGroups) =>
              saveDetailPatch({ opmConfig, opmGroups })
            }
          />
        </TabsContent>

        {GALLERY_TAB_CONFIGS.map((cfg) => (
          <TabsContent key={cfg.value} value={cfg.value}>
            <LopAssetGallery
              lopId={lop.id}
              bucket={cfg.bucket}
              title={cfg.title}
              description={cfg.description}
              emptyText={cfg.emptyText}
              accept={cfg.accept}
              assets={detail[cfg.key]}
              onAssetsChange={(assets) => saveDetailPatch({ [cfg.key]: assets })}
            />
          </TabsContent>
        ))}

        <TabsContent value="boq">
          <LopBoqTab
            lopId={lop.id}
            lopName={lop.name}
            designators={data.designators}
            boqRows={detail.boqRows}
            boqAttachments={detail.boqAttachments}
            onSaveBoqRows={handleSaveBoqRows}
            onSaveBoqAttachments={(assets) => saveDetailPatch({ boqAttachments: assets })}
          />
        </TabsContent>

        <TabsContent value="evident-ut">
          <LopEvidentUtTab
            lopId={lop.id}
            showGps={detail.evidentUtShowGps}
            gridCols={detail.evidentUtGridCols}
            gridRows={detail.evidentUtGridRows}
            groups={detail.evidentUtGroups}
            onSaveEvidentUt={(patch) => saveDetailPatch(patch)}
          />
        </TabsContent>

        <TabsContent value="ba-kronologis">
          <Card>
            <CardContent className="flex flex-col gap-3 py-6 sm:flex-row sm:items-start">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/40">
                <Clock className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <div>
                  <h3 className="text-sm font-semibold">Berita Acara (BA) Kronologis</h3>
                  <p className="text-xs text-muted-foreground">
                    Modul Berita Acara Kronologis untuk lokasi ini sedang dalam tahap perancangan dan akan segera hadir.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1.5 rounded-md bg-muted/60 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Format template dan struktur data BA Kronologis akan ditentukan selanjutnya.</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <LopFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        editLop={lop}
        personels={data.personels}
        suratPesanans={data.suratPesanans}
        onSave={async (item, id) => {
          await saveEntity("lops", item, id, () => setEditOpen(false));
        }}
      />
    </div>
  );
}
