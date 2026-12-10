"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import type {
  LopDocReadiness,
  MasterDistrict,
  MasterKontrak,
  MasterLop,
  MasterMandor,
  MasterPelaksana,
  MasterPersonel,
  MasterSto,
  MasterSuratPesanan,
  VerificationStageStatus,
} from "@/types/opname";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DOC_READINESS_ITEMS, VERIFICATION_LABELS } from "./lop-helpers";

/**
 * Dialog Tambah / Edit Lokasi (LOP) yang terhubung dengan Master Personel dan Master Surat Pesanan.
 */
export function LopFormDialog({
  open,
  onOpenChange,
  editLop,
  personels,
  suratPesanans,
  kontraks = [],
  districts = [],
  stos = [],
  mandors = [],
  pelaksanas = [],
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editLop: MasterLop | null;
  personels: MasterPersonel[];
  suratPesanans: MasterSuratPesanan[];
  kontraks?: MasterKontrak[];
  districts?: MasterDistrict[];
  stos?: MasterSto[];
  mandors?: MasterMandor[];
  pelaksanas?: MasterPelaksana[];
  onSave: (item: Record<string, unknown>, editId: string | null) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [idIhld, setIdIhld] = useState("");
  const [zrmm, setZrmm] = useState("");
  const [region, setRegion] = useState("");
  const [districtId, setDistrictId] = useState("NONE");
  const [area, setArea] = useState("");
  const [stoId, setStoId] = useState("NONE");
  const [sto, setSto] = useState("");
  const [pid, setPid] = useState("");
  const [wbs, setWbs] = useState("");
  const [pelaksanaId, setPelaksanaId] = useState("NONE");
  const [pelaksana, setPelaksana] = useState("PT Mitra Akses Insani");
  const [pmPersonelId, setPmPersonelId] = useState("NONE");
  const [kontrakId, setKontrakId] = useState("NONE");
  const [suratPesananId, setSuratPesananId] = useState("NONE");
  const [mandorId, setMandorId] = useState("NONE");
  const [nilaiSp, setNilaiSp] = useState("");
  const [docReadiness, setDocReadiness] = useState<LopDocReadiness>({
    survei: false,
    commissioning: false,
    ujiTerima: false,
    abd: false,
  });
  const [verifWaspang, setVerifWaspang] = useState<VerificationStageStatus>("menunggu");
  const [verifAdmin, setVerifAdmin] = useState<VerificationStageStatus>("menunggu");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editLop) {
      setName(editLop.name);
      setIdIhld(editLop.idIhld ?? "");
      setZrmm(editLop.zrmm ?? "");
      setRegion(editLop.region ?? "");
      const matchedDist =
        (editLop.districtId ? districts.find((d) => d.id === editLop.districtId) : undefined) ??
        districts.find(
          (d) => d.name.trim().toLowerCase() === (editLop.area || "").trim().toLowerCase()
        );
      setDistrictId(matchedDist?.id || editLop.districtId || "NONE");
      setArea(matchedDist?.name ?? editLop.area ?? "");

      const matchedSto =
        (editLop.stoId ? stos.find((s) => s.id === editLop.stoId) : undefined) ??
        stos.find(
          (s) => s.code.trim().toLowerCase() === (editLop.sto || "").trim().toLowerCase()
        );
      setStoId(matchedSto?.id || editLop.stoId || "NONE");
      setSto(matchedSto?.code ?? editLop.sto ?? "");

      setPid(editLop.pid ?? "");
      setWbs(editLop.wbs ?? "");

      const matchedPlk =
        (editLop.pelaksanaId ? pelaksanas.find((p) => p.id === editLop.pelaksanaId) : undefined) ??
        pelaksanas.find(
          (p) => p.name.trim().toLowerCase() === (editLop.pelaksana || "").trim().toLowerCase()
        );
      setPelaksanaId(matchedPlk?.id || editLop.pelaksanaId || "NONE");
      setPelaksana(matchedPlk?.name || editLop.pelaksana || "PT Mitra Akses Insani");

      setPmPersonelId(editLop.pmPersonelId || "NONE");
      setSuratPesananId(editLop.suratPesananId || "NONE");
      const linkedSp = suratPesanans.find((s) => s.id === editLop.suratPesananId);
      setKontrakId(editLop.kontrakId || linkedSp?.kontrakId || "NONE");

      const matchedMandor =
        (editLop.mandorId ? mandors.find((m) => m.id === editLop.mandorId) : undefined) ??
        mandors.find(
          (m) => m.name.trim().toLowerCase() === (editLop.subcon || "").trim().toLowerCase()
        );
      setMandorId(matchedMandor?.id || editLop.mandorId || "NONE");

      setNilaiSp(editLop.nilaiSp ? String(editLop.nilaiSp) : "");
      setDocReadiness({
        survei: Boolean(editLop.docReadiness?.survei),
        commissioning: Boolean(editLop.docReadiness?.commissioning),
        ujiTerima: Boolean(editLop.docReadiness?.ujiTerima),
        abd: Boolean(editLop.docReadiness?.abd),
      });
      setVerifWaspang(editLop.verifWaspang ?? "menunggu");
      setVerifAdmin(editLop.verifAdmin ?? "menunggu");
    } else {
      setName("");
      setIdIhld("");
      setZrmm("");
      setRegion("");
      setDistrictId("NONE");
      setArea("");
      setStoId("NONE");
      setSto("");
      setPid("");
      setWbs("");
      setPelaksanaId(pelaksanas[0]?.id ?? "NONE");
      setPelaksana(pelaksanas[0]?.name ?? "PT Mitra Akses Insani");
      setPmPersonelId("NONE");
      setKontrakId("NONE");
      setSuratPesananId("NONE");
      setMandorId("NONE");
      setNilaiSp("");
      setDocReadiness({ survei: false, commissioning: false, ujiTerima: false, abd: false });
      setVerifWaspang("menunggu");
      setVerifAdmin("menunggu");
    }
  }, [open, editLop, districts, stos, mandors, pelaksanas, suratPesanans]);

  const pmLabel =
    pmPersonelId === "NONE"
      ? "Belum dipilih"
      : (() => {
          const p = personels.find((x) => x.id === pmPersonelId);
          return p ? `${p.nama}${p.jabatan ? ` (${p.jabatan})` : ""}` : "Belum dipilih";
        })();

  const spLabel =
    suratPesananId === "NONE"
      ? "Belum dipilih"
      : (() => {
          const sp = suratPesanans.find((x) => x.id === suratPesananId);
          return sp ? `${sp.noSp} — ${sp.pekerjaan}` : "Belum dipilih";
        })();

  const kontrakLabel =
    kontrakId === "NONE"
      ? "Belum dipilih"
      : (() => {
          const k = kontraks.find((x) => x.id === kontrakId);
          return k ? `${k.noKhs} — ${k.judul}` : "Belum dipilih";
        })();

  const districtLabel =
    districtId === "NONE"
      ? area || "Belum dipilih"
      : (() => {
          const d = districts.find((x) => x.id === districtId);
          return d ? `${d.name}${d.region ? ` (${d.region})` : ""}` : area || "Belum dipilih";
        })();

  const stoLabel =
    stoId === "NONE"
      ? sto || "Belum dipilih"
      : (() => {
          const s = stos.find((x) => x.id === stoId);
          return s ? `${s.code}${s.name && s.name !== s.code ? ` — ${s.name}` : ""}` : sto || "Belum dipilih";
        })();

  const mandorLabel =
    mandorId === "NONE"
      ? "Belum dipilih"
      : mandors.find((x) => x.id === mandorId)?.name ?? "Belum dipilih";

  const pelaksanaLabel =
    pelaksanaId === "NONE"
      ? pelaksana || "Belum dipilih"
      : pelaksanas.find((x) => x.id === pelaksanaId)?.name ?? (pelaksana || "Belum dipilih");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editLop ? "Edit Lokasi / LOP" : "Tambah Lokasi / LOP"}</DialogTitle>
          <DialogDescription>
            Data lokasi tersinkronisasi langsung dengan Master Data LOP.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSubmitting(true);
            try {
              await onSave(
                {
                  name,
                  idIhld,
                  zrmm,
                  region,
                  districtId: districtId === "NONE" ? "" : districtId,
                  area,
                  stoId: stoId === "NONE" ? "" : stoId,
                  sto,
                  pid,
                  wbs,
                  pelaksanaId: pelaksanaId === "NONE" ? "" : pelaksanaId,
                  pelaksana,
                  pmPersonelId: pmPersonelId === "NONE" ? "" : pmPersonelId,
                  kontrakId: kontrakId === "NONE" ? "" : kontrakId,
                  suratPesananId: suratPesananId === "NONE" ? "" : suratPesananId,
                  mandorId: mandorId === "NONE" ? "" : mandorId,
                  nilaiSp: Number(nilaiSp) || 0,
                  docReadiness,
                  verifWaspang,
                  verifAdmin,
                },
                editLop?.id ?? null
              );
            } finally {
              setSubmitting(false);
            }
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="lop-form-name" className="text-xs">
              Nama Lapangan / LOP
            </Label>
            <Input
              id="lop-form-name"
              placeholder="Contoh: MDN PT3 PBD-FN JL.ALUR REJO"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lop-form-ihld" className="text-xs">
              ID IHLD
            </Label>
            <Input
              id="lop-form-ihld"
              placeholder="Contoh: 11420451"
              value={idIhld}
              onChange={(e) => setIdIhld(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lop-form-region" className="text-xs">
              Region
            </Label>
            <Input
              id="lop-form-region"
              placeholder="Contoh: SUMBAGUT"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">STO (Master STO)</Label>
              <Link href="/master-data/sto" className="text-[11px] text-primary hover:underline">
                Kelola STO
              </Link>
            </div>
            <Select
              value={stoId}
              onValueChange={(v) => {
                const nextId = String(v || "NONE");
                setStoId(nextId);
                if (nextId === "NONE") {
                  setSto("");
                } else {
                  const found = stos.find((s) => s.id === nextId);
                  if (found) {
                    setSto(found.code);
                    if (found.districtId && districtId === "NONE") {
                      const d = districts.find((x) => x.id === found.districtId);
                      if (d) {
                        setDistrictId(d.id);
                        setArea(d.name);
                        if (d.region && !region) setRegion(d.region);
                      }
                    }
                  }
                }
              }}
            >
              <SelectTrigger>
                <SelectValue>{stoLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Belum dipilih</SelectItem>
                {stos.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.code}
                    {s.name && s.name !== s.code ? ` — ${s.name}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">District / Area (Master District)</Label>
              <Link href="/master-data/district" className="text-[11px] text-primary hover:underline">
                Kelola District
              </Link>
            </div>
            <Select
              value={districtId}
              onValueChange={(v) => {
                const nextId = String(v || "NONE");
                setDistrictId(nextId);
                if (nextId === "NONE") {
                  setArea("");
                } else {
                  const found = districts.find((d) => d.id === nextId);
                  if (found) {
                    setArea(found.name);
                    if (found.region) setRegion(found.region);
                  }
                }
              }}
            >
              <SelectTrigger>
                <SelectValue>{districtLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Belum dipilih</SelectItem>
                {districts.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.name}
                    {d.region ? ` (${d.region})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">PM (dari Master Personel)</Label>
            <Select value={pmPersonelId} onValueChange={(v) => setPmPersonelId(String(v || "NONE"))}>
              <SelectTrigger>
                <SelectValue placeholder="Pilih PM">{pmLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Belum dipilih</SelectItem>
                {personels.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nama}
                    {p.jabatan ? ` (${p.jabatan})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">Surat Pesanan / SP (Master SP)</Label>
              <Link
                href="/master-data/surat-pesanan"
                className="text-[11px] text-primary hover:underline"
              >
                Kelola SP
              </Link>
            </div>
            <Select
              value={suratPesananId}
              onValueChange={(v) => {
                const nextId = String(v || "NONE");
                setSuratPesananId(nextId);
                if (nextId !== "NONE") {
                  const sp = suratPesanans.find((x) => x.id === nextId);
                  if (sp?.kontrakId) setKontrakId(sp.kontrakId);
                }
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Pilih SP">{spLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Belum dipilih</SelectItem>
                {suratPesanans.map((sp) => (
                  <SelectItem key={sp.id} value={sp.id}>
                    {sp.noSp} — {sp.pekerjaan}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">Kontrak KHS (Master Kontrak)</Label>
              <Link href="/master-data/kontrak" className="text-[11px] text-primary hover:underline">
                Kelola Kontrak
              </Link>
            </div>
            <Select value={kontrakId} onValueChange={(v) => setKontrakId(String(v || "NONE"))}>
              <SelectTrigger>
                <SelectValue>{kontrakLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Belum dipilih</SelectItem>
                {kontraks.map((k) => (
                  <SelectItem key={k.id} value={k.id}>
                    {k.noKhs} — {k.judul}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">Mandor (Master Mandor)</Label>
              <Link href="/master-data/mandor" className="text-[11px] text-primary hover:underline">
                Kelola Mandor
              </Link>
            </div>
            <Select value={mandorId} onValueChange={(v) => setMandorId(String(v || "NONE"))}>
              <SelectTrigger>
                <SelectValue>{mandorLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Belum dipilih</SelectItem>
                {mandors.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs">Pelaksana (Master Pelaksana)</Label>
              <Link
                href="/master-data/pelaksana"
                className="text-[11px] text-primary hover:underline"
              >
                Kelola Pelaksana
              </Link>
            </div>
            <Select
              value={pelaksanaId}
              onValueChange={(v) => {
                const nextId = String(v || "NONE");
                setPelaksanaId(nextId);
                if (nextId === "NONE") {
                  setPelaksana("");
                } else {
                  const found = pelaksanas.find((p) => p.id === nextId);
                  if (found) setPelaksana(found.name);
                }
              }}
            >
              <SelectTrigger>
                <SelectValue>{pelaksanaLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NONE">Belum dipilih</SelectItem>
                {pelaksanas.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lop-form-zrmm" className="text-xs">
              ZRMM (Opsional, default Nama LOP)
            </Label>
            <Input
              id="lop-form-zrmm"
              placeholder="Mengikuti Nama LOP jika kosong"
              value={zrmm}
              onChange={(e) => setZrmm(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lop-form-pid" className="text-xs">
              PID
            </Label>
            <Input
              id="lop-form-pid"
              placeholder="Contoh: W01-1758/2025"
              value={pid}
              onChange={(e) => setPid(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lop-form-wbs" className="text-xs">
              WBS
            </Label>
            <Input
              id="lop-form-wbs"
              placeholder="Contoh: 25KT03R160-0577"
              value={wbs}
              onChange={(e) => setWbs(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lop-form-nilai" className="text-xs">
              Nilai SP (Rp)
            </Label>
            <Input
              id="lop-form-nilai"
              type="number"
              min={0}
              placeholder="0"
              value={nilaiSp}
              onChange={(e) => setNilaiSp(e.target.value)}
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label className="text-xs">Kesiapan Dokumen (4 Indikator)</Label>
            <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
              {DOC_READINESS_ITEMS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center gap-2 text-sm select-none"
                >
                  <Checkbox
                    checked={docReadiness[item.key]}
                    onCheckedChange={(checked) =>
                      setDocReadiness((prev) => ({ ...prev, [item.key]: Boolean(checked) }))
                    }
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Verifikasi Waspang (Tahap 1)</Label>
            <Select
              value={verifWaspang}
              onValueChange={(v) =>
                setVerifWaspang(String(v || "menunggu") as VerificationStageStatus)
              }
            >
              <SelectTrigger>
                <SelectValue>{VERIFICATION_LABELS[verifWaspang]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="menunggu">Menunggu</SelectItem>
                <SelectItem value="disetujui">Disetujui</SelectItem>
                <SelectItem value="revisi">Revisi</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Verifikasi Admin (Tahap 2 — Final)</Label>
            <Select
              value={verifAdmin}
              onValueChange={(v) =>
                setVerifAdmin(String(v || "menunggu") as VerificationStageStatus)
              }
            >
              <SelectTrigger>
                <SelectValue>{VERIFICATION_LABELS[verifAdmin]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="menunggu">Menunggu</SelectItem>
                <SelectItem value="disetujui">Disetujui</SelectItem>
                <SelectItem value="revisi">Revisi</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <DialogFooter className="pt-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={submitting}>
              <Save className="mr-1.5 h-4 w-4" />
              {editLop ? "Simpan Perubahan" : "Simpan Lokasi"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
