"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, KeyRound, Loader2, RotateCcw, Save } from "lucide-react";
import { SYSTEM_TOKEN_GUIDE } from "@/lib/doc-tokens";
import type {
  LopProjectDetail,
  MasterDistrict,
  MasterLop,
  MasterMandor,
  MasterPelaksana,
  MasterPersonel,
} from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface LopTokenOverridesCardProps {
  lop: MasterLop;
  district?: MasterDistrict | null;
  mandor?: MasterMandor | null;
  pelaksanaObj?: MasterPelaksana | null;
  pm?: MasterPersonel | null;
  detail: LopProjectDetail;
  onSaveDetailPatch?: (patch: Partial<LopProjectDetail>) => Promise<void>;
}

const TOKEN_SUBGROUPS: Array<{ title: string; keys: string[] }> = [
  {
    title: "Surat & Tujuan",
    keys: ["nomor_surat", "kepada_instansi", "kepada_cq", "kepada_alamat", "perihal_surat"],
  },
  {
    title: "Lokasi, Ruas & Dimensi",
    keys: [
      "status_jalan_perizinan",
      "ruas_jalan_perizinan",
      "lokasi_singkat_perizinan",
      "provinsi_perizinan",
      "kabupaten_perizinan",
      "kecamatan_perizinan",
      "desa_perizinan",
      "panjang_pekerjaan",
      "koordinat_awal",
      "koordinat_akhir",
      "diameter_hdpe",
      "luas_pembangunan",
    ],
  },
  {
    title: "Formulir Data Teknis",
    keys: [
      "nama_perusahaan_teknis",
      "npwp_perusahaan",
      "nib_perusahaan",
      "penanggung_jawab_teknis",
      "jenis_pekerjaan_teknis",
      "label_kabel_teknis",
    ],
  },
  {
    title: "Pemohon & Surat Tugas",
    keys: [
      "nama_pemohon",
      "jabatan_pemohon",
      "perusahaan_pemohon",
      "alamat_pemohon",
      "alamat_pemohon_pusat",
      "nama_penerima_tugas",
      "jabatan_penerima_tugas",
      "perusahaan_penerima_tugas",
      "alamat_penerima_tugas",
      "jabatan_ttd_penerima_tugas",
    ],
  },
];

/**
 * Blok collapsible pada Detail Lokasi untuk melihat & mengisi nilai token Perizinan PU per LOP.
 */
export function LopTokenOverridesCard({
  lop,
  district,
  mandor,
  pelaksanaObj,
  pm,
  detail,
  onSaveDetailPatch,
}: LopTokenOverridesCardProps) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftOverride, setDraftOverride] = useState<Record<string, string> | null>(null);

  const savedOverrides = useMemo(
    () => detail.tokenOverrides ?? {},
    [detail.tokenOverrides]
  );
  const draft = draftOverride ?? savedOverrides;

  const guideMap = useMemo(
    () => new Map(SYSTEM_TOKEN_GUIDE.map((item) => [item.token, item])),
    []
  );

  const defaultValues = useMemo<Record<string, string>>(() => {
    const resolvedDistrict = district?.name || lop.area || "-";
    const resolvedPelaksana = pelaksanaObj?.name || lop.pelaksana || "PT.TELKOM INFRASTRUKTUR INDONESIA";
    const resolvedMandor = mandor?.name || lop.subcon || "-";
    return {
      nomor_surat: "-",
      kepada_instansi: "Dinas Pekerjaan Umum dan Penataan Ruang",
      kepada_cq: "Dinas Pekerjaan Umum dan Penataan Ruang",
      kepada_alamat: "-",
      perihal_surat:
        "Permohonan Izin Penempatan Jaringan Kabel Fiber Optik PT. Telkom Infrastruktur Indonesia.",
      nama_pemohon: "ERICK SONJAYA",
      jabatan_pemohon: "PGS GM REGIONAL SUMBAGUT",
      perusahaan_pemohon: resolvedPelaksana,
      alamat_pemohon:
        "Jl. Prof. H. M. Yamin No.2, Kesawan, Kec. Medan Bar., Kota Medan, Sumatera Utara 20236",
      alamat_pemohon_pusat:
        "Graha Merah Putih Jl.Jend Gatot Subroto Kav. 52 Kuningan, Jakarta 12710",
      status_jalan_perizinan: "Kabupaten",
      ruas_jalan_perizinan: lop.name || "-",
      lokasi_singkat_perizinan: lop.name || resolvedDistrict,
      diameter_hdpe: "0,04 m",
      luas_pembangunan: "-",
      nama_perusahaan_teknis: "PT. TELEKOMUNIKASI INDONESIA, Tbk.",
      npwp_perusahaan: "-",
      nib_perusahaan: "-",
      penanggung_jawab_teknis: resolvedPelaksana,
      provinsi_perizinan: "Sumatera Utara",
      kabupaten_perizinan: resolvedDistrict,
      kecamatan_perizinan: "-",
      desa_perizinan: "-",
      panjang_pekerjaan: "-",
      koordinat_awal: "-",
      koordinat_akhir: "-",
      jenis_pekerjaan_teknis:
        "Pembangunan Penempatan Bangunan dan Jaringan Utilitas Kabel Optik di Jalan Kabupaten",
      label_kabel_teknis: "PT. TELEKOMUNIKASI INDONESIA",
      nama_penerima_tugas: pm?.nama || "HARUN PARINDURI",
      jabatan_penerima_tugas: pm?.jabatan || "PM SUMBAGUT",
      perusahaan_penerima_tugas:
        resolvedMandor !== "-" ? resolvedMandor : "PT MITRA AKSES INSANI",
      alamat_penerima_tugas:
        "Jl. Tebet Timur Dalam III G No.5, RT.3/RW.3, Tebet Tim., Kec. Tebet, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12820",
      jabatan_ttd_penerima_tugas: "PM PT. MAI SUMBAGUT",
    };
  }, [district, lop, mandor, pelaksanaObj, pm]);

  const activeOverrideCount = Object.values(draft).filter((v) => v.trim() !== "").length;
  const hasUnsavedChanges = useMemo(() => {
    const keys = new Set([...Object.keys(draft), ...Object.keys(savedOverrides)]);
    for (const k of keys) {
      if ((draft[k] ?? "").trim() !== (savedOverrides[k] ?? "").trim()) return true;
    }
    return false;
  }, [draft, savedOverrides]);

  async function handleSave() {
    if (!onSaveDetailPatch) return;
    setSaving(true);
    try {
      const cleaned: Record<string, string> = {};
      for (const [k, v] of Object.entries(draft)) {
        const trimmed = v.trim();
        if (trimmed !== "") {
          cleaned[k] = trimmed;
        }
      }
      await onSaveDetailPatch({ tokenOverrides: cleaned });
      setDraftOverride(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="flex items-center gap-2 text-left"
          >
            {open ? (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            )}
            <KeyRound className="h-3.5 w-3.5 text-primary" />
            <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
              Data Perizinan &amp; Token Dokumen
            </span>
            <Badge variant="outline" className="text-[10px]">
              {activeOverrideCount} diisi khusus LOP
            </Badge>
          </button>

          {open && onSaveDetailPatch && (
            <Button
              type="button"
              size="sm"
              disabled={saving || !hasUnsavedChanges}
              onClick={() => void handleSave()}
              className="h-8 px-3 text-xs"
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              Simpan Token LOP
            </Button>
          )}
        </div>

        {!open ? (
          <p className="text-xs text-muted-foreground">
            Klik untuk melihat atau mengisi token Perizinan PU khusus untuk LOP ini (menggantikan nilai default saat export dokumen).
          </p>
        ) : (
          <div className="space-y-4 pt-1">
            {TOKEN_SUBGROUPS.map((group) => (
              <div key={group.title} className="space-y-2 rounded-lg border bg-muted/15 p-3">
                <p className="text-xs font-semibold text-foreground">{group.title}</p>
                <div className="grid gap-3 md:grid-cols-2">
                  {group.keys.map((key) => {
                    const meta = guideMap.get(key);
                    const val = draft[key] ?? "";
                    const defVal = defaultValues[key] ?? "-";
                    const isOverridden = val.trim() !== "";
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`lop-token-${key}`}
                            className="text-xs font-medium text-foreground"
                          >
                            {meta?.description || key}
                          </label>
                          <div className="flex items-center gap-1">
                            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {`{{${key}}}`}
                            </code>
                            {isOverridden && (
                              <button
                                type="button"
                                title="Reset ke nilai default"
                                onClick={() => {
                                  const next = { ...draft };
                                  delete next[key];
                                  setDraftOverride(next);
                                }}
                                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <Input
                          id={`lop-token-${key}`}
                          value={val}
                          onChange={(e) =>
                            setDraftOverride({ ...draft, [key]: e.target.value })
                          }
                          placeholder={`Default: ${defVal}`}
                          className="h-8 bg-background text-xs"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
