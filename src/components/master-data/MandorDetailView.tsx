"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CreditCard,
  IdCard,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { AppDatabase } from "@/types/opname";
import { AssignLopDialog } from "./AssignLopDialog";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatRp, removeMasterEntity, submitMasterEntity } from "./master-helpers";

/**
 * Halaman detail untuk satu Mandor, menampung profil, harga khusus per designator,
 * dan ringkasan LOP/pekerjaan/kasbon dalam tab yang mudah dikembangkan.
 */
export function MandorDetailView({ mandorId }: { mandorId: string }) {
  const [loading, setLoading] = useState(true);
  const [db, setDb] = useState<AppDatabase | null>(null);

  // Edit profil mandor dialog
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [mndName, setMndName] = useState("");
  const [mndKtp, setMndKtp] = useState("");
  const [mndTelp, setMndTelp] = useState("");
  const [mndRek, setMndRek] = useState("");

  // Harga khusus dialog
  const [mpDialogOpen, setMpDialogOpen] = useState(false);
  const [mpEditId, setMpEditId] = useState<string | null>(null);
  const [mpDesignatorId, setMpDesignatorId] = useState("");
  const [mpHarga, setMpHarga] = useState("");
  const [assignLopOpen, setAssignLopOpen] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/opname", { cache: "no-store" });
      if (!res.ok) throw new Error("Gagal memuat detail mandor.");
      const data = (await res.json()) as AppDatabase;
      setDb(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/opname", { cache: "no-store" })
      .then((res) => {
        if (!res.ok) throw new Error("Gagal memuat detail mandor.");
        return res.json() as Promise<AppDatabase>;
      })
      .then((data) => {
        if (!active) return;
        setDb(data);
      })
      .catch((err) => {
        if (!active) return;
        toast.error(err instanceof Error ? err.message : "Gagal memuat data.");
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const mandor = useMemo(
    () => db?.mandors.find((m) => m.id === mandorId) ?? null,
    [db, mandorId]
  );

  const designators = useMemo(() => db?.designators ?? [], [db]);

  const priceRows = useMemo(() => {
    if (!db) return [];
    return db.mandorPrices
      .filter((mp) => mp.mandorId === mandorId)
      .map((mp) => {
        const des = db.designators.find((d) => d.id === mp.designatorId);
        const desHargaStandar = des?.hargaSatuan ?? 0;
        return {
          ...mp,
          desCode: des?.code ?? mp.designatorId,
          desJenis: des?.jenis ?? "-",
          desSatuan: des?.satuan ?? "-",
          desHargaStandar,
          selisih: mp.hargaSatuan - desHargaStandar,
        };
      });
  }, [db, mandorId]);

  const priceTable = useTableSortFilter<
    (typeof priceRows)[number],
    "desCode" | "desJenis" | "desSatuan" | "desHargaStandar" | "hargaSatuan" | "selisih"
  >(
    priceRows,
    useCallback((r) => `${r.desCode} ${r.desJenis} ${r.desSatuan}`, []),
    useCallback((r, k) => r[k], [])
  );

  const mandorProgress = useMemo(
    () => (db?.progressEntries ?? []).filter((p) => p.mandorId === mandorId),
    [db, mandorId]
  );

  const mandorKasbon = useMemo(
    () => (db?.kasbonEntries ?? []).filter((k) => k.mandorId === mandorId),
    [db, mandorId]
  );

  const nilaiPekerjaanTotal = useMemo(() => {
    if (!db) return 0;
    return mandorProgress.reduce((acc, p) => {
      const custom = db.mandorPrices.find(
        (mp) => mp.mandorId === mandorId && mp.designatorId === p.designatorId
      );
      const des = db.designators.find((d) => d.id === p.designatorId);
      const harga = custom ? custom.hargaSatuan : (des?.hargaSatuan ?? 0);
      const lop = db.lops.find((l) => l.id === p.lopId);
      const scheme =
        db.lopMandorSchemes?.find(
          (s) => s.lopId === p.lopId && s.mandorId === mandorId
        )?.scheme ??
        lop?.opnameScheme ??
        "normal";
      const raw = p.volume * harga * (p.progressPersen / 100);
      return acc + (scheme === "70_30" ? raw * 0.7 : raw);
    }, 0);
  }, [db, mandorId, mandorProgress]);

  const totalKasbon = useMemo(
    () => mandorKasbon.reduce((acc, k) => acc + k.nilai, 0),
    [mandorKasbon]
  );

  const lopSummaryRows = useMemo(() => {
    if (!db) return [];
    const lopIds = new Set<string>();
    for (const p of mandorProgress) lopIds.add(p.lopId);
    for (const k of mandorKasbon) lopIds.add(k.lopId);
    for (const h of db.hdpeUsages) {
      if (h.mandorId === mandorId) lopIds.add(h.lopId);
    }
    for (const l of db.lops) {
      if (l.mandorId === mandorId) lopIds.add(l.id);
    }

    return Array.from(lopIds).map((lopId) => {
      const lop = db.lops.find((l) => l.id === lopId);
      const progs = mandorProgress.filter((p) => p.lopId === lopId);
      const ksbs = mandorKasbon.filter((k) => k.lopId === lopId);
      const nilaiBruto = progs.reduce((acc, p) => {
        const custom = db.mandorPrices.find(
          (mp) => mp.mandorId === mandorId && mp.designatorId === p.designatorId
        );
        const des = db.designators.find((d) => d.id === p.designatorId);
        const harga = custom ? custom.hargaSatuan : (des?.hargaSatuan ?? 0);
        return acc + p.volume * harga * (p.progressPersen / 100);
      }, 0);
      const scheme =
        db.lopMandorSchemes?.find(
          (s) => s.lopId === lopId && s.mandorId === mandorId
        )?.scheme ??
        lop?.opnameScheme ??
        "normal";
      const nilaiPekerjaan =
        scheme === "70_30" ? nilaiBruto * 0.7 : nilaiBruto;
      const totalKasbonLop = ksbs.reduce((acc, k) => acc + k.nilai, 0);
      return {
        lopId,
        lopName: lop?.name ?? lopId,
        lopArea: lop?.area ?? "-",
        lopRegion: lop?.region || "-",
        jumlahProgress: progs.length,
        nilaiPekerjaan,
        totalKasbon: totalKasbonLop,
      };
    });
  }, [db, mandorId, mandorProgress, mandorKasbon]);

  const lopSummaryTable = useTableSortFilter<
    (typeof lopSummaryRows)[number],
    "lopName" | "lopArea" | "lopRegion" | "jumlahProgress" | "nilaiPekerjaan" | "totalKasbon"
  >(
    lopSummaryRows,
    useCallback((r) => `${r.lopName} ${r.lopArea} ${r.lopRegion}`, []),
    useCallback((r, k) => r[k], [])
  );

  const mpSelectedDes = designators.find((d) => d.id === mpDesignatorId);
  const mpSelectedDesLabel = mpSelectedDes
    ? `${mpSelectedDes.code} — ${mpSelectedDes.jenis}`
    : "Pilih Designator";

  function openEditProfile() {
    if (!mandor) return;
    setMndName(mandor.name);
    setMndKtp(mandor.noKtp);
    setMndTelp(mandor.noTelp);
    setMndRek(mandor.noRek);
    setProfileDialogOpen(true);
  }

  function openAddPrice() {
    setMpEditId(null);
    const firstDes = designators[0];
    setMpDesignatorId(firstDes?.id ?? "");
    setMpHarga(firstDes ? String(firstDes.hargaSatuan) : "");
    setMpDialogOpen(true);
  }

  if (loading && !db) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat detail mandor...
      </div>
    );
  }

  if (!mandor) {
    return (
      <div className="space-y-4">
        <Link
          href="/master-data/mandor"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Kembali ke Master Mandor
        </Link>
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Data mandor tidak ditemukan atau sudah dihapus.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Link
              href="/master-data/mandor"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Master Mandor
            </Link>
            <Badge variant="secondary">{priceRows.length} Harga Khusus</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{mandor.name}</h1>
          <p className="text-sm text-muted-foreground">
            Kelola identitas, harga satuan khusus per designator, dan ringkasan pekerjaan mandor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => setAssignLopOpen(true)}>
            <MapPin className="mr-1.5 h-4 w-4" />
            Atur LOP ({(db?.lops ?? []).filter((l) => l.mandorId === mandor.id).length})
          </Button>
          <Button type="button" variant="outline" onClick={openEditProfile}>
            <Pencil className="mr-1.5 h-4 w-4" />
            Edit Profil
          </Button>
        </div>
      </div>

      {/* Ringkasan Identitas & Nilai */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">No. KTP</CardTitle>
            <IdCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{mandor.noKtp || "-"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">No. Telepon</CardTitle>
            <Phone className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{mandor.noTelp || "-"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              No. Rekening
            </CardTitle>
            <CreditCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{mandor.noRek || "-"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Pekerjaan / Kasbon
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-0.5">
            <p className="text-sm font-semibold">{formatRp(nilaiPekerjaanTotal)}</p>
            <p className="text-xs text-muted-foreground">Kasbon: {formatRp(totalKasbon)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Tab modular untuk harga khusus mandor dan pengembangan informasi lain ke depan */}
      <Tabs defaultValue="harga" className="space-y-4">
        <TabsList>
          <TabsTrigger value="harga">Harga Khusus Mandor ({priceRows.length})</TabsTrigger>
          <TabsTrigger value="aktivitas">
            Ringkasan LOP &amp; Aktivitas ({lopSummaryRows.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="harga" className="space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-sm text-muted-foreground">
              Tarif satuan khusus per designator untuk mandor ini.
            </p>
            <TableFilterBar
              value={priceTable.search}
              onChange={priceTable.setSearch}
              placeholder="Filter designator..."
              sort={priceTable.sort}
              onSortChange={priceTable.setSort}
              sortOptions={[
                { key: "desCode", label: "Designator" },
                { key: "desJenis", label: "Jenis" },
                { key: "desSatuan", label: "Satuan" },
                { key: "desHargaStandar", label: "Harga Standar" },
                { key: "hargaSatuan", label: "Harga Mandor" },
                { key: "selisih", label: "Selisih" },
              ]}
              actions={
                <Button type="button" onClick={openAddPrice}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Atur Harga Khusus
                </Button>
              }
            />
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="Designator"
                    sortKey="desCode"
                    sort={priceTable.sort}
                    onSort={priceTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Jenis Pekerjaan"
                    sortKey="desJenis"
                    sort={priceTable.sort}
                    onSort={priceTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Satuan"
                    sortKey="desSatuan"
                    sort={priceTable.sort}
                    onSort={priceTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Harga Standar"
                    sortKey="desHargaStandar"
                    sort={priceTable.sort}
                    onSort={priceTable.toggleSort}
                    align="right"
                  />
                  <SortableTableHead
                    label="Harga Khusus Mandor"
                    sortKey="hargaSatuan"
                    sort={priceTable.sort}
                    onSort={priceTable.toggleSort}
                    align="right"
                  />
                  <SortableTableHead
                    label="Selisih"
                    sortKey="selisih"
                    sort={priceTable.sort}
                    onSort={priceTable.toggleSort}
                    align="right"
                  />
                  <TableHead className="w-24 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {priceTable.pagedRows.length > 0 ? (
                  priceTable.pagedRows.map((mp) => (
                    <TableRow key={mp.id}>
                      <TableCell className="font-medium">
                        <Badge variant="outline">{mp.desCode}</Badge>
                      </TableCell>
                      <TableCell>{mp.desJenis}</TableCell>
                      <TableCell>{mp.desSatuan}</TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {formatRp(mp.desHargaStandar)}
                      </TableCell>
                      <TableCell className="text-right font-semibold">
                        {formatRp(mp.hargaSatuan)}
                      </TableCell>
                      <TableCell className="text-right text-xs">
                        {mp.selisih === 0 ? (
                          <span className="text-muted-foreground">Sama</span>
                        ) : mp.selisih > 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            +{formatRp(mp.selisih)}
                          </span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400">
                            {formatRp(mp.selisih)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setMpEditId(mp.id);
                              setMpDesignatorId(mp.designatorId);
                              setMpHarga(String(mp.hargaSatuan));
                              setMpDialogOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={async () => {
                              const ok = await removeMasterEntity("mandorPrices", mp.id);
                              if (ok) await loadData();
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground">
                      Belum ada harga khusus untuk mandor ini. Opname akan memakai Harga Standar
                      Designator secara otomatis.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...priceTable.paginationProps} />
          </div>
        </TabsContent>

        <TabsContent value="aktivitas" className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-sm text-muted-foreground">
              Rekap otomatis berdasarkan input Progress &amp; Kasbon mandor ini per LOP.
            </p>
            <TableFilterBar
              value={lopSummaryTable.search}
              onChange={lopSummaryTable.setSearch}
              placeholder="Filter LOP / area..."
              sort={lopSummaryTable.sort}
              onSortChange={lopSummaryTable.setSort}
              sortOptions={[
                { key: "lopName", label: "LOP" },
                { key: "lopArea", label: "Area" },
                { key: "lopRegion", label: "Region" },
                { key: "jumlahProgress", label: "Progress" },
                { key: "nilaiPekerjaan", label: "Nilai Pekerjaan" },
                { key: "totalKasbon", label: "Total Kasbon" },
              ]}
            />
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="LOP"
                    sortKey="lopName"
                    sort={lopSummaryTable.sort}
                    onSort={lopSummaryTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Area"
                    sortKey="lopArea"
                    sort={lopSummaryTable.sort}
                    onSort={lopSummaryTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Region"
                    sortKey="lopRegion"
                    sort={lopSummaryTable.sort}
                    onSort={lopSummaryTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Jumlah Progress"
                    sortKey="jumlahProgress"
                    sort={lopSummaryTable.sort}
                    onSort={lopSummaryTable.toggleSort}
                    align="right"
                  />
                  <SortableTableHead
                    label="Nilai Pekerjaan"
                    sortKey="nilaiPekerjaan"
                    sort={lopSummaryTable.sort}
                    onSort={lopSummaryTable.toggleSort}
                    align="right"
                  />
                  <SortableTableHead
                    label="Total Kasbon"
                    sortKey="totalKasbon"
                    sort={lopSummaryTable.sort}
                    onSort={lopSummaryTable.toggleSort}
                    align="right"
                  />
                </TableRow>
              </TableHeader>
              <TableBody>
                {lopSummaryTable.pagedRows.length > 0 ? (
                  lopSummaryTable.pagedRows.map((row) => (
                    <TableRow key={row.lopId}>
                      <TableCell className="font-medium">{row.lopName}</TableCell>
                      <TableCell>{row.lopArea}</TableCell>
                      <TableCell>{row.lopRegion}</TableCell>
                      <TableCell className="text-right">{row.jumlahProgress}</TableCell>
                      <TableCell className="text-right font-medium">
                        {formatRp(row.nilaiPekerjaan)}
                      </TableCell>
                      <TableCell className="text-right">{formatRp(row.totalKasbon)}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      Belum ada riwayat progress atau kasbon untuk mandor ini.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...lopSummaryTable.paginationProps} />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Link
              href="/opname-mandor/progress"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Lihat Progress
            </Link>
            <Link
              href="/opname-mandor/kasbon"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Lihat Kasbon
            </Link>
            <Link
              href="/opname-mandor/status"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Status LOP-LOP
            </Link>
          </div>
        </TabsContent>
      </Tabs>

      {/* Dialog Edit Profil Mandor */}
      <Dialog open={profileDialogOpen} onOpenChange={setProfileDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Profil Mandor</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await submitMasterEntity(
                "mandors",
                { name: mndName, noKtp: mndKtp, noTelp: mndTelp, noRek: mndRek },
                mandor.id
              );
              if (ok) {
                setProfileDialogOpen(false);
                await loadData();
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label className="text-xs">Nama Mandor</Label>
              <Input
                value={mndName}
                onChange={(e) => setMndName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">No. KTP</Label>
              <Input value={mndKtp} onChange={(e) => setMndKtp(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">No. Telepon</Label>
              <Input value={mndTelp} onChange={(e) => setMndTelp(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">No. Rekening</Label>
              <Input value={mndRek} onChange={(e) => setMndRek(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setProfileDialogOpen(false)}>
                Batal
              </Button>
              <Button type="submit">
                <Save className="mr-1.5 h-4 w-4" />
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Tambah / Edit Harga Khusus Mandor */}
      <Dialog open={mpDialogOpen} onOpenChange={setMpDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {mpEditId ? "Edit Harga Khusus Mandor" : "Atur Harga Khusus Mandor"}
            </DialogTitle>
            <DialogDescription>
              Tentukan harga satuan khusus untuk <strong>{mandor.name}</strong>.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await submitMasterEntity(
                "mandorPrices",
                {
                  mandorId: mandor.id,
                  designatorId: mpDesignatorId,
                  hargaSatuan: Number(mpHarga) || 0,
                },
                mpEditId
              );
              if (ok) {
                setMpDialogOpen(false);
                setMpEditId(null);
                await loadData();
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label className="text-xs">Designator</Label>
              <Select
                value={mpDesignatorId}
                onValueChange={(v) => {
                  const nextId = String(v || "");
                  setMpDesignatorId(nextId);
                  const d = designators.find((x) => x.id === nextId);
                  if (d && !mpEditId) setMpHarga(String(d.hargaSatuan));
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pilih Designator">{mpSelectedDesLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {designators.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.code} — {d.jenis}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {mpSelectedDes && (
              <p className="text-xs text-muted-foreground">
                Harga Standar ({mpSelectedDes.satuan}): {formatRp(mpSelectedDes.hargaSatuan)}
              </p>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs">Harga Khusus Mandor (Rp)</Label>
              <Input
                type="number"
                min={0}
                value={mpHarga}
                onChange={(e) => setMpHarga(e.target.value)}
                required
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMpDialogOpen(false)}>
                Batal
              </Button>
              <Button type="submit">
                <Save className="mr-1.5 h-4 w-4" />
                {mpEditId ? "Update Harga" : "Simpan Harga"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {db && mandor && (
        <AssignLopDialog
          key={`mandor-detail-${mandor.id}-${assignLopOpen ? "open" : "closed"}`}
          open={assignLopOpen}
          onOpenChange={setAssignLopOpen}
          entity="mandors"
          entityId={mandor.id}
          title={`Atur LOP — Mandor ${mandor.name}`}
          description="Pilih LOP terdaftar yang ditangani oleh Mandor ini."
          lops={db.lops}
          initialLopIds={db.lops.filter((l) => l.mandorId === mandor.id).map((l) => l.id)}
          onSaved={loadData}
        />
      )}
    </div>
  );
}
