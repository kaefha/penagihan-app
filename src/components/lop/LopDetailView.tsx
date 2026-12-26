"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Calculator,
  Camera,
  ClipboardList,
  Clock,
  Compass,
  FileCheck,
  FileImage,
  FileSpreadsheet,
  FileText,
  GanttChart,
  Gauge,
  GitBranch,
  Images,
  Info,
  ListChecks,
  Loader2,
  MapPin,
  Pencil,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import type {
  LopBoqRow,
  LopEvidenceHeaderConfig,
  LopProjectDetail,
  LopSectionEvidenceHeaderConfig,
  MasterLop,
} from "@/types/opname";
import { cn } from "@/lib/utils";
import { submitMasterEntity } from "@/components/master-data/master-helpers";
import { useMasterData } from "@/components/master-data/use-master-data";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { LopFormDialog } from "./LopFormDialog";
import { computeBoqTotals } from "./boq-io";
import { createDefaultEvidentPekerjaanTasks } from "./lop-helpers";
import { LopAssetGallery } from "./tabs/LopAssetGallery";
import { LopBoqTab } from "./tabs/LopBoqTab";
import { LopChecklistTab } from "./tabs/LopChecklistTab";
import { LopCommcaseTab } from "./tabs/LopCommcaseTab";
import { LopDetailLocationTab } from "./tabs/LopDetailLocationTab";
import { LopTimelineTab } from "./tabs/LopTimelineTab";
import {
  LopInfoEvidenceTab,
  LopSectionEvidenceHeaderCard,
} from "./tabs/LopEvidenceHeaderCard";
import {
  LopEvidentPascaTab,
  LopEvidentPekerjaanTab,
  LopEvidentUtTab,
} from "./tabs/LopEvidentTabs";
import { LopOpmTab } from "./tabs/LopOpmTab";
import { LopSurveiTab } from "./tabs/LopSurveiTab";

type LopMenuIcon = typeof MapPin;

interface LopMenuItem {
  value: string;
  label: string;
  icon: LopMenuIcon;
}

interface LopMenuGroup {
  title: string;
  items: readonly LopMenuItem[];
}

const STATIC_GENERAL_ITEMS: readonly LopMenuItem[] = [
  { value: "detail-lokasi", label: "Detail Status & Lokasi", icon: MapPin },
  { value: "checklist", label: "Checklist", icon: ListChecks },
  { value: "commcase", label: "Commcase", icon: Wallet },
  { value: "timeline", label: "Project Timeline", icon: GanttChart },
];

const STATIC_EVIDENCE_ITEMS: readonly LopMenuItem[] = [
  { value: "info-evidence", label: "Info Evidence", icon: Info },
  { value: "survei", label: "Survei", icon: ClipboardList },
  { value: "evident-pekerjaan", label: "Evidence Pekerjaan", icon: Camera },
  { value: "evident-pasca", label: "Evidence Pasca Pekerjaan", icon: Images },
  { value: "opm", label: "OPM", icon: Gauge },
  { value: "otdr", label: "OTDR", icon: Activity },
  { value: "kml", label: "KML", icon: Compass },
  { value: "mancore", label: "Mancore", icon: GitBranch },
  { value: "boq", label: "BOQ", icon: Calculator },
];

const STATIC_BAUT_ITEMS: readonly LopMenuItem[] = [
  { value: "form-opm", label: "Form OPM", icon: FileSpreadsheet },
  { value: "abd", label: "As Build Drawing", icon: FileImage },
  { value: "nde-ut", label: "NDE Uji Terima", icon: FileCheck },
  { value: "evident-ut", label: "Evidence Uji Terima", icon: Images },
  { value: "ba-kronologis", label: "BA Kronologis", icon: Clock },
];

const GALLERY_TAB_CONFIGS = [
  {
    value: "otdr",
    bucket: "otdr",
    key: "otdrFiles" as const,
    title: "Evidence OTDR",
    description: "Unggah gambar, PDF, atau file .sor hasil ukur OTDR untuk lokasi ini.",
    emptyText: 'Belum ada file OTDR. Klik "Unggah File".',
    accept: "image/*,.pdf,.sor",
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
      pelaksana: "PT Mitra Akses Insani",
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
    tokenOverrides: {},
  };
}

/**
 * Halaman detail 14-bagian berbasis side-menu untuk satu LOP / Lokasi proyek.
 */
export function LopDetailView({ lopId }: { lopId: string }) {
  const { loading, data, reload, saveEntity } = useMasterData();
  const [editOpen, setEditOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const tab = new URLSearchParams(window.location.search).get("tab");
      if (tab) return tab;
    }
    return "detail-lokasi";
  });
  const [detail, setDetail] = useState<LopProjectDetail>(() =>
    createClientDefaultDetail(lopId)
  );
  const [detailLoading, setDetailLoading] = useState(true);
  const [savingLop, setSavingLop] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/lop-detail/${encodeURIComponent(lopId)}`, { cache: "no-store" })
      .then(async (res) => {
        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.includes("application/json")) {
          if (res.redirected && res.url.includes("/login")) {
            window.location.href = "/login";
          }
          throw new Error("Sesi berakhir atau respon server bukan JSON.");
        }
        const json = (await res.json()) as {
          detail?: LopProjectDetail;
          error?: string;
        };
        if (!res.ok) {
          if (res.status === 401) {
            window.location.href = "/login";
          }
          throw new Error(json.error || "Gagal memuat detail bahan LOP.");
        }
        return json;
      })
      .then((payload) => {
        if (active && payload.detail) {
          setDetail(payload.detail);
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof Error ? err.message : "Gagal memuat detail LOP.");
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lopId]);

  const lop = useMemo(
    () => data.lops.find((l) => l.id === lopId) ?? null,
    [data.lops, lopId]
  );

  const sp = useMemo(
    () => data.suratPesanans.find((s) => s.id === lop?.suratPesananId) ?? null,
    [data.suratPesanans, lop]
  );

  const kontrak = useMemo(
    () =>
      (sp?.kontrakId
        ? data.kontraks.find((k) => k.id === sp.kontrakId) ?? null
        : null) ??
      (lop?.kontrakId
        ? data.kontraks.find((k) => k.id === lop.kontrakId) ?? null
        : null),
    [data.kontraks, sp, lop]
  );

  const district = useMemo(
    () =>
      data.districts.find((d) => d.id === lop?.districtId) ??
      data.districts.find(
        (d) =>
          d.name.trim().toLowerCase() === (lop?.area || "").trim().toLowerCase()
      ) ??
      null,
    [data.districts, lop]
  );

  const stoObj = useMemo(
    () =>
      data.stos.find((s) => s.id === lop?.stoId) ??
      data.stos.find(
        (s) =>
          s.code.trim().toLowerCase() === (lop?.sto || "").trim().toLowerCase()
      ) ??
      null,
    [data.stos, lop]
  );

  const mandor = useMemo(
    () =>
      data.mandors.find((m) => m.id === lop?.mandorId) ??
      data.mandors.find(
        (m) =>
          m.name.trim().toLowerCase() ===
          (lop?.subcon || "").trim().toLowerCase()
      ) ??
      null,
    [data.mandors, lop]
  );

  const pelaksanaObj = useMemo(
    () =>
      data.pelaksanas.find((p) => p.id === lop?.pelaksanaId) ??
      data.pelaksanas.find(
        (p) =>
          p.name.trim().toLowerCase() ===
          (lop?.pelaksana || "").trim().toLowerCase()
      ) ??
      null,
    [data.pelaksanas, lop]
  );

  const menuGroups = useMemo<readonly LopMenuGroup[]>(
    () => [
      { title: "Umum", items: STATIC_GENERAL_ITEMS },
      { title: "Evidence", items: STATIC_EVIDENCE_ITEMS },
      { title: "Uji Terima & BA", items: STATIC_BAUT_ITEMS },
    ],
    []
  );

  const allMenuItems = useMemo(
    () => menuGroups.flatMap((g) => g.items),
    [menuGroups]
  );

  const menuBadges = useMemo(() => {
    const surveiFilled = [
      detail.surveiLingkunganFiles.length > 0,
      detail.boqRows.length + detail.boqAttachments.length > 0,
      detail.otdrFiles.length > 0,
      (detail.kmlPlanFiles?.length ?? 0) + detail.kmlFiles.length > 0,
    ].filter(Boolean).length;
    const pekerjaanPhotos = detail.evidentPekerjaanTasks.reduce(
      (sum, t) => sum + t.photos.length,
      0
    );
    const pascaPhotos = detail.evidentPascaGroups.reduce(
      (sum, g) => sum + g.photos.length,
      0
    );
    const evidentUtPhotos = detail.evidentUtGroups.reduce(
      (sum, g) => sum + g.photos.length,
      0
    );

    return {
      commcase:
        (detail.commcaseItems?.length ?? 0) > 0
          ? String(detail.commcaseItems!.length)
          : "",
      timeline:
        (detail.timelineTasks?.length ?? 0) > 0
          ? String(detail.timelineTasks!.length)
          : "",
      survei: `${surveiFilled}/4`,
      "evident-pekerjaan": pekerjaanPhotos > 0 ? String(pekerjaanPhotos) : "",
      "evident-pasca": pascaPhotos > 0 ? String(pascaPhotos) : "",
      opm: detail.opmGroups.length > 0 ? String(detail.opmGroups.length) : "",
      otdr: detail.otdrFiles.length > 0 ? String(detail.otdrFiles.length) : "",
      kml:
        (detail.kmlPlanFiles?.length ?? 0) + detail.kmlFiles.length > 0
          ? String((detail.kmlPlanFiles?.length ?? 0) + detail.kmlFiles.length)
          : "",
      mancore: detail.mancoreFiles.length > 0 ? String(detail.mancoreFiles.length) : "",
      boq: detail.boqRows.length > 0 ? String(detail.boqRows.length) : "",
      "form-opm": detail.formOpmFiles.length > 0 ? String(detail.formOpmFiles.length) : "",
      abd: detail.abdFiles.length > 0 ? String(detail.abdFiles.length) : "",
      "nde-ut": detail.ndeUtFiles.length > 0 ? String(detail.ndeUtFiles.length) : "",
      "evident-ut": evidentUtPhotos > 0 ? String(evidentUtPhotos) : "",
    } as Record<string, string>;
  }, [detail]);

  const activeMenuItem = useMemo(
    () => allMenuItems.find((item) => item.value === activeTab) ?? allMenuItems[0],
    [allMenuItems, activeTab]
  );

  const resolvedInfoEvidenceHeader = useMemo<LopEvidenceHeaderConfig>(
    () =>
      detail.infoEvidenceHeader ?? {
        mode: detail.opmConfig?.headerMode === "custom" ? "custom" : "tif",
        customRows: detail.opmConfig?.headerCustomRows ?? [],
        extraFields: detail.opmConfig?.headerExtraFields ?? [],
      },
    [detail.infoEvidenceHeader, detail.opmConfig]
  );

  async function saveSectionHeader(
    sectionKey: string,
    next: LopSectionEvidenceHeaderConfig
  ) {
    await saveDetailPatch({
      evidenceSectionHeaders: {
        ...(detail.evidenceSectionHeaders ?? {}),
        [sectionKey]: next,
      },
    });
  }

  function renderSectionHeader(sectionKey: string, sectionTitle: string) {
    return (
      <LopSectionEvidenceHeaderCard
        sectionTitle={sectionTitle}
        lop={lop!}
        sp={sp}
        kontrak={kontrak}
        suratPesanans={data.suratPesanans}
        kontraks={data.kontraks}
        infoHeader={resolvedInfoEvidenceHeader}
        sectionHeader={detail.evidenceSectionHeaders?.[sectionKey]}
        onSaveSectionHeader={(next) => saveSectionHeader(sectionKey, next)}
        onOpenInfoEvidence={() => setActiveTab("info-evidence")}
      />
    );
  }

  function handleSelectTab(nextTab: string) {
    const resolved = nextTab === "evident" ? "evident-pekerjaan" : nextTab;
    setActiveTab(resolved);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", resolved);
      window.history.replaceState(null, "", url.toString());
    }
  }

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
      <div className="space-y-3.5">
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
    <div className="space-y-3.5">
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
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">
                {lop.name}
              </h1>
              {detailLoading && (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
              )}
            </div>
            {(stoObj?.code || lop.sto || district?.name || lop.area || sp?.noSp) && (
              <p className="truncate text-xs text-muted-foreground">
                {[stoObj?.code || lop.sto, district?.name || lop.area, sp?.noSp]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={() => setEditOpen(true)}>
          <Pencil className="mr-1.5 h-3.5 w-3.5" />
          Edit Lokasi
        </Button>
      </div>

      {/* Pemilih Bagian (Mobile / Layar Sempit) */}
      <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2 lg:hidden">
        <span className="shrink-0 text-xs font-medium text-muted-foreground">
          Bagian
        </span>
        <div className="min-w-0 flex-1">
          <Select
            value={activeTab}
            onValueChange={(v) => setActiveTab(String(v || "detail-lokasi"))}
          >
            <SelectTrigger className="h-9 w-full text-[10pt]">
              <SelectValue placeholder="Pilih Bagian">
                {activeMenuItem.label}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {menuGroups.map((group) => (
                <SelectGroup key={group.title}>
                  <SelectLabel>{group.title}</SelectLabel>
                  {group.items.map((item) => {
                    const countBadge = menuBadges[item.value];
                    return (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                        {countBadge ? ` (${countBadge})` : ""}
                      </SelectItem>
                    );
                  })}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Side-Menu Desktop + Panel Konten */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside
          aria-label="Menu Bagian Detail LOP"
          className="hidden w-60 shrink-0 rounded-xl border bg-card p-2 shadow-xs lg:sticky lg:top-6 lg:block"
        >
          <nav className="space-y-3">
            {menuGroups.map((group) => (
              <div key={group.title} className="space-y-0.5">
                <p className="px-2.5 pt-1 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.value;
                  const countBadge = menuBadges[item.value];
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setActiveTab(item.value)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[10pt] transition-colors",
                        isActive
                          ? "bg-primary/10 font-semibold text-primary"
                          : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {countBadge && (
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
                            isActive
                              ? "bg-primary/15 text-primary"
                              : "bg-muted text-muted-foreground"
                          )}
                        >
                          {countBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="min-w-0 flex-1 space-y-4"
        >
          <TabsContent value="detail-lokasi" className="mt-0">
          <LopDetailLocationTab
            lop={lop}
            sp={sp}
            kontrak={kontrak}
            district={district}
            districts={data.districts}
            stos={data.stos}
            tipeOrders={data.tipeOrders ?? []}
            ptTypes={data.ptTypes ?? []}
            tematiks={data.tematiks ?? []}
            milestoneTowers={data.milestoneTowers ?? []}
            kategoriTowers={data.kategoriTowers ?? []}
            stoObj={stoObj}
            mandor={mandor}
            pelaksanaObj={pelaksanaObj}
            personels={data.personels}
            penandatangans={data.penandatangans}
            detail={detail}
            savingLop={savingLop}
            onUpdateLop={handleUpdateLop}
            onSaveDetailPatch={saveDetailPatch}
          />
        </TabsContent>

        <TabsContent value="info-evidence" className="mt-0">
          <LopInfoEvidenceTab
            lop={lop}
            sp={sp}
            kontrak={kontrak}
            suratPesanans={data.suratPesanans}
            kontraks={data.kontraks}
            infoHeader={resolvedInfoEvidenceHeader}
            onSaveInfoHeader={(infoEvidenceHeader) =>
              saveDetailPatch({ infoEvidenceHeader })
            }
          />
        </TabsContent>

        <TabsContent value="survei" className="mt-0 space-y-3">
          {renderSectionHeader("survei", "Survei")}
          <LopSurveiTab
            lopId={lop.id}
            lopName={lop.name}
            kontrak={kontrak}
            kontraks={data.kontraks}
            designators={data.designators}
            detail={detail}
            onSaveDetailPatch={saveDetailPatch}
            onSaveBoqRows={handleSaveBoqRows}
          />
        </TabsContent>

        <TabsContent value="checklist" className="mt-0">
          <LopChecklistTab detail={detail} onSelectTab={handleSelectTab} />
        </TabsContent>

        <TabsContent value="commcase" className="mt-0">
          <LopCommcaseTab
            lopId={lop.id}
            commcaseItems={detail.commcaseItems ?? []}
            onSaveCommcaseItems={(commcaseItems) =>
              saveDetailPatch({ commcaseItems })
            }
          />
        </TabsContent>

        <TabsContent value="timeline" className="mt-0">
          <LopTimelineTab
            lopId={lop.id}
            lopName={lop.name}
            tasks={detail.timelineTasks ?? []}
            onSaveTasks={(timelineTasks) =>
              saveDetailPatch({ timelineTasks })
            }
          />
        </TabsContent>

        <TabsContent value="evident-pekerjaan" className="mt-0 space-y-3">
          {renderSectionHeader("evident-pekerjaan", "Evidence Pekerjaan")}
          <LopEvidentPekerjaanTab
            lopId={lop.id}
            pekerjaanTasks={detail.evidentPekerjaanTasks}
            onSavePekerjaanTasks={(evidentPekerjaanTasks) =>
              saveDetailPatch({ evidentPekerjaanTasks })
            }
          />
        </TabsContent>

        <TabsContent value="evident-pasca" className="mt-0 space-y-3">
          {renderSectionHeader("evident-pasca", "Evidence Pasca Pekerjaan")}
          <LopEvidentPascaTab
            lopId={lop.id}
            pascaShowGps={detail.evidentPascaShowGps}
            pascaGridCols={detail.evidentPascaGridCols}
            pascaGridRows={detail.evidentPascaGridRows}
            pascaGroups={detail.evidentPascaGroups}
            onSavePasca={(patch) => saveDetailPatch(patch)}
          />
        </TabsContent>

        <TabsContent value="opm" className="mt-0 space-y-3">
          {renderSectionHeader("opm", "OPM")}
          <LopOpmTab
            lop={lop}
            opmConfig={detail.opmConfig}
            opmGroups={detail.opmGroups}
            onSaveOpm={(opmConfig, opmGroups) =>
              saveDetailPatch({ opmConfig, opmGroups })
            }
          />
        </TabsContent>

        {GALLERY_TAB_CONFIGS.map((cfg) => {
          const hasEvidenceHeader =
            cfg.value === "otdr" || cfg.value === "kml" || cfg.value === "mancore";
          return (
            <TabsContent
              key={cfg.value}
              value={cfg.value}
              className={hasEvidenceHeader ? "mt-0 space-y-3" : "mt-0"}
            >
              {hasEvidenceHeader && renderSectionHeader(cfg.value, cfg.title)}
              {cfg.value === "kml" && (
                <LopAssetGallery
                  lopId={lop.id}
                  bucket="kml-plan"
                  title="KML Plan (BA Survei — Bagian Atas)"
                  description="Unggah foto/screenshot jalur KML Plan untuk BA Survei (lebar 18 cm, tampil di atas KML Survei)."
                  emptyText='Belum ada foto KML Plan. Klik "Unggah File".'
                  accept={cfg.accept}
                  assets={detail.kmlPlanFiles ?? []}
                  onAssetsChange={(assets) => saveDetailPatch({ kmlPlanFiles: assets })}
                />
              )}
              <LopAssetGallery
                lopId={lop.id}
                bucket={cfg.bucket}
                title={cfg.value === "kml" ? "KML Survei / Uji Terima" : cfg.title}
                description={cfg.description}
                emptyText={cfg.emptyText}
                accept={cfg.accept}
                assets={detail[cfg.key]}
                onAssetsChange={(assets) => saveDetailPatch({ [cfg.key]: assets })}
              />
            </TabsContent>
          );
        })}

        <TabsContent value="boq" className="mt-0 space-y-3">
          {renderSectionHeader("boq", "BOQ")}
          <LopBoqTab
            lopId={lop.id}
            lopName={lop.name}
            idIhld={lop.idIhld}
            kontrak={kontrak}
            kontraks={data.kontraks}
            boqKontrakId={detail.boqKontrakId}
            onChangeBoqKontrakId={(nextId) => void saveDetailPatch({ boqKontrakId: nextId })}
            designators={data.designators}
            boqRows={detail.boqRows}
            boqAttachments={detail.boqAttachments}
            commcaseItems={detail.commcaseItems ?? []}
            boqSummaryConfig={detail.boqSummaryConfig}
            onSaveBoqRows={handleSaveBoqRows}
            onSaveBoqAttachments={(assets) => saveDetailPatch({ boqAttachments: assets })}
            onSaveBoqSummaryConfig={(boqSummaryConfig) =>
              saveDetailPatch({ boqSummaryConfig })
            }
            onOpenCommcase={() => setActiveTab("commcase")}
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
      </div>

      <LopFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        editLop={lop}
        personels={data.personels}
        suratPesanans={data.suratPesanans}
        kontraks={data.kontraks}
        districts={data.districts}
        stos={data.stos}
        mandors={data.mandors}
        pelaksanas={data.pelaksanas}
        onSave={async (item, id) => {
          await saveEntity("lops", item, id, () => setEditOpen(false));
        }}
      />
    </div>
  );
}
