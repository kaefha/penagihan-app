"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Pencil, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AppDatabase, KasbonEntry, OpnameMandorScheme } from "@/types/opname";
import { resolveDesignatorsForKontrak } from "@/components/lop/boq-io";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type OpnameSection = "status" | "progress" | "kasbon";

const SECTION_META: Record<OpnameSection, { title: string; description: string }> = {
  status: {
    title: "Status LOP-LOP Mandor",
    description: "Rekap nilai pekerjaan, retensi, plavon, potongan HDPE, kasbon, dan status mandor.",
  },
  progress: {
    title: "Input Progress Mandor",
    description: "Catat progress pekerjaan lapangan berdasarkan LOP, designator, alat kerja, dan mandor.",
  },
  kasbon: {
    title: "Input Kasbon Mandor",
    description: "Kelola pencatatan kasbon mandor per LOP.",
  },
};

const PROGRESS_OPTIONS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

function formatRp(val: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function OpnameMandorView({
  section,
  initialLopId,
  initialMandorId,
}: {
  section: OpnameSection;
  initialLopId?: string;
  initialMandorId?: string;
}) {
  const [loading, setLoading] = useState(true);
  const [db, setDb] = useState<AppDatabase | null>(null);

  const [selectedMandorFilter, setSelectedMandorFilter] = useState(
    initialMandorId || "ALL"
  );
  const [progFilterLop, setProgFilterLop] = useState(initialLopId || "ALL");
  const [ksbFilterLop, setKsbFilterLop] = useState(initialLopId || "ALL");
  const [ksbFilterMandor, setKsbFilterMandor] = useState(
    initialMandorId || "ALL"
  );

  const [progDialogOpen, setProgDialogOpen] = useState(false);
  const [progEditId, setProgEditId] = useState<string | null>(null);
  const [progTanggal, setProgTanggal] = useState(todayIso());
  const [progLopId, setProgLopId] = useState("");
  const [progDesignatorId, setProgDesignatorId] = useState("");
  const [progJenis, setProgJenis] = useState("");
  const [progVolume, setProgVolume] = useState("");
  const [progSatuan, setProgSatuan] = useState("");
  const [progPersen, setProgPersen] = useState("100");
  const [progAlatId, setProgAlatId] = useState("");
  const [progMandorId, setProgMandorId] = useState("");

  const [ksbDialogOpen, setKsbDialogOpen] = useState(false);
  const [ksbEditId, setKsbEditId] = useState<string | null>(null);
  const [ksbTanggal, setKsbTanggal] = useState(todayIso());
  const [ksbLopId, setKsbLopId] = useState("");
  const [ksbRincian, setKsbRincian] = useState("");
  const [ksbNilai, setKsbNilai] = useState("");
  const [ksbMandorId, setKsbMandorId] = useState("");

  const [hdpeEdits, setHdpeEdits] = useState<
    Record<string, { desain: string; aktual: string }>
  >({});

  const loadData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await fetch("/api/opname", { cache: "no-store" });
      const data = (await res.json()) as AppDatabase;
      setDb(data);

      if (data.lops.length > 0) {
        setProgLopId((prev) =>
          prev && data.lops.some((l) => l.id === prev) ? prev : data.lops[0].id
        );
        setKsbLopId((prev) =>
          prev && data.lops.some((l) => l.id === prev) ? prev : data.lops[0].id
        );
      }
      if (data.designators.length > 0) {
        setProgDesignatorId((prev) => {
          const valid = prev ? data.designators.find((d) => d.id === prev) : undefined;
          const target = valid ?? data.designators[0];
          setProgJenis(target.jenis);
          setProgSatuan(target.satuan);
          return target.id;
        });
      }
      if (data.alatKerja.length > 0) {
        setProgAlatId((prev) =>
          prev && data.alatKerja.some((a) => a.id === prev) ? prev : data.alatKerja[0].id
        );
      }
      if (data.mandors.length > 0) {
        setProgMandorId((prev) =>
          prev && data.mandors.some((m) => m.id === prev) ? prev : data.mandors[0].id
        );
        setKsbMandorId((prev) =>
          prev && data.mandors.some((m) => m.id === prev) ? prev : data.mandors[0].id
        );
      }

      const nextHdpe: Record<string, { desain: string; aktual: string }> = {};
      for (const h of data.hdpeUsages) {
        nextHdpe[`${h.lopId}__${h.mandorId}`] = {
          desain: String(h.hdpeDesainMeter),
          aktual: String(h.hdpeAktualMeter),
        };
      }
      setHdpeEdits(nextHdpe);
    } catch {
      toast.error("Gagal memuat data Opname Mandor.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/opname", { cache: "no-store" })
      .then((res) => res.json() as Promise<AppDatabase>)
      .then((data) => {
        if (!active) return;
        setDb(data);
        if (data.lops.length > 0) {
          setProgLopId((prev) =>
            prev && data.lops.some((l) => l.id === prev) ? prev : data.lops[0].id
          );
          setKsbLopId((prev) =>
            prev && data.lops.some((l) => l.id === prev) ? prev : data.lops[0].id
          );
        }
        if (data.designators.length > 0) {
          setProgDesignatorId((prev) => {
            const valid = prev ? data.designators.find((d) => d.id === prev) : undefined;
            const target = valid ?? data.designators[0];
            setProgJenis(target.jenis);
            setProgSatuan(target.satuan);
            return target.id;
          });
        }
        if (data.alatKerja.length > 0) {
          setProgAlatId((prev) =>
            prev && data.alatKerja.some((a) => a.id === prev) ? prev : data.alatKerja[0].id
          );
        }
        if (data.mandors.length > 0) {
          setProgMandorId((prev) =>
            prev && data.mandors.some((m) => m.id === prev) ? prev : data.mandors[0].id
          );
          setKsbMandorId((prev) =>
            prev && data.mandors.some((m) => m.id === prev) ? prev : data.mandors[0].id
          );
        }
        const nextHdpe: Record<string, { desain: string; aktual: string }> = {};
        for (const h of data.hdpeUsages) {
          nextHdpe[`${h.lopId}__${h.mandorId}`] = {
            desain: String(h.hdpeDesainMeter),
            aktual: String(h.hdpeAktualMeter),
          };
        }
        setHdpeEdits(nextHdpe);
      })
      .catch(() => {
        if (!active) return;
        toast.error("Gagal memuat data Opname Mandor.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleSelectDesignator(desId: string | null) {
    if (!desId) return;
    setProgDesignatorId(desId);
    const found = db?.designators.find((d) => d.id === desId);
    if (found) {
      setProgJenis(found.jenis);
      setProgSatuan(found.satuan);
    }
  }

  async function handleSaveProgress(e: FormEvent) {
    e.preventDefault();
    if (!progLopId || !progDesignatorId || !progMandorId) {
      toast.error("Lengkapi LOP, Designator, dan Mandor terlebih dahulu.");
      return;
    }
    try {
      const method = progEditId ? "PUT" : "POST";
      const itemPayload = {
        ...(progEditId ? { id: progEditId } : {}),
        tanggal: progTanggal,
        lopId: progLopId,
        designatorId: progDesignatorId,
        jenis: progJenis,
        volume: Number(progVolume) || 0,
        satuan: progSatuan,
        progressPersen: Number(progPersen) || 100,
        alatKerjaId: progAlatId,
        mandorId: progMandorId,
      };
      const res = await fetch("/api/opname", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "progressEntries",
          item: itemPayload,
        }),
      });
      const result = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(result.error || "Gagal menyimpan progress.");
      toast.success(progEditId ? "Progress diperbarui." : "Progress mandor tersimpan.");
      setProgDialogOpen(false);
      setProgEditId(null);
      setProgVolume("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan.");
    }
  }

  function openNewProgressDialog() {
    setProgEditId(null);
    setProgTanggal(todayIso());
    setProgVolume("");
    setProgPersen("100");
    const targetLop =
      (progFilterLop !== "ALL"
        ? db?.lops.find((l) => l.id === progFilterLop)
        : undefined) ?? db?.lops[0];
    if (targetLop) setProgLopId(targetLop.id);
    if (db?.designators[0]) {
      setProgDesignatorId(db.designators[0].id);
      setProgJenis(db.designators[0].jenis);
      setProgSatuan(db.designators[0].satuan);
    }
    if (db?.alatKerja[0]) setProgAlatId(db.alatKerja[0].id);
    const defaultMandorId = targetLop?.mandorId || db?.mandors[0]?.id || "";
    if (defaultMandorId) setProgMandorId(defaultMandorId);
    setProgDialogOpen(true);
  }

  function startEditProgress(entry: AppDatabase["progressEntries"][number]) {
    setProgEditId(entry.id);
    setProgTanggal(entry.tanggal);
    setProgLopId(entry.lopId);
    setProgDesignatorId(entry.designatorId);
    setProgJenis(entry.jenis);
    setProgVolume(String(entry.volume));
    setProgSatuan(entry.satuan);
    setProgPersen(String(entry.progressPersen));
    setProgAlatId(entry.alatKerjaId);
    setProgMandorId(entry.mandorId);
    setProgDialogOpen(true);
  }

  async function handleSaveKasbon(e: FormEvent) {
    e.preventDefault();
    if (!ksbLopId || !ksbMandorId || !ksbRincian.trim()) {
      toast.error("Lengkapi LOP, Mandor, dan Rincian Kasbon.");
      return;
    }
    try {
      const method = ksbEditId ? "PUT" : "POST";
      const payload = ksbEditId
        ? {
            entity: "kasbonEntries",
            item: {
              id: ksbEditId,
              tanggal: ksbTanggal,
              lopId: ksbLopId,
              rincian: ksbRincian,
              nilai: Number(ksbNilai) || 0,
              mandorId: ksbMandorId,
            },
          }
        : {
            entity: "kasbonEntries",
            item: {
              tanggal: ksbTanggal,
              lopId: ksbLopId,
              rincian: ksbRincian,
              nilai: Number(ksbNilai) || 0,
              mandorId: ksbMandorId,
            },
          };

      const res = await fetch("/api/opname", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(result.error || "Gagal menyimpan kasbon.");
      toast.success(ksbEditId ? "Kasbon diperbarui." : "Kasbon ditambahkan.");
      setKsbDialogOpen(false);
      setKsbEditId(null);
      setKsbRincian("");
      setKsbNilai("");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan.");
    }
  }

  function openNewKasbonDialog() {
    setKsbEditId(null);
    setKsbTanggal(todayIso());
    setKsbRincian("");
    setKsbNilai("");
    const targetLop =
      (ksbFilterLop !== "ALL"
        ? db?.lops.find((l) => l.id === ksbFilterLop)
        : undefined) ?? db?.lops[0];
    if (targetLop) setKsbLopId(targetLop.id);
    const defaultMandorId =
      (ksbFilterMandor !== "ALL" ? ksbFilterMandor : undefined) ??
      targetLop?.mandorId ??
      db?.mandors[0]?.id ??
      "";
    if (defaultMandorId) setKsbMandorId(defaultMandorId);
    setKsbDialogOpen(true);
  }

  function startEditKasbon(entry: KasbonEntry) {
    setKsbEditId(entry.id);
    setKsbTanggal(entry.tanggal);
    setKsbLopId(entry.lopId);
    setKsbRincian(entry.rincian);
    setKsbNilai(String(entry.nilai));
    setKsbMandorId(entry.mandorId);
    setKsbDialogOpen(true);
  }

  async function handleDeleteEntry(entity: "progressEntries" | "kasbonEntries", id: string) {
    try {
      const res = await fetch(
        `/api/opname?entity=${encodeURIComponent(entity)}&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Gagal menghapus data.");
      toast.success("Data dihapus.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus.");
    }
  }

  async function handleSyncFromBoq() {
    try {
      const res = await fetch("/api/opname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "syncFromBoq", item: {} }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        syncedHdpe?: number;
        syncedProgress?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(json.error || "Gagal sinkronisasi dari BOQ.");
      toast.success(
        `Sinkronisasi BOQ selesai (${json.syncedProgress ?? 0} progress baru, ${json.syncedHdpe ?? 0} HDPE diperbarui).`
      );
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal sinkronisasi BOQ.");
    }
  }

  async function handleSaveHdpe(lopId: string, mandorId: string) {
    const key = `${lopId}__${mandorId}`;
    const cur = hdpeEdits[key] ?? { desain: "0", aktual: "0" };
    try {
      const res = await fetch("/api/opname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "hdpeUsages",
          item: {
            lopId,
            mandorId,
            hdpeDesainMeter: Number(cur.desain) || 0,
            hdpeAktualMeter: Number(cur.aktual) || 0,
          },
        }),
      });
      if (!res.ok) throw new Error("Gagal menyimpan pemakaian HDPE.");
      toast.success("Pemakaian HDPE disimpan.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan HDPE.");
    }
  }

  async function handleSaveScheme(
    lopId: string,
    mandorId: string,
    scheme: OpnameMandorScheme
  ) {
    try {
      const res = await fetch("/api/opname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "lopMandorSchemes",
          item: { lopId, mandorId, scheme },
        }),
      });
      if (!res.ok) throw new Error("Gagal menyimpan skema opname.");
      toast.success(
        scheme === "70_30"
          ? "Skema diubah ke 70:30 (70% Mandor)."
          : "Skema diubah ke Normal (100%)."
      );
      await loadData(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan skema opname."
      );
    }
  }

  const statusRows = useMemo(() => {
    if (!db) return [];
    const pairKeys = new Set<string>();
    for (const p of db.progressEntries) pairKeys.add(`${p.lopId}__${p.mandorId}`);
    for (const k of db.kasbonEntries) pairKeys.add(`${k.lopId}__${k.mandorId}`);
    for (const h of db.hdpeUsages) pairKeys.add(`${h.lopId}__${h.mandorId}`);

    const retensiPct = db.settings.retensiPersen;
    const tolPct = db.settings.hdpeToleransiPersen;
    const hdpeHarga = db.settings.hdpeHargaPerMeter;

    return Array.from(pairKeys).map((key) => {
      const [lopId, mandorId] = key.split("__");
      const lop = db.lops.find((l) => l.id === lopId);
      const mandor = db.mandors.find((m) => m.id === mandorId);

      const progs = db.progressEntries.filter(
        (p) => p.lopId === lopId && p.mandorId === mandorId
      );
      const nilaiBruto = progs.reduce((acc, p) => {
        const des = db.designators.find((d) => d.id === p.designatorId);
        const custom = db.mandorPrices?.find(
          (mp) => mp.mandorId === mandorId && mp.designatorId === p.designatorId
        );
        const harga = custom ? custom.hargaSatuan : (des?.hargaSatuan ?? 0);
        return acc + p.volume * harga * (p.progressPersen / 100);
      }, 0);

      const schemeEntry = db.lopMandorSchemes?.find(
        (s) => s.lopId === lopId && s.mandorId === mandorId
      );
      const scheme: OpnameMandorScheme =
        schemeEntry?.scheme ?? lop?.opnameScheme ?? "normal";
      const porsiPersen = scheme === "70_30" ? 70 : 100;
      const nilaiPekerjaan = nilaiBruto * (porsiPersen / 100);
      const porsiPerusahaan = nilaiBruto - nilaiPekerjaan;

      const nilaiRetensi = nilaiPekerjaan * (retensiPct / 100);
      const plavon = nilaiPekerjaan - nilaiRetensi;

      const hdpeInput = hdpeEdits[key] ?? { desain: "0", aktual: "0" };
      const desainM = Number(hdpeInput.desain) || 0;
      const aktualM = Number(hdpeInput.aktual) || 0;
      const batasToleransi = desainM * (1 + tolPct / 100);
      const kelebihanHdpe = Math.max(0, aktualM - batasToleransi);
      const potonganHdpe = kelebihanHdpe * hdpeHarga;

      const kasbons = db.kasbonEntries.filter(
        (k) => k.lopId === lopId && k.mandorId === mandorId
      );
      const totalKasbon = kasbons.reduce((acc, k) => acc + k.nilai, 0);

      const statusMandor = plavon - potonganHdpe - totalKasbon;
      const statusMandorPlusRetensi = nilaiPekerjaan - potonganHdpe - totalKasbon;

      return {
        key,
        lopId,
        mandorId,
        lopName: lop?.name ?? lopId,
        mandorName: mandor?.name ?? mandorId,
        scheme,
        porsiPersen,
        nilaiBruto,
        porsiPerusahaan,
        nilaiPekerjaan,
        retensiPct,
        nilaiRetensi,
        plavon,
        kelebihanHdpe,
        potonganHdpe,
        kasbons,
        totalKasbon,
        statusMandor,
        statusMandorPlusRetensi,
      };
    });
  }, [db, hdpeEdits]);

  const filteredStatusRows = useMemo(() => {
    if (selectedMandorFilter === "ALL") return statusRows;
    return statusRows.filter((r) => r.mandorId === selectedMandorFilter);
  }, [statusRows, selectedMandorFilter]);

  const highlightTotals = useMemo(() => {
    return filteredStatusRows.reduce(
      (acc, r) => ({
        nilaiPekerjaan: acc.nilaiPekerjaan + r.nilaiPekerjaan,
        plavon: acc.plavon + r.plavon,
        potonganHdpe: acc.potonganHdpe + r.potonganHdpe,
        totalKasbon: acc.totalKasbon + r.totalKasbon,
        statusMandor: acc.statusMandor + r.statusMandor,
        statusMandorPlusRetensi: acc.statusMandorPlusRetensi + r.statusMandorPlusRetensi,
      }),
      {
        nilaiPekerjaan: 0,
        plavon: 0,
        potonganHdpe: 0,
        totalKasbon: 0,
        statusMandor: 0,
        statusMandorPlusRetensi: 0,
      }
    );
  }, [filteredStatusRows]);

  const statusTable = useTableSortFilter<
    (typeof filteredStatusRows)[number],
    | "lopName"
    | "nilaiPekerjaan"
    | "nilaiRetensi"
    | "plavon"
    | "potonganHdpe"
    | "totalKasbon"
    | "statusMandor"
    | "statusMandorPlusRetensi"
  >(
    filteredStatusRows,
    useCallback(
      (r) =>
        `${r.lopName} ${r.mandorName} ${r.kasbons.map((k) => k.rincian).join(" ")}`,
      []
    ),
    useCallback((r, k) => r[k], [])
  );

  const enrichedProgress = useMemo(() => {
    if (!db) return [];
    const list =
      progFilterLop === "ALL"
        ? db.progressEntries
        : db.progressEntries.filter((p) => p.lopId === progFilterLop);
    return list.map((p) => {
      const lop = db.lops.find((l) => l.id === p.lopId);
      const des = db.designators.find((d) => d.id === p.designatorId);
      const alat = db.alatKerja.find((a) => a.id === p.alatKerjaId);
      const mandor = db.mandors.find((m) => m.id === p.mandorId);
      return {
        raw: p,
        lopName: lop?.name ?? p.lopId,
        desCode: des?.code ?? p.designatorId,
        alatName: alat?.name ?? "-",
        mandorName: mandor?.name ?? p.mandorId,
      };
    });
  }, [db, progFilterLop]);

  const progressTable = useTableSortFilter<
    (typeof enrichedProgress)[number],
    "tanggal" | "lopName" | "desCode" | "jenis" | "volume" | "satuan" | "progressPersen" | "alatName" | "mandorName"
  >(
    enrichedProgress,
    useCallback(
      (r) =>
        `${r.raw.tanggal} ${r.lopName} ${r.desCode} ${r.raw.jenis} ${r.raw.satuan} ${r.alatName} ${r.mandorName}`,
      []
    ),
    useCallback((r, k) => {
      if (k === "tanggal") return r.raw.tanggal;
      if (k === "jenis") return r.raw.jenis;
      if (k === "volume") return r.raw.volume;
      if (k === "satuan") return r.raw.satuan;
      if (k === "progressPersen") return r.raw.progressPersen;
      return r[k];
    }, [])
  );

  const enrichedKasbon = useMemo(() => {
    if (!db) return [];
    const list = db.kasbonEntries.filter((k) => {
      if (ksbFilterLop !== "ALL" && k.lopId !== ksbFilterLop) return false;
      if (ksbFilterMandor !== "ALL" && k.mandorId !== ksbFilterMandor) return false;
      return true;
    });
    return list.map((k) => {
      const lop = db.lops.find((l) => l.id === k.lopId);
      const mandor = db.mandors.find((m) => m.id === k.mandorId);
      return {
        raw: k,
        lopName: lop?.name ?? k.lopId,
        mandorName: mandor?.name ?? k.mandorId,
      };
    });
  }, [db, ksbFilterLop, ksbFilterMandor]);

  const kasbonTable = useTableSortFilter<
    (typeof enrichedKasbon)[number],
    "tanggal" | "lopName" | "rincian" | "nilai" | "mandorName"
  >(
    enrichedKasbon,
    useCallback(
      (r) => `${r.raw.tanggal} ${r.lopName} ${r.raw.rincian} ${r.mandorName}`,
      []
    ),
    useCallback((r, k) => {
      if (k === "tanggal") return r.raw.tanggal;
      if (k === "rincian") return r.raw.rincian;
      if (k === "nilai") return r.raw.nilai;
      return r[k];
    }, [])
  );

  const totalSemuaKasbon = useMemo(() => {
    return kasbonTable.rows.reduce((acc, k) => acc + k.raw.nilai, 0);
  }, [kasbonTable.rows]);

  const selectedMandorLabel = useMemo(() => {
    if (selectedMandorFilter === "ALL") return "Semua Mandor";
    return db?.mandors.find((m) => m.id === selectedMandorFilter)?.name ?? "Pilih Mandor";
  }, [selectedMandorFilter, db]);

  const progLopKontrakId = useMemo(() => {
    const l = db?.lops.find((x) => x.id === progLopId);
    if (!l) return "";
    if (l.kontrakId) return l.kontrakId;
    const sp = l.suratPesananId
      ? db?.suratPesanans.find((s) => s.id === l.suratPesananId)
      : undefined;
    return sp?.kontrakId ?? "";
  }, [db, progLopId]);

  const progDesignatorOptions = useMemo(() => {
    if (!db) return [];
    return resolveDesignatorsForKontrak(db.designators, progLopKontrakId).effectiveDesignators;
  }, [db, progLopKontrakId]);

  const progLopLabel = useMemo(() => {
    const l = db?.lops.find((x) => x.id === progLopId);
    return l ? `${l.name}${l.area ? ` (${l.area})` : ""}` : "Pilih LOP";
  }, [db, progLopId]);

  const progDesLabel = useMemo(() => {
    const d = db?.designators.find((x) => x.id === progDesignatorId);
    if (!d) return "Pilih Designator";
    const khsNo = d.kontrakId
      ? db?.kontraks.find((k) => k.id === d.kontrakId)?.noKhs
      : null;
    return `${d.code} [${khsNo ?? "Standar"}]`;
  }, [db, progDesignatorId]);

  const progAlatLabel = useMemo(() => {
    return db?.alatKerja.find((x) => x.id === progAlatId)?.name ?? "Pilih Alat Kerja";
  }, [db, progAlatId]);

  const progMandorLabel = useMemo(() => {
    return db?.mandors.find((x) => x.id === progMandorId)?.name ?? "Pilih Mandor";
  }, [db, progMandorId]);

  const progEffectivePrice = useMemo(() => {
    const des = db?.designators.find((x) => x.id === progDesignatorId);
    const custom = db?.mandorPrices?.find(
      (mp) => mp.mandorId === progMandorId && mp.designatorId === progDesignatorId
    );
    return {
      harga: custom ? custom.hargaSatuan : (des?.hargaSatuan ?? 0),
      isCustom: Boolean(custom),
    };
  }, [db, progDesignatorId, progMandorId]);

  const ksbLopLabel = useMemo(() => {
    return db?.lops.find((x) => x.id === ksbLopId)?.name ?? "Pilih LOP";
  }, [db, ksbLopId]);

  const ksbMandorLabel = useMemo(() => {
    return db?.mandors.find((x) => x.id === ksbMandorId)?.name ?? "Pilih Mandor";
  }, [db, ksbMandorId]);

  const meta = SECTION_META[section];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-1 rounded-lg border bg-muted/40 p-1 w-fit">
        {(
          [
            { key: "status", label: "Status LOP-LOP", href: "/opname-mandor/status" },
            { key: "progress", label: "Input Progress", href: "/opname-mandor/progress" },
            { key: "kasbon", label: "Input Kasbon", href: "/opname-mandor/kasbon" },
          ] as const
        ).map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              section === tab.key
                ? "bg-background text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{meta.title}</h1>
          <p className="text-sm text-muted-foreground">{meta.description}</p>
        </div>
        <div className="flex items-center gap-3">
          {section === "status" && (
            <Select
              value={selectedMandorFilter}
              onValueChange={(v) => setSelectedMandorFilter(String(v || "ALL"))}
            >
              <SelectTrigger className="w-[260px]">
                <SelectValue placeholder="Pilih Mandor">{selectedMandorLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Mandor</SelectItem>
                {db?.mandors.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {(section === "status" || section === "progress") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleSyncFromBoq()}
              title="Tarik data Aktual BOQ & HDPE dari Detail LOP ke Opname Mandor"
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Tarik dari BOQ LOP
            </Button>
          )}
          {loading && <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />}
        </div>
      </div>

      {section === "status" && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-medium">Highlight Mandor</h2>
              <p className="text-sm text-muted-foreground">
                Ringkasan nilai pekerjaan, plavon, kasbon, dan status mandor terpilih.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-md border bg-card p-3">
                <div className="text-xs text-muted-foreground">Total Nilai Pekerjaan</div>
                <div className="mt-1 text-lg font-semibold">
                  {formatRp(highlightTotals.nilaiPekerjaan)}
                </div>
              </div>
              <div className="rounded-md border bg-card p-3">
                <div className="text-xs text-muted-foreground">
                  Total Plavon (-{db?.settings.retensiPersen ?? 5}% Retensi)
                </div>
                <div className="mt-1 text-lg font-semibold">
                  {formatRp(highlightTotals.plavon)}
                </div>
              </div>
              <div className="rounded-md border bg-card p-3">
                <div className="text-xs text-muted-foreground">
                  Total Kasbon &amp; Pot. HDPE
                </div>
                <div className="mt-1 text-lg font-semibold text-destructive">
                  {formatRp(highlightTotals.totalKasbon + highlightTotals.potonganHdpe)}
                </div>
              </div>
              <div className="rounded-md border bg-card p-3">
                <div className="text-xs text-muted-foreground">Status Mandor</div>
                <div className="mt-1 text-lg font-semibold">
                  {formatRp(highlightTotals.statusMandor)}
                </div>
              </div>
              <div className="rounded-md border bg-card p-3">
                <div className="text-xs text-muted-foreground">
                  Status + Retensi ({db?.settings.retensiPersen ?? 5}%)
                </div>
                <div className="mt-1 text-lg font-semibold">
                  {formatRp(highlightTotals.statusMandorPlusRetensi)}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <h2 className="text-base font-medium">Rekap per LOP</h2>
                <p className="text-sm text-muted-foreground">
                  Retensi ({db?.settings.retensiPersen ?? 5}%) &amp; toleransi HDPE (
                  {db?.settings.hdpeToleransiPersen ?? 3}%) diambil otomatis dari Master Data.
                </p>
              </div>
              <TableFilterBar
                value={statusTable.search}
                onChange={statusTable.setSearch}
                placeholder="Filter LOP / mandor..."
                sort={statusTable.sort}
                onSortChange={statusTable.setSort}
                sortOptions={[
                  { key: "lopName", label: "LOP / Mandor" },
                  { key: "nilaiPekerjaan", label: "Nilai Pekerjaan" },
                  { key: "nilaiRetensi", label: "Retensi" },
                  { key: "plavon", label: "Plavon" },
                  { key: "potonganHdpe", label: "Potongan HDPE" },
                  { key: "totalKasbon", label: "Total Kasbon" },
                  { key: "statusMandor", label: "Status Mandor" },
                  { key: "statusMandorPlusRetensi", label: "Status + Retensi" },
                ]}
              />
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      label="LOP / Mandor"
                      sortKey="lopName"
                      sort={statusTable.sort}
                      onSort={statusTable.toggleSort}
                    />
                    <TableHead>Skema</TableHead>
                    <SortableTableHead
                      label="Nilai Pekerjaan"
                      sortKey="nilaiPekerjaan"
                      sort={statusTable.sort}
                      onSort={statusTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label={`Retensi (${db?.settings.retensiPersen ?? 5}%)`}
                      sortKey="nilaiRetensi"
                      sort={statusTable.sort}
                      onSort={statusTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label="Plavon"
                      sortKey="plavon"
                      sort={statusTable.sort}
                      onSort={statusTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label={`Potongan HDPE (>${db?.settings.hdpeToleransiPersen ?? 3}%)`}
                      sortKey="potonganHdpe"
                      sort={statusTable.sort}
                      onSort={statusTable.toggleSort}
                    />
                    <TableHead>Rincian Kasbon</TableHead>
                    <SortableTableHead
                      label="Total Kasbon"
                      sortKey="totalKasbon"
                      sort={statusTable.sort}
                      onSort={statusTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label="Status Mandor"
                      sortKey="statusMandor"
                      sort={statusTable.sort}
                      onSort={statusTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label={`Status + Retensi (${db?.settings.retensiPersen ?? 5}%)`}
                      sortKey="statusMandorPlusRetensi"
                      sort={statusTable.sort}
                      onSort={statusTable.toggleSort}
                      align="right"
                    />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {statusTable.pagedRows.length > 0 ? (
                    statusTable.pagedRows.map((row) => {
                      const hdpeVal = hdpeEdits[row.key] ?? { desain: "0", aktual: "0" };
                      return (
                        <TableRow key={row.key}>
                          <TableCell>
                            <div className="font-medium">{row.lopName}</div>
                            <div className="text-xs text-muted-foreground">{row.mandorName}</div>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={row.scheme}
                              onValueChange={(v) =>
                                void handleSaveScheme(
                                  row.lopId,
                                  row.mandorId,
                                  v === "70_30" ? "70_30" : "normal"
                                )
                              }
                            >
                              <SelectTrigger className="h-8 w-[124px] text-xs">
                                <SelectValue>
                                  {row.scheme === "70_30" ? "70:30 (70%)" : "Normal (100%)"}
                                </SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="normal">Normal (100%)</SelectItem>
                                <SelectItem value="70_30">70:30 (70%)</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            <Link
                              href={`/opname-mandor/progress?lopId=${encodeURIComponent(row.lopId)}`}
                              className="hover:text-primary hover:underline"
                              title="Lihat / tambah progress untuk LOP ini"
                            >
                              {formatRp(row.nilaiPekerjaan)}
                            </Link>
                            {row.scheme === "70_30" && (
                              <div className="mt-0.5 text-[11px] font-normal text-muted-foreground">
                                70% dari {formatRp(row.nilaiBruto)} · 30%: {formatRp(row.porsiPerusahaan)}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-muted-foreground">
                            {formatRp(row.nilaiRetensi)}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {formatRp(row.plavon)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Input
                                type="number"
                                step="any"
                                className="h-7 w-16 text-xs"
                                placeholder="Desain"
                                title="HDPE Desain (m)"
                                value={hdpeVal.desain}
                                onChange={(e) =>
                                  setHdpeEdits((prev) => ({
                                    ...prev,
                                    [row.key]: { ...hdpeVal, desain: e.target.value },
                                  }))
                                }
                              />
                              <span className="text-xs text-muted-foreground">/</span>
                              <Input
                                type="number"
                                step="any"
                                className="h-7 w-16 text-xs"
                                placeholder="Aktual"
                                title="HDPE Aktual (m)"
                                value={hdpeVal.aktual}
                                onChange={(e) =>
                                  setHdpeEdits((prev) => ({
                                    ...prev,
                                    [row.key]: { ...hdpeVal, aktual: e.target.value },
                                  }))
                                }
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="h-7 w-7"
                                title="Simpan HDPE"
                                onClick={() => void handleSaveHdpe(row.lopId, row.mandorId)}
                              >
                                <Save className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <div className="mt-1 text-xs text-destructive">
                              {row.potonganHdpe > 0
                                ? `-${formatRp(row.potonganHdpe)} (+${row.kelebihanHdpe.toFixed(1)} m)`
                                : "Aman (Rp 0)"}
                            </div>
                          </TableCell>
                          <TableCell>
                            {row.kasbons.length > 0 ? (
                              <ul className="space-y-0.5 text-xs">
                                {row.kasbons.map((k) => (
                                  <li key={k.id}>
                                    • {k.rincian}: {formatRp(k.nilai)}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-xs text-muted-foreground">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-medium text-destructive">
                            <Link
                              href={`/opname-mandor/kasbon?lopId=${encodeURIComponent(row.lopId)}&mandorId=${encodeURIComponent(row.mandorId)}`}
                              className="hover:underline"
                              title="Lihat / tambah kasbon untuk LOP & mandor ini"
                            >
                              {formatRp(row.totalKasbon)}
                            </Link>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="font-semibold">{formatRp(row.statusMandor)}</div>
                            <Badge
                              variant={row.statusMandor >= 0 ? "secondary" : "destructive"}
                              className="mt-1"
                            >
                              {row.statusMandor >= 0 ? "Sisa Bayar" : "Minus / Lebih Bayar"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="font-semibold">
                              {formatRp(row.statusMandorPlusRetensi)}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center text-muted-foreground">
                        Belum ada data progress atau kasbon untuk mandor ini.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <TablePagination {...statusTable.paginationProps} />
            </div>
          </div>
        </div>
      )}

      {section === "progress" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="text-base font-medium">Daftar Progress Mandor</h2>
              <p className="text-sm text-muted-foreground">
                Input &amp; kelola progress pekerjaan mandor via pop-up.
              </p>
            </div>
            <TableFilterBar
              value={progressTable.search}
              onChange={progressTable.setSearch}
              placeholder="Filter progress..."
              sort={progressTable.sort}
              onSortChange={progressTable.setSort}
              sortOptions={[
                { key: "tanggal", label: "Tanggal" },
                { key: "lopName", label: "LOP" },
                { key: "desCode", label: "Designator" },
                { key: "jenis", label: "Jenis" },
                { key: "volume", label: "Volume" },
                { key: "satuan", label: "Satuan" },
                { key: "progressPersen", label: "Progress" },
                { key: "alatName", label: "Alat Kerja" },
                { key: "mandorName", label: "Mandor" },
              ]}
              actions={
                <Button type="button" onClick={openNewProgressDialog}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Tambah Progress
                </Button>
              }
            >
              <Select
                value={progFilterLop}
                onValueChange={(v) => setProgFilterLop(String(v || "ALL"))}
              >
                <SelectTrigger className="h-9 w-[150px]">
                  <SelectValue placeholder="Filter LOP">
                    {progFilterLop === "ALL"
                      ? "Semua LOP"
                      : db?.lops.find((l) => l.id === progFilterLop)?.name ?? "Semua LOP"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua LOP</SelectItem>
                  {db?.lops.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </TableFilterBar>
          </div>
          <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      label="Tanggal"
                      sortKey="tanggal"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                    />
                    <SortableTableHead
                      label="LOP"
                      sortKey="lopName"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Designator"
                      sortKey="desCode"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Jenis"
                      sortKey="jenis"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Volume"
                      sortKey="volume"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label="Satuan"
                      sortKey="satuan"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Progress"
                      sortKey="progressPersen"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label="Alat Kerja"
                      sortKey="alatName"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Mandor"
                      sortKey="mandorName"
                      sort={progressTable.sort}
                      onSort={progressTable.toggleSort}
                    />
                    <TableHead className="w-24 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {progressTable.pagedRows.length > 0 ? (
                    progressTable.pagedRows.map((row) => {
                      const p = row.raw;
                      return (
                        <TableRow key={p.id}>
                          <TableCell>{p.tanggal}</TableCell>
                          <TableCell className="font-medium">{row.lopName}</TableCell>
                          <TableCell>{row.desCode}</TableCell>
                          <TableCell>{p.jenis}</TableCell>
                          <TableCell className="text-right">{p.volume}</TableCell>
                          <TableCell>{p.satuan}</TableCell>
                          <TableCell className="text-right">
                            <Badge variant="outline">{p.progressPersen}%</Badge>
                          </TableCell>
                          <TableCell>{row.alatName}</TableCell>
                          <TableCell>{row.mandorName}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => startEditProgress(p)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => void handleDeleteEntry("progressEntries", p.id)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center text-muted-foreground">
                        Belum ada data progress mandor.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <TablePagination {...progressTable.paginationProps} />
          </div>

          <Dialog open={progDialogOpen} onOpenChange={setProgDialogOpen}>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {progEditId ? "Edit Progress Mandor" : "Tambah Progress Mandor"}
                </DialogTitle>
                <DialogDescription>
                  LOP, Designator, Jenis, Satuan, Alat Kerja, dan Mandor diambil dari Master Data.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveProgress} className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Tanggal</Label>
                  <Input
                    type="date"
                    value={progTanggal}
                    onChange={(e) => setProgTanggal(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">LOP</Label>
                  <Select value={progLopId} onValueChange={(v) => setProgLopId(String(v || ""))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih LOP">{progLopLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {db?.lops.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name} {l.area ? `(${l.area})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Designator</Label>
                  <Select value={progDesignatorId} onValueChange={handleSelectDesignator}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Designator">{progDesLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {progDesignatorOptions.map((d) => {
                        const khsNo = d.kontrakId
                          ? db?.kontraks.find((k) => k.id === d.kontrakId)?.noKhs
                          : null;
                        return (
                          <SelectItem key={d.id} value={d.id}>
                            {d.code} [{khsNo ?? "Standar"}] — {d.jenis}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Jenis (Master Data)</Label>
                  <Input value={progJenis} readOnly className="bg-muted/50" />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Volume</Label>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    placeholder="0"
                    value={progVolume}
                    onChange={(e) => setProgVolume(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Satuan (Master Data)</Label>
                  <Input value={progSatuan} readOnly className="bg-muted/50" />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Progress (%)</Label>
                  <Select value={progPersen} onValueChange={(v) => setProgPersen(String(v || "100"))}>
                    <SelectTrigger>
                      <SelectValue>{progPersen}%</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {PROGRESS_OPTIONS.map((pct) => (
                        <SelectItem key={pct} value={String(pct)}>
                          {pct}%
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Alat Kerja</Label>
                  <Select value={progAlatId} onValueChange={(v) => setProgAlatId(String(v || ""))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Alat Kerja">{progAlatLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {db?.alatKerja.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <Label className="text-xs">Mandor</Label>
                  <Select value={progMandorId} onValueChange={(v) => setProgMandorId(String(v || ""))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Mandor">{progMandorLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {db?.mandors.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Harga satuan berlaku ({progEffectivePrice.isCustom ? "Harga Khusus Mandor" : "Harga Standar"}):{" "}
                    <strong>{formatRp(progEffectivePrice.harga)}</strong>
                  </p>
                </div>

                <DialogFooter className="sm:col-span-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setProgDialogOpen(false)}
                  >
                    Batal
                  </Button>
                  <Button type="submit">
                    <Save className="mr-1.5 h-4 w-4" />
                    {progEditId ? "Simpan Perubahan" : "Simpan Progress"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {section === "kasbon" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-3">
              <h2 className="text-base font-medium">Daftar Kasbon Mandor</h2>
              <Badge variant="secondary">Total: {formatRp(totalSemuaKasbon)}</Badge>
            </div>
            <TableFilterBar
              value={kasbonTable.search}
              onChange={kasbonTable.setSearch}
              placeholder="Filter kasbon..."
              sort={kasbonTable.sort}
              onSortChange={kasbonTable.setSort}
              sortOptions={[
                { key: "tanggal", label: "Tanggal" },
                { key: "lopName", label: "LOP Name" },
                { key: "rincian", label: "Rincian" },
                { key: "nilai", label: "Nilai Kasbon" },
                { key: "mandorName", label: "Nama Mandor" },
              ]}
              actions={
                <Button type="button" onClick={openNewKasbonDialog}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Tambah Kasbon
                </Button>
              }
            >
              <Select
                value={ksbFilterLop}
                onValueChange={(v) => setKsbFilterLop(String(v || "ALL"))}
              >
                <SelectTrigger className="h-9 w-[135px]" aria-label="Filter LOP">
                  <SelectValue placeholder="Filter LOP">
                    {ksbFilterLop === "ALL"
                      ? "Semua LOP"
                      : db?.lops.find((l) => l.id === ksbFilterLop)?.name ?? "Semua LOP"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua LOP</SelectItem>
                  {db?.lops.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={ksbFilterMandor}
                onValueChange={(v) => setKsbFilterMandor(String(v || "ALL"))}
              >
                <SelectTrigger className="h-9 w-[155px]" aria-label="Filter Mandor">
                  <SelectValue placeholder="Filter Mandor">
                    {ksbFilterMandor === "ALL"
                      ? "Semua Mandor"
                      : db?.mandors.find((m) => m.id === ksbFilterMandor)?.name ?? "Semua Mandor"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">Semua Mandor</SelectItem>
                  {db?.mandors.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </TableFilterBar>
          </div>
          <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      label="Tanggal"
                      sortKey="tanggal"
                      sort={kasbonTable.sort}
                      onSort={kasbonTable.toggleSort}
                    />
                    <SortableTableHead
                      label="LOP Name"
                      sortKey="lopName"
                      sort={kasbonTable.sort}
                      onSort={kasbonTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Rincian Kasbon"
                      sortKey="rincian"
                      sort={kasbonTable.sort}
                      onSort={kasbonTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Nilai Kasbon"
                      sortKey="nilai"
                      sort={kasbonTable.sort}
                      onSort={kasbonTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label="Nama Mandor"
                      sortKey="mandorName"
                      sort={kasbonTable.sort}
                      onSort={kasbonTable.toggleSort}
                    />
                    <TableHead className="w-24 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {kasbonTable.pagedRows.length > 0 ? (
                    kasbonTable.pagedRows.map((row) => {
                      const k = row.raw;
                      return (
                        <TableRow key={k.id}>
                          <TableCell>{k.tanggal}</TableCell>
                          <TableCell className="font-medium">{row.lopName}</TableCell>
                          <TableCell>{k.rincian}</TableCell>
                          <TableCell className="text-right font-medium">
                            {formatRp(k.nilai)}
                          </TableCell>
                          <TableCell>{row.mandorName}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => startEditKasbon(k)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => void handleDeleteEntry("kasbonEntries", k.id)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        Belum ada data kasbon mandor.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <TablePagination {...kasbonTable.paginationProps} />
          </div>

          <Dialog open={ksbDialogOpen} onOpenChange={setKsbDialogOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {ksbEditId ? "Edit Kasbon Mandor" : "Tambah Kasbon Mandor"}
                </DialogTitle>
                <DialogDescription>
                  Isi rincian dan nilai kasbon mandor berdasarkan LOP.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSaveKasbon} className="space-y-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Tanggal</Label>
                  <Input
                    type="date"
                    value={ksbTanggal}
                    onChange={(e) => setKsbTanggal(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">LOP Name</Label>
                  <Select value={ksbLopId} onValueChange={(v) => setKsbLopId(String(v || ""))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih LOP">{ksbLopLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {db?.lops.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Rincian Kasbon</Label>
                  <Input
                    placeholder="Contoh: Uang makan tim / BBM"
                    value={ksbRincian}
                    onChange={(e) => setKsbRincian(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Nilai Kasbon (Rp)</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={ksbNilai}
                    onChange={(e) => setKsbNilai(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Nama Mandor</Label>
                  <Select value={ksbMandorId} onValueChange={(v) => setKsbMandorId(String(v || ""))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Mandor">{ksbMandorLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {db?.mandors.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setKsbDialogOpen(false)}
                  >
                    Batal
                  </Button>
                  <Button type="submit">
                    <Save className="mr-1.5 h-4 w-4" />
                    {ksbEditId ? "Simpan Perubahan" : "Simpan Kasbon"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </div>
  );
}
