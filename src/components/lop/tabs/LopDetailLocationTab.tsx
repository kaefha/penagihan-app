"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, FilePlus2, History, ListChecks, Loader2, Pencil, Save, Trash2 } from "lucide-react";
import type {
  LopDateChangeLog,
  LopDocReadiness,
  LopGeneratedDoc,
  LopProjectDetail,
  MasterDistrict,
  MasterKategoriTower,
  MasterKontrak,
  MasterLop,
  MasterMandor,
  MasterMilestoneTower,
  MasterPelaksana,
  MasterPenandatangan,
  MasterPersonel,
  MasterPtType,
  MasterSto,
  MasterSuratPesanan,
  MasterTematik,
  MasterTipeOrder,
  VerificationStageStatus,
} from "@/types/opname";
import { useWorkspace } from "@/components/workspace/WorkspaceProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatRp } from "@/components/master-data/master-helpers";
import { computeBoqTotals } from "../boq-io";
import {
  DOC_READINESS_ITEMS,
  getVerificationBadgeClass,
  LOP_KENDALA_OPTIONS,
  LOP_MILESTONE_GROUPS,
} from "../lop-helpers";
import { LopTokenOverridesCard } from "./LopTokenOverridesCard";

function formatTanggalIndo(raw?: string): string {
  if (!raw) return "-";
  const parsed = new Date(`${raw.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function diffDaysFromIso(iso?: string): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.floor((Date.now() - ms) / 86_400_000));
}

function diffDaysBetweenDates(startDate?: string, endDate?: string): number | null {
  if (!startDate || !endDate) return null;
  const s = Date.parse(`${startDate.slice(0, 10)}T00:00:00`);
  const e = Date.parse(`${endDate.slice(0, 10)}T00:00:00`);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
  return Math.round((e - s) / 86_400_000);
}

const VERIF_OPTION_LABELS: Record<VerificationStageStatus, string> = {
  menunggu: "Menunggu verifikasi",
  disetujui: "Disetujui",
  revisi: "Perlu revisi",
};

interface LopDetailLocationTabProps {
  lop: MasterLop;
  sp: MasterSuratPesanan | null;
  kontrak: MasterKontrak | null;
  district?: MasterDistrict | null;
  districts?: MasterDistrict[];
  stos?: MasterSto[];
  tipeOrders?: MasterTipeOrder[];
  ptTypes?: MasterPtType[];
  tematiks?: MasterTematik[];
  milestoneTowers?: MasterMilestoneTower[];
  kategoriTowers?: MasterKategoriTower[];
  stoObj?: MasterSto | null;
  mandor?: MasterMandor | null;
  pelaksanaObj?: MasterPelaksana | null;
  personels: MasterPersonel[];
  penandatangans: MasterPenandatangan[];
  detail: LopProjectDetail;
  savingLop: boolean;
  onUpdateLop: (patch: Partial<MasterLop>) => Promise<void>;
  onSaveDetailPatch?: (patch: Partial<LopProjectDetail>) => Promise<void>;
}

/**
 * Tab 1 (Detail Lokasi): Kop dokumen, data lokasi, nilai BOQ aktual, penandatangan sinkron, verifikasi 2 tahap, kesiapan & daftar dokumen.
 */
export function LopDetailLocationTab({
  lop,
  sp,
  kontrak,
  district,
  districts = [],
  stos = [],
  tipeOrders = [],
  ptTypes = [],
  tematiks = [],
  milestoneTowers = [],
  kategoriTowers = [],
  stoObj,
  mandor,
  pelaksanaObj,
  personels,
  penandatangans,
  detail,
  savingLop,
  onUpdateLop,
  onSaveDetailPatch,
}: LopDetailLocationTabProps) {
  const resolvedDistrict = district?.name || lop.area || "-";
  const resolvedSto = stoObj
    ? stoObj.name && stoObj.name !== stoObj.code
      ? `${stoObj.code} (${stoObj.name})`
      : stoObj.code
    : lop.sto || "-";
  const resolvedPelaksana = pelaksanaObj?.name || lop.pelaksana || "PT Mitra Akses Insani";
  const resolvedMandor = mandor?.name || lop.subcon || "-";
  const personelMap = useMemo(
    () => new Map(personels.map((p) => [p.id, p])),
    [personels]
  );

  const boqTotals = useMemo(() => computeBoqTotals(detail.boqRows), [detail.boqRows]);
  const nilaiAwalDrm = useMemo(
    () =>
      Math.round(
        detail.boqRows.reduce(
          (sum, r) =>
            sum +
            Number(r.drm || 0) *
              (Number(r.hargaMaterial || 0) + Number(r.hargaJasa || 0)),
          0
        )
      ),
    [detail.boqRows]
  );
  const nilaiCommcase = useMemo(
    () =>
      Math.round(
        (detail.commcaseItems ?? []).reduce(
          (sum, item) => sum + Number(item.nominal || 0),
          0
        )
      ),
    [detail.commcaseItems]
  );

  const { activeWorkspace } = useWorkspace();
  const projectType = activeWorkspace?.projectType === "MBB" ? "MBB" : "FBB";

  const [site, setSite] = useState(lop.site ?? "");
  const [namaSite, setNamaSite] = useState(lop.namaSite ?? "");
  const [idIhld, setIdIhld] = useState(lop.idIhld ?? "");
  const [regionVal, setRegionVal] = useState(lop.region ?? "");
  const [stoId, setStoId] = useState(lop.stoId ?? "");
  const [tipeOrderId, setTipeOrderId] = useState(lop.tipeOrderId ?? "");
  const [ptTypeId, setPtTypeId] = useState(lop.ptTypeId ?? "");
  const [tematikId, setTematikId] = useState(lop.tematikId ?? "");
  const [districtId, setDistrictId] = useState(lop.districtId ?? "");
  const [nimOrder, setNimOrder] = useState(lop.nimOrder ?? "");
  const [catuanFo, setCatuanFo] = useState(lop.catuanFo ?? "");
  const [tematik, setTematik] = useState(lop.tematik ?? "");
  const [batch, setBatch] = useState(lop.batch ?? "");
  const [tanggalWo, setTanggalWo] = useState(lop.tanggalWo ?? "");
  const [jarakAwal, setJarakAwal] = useState(lop.jarakAwal ?? "");
  const [catuanAwal, setCatuanAwal] = useState(lop.catuanAwal ?? "");

  // FBB fields
  const [planGoLive, setPlanGoLive] = useState(lop.planGoLive ?? "");
  const [realGoLive, setRealGoLive] = useState(lop.realGoLive ?? "");
  const [keterangan, setKeterangan] = useState(lop.keterangan ?? "");
  const [portPlan, setPortPlan] = useState(lop.portPlan ?? "");
  const [portReal, setPortReal] = useState(lop.portReal ?? "");
  const [planK12, setPlanK12] = useState(lop.planK12 ?? "");
  const [planK24, setPlanK24] = useState(lop.planK24 ?? "");
  const [planK48, setPlanK48] = useState(lop.planK48 ?? "");

  // MBB date change modal + Detil Progress modal
  const [dateChangeModal, setDateChangeModal] = useState<{
    field: "targetDate" | "rfsDate";
    label: string;
    nextDate: string;
    reason: string;
  } | null>(null);
  const [dateLogViewField, setDateLogViewField] = useState<
    "targetDate" | "rfsDate" | null
  >(null);
  const [detilProgressOpen, setDetilProgressOpen] = useState(false);
  const [targetAanwijzing, setTargetAanwijzing] = useState(
    lop.detailProgress?.targetAanwijzing ?? ""
  );
  const [permitSite, setPermitSite] = useState<"OK" | "NOK" | "">(
    lop.detailProgress?.permitSite ?? ""
  );
  const [keteranganDetil, setKeteranganDetil] = useState(
    lop.detailProgress?.keteranganDetil ?? ""
  );

  const [kendalaOpen, setKendalaOpen] = useState(false);
  const [draftKendala, setDraftKendala] = useState<string[]>(
    lop.kendalaList ?? []
  );

  const [prevSyncKey, setPrevSyncKey] = useState(
    `${lop.id}|${lop.site ?? ""}|${lop.namaSite ?? ""}|${lop.idIhld ?? ""}|${lop.region ?? ""}|${lop.stoId ?? ""}|${lop.tipeOrderId ?? ""}|${lop.ptTypeId ?? ""}|${lop.tematikId ?? ""}|${lop.districtId ?? ""}|${lop.nimOrder ?? ""}|${lop.catuanFo ?? ""}|${lop.tematik ?? ""}|${lop.batch ?? ""}|${lop.tanggalWo ?? ""}|${lop.jarakAwal ?? ""}|${lop.catuanAwal ?? ""}|${lop.planGoLive ?? ""}|${lop.realGoLive ?? ""}|${lop.keterangan ?? ""}|${lop.portPlan ?? ""}|${lop.portReal ?? ""}|${lop.planK12 ?? ""}|${lop.planK24 ?? ""}|${lop.planK48 ?? ""}`
  );
  const nextSyncKey = `${lop.id}|${lop.site ?? ""}|${lop.namaSite ?? ""}|${lop.idIhld ?? ""}|${lop.region ?? ""}|${lop.stoId ?? ""}|${lop.tipeOrderId ?? ""}|${lop.ptTypeId ?? ""}|${lop.tematikId ?? ""}|${lop.districtId ?? ""}|${lop.nimOrder ?? ""}|${lop.catuanFo ?? ""}|${lop.tematik ?? ""}|${lop.batch ?? ""}|${lop.tanggalWo ?? ""}|${lop.jarakAwal ?? ""}|${lop.catuanAwal ?? ""}|${lop.planGoLive ?? ""}|${lop.realGoLive ?? ""}|${lop.keterangan ?? ""}|${lop.portPlan ?? ""}|${lop.portReal ?? ""}|${lop.planK12 ?? ""}|${lop.planK24 ?? ""}|${lop.planK48 ?? ""}`;
  if (nextSyncKey !== prevSyncKey) {
    setPrevSyncKey(nextSyncKey);
    setSite(lop.site ?? "");
    setNamaSite(lop.namaSite ?? "");
    setIdIhld(lop.idIhld ?? "");
    setRegionVal(lop.region ?? "");
    setStoId(lop.stoId ?? "");
    setTipeOrderId(lop.tipeOrderId ?? "");
    setPtTypeId(lop.ptTypeId ?? "");
    setTematikId(lop.tematikId ?? "");
    setDistrictId(lop.districtId ?? "");
    setNimOrder(lop.nimOrder ?? "");
    setCatuanFo(lop.catuanFo ?? "");
    setTematik(lop.tematik ?? "");
    setBatch(lop.batch ?? "");
    setTanggalWo(lop.tanggalWo ?? "");
    setJarakAwal(lop.jarakAwal ?? "");
    setCatuanAwal(lop.catuanAwal ?? "");
    setPlanGoLive(lop.planGoLive ?? "");
    setRealGoLive(lop.realGoLive ?? "");
    setKeterangan(lop.keterangan ?? "");
    setPortPlan(lop.portPlan ?? "");
    setPortReal(lop.portReal ?? "");
    setPlanK12(lop.planK12 ?? "");
    setPlanK24(lop.planK24 ?? "");
    setPlanK48(lop.planK48 ?? "");
    setTargetAanwijzing(lop.detailProgress?.targetAanwijzing ?? "");
    setPermitSite(lop.detailProgress?.permitSite ?? "");
    setKeteranganDetil(lop.detailProgress?.keteranganDetil ?? "");
  }

  const activeMilestoneGroup = useMemo(
    () =>
      LOP_MILESTONE_GROUPS.find((g) => g.value === (lop.milestoneMain || "")) ??
      null,
    [lop.milestoneMain]
  );

  const umurStatusHari = diffDaysFromIso(lop.statusUpdatedAt);
  const umurSubStatusHari = diffDaysFromIso(lop.subStatusUpdatedAt);
  const durasiGoLiveHari = diffDaysBetweenDates(planGoLive, realGoLive);

  const progressDesignatorRows = useMemo(
    () =>
      detail.boqRows.filter((row) =>
        /galian|kabel|tiang/i.test(`${row.code} ${row.uraian}`)
      ),
    [detail.boqRows]
  );

  async function handleSaveSiteInfo(e: React.FormEvent) {
    e.preventDefault();
    await onUpdateLop({
      site: site.trim(),
      namaSite: namaSite.trim(),
      idIhld: idIhld.trim(),
      region: regionVal.trim(),
      stoId,
      tipeOrderId,
      ptTypeId,
      tematikId,
      districtId,
      nimOrder: nimOrder.trim(),
      catuanFo: catuanFo.trim(),
      tematik: tematik.trim(),
      batch: batch.trim(),
      tanggalWo: tanggalWo.trim(),
      jarakAwal: jarakAwal.trim(),
      catuanAwal: catuanAwal.trim(),
      planGoLive: planGoLive.trim(),
      realGoLive: realGoLive.trim(),
      keterangan: keterangan.trim(),
      portPlan: portPlan.trim(),
      portReal: portReal.trim(),
      planK12: planK12.trim(),
      planK24: planK24.trim(),
      planK48: planK48.trim(),
    });
  }

  const signerStates = useMemo(() => {
    return penandatangans.map((slot) => {
      const overrideVal = lop.signers?.[slot.id];
      const effectiveId =
        overrideVal === "__NONE__"
          ? ""
          : overrideVal || slot.defaultPersonelId || "";
      const personel = effectiveId ? (personelMap.get(effectiveId) ?? null) : null;
      return {
        slot,
        overrideVal,
        effectiveId,
        personel,
      };
    });
  }, [penandatangans, lop.signers, personelMap]);

  const filledSignersCount = signerStates.filter((s) => Boolean(s.personel)).length;
  const generatedDocs = lop.generatedDocs ?? [];

  async function handleSignerChange(slotId: string, nextValue: string) {
    const nextSigners: Record<string, string> = { ...(lop.signers ?? {}) };
    if (nextValue === "__DEFAULT__") {
      delete nextSigners[slotId];
    } else {
      nextSigners[slotId] = nextValue;
    }
    await onUpdateLop({ signers: nextSigners });
  }

  async function handleToggleReadiness(key: keyof LopDocReadiness, checked: boolean) {
    const current: LopDocReadiness = {
      survei: Boolean(lop.docReadiness?.survei),
      commissioning: Boolean(lop.docReadiness?.commissioning),
      ujiTerima: Boolean(lop.docReadiness?.ujiTerima),
      abd: Boolean(lop.docReadiness?.abd),
    };
    await onUpdateLop({
      docReadiness: {
        ...current,
        [key]: checked,
      },
    });
  }

  async function handleCreateDraftDoc(docType: "LACT" | "BAUT") {
    const existingSameType = generatedDocs.filter((d) => d.type === docType);
    const nextVersion = existingSameType.length + 1;
    const nowLabel = new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());

    const created: LopGeneratedDoc = {
      id: `doc-${docType.toLowerCase()}-${Date.now()}`,
      type: docType,
      status: "DRAFT",
      version: nextVersion,
      templateName:
        docType === "BAUT"
          ? `BAUT-versi2.docx v${nextVersion}`
          : `LACT-Rev form (2)-ok.docx v${nextVersion}`,
      generatedAt: nowLabel,
    };

    await onUpdateLop({ generatedDocs: [created, ...generatedDocs] });
  }

  async function handleToggleDocStatus(docId: string) {
    const updated = generatedDocs.map((d) =>
      d.id === docId
        ? { ...d, status: d.status === "DRAFT" ? ("FINAL" as const) : ("DRAFT" as const) }
        : d
    );
    await onUpdateLop({ generatedDocs: updated });
  }

  async function handleDeleteDoc(docId: string) {
    const updated = generatedDocs.filter((d) => d.id !== docId);
    await onUpdateLop({ generatedDocs: updated });
  }

  const lactReady =
    Boolean(lop.docReadiness?.survei && lop.docReadiness?.commissioning);
  const bautReady =
    Boolean(lop.docReadiness?.ujiTerima && lop.docReadiness?.abd);

  const wStatus: VerificationStageStatus = lop.verifWaspang ?? "menunggu";
  const aStatus: VerificationStageStatus = lop.verifAdmin ?? "menunggu";

  return (
    <div className="space-y-3">
      {/* Pratinjau Kop Dokumen */}
      <Card>
        <CardContent className="space-y-2">
          <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Pratinjau Kop Dokumen
          </p>
          <div className="grid gap-x-8 gap-y-1.5 text-xs sm:grid-cols-2">
            <div className="space-y-1">
              <p>
                <span className="text-muted-foreground">Proyek: </span>
                <span className="font-medium">{sp?.pekerjaan || "-"}</span>
              </p>
              <p>
                <span className="text-muted-foreground">No SP: </span>
                <span className="font-medium">
                  {sp ? `${sp.noSp}, Tanggal ${formatTanggalIndo(sp.tanggalSp)}` : "-"}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">Lokasi: </span>
                <span className="font-semibold">{lop.name}</span>
              </p>
            </div>
            <div className="space-y-1">
              <p>
                <span className="text-muted-foreground">Kontrak: </span>
                <span className="font-medium">
                  {kontrak
                    ? `${kontrak.noKhs}, Tanggal ${formatTanggalIndo(kontrak.tanggal)}`
                    : "-"}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">District: </span>
                <span className="font-medium">{resolvedDistrict}</span>
              </p>
              <p>
                <span className="text-muted-foreground">Pelaksana: </span>
                <span className="font-medium">{resolvedPelaksana}</span>
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Status Milestone & Kendala */}
      <Card>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                {projectType === "FBB"
                  ? "Status, Umur & Go Live (FBB)"
                  : "Status Milestone, Tower & Target (MBB)"}
              </p>
              <Badge variant="outline" className="text-[10px]">
                {projectType}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              {projectType === "MBB" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setDetilProgressOpen(true)}
                >
                  <ListChecks className="mr-1.5 h-3.5 w-3.5" />
                  Detil Progress
                </Button>
              )}
              {savingLop && (
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Menyimpan...
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">
                  {projectType === "FBB" ? "Status" : "Milestone"}
                </Label>
                {projectType === "FBB" && (
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    Umur:{" "}
                    <strong className="text-foreground">
                      {umurStatusHari !== null ? `${umurStatusHari} hari` : "-"}
                    </strong>
                  </span>
                )}
              </div>
              <Select
                value={lop.milestoneMain || "__NONE__"}
                onValueChange={(val) => {
                  const nextMain = val === "__NONE__" ? "" : String(val || "");
                  const group = LOP_MILESTONE_GROUPS.find(
                    (g) => g.value === nextMain
                  );
                  const nextSub =
                    group && group.subOptions.length > 0
                      ? group.subOptions[0]
                      : "";
                  void onUpdateLop({
                    milestoneMain: nextMain,
                    milestoneSub: nextSub,
                  });
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {lop.milestoneMain || "-"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">-</SelectItem>
                  {LOP_MILESTONE_GROUPS.map((g) => (
                    <SelectItem key={g.value} value={g.value}>
                      {g.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs">
                  {projectType === "FBB" ? "Sub Status" : "Sub Milestone"}
                </Label>
                {projectType === "FBB" && (
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    Umur:{" "}
                    <strong className="text-foreground">
                      {umurSubStatusHari !== null ? `${umurSubStatusHari} hari` : "-"}
                    </strong>
                  </span>
                )}
              </div>
              <Select
                value={lop.milestoneSub || "__NONE__"}
                disabled={
                  !activeMilestoneGroup ||
                  activeMilestoneGroup.subOptions.length === 0
                }
                onValueChange={(val) => {
                  const nextSub = val === "__NONE__" ? "" : String(val || "");
                  void onUpdateLop({ milestoneSub: nextSub });
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {lop.milestoneSub || "-"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">-</SelectItem>
                  {(activeMilestoneGroup?.subOptions ?? []).map((sub) => (
                    <SelectItem key={sub} value={sub}>
                      {sub}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Kendala</Label>
              <Popover
                open={kendalaOpen}
                onOpenChange={(open) => {
                  if (open) setDraftKendala(lop.kendalaList ?? []);
                  setKendalaOpen(open);
                }}
              >
                <PopoverTrigger
                  render={
                    <button
                      type="button"
                      className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-3 text-left text-sm transition-colors hover:bg-muted/40"
                    />
                  }
                >
                  <span className="truncate">
                    {(lop.kendalaList?.length ?? 0) > 0
                      ? `${lop.kendalaList!.length} kendala dipilih`
                      : "-"}
                  </span>
                  <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </PopoverTrigger>
                <PopoverContent align="end" className="w-72 p-2.5">
                  <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                    {LOP_KENDALA_OPTIONS.map((opt) => {
                      const checked = draftKendala.includes(opt);
                      return (
                        <label
                          key={opt}
                          className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted/50"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(v) =>
                              setDraftKendala((prev) =>
                                v
                                  ? Array.from(new Set([...prev, opt]))
                                  : prev.filter((x) => x !== opt)
                              )
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                  <div className="mt-2.5 flex items-center justify-end gap-1.5 border-t pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setKendalaOpen(false)}
                    >
                      Batal
                    </Button>
                    <Button
                      type="button"
                      onClick={() => {
                        setKendalaOpen(false);
                        void onUpdateLop({ kendalaList: draftKendala });
                      }}
                    >
                      Simpan
                    </Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {(lop.kendalaList?.length ?? 0) > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {lop.kendalaList!.map((item) => (
                <Badge key={item} variant="secondary" className="text-[11px]">
                  {item}
                </Badge>
              ))}
            </div>
          )}

          {projectType === "FBB" ? (
            <div className="grid gap-3 border-t pt-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="lop-plan-golive" className="text-xs">
                  Plan Go Live
                </Label>
                <Input
                  id="lop-plan-golive"
                  type="date"
                  value={planGoLive}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPlanGoLive(val);
                    void onUpdateLop({ planGoLive: val });
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lop-real-golive" className="text-xs">
                  Real Go Live
                </Label>
                <Input
                  id="lop-real-golive"
                  type="date"
                  value={realGoLive}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRealGoLive(val);
                    void onUpdateLop({ realGoLive: val });
                  }}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Durasi Go Live</Label>
                <div className="flex h-9 items-center rounded-lg border bg-muted/30 px-3 text-sm font-medium tabular-nums">
                  {durasiGoLiveHari !== null
                    ? `${durasiGoLiveHari > 0 ? `+${durasiGoLiveHari}` : durasiGoLiveHari} hari`
                    : "-"}
                </div>
              </div>
              <div className="space-y-1.5 md:col-span-3">
                <Label htmlFor="lop-keterangan" className="text-xs">
                  Keterangan
                </Label>
                <Textarea
                  id="lop-keterangan"
                  rows={2}
                  value={keterangan}
                  onChange={(e) => setKeterangan(e.target.value)}
                  onBlur={() => {
                    if (keterangan.trim() !== (lop.keterangan ?? "")) {
                      void onUpdateLop({ keterangan: keterangan.trim() });
                    }
                  }}
                  placeholder="Catatan progres / keterangan FBB..."
                />
              </div>
            </div>
          ) : (
            <div className="grid gap-3 border-t pt-3 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs">Milestone Tower</Label>
                  <Link
                    href="/master-data/milestone-tower"
                    className="text-[11px] text-primary hover:underline"
                  >
                    Kelola
                  </Link>
                </div>
                <Select
                  value={lop.milestoneTowerId || "__NONE__"}
                  onValueChange={(v) =>
                    void onUpdateLop({
                      milestoneTowerId: v === "__NONE__" ? "" : String(v || ""),
                    })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {lop.milestoneTowerId
                        ? (milestoneTowers.find((m) => m.id === lop.milestoneTowerId)
                            ?.name ?? "-")
                        : "-"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__NONE__">-</SelectItem>
                    {milestoneTowers.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs">Kategori Tower</Label>
                  <Link
                    href="/master-data/kategori-tower"
                    className="text-[11px] text-primary hover:underline"
                  >
                    Kelola
                  </Link>
                </div>
                <Select
                  value={lop.kategoriTowerId || "__NONE__"}
                  onValueChange={(v) =>
                    void onUpdateLop({
                      kategoriTowerId: v === "__NONE__" ? "" : String(v || ""),
                    })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {lop.kategoriTowerId
                        ? (kategoriTowers.find((k) => k.id === lop.kategoriTowerId)
                            ?.name ?? "-")
                        : "-"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__NONE__">-</SelectItem>
                    {kategoriTowers.map((k) => (
                      <SelectItem key={k.id} value={k.id}>
                        {k.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lop-mbb-target" className="text-xs">
                  Target
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id="lop-mbb-target"
                    type="date"
                    value={lop.targetDate ?? ""}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      if (nextVal === (lop.targetDate ?? "")) return;
                      if (!(lop.targetDate ?? "")) {
                        void onUpdateLop({ targetDate: nextVal });
                      } else {
                        setDateChangeModal({
                          field: "targetDate",
                          label: "Target",
                          nextDate: nextVal,
                          reason: "",
                        });
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    title="Lihat log perubahan Target"
                    onClick={() => setDateLogViewField("targetDate")}
                  >
                    <History className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lop-mbb-rfs" className="text-xs">
                  RFS
                </Label>
                <div className="flex items-center gap-1.5">
                  <Input
                    id="lop-mbb-rfs"
                    type="date"
                    value={lop.rfsDate ?? ""}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      if (nextVal === (lop.rfsDate ?? "")) return;
                      if (!(lop.rfsDate ?? "")) {
                        void onUpdateLop({ rfsDate: nextVal });
                      } else {
                        setDateChangeModal({
                          field: "rfsDate",
                          label: "RFS",
                          nextDate: nextVal,
                          reason: "",
                        });
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    title="Lihat log perubahan RFS"
                    onClick={() => setDateLogViewField("rfsDate")}
                  >
                    <History className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bento Grid: Data Lokasi & Site + SP / Mandor / Ringkasan Nilai */}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                Data Lokasi &amp; Site
              </p>
              <div className="flex items-center gap-2 text-[11px]">
                <Link
                  href="/master-data/sto"
                  className="text-primary hover:underline"
                >
                  Master STO
                </Link>
                <span className="text-muted-foreground">·</span>
                <Link
                  href="/master-data/district"
                  className="text-primary hover:underline"
                >
                  Master District
                </Link>
              </div>
            </div>

            <dl className="space-y-1.5 text-xs">
              {[
                ["ID IHLD", lop.idIhld || "-"],
                ["ZRMM", lop.zrmm || lop.name || "-"],
                ["District", resolvedDistrict],
                ["STO", resolvedSto],
                ["PID", lop.pid || "-"],
                ["WBS", lop.wbs || "-"],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="flex items-baseline justify-between gap-4 border-b border-border/50 pb-1 last:border-b-0 last:pb-0"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-mono text-xs font-medium">
                    {val}
                  </dd>
                </div>
              ))}
            </dl>

            <form
              onSubmit={handleSaveSiteInfo}
              className="space-y-2.5 border-t pt-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-muted-foreground uppercase">
                  Identitas &amp; Order ({projectType})
                </span>
                <Badge variant="outline" className="text-[10px]">
                  Project: {projectType}
                </Badge>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {projectType === "FBB" ? (
                  <>
                    <div className="space-y-1">
                      <Label htmlFor="lop-id-ihld" className="text-xs">
                        ID IHLD
                      </Label>
                      <Input
                        id="lop-id-ihld"
                        value={idIhld}
                        onChange={(e) => setIdIhld(e.target.value)}
                        placeholder="Masukkan ID IHLD..."
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Nama LOP</Label>
                      <Input value={lop.name} readOnly className="bg-muted/30" />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="lop-region" className="text-xs">
                        Regional
                      </Label>
                      <Input
                        id="lop-region"
                        value={regionVal}
                        onChange={(e) => setRegionVal(e.target.value)}
                        placeholder="Mis. SBU / SBT / SBS"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs">PT</Label>
                        <Link
                          href="/master-data/pt"
                          className="text-[11px] text-primary hover:underline"
                        >
                          Kelola
                        </Link>
                      </div>
                      <Select
                        value={ptTypeId || "__NONE__"}
                        onValueChange={(v) =>
                          setPtTypeId(v === "__NONE__" ? "" : String(v || ""))
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue>
                            {ptTypeId
                              ? (ptTypes.find((p) => p.id === ptTypeId)?.name ??
                                "Pilih PT")
                              : "Pilih PT"}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__NONE__">- Belum dipilih -</SelectItem>
                          {ptTypes.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <Label htmlFor="lop-site" className="text-xs">
                        Site ID
                      </Label>
                      <Input
                        id="lop-site"
                        value={site}
                        onChange={(e) => setSite(e.target.value)}
                        placeholder="Site ID / LOP ID..."
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="lop-nama-site" className="text-xs">
                        Nama Site
                      </Label>
                      <Input
                        id="lop-nama-site"
                        value={namaSite}
                        onChange={(e) => setNamaSite(e.target.value)}
                        placeholder="Nama Site..."
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="lop-region" className="text-xs">
                        Region
                      </Label>
                      <Input
                        id="lop-region"
                        value={regionVal}
                        onChange={(e) => setRegionVal(e.target.value)}
                        placeholder="Mis. SBU / SBT / SBS"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">STO</Label>
                      <Select
                        value={stoId || "__NONE__"}
                        onValueChange={(v) =>
                          setStoId(v === "__NONE__" ? "" : String(v || ""))
                        }
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue>
                            {stoId
                              ? (stos.find((s) => s.id === stoId)?.code ?? resolvedSto)
                              : resolvedSto}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__NONE__">- Belum dipilih -</SelectItem>
                          {stos.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.code}
                              {s.name && s.name !== s.code ? ` (${s.name})` : ""}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs">Tipe Order</Label>
                    <Link
                      href="/master-data/tipe-order"
                      className="text-[11px] text-primary hover:underline"
                    >
                      Kelola
                    </Link>
                  </div>
                  <Select
                    value={tipeOrderId || "__NONE__"}
                    onValueChange={(v) =>
                      setTipeOrderId(v === "__NONE__" ? "" : String(v || ""))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>
                        {tipeOrderId
                          ? (tipeOrders.find((t) => t.id === tipeOrderId)?.name ??
                            "Pilih Tipe Order")
                          : "Pilih Tipe Order"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">- Belum dipilih -</SelectItem>
                      {tipeOrders.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">
                    {projectType === "FBB" ? "Branch" : "District / Branch"}
                  </Label>
                  <Select
                    value={districtId || "__NONE__"}
                    onValueChange={(v) =>
                      setDistrictId(v === "__NONE__" ? "" : String(v || ""))
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue>
                        {districtId
                          ? (districts.find((d) => d.id === districtId)?.name ??
                            resolvedDistrict)
                          : resolvedDistrict}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">- Belum dipilih -</SelectItem>
                      {districts.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                          {d.region ? ` (${d.region})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="lop-nim-order" className="text-xs">
                    Nim Order
                  </Label>
                  <Input
                    id="lop-nim-order"
                    value={nimOrder}
                    onChange={(e) => setNimOrder(e.target.value)}
                    placeholder="Masukkan Nim Order..."
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="lop-catuan-fo" className="text-xs">
                    Catuan FO
                  </Label>
                  <Input
                    id="lop-catuan-fo"
                    value={catuanFo}
                    onChange={(e) => setCatuanFo(e.target.value)}
                    placeholder="Mis. ODC-MDN-FB / OLT..."
                  />
                </div>

                {projectType === "MBB" ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs">Tematik</Label>
                      <Link
                        href="/master-data/tematik"
                        className="text-[11px] text-primary hover:underline"
                      >
                        Kelola
                      </Link>
                    </div>
                    <Select
                      value={tematikId || "__NONE__"}
                      onValueChange={(v) =>
                        setTematikId(v === "__NONE__" ? "" : String(v || ""))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {tematikId
                            ? (tematiks.find((t) => t.id === tematikId)?.name ??
                              (tematik || "-"))
                            : tematik || "-"}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__NONE__">- Belum dipilih -</SelectItem>
                        {tematiks.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label htmlFor="lop-tematik" className="text-xs">
                      Tematik
                    </Label>
                    <Input
                      id="lop-tematik"
                      value={tematik}
                      onChange={(e) => setTematik(e.target.value)}
                      placeholder="Mis. PT3 / New Infra / FBB"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="lop-batch" className="text-xs">
                    Batch
                  </Label>
                  <Input
                    id="lop-batch"
                    value={batch}
                    onChange={(e) => setBatch(e.target.value)}
                    placeholder="Mis. Batch 1 / Q4"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lop-tanggal-wo" className="text-xs">
                    Tanggal WO
                  </Label>
                  <Input
                    id="lop-tanggal-wo"
                    type="date"
                    value={tanggalWo}
                    onChange={(e) => setTanggalWo(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lop-jarak-awal" className="text-xs">
                    Jarak Awal
                  </Label>
                  <Input
                    id="lop-jarak-awal"
                    value={jarakAwal}
                    onChange={(e) => setJarakAwal(e.target.value)}
                    placeholder="Mis. 1.250 m"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="lop-catuan-awal" className="text-xs">
                    Catuan Awal
                  </Label>
                  <Input
                    id="lop-catuan-awal"
                    value={catuanAwal}
                    onChange={(e) => setCatuanAwal(e.target.value)}
                    placeholder="Mis. ODC-MDN-FB / OLT..."
                  />
                </div>

                {projectType === "FBB" && (
                  <div className="space-y-2 border-t pt-2.5 sm:col-span-2">
                    <div className="text-[11px] font-medium text-muted-foreground uppercase">
                      Material (FBB)
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="space-y-1">
                        <Label htmlFor="lop-port-plan" className="text-xs">
                          Port Plan
                        </Label>
                        <Input
                          id="lop-port-plan"
                          value={portPlan}
                          onChange={(e) => setPortPlan(e.target.value)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="lop-port-real" className="text-xs">
                          Port Real
                        </Label>
                        <Input
                          id="lop-port-real"
                          value={portReal}
                          onChange={(e) => setPortReal(e.target.value)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="lop-plan-k12" className="text-xs">
                          Plan K12
                        </Label>
                        <Input
                          id="lop-plan-k12"
                          value={planK12}
                          onChange={(e) => setPlanK12(e.target.value)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="lop-plan-k24" className="text-xs">
                          Plan K24
                        </Label>
                        <Input
                          id="lop-plan-k24"
                          value={planK24}
                          onChange={(e) => setPlanK24(e.target.value)}
                          placeholder="0"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="lop-plan-k48" className="text-xs">
                          Plan K48
                        </Label>
                        <Input
                          id="lop-plan-k48"
                          value={planK48}
                          onChange={(e) => setPlanK48(e.target.value)}
                          placeholder="0"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={savingLop}>
                  <Save />
                  Simpan Info Site
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-3">
          <Card>
            <CardContent className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  Surat Pesanan
                </p>
                <div className="flex items-center gap-2 text-[11px]">
                  <Link
                    href="/master-data/surat-pesanan"
                    className="text-primary hover:underline"
                  >
                    Master SP
                  </Link>
                  <span className="text-muted-foreground">·</span>
                  <Link
                    href="/master-data/kontrak"
                    className="text-primary hover:underline"
                  >
                    Master Kontrak
                  </Link>
                </div>
              </div>
              <p className="font-mono text-xs font-semibold">{sp?.noSp || "-"}</p>
              <p className="text-xs text-muted-foreground">{sp?.pekerjaan || "Belum ada SP terkait"}</p>
              {kontrak && (
                <p className="font-mono text-[11px] text-muted-foreground/80">
                  {kontrak.noKhs} · {kontrak.judul}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  Mandor
                </p>
                <Link
                  href={mandor ? `/master-data/mandor/${mandor.id}` : "/master-data/mandor"}
                  className="text-[11px] text-primary hover:underline"
                >
                  {mandor ? "Detail Mandor" : "Master Mandor"}
                </Link>
              </div>
              <p className="text-xs font-medium">{resolvedMandor}</p>
              {mandor?.noTelp && (
                <p className="text-[11px] text-muted-foreground">Telp: {mandor.noTelp}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2">
              <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                Ringkasan Nilai (BOQ &amp; Commcase)
              </p>
              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Nilai Awal (DRM / PO):</span>
                  <span className="font-medium tabular-nums">{formatRp(nilaiAwalDrm)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Nilai Survei — Material:</span>
                  <span className="font-medium tabular-nums">{formatRp(boqTotals.material)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Nilai Survei — Jasa:</span>
                  <span className="font-medium tabular-nums">{formatRp(boqTotals.jasa)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Nilai Survei (Aktual):</span>
                  <span className="font-semibold tabular-nums">{formatRp(boqTotals.total)}</span>
                </div>
                <div className="flex items-center justify-between border-b pb-1.5">
                  <span className="text-muted-foreground">Nilai Prelim / Commcase:</span>
                  <span className="font-medium tabular-nums">{formatRp(nilaiCommcase)}</span>
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="font-semibold">Total Akhir (Survei + Commcase):</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatRp(boqTotals.total + nilaiCommcase)}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Dari {boqTotals.aktualRowsCount} baris BoQ ber-AKTUAL ({detail.boqRows.length} total baris) × harga KHS
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Penanda Tangan */}
      <Card>
        <CardContent className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Penanda Tangan — {filledSignersCount}/{penandatangans.length} Slot Terisi
            </p>
            {savingLop && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin" />
                Menyimpan...
              </span>
            )}
          </div>

          {signerStates.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Belum ada slot Penandatangan di Master Data. Tambahkan melalui menu Master Data → Penandatangan.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {signerStates.map(({ slot, overrideVal, personel }) => {
                const isFilled = Boolean(personel);
                const selectVal =
                  overrideVal === "__NONE__"
                    ? "__NONE__"
                    : overrideVal || "__DEFAULT__";
                const defaultPersonel = slot.defaultPersonelId
                  ? personelMap.get(slot.defaultPersonelId)
                  : undefined;

                const selectDisplayLabel =
                  selectVal === "__NONE__"
                    ? "Kosongkan slot ini"
                    : selectVal === "__DEFAULT__"
                      ? defaultPersonel
                        ? `Default: ${defaultPersonel.nama}`
                        : "Pilih personel pengisi"
                      : personel
                        ? `${personel.nama} (${personel.jabatan})`
                        : "Pilih personel pengisi";

                return (
                  <div
                    key={slot.id}
                    className={`rounded-lg border p-3 transition-colors ${
                      isFilled
                        ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20"
                        : "border-border bg-muted/15"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold">{slot.slot}</p>
                        {personel ? (
                          <p className="text-xs">
                            <span className="font-semibold tracking-tight">{personel.nama}</span>{" "}
                            <span className="text-muted-foreground">{personel.jabatan}</span>
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">Pilih personel pengisi</p>
                        )}
                        <p className="text-[11px] text-muted-foreground">
                          Dipakai di: {slot.dipakaiDi.length > 0 ? slot.dipakaiDi.join(" · ") : "-"}
                        </p>
                      </div>

                      {isFilled ? (
                        <Badge
                          variant="outline"
                          className="shrink-0 border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        >
                          <Check className="mr-1 h-3 w-3" />
                          terisi
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="shrink-0 text-muted-foreground">
                          kosong
                        </Badge>
                      )}
                    </div>

                    <div className="mt-2.5">
                      <Select
                        value={selectVal}
                        onValueChange={(val) => {
                          if (val) void handleSignerChange(slot.id, val);
                        }}
                      >
                        <SelectTrigger size="sm" className="h-8 bg-background text-xs">
                          <SelectValue>{selectDisplayLabel}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__DEFAULT__">
                            {defaultPersonel
                              ? `Default Master (${defaultPersonel.nama})`
                              : "Gunakan Default Master (Kosong)"}
                          </SelectItem>
                          <SelectItem value="__NONE__">Kosongkan slot ini</SelectItem>
                          {personels.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.nama} — {p.jabatan}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Verifikasi Dokumen - Dua Tahap */}
      <Card>
        <CardContent className="space-y-2.5">
          <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Verifikasi Dokumen — Dua Tahap
          </p>
          <div className="divide-y rounded-md border">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <span className="text-xs font-medium">
                Tahap 1 — Verifikasi Waspang (Lapangan)
              </span>
              <Select
                value={wStatus}
                onValueChange={(val) => {
                  if (val) {
                    void onUpdateLop({ verifWaspang: val as VerificationStageStatus });
                  }
                }}
              >
                <SelectTrigger
                  size="sm"
                  className={`h-7 w-auto min-w-36 rounded-full px-3 text-xs font-medium ${getVerificationBadgeClass(
                    wStatus
                  )}`}
                >
                  <SelectValue>{VERIF_OPTION_LABELS[wStatus]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="menunggu">Menunggu verifikasi</SelectItem>
                  <SelectItem value="disetujui">Disetujui</SelectItem>
                  <SelectItem value="revisi">Perlu revisi</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
              <span className="text-xs font-medium">
                Tahap 2 — Verifikasi Dokumen Kontrol (Admin)
              </span>
              <Select
                value={aStatus}
                onValueChange={(val) => {
                  if (val) {
                    void onUpdateLop({ verifAdmin: val as VerificationStageStatus });
                  }
                }}
              >
                <SelectTrigger
                  size="sm"
                  className={`h-7 w-auto min-w-36 rounded-full px-3 text-xs font-medium ${getVerificationBadgeClass(
                    aStatus
                  )}`}
                >
                  <SelectValue>{VERIF_OPTION_LABELS[aStatus]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="menunggu">Menunggu verifikasi</SelectItem>
                  <SelectItem value="disetujui">Disetujui</SelectItem>
                  <SelectItem value="revisi">Perlu revisi</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Kesiapan Dokumen */}
      <Card>
        <CardContent className="space-y-2.5">
          <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Kesiapan Dokumen
          </p>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold">LACT</span>
                <Badge
                  variant="outline"
                  className={
                    lactReady
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                  }
                >
                  {lactReady ? "Siap" : "Belum"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {lactReady
                  ? "✓ Semua syarat terpenuhi"
                  : "Centang BA Survei & BA Commissioning Test bila bahan lengkap."}
              </p>
            </div>

            <div className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold">BAUT</span>
                <Badge
                  variant="outline"
                  className={
                    bautReady
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-700"
                  }
                >
                  {bautReady ? "Siap" : "Belum"}
                </Badge>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {bautReady
                  ? "✓ Semua syarat terpenuhi"
                  : "Centang BA Uji Terima & ABD / BOQ bila siap."}
              </p>
            </div>
          </div>

          <div className="grid gap-2 pt-1 sm:grid-cols-2 lg:grid-cols-4">
            {DOC_READINESS_ITEMS.map((item) => {
              const checked = Boolean(lop.docReadiness?.[item.key]);
              return (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center gap-2 rounded-md border bg-muted/20 px-3 py-2 text-xs hover:bg-muted/40"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={(val) =>
                      void handleToggleReadiness(item.key, val === true)
                    }
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Data Perizinan & Token Dokumen */}
      <LopTokenOverridesCard
        lop={lop}
        district={district}
        mandor={mandor}
        pelaksanaObj={pelaksanaObj}
        pm={lop.pmPersonelId ? (personelMap.get(lop.pmPersonelId) ?? null) : null}
        detail={detail}
        onSaveDetailPatch={onSaveDetailPatch}
      />

      {/* Dokumen */}
      <Card>
        <CardContent className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Dokumen ({generatedDocs.length})
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCreateDraftDoc("LACT")}
                className="h-7 text-xs"
              >
                <FilePlus2 className="mr-1.5 h-3.5 w-3.5" />
                Catat Draft LACT
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCreateDraftDoc("BAUT")}
                className="h-7 text-xs"
              >
                <FilePlus2 className="mr-1.5 h-3.5 w-3.5" />
                Catat Draft BAUT
              </Button>
            </div>
          </div>

          {generatedDocs.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Belum ada riwayat draft BAUT / LACT tercatat untuk lokasi ini. Klik tombol Catat Draft di atas untuk menandai versi dokumen.
            </p>
          ) : (
            <div className="space-y-2">
              {generatedDocs.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{doc.type}</span>
                      <button
                        type="button"
                        onClick={() => void handleToggleDocStatus(doc.id)}
                        title="Klik untuk ubah status DRAFT/FINAL"
                      >
                        <Badge
                          variant="outline"
                          className={
                            doc.status === "FINAL"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-emerald-200 bg-emerald-50/60 text-emerald-700"
                          }
                        >
                          {doc.status}
                        </Badge>
                      </button>
                      <span className="text-[11px] text-muted-foreground">
                        (versi {doc.version})
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Digenerate: {doc.generatedAt} · Template:{" "}
                      <span className="text-emerald-700 dark:text-emerald-400">
                        {doc.templateName}
                      </span>
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => void handleDeleteDoc(doc.id)}
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    title="Hapus catatan dokumen"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog Alasan Perubahan Tanggal Target / RFS (MBB) */}
      <Dialog
        open={Boolean(dateChangeModal)}
        onOpenChange={(open) => {
          if (!open) setDateChangeModal(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Perubahan Tanggal {dateChangeModal?.label}
            </DialogTitle>
            <DialogDescription>
              Catat alasan perubahan dari{" "}
              <span className="font-medium text-foreground">
                {dateChangeModal
                  ? (dateChangeModal.field === "targetDate"
                      ? lop.targetDate
                      : lop.rfsDate) || "-"
                  : "-"}
              </span>{" "}
              menjadi{" "}
              <span className="font-medium text-foreground">
                {dateChangeModal?.nextDate || "-"}
              </span>
              .
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="date-change-reason" className="text-xs">
              Alasan Perubahan
            </Label>
            <Textarea
              id="date-change-reason"
              rows={3}
              value={dateChangeModal?.reason ?? ""}
              onChange={(e) =>
                setDateChangeModal((prev) =>
                  prev ? { ...prev, reason: e.target.value } : null
                )
              }
              placeholder="Tuliskan alasan perubahan tanggal..."
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDateChangeModal(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!dateChangeModal) return;
                const payload: Record<string, unknown> =
                  dateChangeModal.field === "targetDate"
                    ? {
                        targetDate: dateChangeModal.nextDate,
                        targetDateReason: dateChangeModal.reason.trim(),
                      }
                    : {
                        rfsDate: dateChangeModal.nextDate,
                        rfsDateReason: dateChangeModal.reason.trim(),
                      };
                setDateChangeModal(null);
                void onUpdateLop(payload as Partial<MasterLop>);
              }}
            >
              Simpan Perubahan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Riwayat Log Perubahan Target / RFS (MBB) */}
      <Dialog
        open={Boolean(dateLogViewField)}
        onOpenChange={(open) => {
          if (!open) setDateLogViewField(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Log Perubahan {dateLogViewField === "rfsDate" ? "RFS" : "Target"}
            </DialogTitle>
            <DialogDescription>
              Riwayat perubahan tanggal (siapa yang mengubah, kapan, dari tanggal ke tanggal, dan alasannya).
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-72 space-y-2 overflow-y-auto">
            {((dateLogViewField === "rfsDate"
              ? lop.rfsDateLogs
              : lop.targetDateLogs) ?? []
            ).length === 0 ? (
              <div className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                Belum ada riwayat perubahan tanggal.
              </div>
            ) : (
              ((dateLogViewField === "rfsDate"
                ? lop.rfsDateLogs
                : lop.targetDateLogs) as LopDateChangeLog[]
              ).map((entry) => (
                <div
                  key={entry.id}
                  className="space-y-1 rounded-lg border bg-muted/25 p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">
                      {entry.changedBy}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {new Intl.DateTimeFormat("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(entry.changedAt))}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-foreground">
                    {entry.fromDate || "(kosong)"} → {entry.toDate || "(kosong)"}
                  </div>
                  <div className="text-muted-foreground">
                    Alasan: {entry.reason || "-"}
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog Detil Progress (MBB) */}
      <Dialog open={detilProgressOpen} onOpenChange={setDetilProgressOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detil Progress — {lop.name}</DialogTitle>
            <DialogDescription>
              Ringkasan designator Galian, Kabel, Tanam Tiang, Target Aanwijzing, Permit Site, dan Keterangan Detil.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold">
                Designator Galian, Kabel &amp; Tanam Tiang ({progressDesignatorRows.length})
              </div>
              {progressDesignatorRows.length === 0 ? (
                <div className="rounded-lg border border-dashed py-4 text-center text-xs text-muted-foreground">
                  Belum ada item designator Galian, Kabel, atau Tanam Tiang pada BOQ LOP ini.
                </div>
              ) : (
                <div className="max-h-44 overflow-auto rounded-lg border">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/40 text-muted-foreground">
                      <tr className="border-b">
                        <th className="px-2.5 py-1.5 text-left font-medium">Kode</th>
                        <th className="px-2.5 py-1.5 text-left font-medium">Uraian</th>
                        <th className="px-2.5 py-1.5 text-right font-medium">DRM</th>
                        <th className="px-2.5 py-1.5 text-right font-medium">Aktual</th>
                        <th className="px-2.5 py-1.5 text-left font-medium">Satuan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {progressDesignatorRows.map((row) => (
                        <tr key={row.id} className="border-b last:border-b-0">
                          <td className="px-2.5 py-1.5 font-mono">{row.code}</td>
                          <td className="px-2.5 py-1.5">{row.uraian}</td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            {row.drm}
                          </td>
                          <td className="px-2.5 py-1.5 text-right font-medium tabular-nums">
                            {row.aktual}
                          </td>
                          <td className="px-2.5 py-1.5">{row.satuan}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="detil-target-aanwijzing" className="text-xs">
                  Target Aanwijzing
                </Label>
                <Input
                  id="detil-target-aanwijzing"
                  type="date"
                  value={targetAanwijzing}
                  onChange={(e) => setTargetAanwijzing(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Permit Site</Label>
                <Select
                  value={permitSite || "__NONE__"}
                  onValueChange={(v) =>
                    setPermitSite(
                      v === "OK" || v === "NOK" ? v : ""
                    )
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>{permitSite || "-"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__NONE__">-</SelectItem>
                    <SelectItem value="OK">OK</SelectItem>
                    <SelectItem value="NOK">NOK</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="detil-keterangan" className="text-xs">
                Keterangan Detil
              </Label>
              <Textarea
                id="detil-keterangan"
                rows={4}
                value={keteranganDetil}
                onChange={(e) => setKeteranganDetil(e.target.value)}
                placeholder="Masukkan keterangan detil progress lapangan..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDetilProgressOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={() => {
                setDetilProgressOpen(false);
                void onUpdateLop({
                  detailProgress: {
                    targetAanwijzing: targetAanwijzing.trim(),
                    permitSite,
                    keteranganDetil: keteranganDetil.trim(),
                  },
                });
              }}
            >
              Simpan Detil Progress
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
