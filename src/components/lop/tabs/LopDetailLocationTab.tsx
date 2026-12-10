"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Check, FilePlus2, Loader2, Trash2 } from "lucide-react";
import type {
  LopDocReadiness,
  LopGeneratedDoc,
  LopProjectDetail,
  MasterDistrict,
  MasterKontrak,
  MasterLop,
  MasterMandor,
  MasterPelaksana,
  MasterPenandatangan,
  MasterPersonel,
  MasterSto,
  MasterSuratPesanan,
  VerificationStageStatus,
} from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatRp } from "@/components/master-data/master-helpers";
import { computeBoqTotals } from "../boq-io";
import { DOC_READINESS_ITEMS, getVerificationBadgeClass } from "../lop-helpers";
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

      {/* Bento Grid: Data Lokasi + SP / Mandor / Nilai BOQ */}
      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                Data Lokasi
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
            <dl className="space-y-2 text-xs">
              {[
                ["ID IHLD", lop.idIhld || "-"],
                ["ZRMM", lop.zrmm || lop.name || "-"],
                ["STO", resolvedSto],
                ["District", resolvedDistrict],
                ["PID", lop.pid || "-"],
                ["WBS", lop.wbs || "-"],
              ].map(([label, val]) => (
                <div key={label} className="flex items-baseline justify-between gap-4 border-b border-border/50 pb-1.5 last:border-b-0 last:pb-0">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-mono text-xs font-medium">{val}</dd>
                </div>
              ))}
            </dl>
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
                Nilai BOQ (Aktual)
              </p>
              <div className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Material:</span>
                  <span className="font-medium tabular-nums">{formatRp(boqTotals.material)}</span>
                </div>
                <div className="flex items-center justify-between border-b pb-1.5">
                  <span className="text-muted-foreground">Jasa:</span>
                  <span className="font-medium tabular-nums">{formatRp(boqTotals.jasa)}</span>
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="font-semibold">Total:</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatRp(boqTotals.total)}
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
    </div>
  );
}
