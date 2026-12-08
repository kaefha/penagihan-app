"use client";

import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import type {
  LopDocReadiness,
  MasterLop,
  MasterPersonel,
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
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editLop: MasterLop | null;
  personels: MasterPersonel[];
  suratPesanans: MasterSuratPesanan[];
  onSave: (item: Record<string, unknown>, editId: string | null) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [idIhld, setIdIhld] = useState("");
  const [zrmm, setZrmm] = useState("");
  const [region, setRegion] = useState("");
  const [area, setArea] = useState("");
  const [sto, setSto] = useState("");
  const [pid, setPid] = useState("");
  const [wbs, setWbs] = useState("");
  const [pelaksana, setPelaksana] = useState("PT. TELKOM AKSES");
  const [pmPersonelId, setPmPersonelId] = useState("NONE");
  const [suratPesananId, setSuratPesananId] = useState("NONE");
  const [subcon, setSubcon] = useState("");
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
      setArea(editLop.area ?? "");
      setSto(editLop.sto ?? "");
      setPid(editLop.pid ?? "");
      setWbs(editLop.wbs ?? "");
      setPelaksana(editLop.pelaksana || "PT. TELKOM AKSES");
      setPmPersonelId(editLop.pmPersonelId || "NONE");
      setSuratPesananId(editLop.suratPesananId || "NONE");
      setSubcon(editLop.subcon ?? "");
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
      setArea("");
      setSto("");
      setPid("");
      setWbs("");
      setPelaksana("PT. TELKOM AKSES");
      setPmPersonelId("NONE");
      setSuratPesananId("NONE");
      setSubcon("");
      setNilaiSp("");
      setDocReadiness({ survei: false, commissioning: false, ujiTerima: false, abd: false });
      setVerifWaspang("menunggu");
      setVerifAdmin("menunggu");
    }
  }, [open, editLop]);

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
                  area,
                  sto,
                  pid,
                  wbs,
                  pelaksana,
                  pmPersonelId: pmPersonelId === "NONE" ? "" : pmPersonelId,
                  suratPesananId: suratPesananId === "NONE" ? "" : suratPesananId,
                  subcon,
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
            <Label htmlFor="lop-form-sto" className="text-xs">
              STO
            </Label>
            <Input
              id="lop-form-sto"
              placeholder="Contoh: PDB"
              value={sto}
              onChange={(e) => setSto(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lop-form-district" className="text-xs">
              District / Area
            </Label>
            <Input
              id="lop-form-district"
              placeholder="Contoh: MEDAN"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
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
            <Label className="text-xs">Surat Pesanan / SP (dari Master SP)</Label>
            <Select
              value={suratPesananId}
              onValueChange={(v) => setSuratPesananId(String(v || "NONE"))}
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
            <Label htmlFor="lop-form-subcon" className="text-xs">
              Subcon
            </Label>
            <Input
              id="lop-form-subcon"
              placeholder="Contoh: PT MITRA AKSES INSANI"
              value={subcon}
              onChange={(e) => setSubcon(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lop-form-pelaksana" className="text-xs">
              Pelaksana
            </Label>
            <Input
              id="lop-form-pelaksana"
              placeholder="Contoh: PT. TELKOM AKSES"
              value={pelaksana}
              onChange={(e) => setPelaksana(e.target.value)}
            />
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
