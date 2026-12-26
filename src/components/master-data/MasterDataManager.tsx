"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, MapPin, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type {
  MasterAlatKerja,
  MasterBank,
  MasterDesignator,
  MasterDistrict,
  MasterKontrak,
  MasterLop,
  MasterMandor,
  MasterMandorPrice,
  MasterSettings,
} from "@/types/opname";
import { AssignLopDialog, LopMultiSelectChecklist } from "./AssignLopDialog";
import { BankLogoBadge } from "@/components/shared/BankLogoBadge";
import { RowActionMenu } from "@/components/shared/RowActionMenu";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatRp, removeMasterEntity, submitMasterEntity } from "./master-helpers";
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

export type MasterSection =
  | "lop"
  | "designator"
  | "alat"
  | "mandor"
  | "hargaMandor"
  | "settings";

const SECTION_META: Record<MasterSection, { title: string; description: string }> = {
  lop: {
    title: "Master Data LOP",
    description: "Kelola daftar kode, area, dan region LOP proyek.",
  },
  designator: {
    title: "Master Data Designator",
    description: "Kelola kode designator, jenis pekerjaan, satuan, dan harga standar.",
  },
  alat: {
    title: "Master Data Alat Kerja",
    description: "Kelola daftar alat kerja lapangan untuk opname mandor.",
  },
  mandor: {
    title: "Master Data Mandor",
    description: "Kelola identitas mandor (nama, KTP, telepon, dan rekening).",
  },
  hargaMandor: {
    title: "Master Harga Mandor",
    description: "Atur harga satuan khusus per mandor dan designator.",
  },
  settings: {
    title: "Pengaturan Retensi & HDPE",
    description: "Atur persentase retensi dan toleransi/harga potongan HDPE.",
  },
};

export function MasterDataManager({ section }: { section: MasterSection }) {
  const [loading, setLoading] = useState(true);
  const [lops, setLops] = useState<MasterLop[]>([]);
  const [districts, setDistricts] = useState<MasterDistrict[]>([]);
  const [designators, setDesignators] = useState<MasterDesignator[]>([]);
  const [kontraks, setKontraks] = useState<MasterKontrak[]>([]);
  const [alatKerja, setAlatKerja] = useState<MasterAlatKerja[]>([]);
  const [mandors, setMandors] = useState<MasterMandor[]>([]);
  const [banks, setBanks] = useState<MasterBank[]>([]);
  const [mandorPrices, setMandorPrices] = useState<MasterMandorPrice[]>([]);
  const [settings, setSettings] = useState<MasterSettings>({
    retensiPersen: 5,
    hdpeToleransiPersen: 3,
    hdpeHargaPerMeter: 18000,
  });

  // LOP form & edit
  const [lopDialogOpen, setLopDialogOpen] = useState(false);
  const [lopEditId, setLopEditId] = useState<string | null>(null);
  const [lopCustomId, setLopCustomId] = useState("");
  const [lopName, setLopName] = useState("");
  const [lopDistrictId, setLopDistrictId] = useState("NONE");
  const [lopArea, setLopArea] = useState("");
  const [lopRegion, setLopRegion] = useState("");
  const [lopRegionFilter, setLopRegionFilter] = useState("ALL");

  // Designator form & edit
  const [desDialogOpen, setDesDialogOpen] = useState(false);
  const [desEditId, setDesEditId] = useState<string | null>(null);
  const [desCode, setDesCode] = useState("");
  const [desJenis, setDesJenis] = useState("");
  const [desSatuan, setDesSatuan] = useState("");
  const [desHarga, setDesHarga] = useState("");
  const [desHargaMaterial, setDesHargaMaterial] = useState("");
  const [desHargaJasa, setDesHargaJasa] = useState("");

  // Alat Kerja form & edit
  const [alatDialogOpen, setAlatDialogOpen] = useState(false);
  const [alatEditId, setAlatEditId] = useState<string | null>(null);
  const [alatName, setAlatName] = useState("");

  // Mandor form & edit
  const [mndDialogOpen, setMndDialogOpen] = useState(false);
  const [mndEditId, setMndEditId] = useState<string | null>(null);
  const [mndName, setMndName] = useState("");
  const [mndKtp, setMndKtp] = useState("");
  const [mndTelp, setMndTelp] = useState("");
  const [mndBankId, setMndBankId] = useState("");
  const [mndRek, setMndRek] = useState("");
  const [mndLopIds, setMndLopIds] = useState<string[]>([]);
  const [assignMandorTarget, setAssignMandorTarget] = useState<{
    id: string;
    name: string;
    initialLopIds: string[];
  } | null>(null);

  // Harga Mandor form & edit
  const [mpFilterMandor, setMpFilterMandor] = useState("ALL");
  const [mpDialogOpen, setMpDialogOpen] = useState(false);
  const [mpEditId, setMpEditId] = useState<string | null>(null);
  const [mpMandorId, setMpMandorId] = useState("");
  const [mpDesignatorId, setMpDesignatorId] = useState("");
  const [mpHarga, setMpHarga] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/master-data", { cache: "no-store" });
      const data = (await res.json()) as {
        lops: MasterLop[];
        districts: MasterDistrict[];
        designators: MasterDesignator[];
        kontraks: MasterKontrak[];
        alatKerja: MasterAlatKerja[];
        mandors: MasterMandor[];
        banks?: MasterBank[];
        mandorPrices: MasterMandorPrice[];
        settings: MasterSettings;
      };
      setLops(data.lops ?? []);
      setDistricts(data.districts ?? []);
      setDesignators(data.designators ?? []);
      setKontraks(data.kontraks ?? []);
      setAlatKerja(data.alatKerja ?? []);
      setMandors(data.mandors ?? []);
      setBanks(data.banks ?? []);
      setMandorPrices(data.mandorPrices ?? []);
      if (data.settings) setSettings(data.settings);
      if (data.mandors?.length) {
        setMpMandorId((prev) => prev || data.mandors[0].id);
      }
      if (data.designators?.length) {
        setMpDesignatorId((prev) => prev || data.designators[0].id);
      }
    } catch {
      toast.error("Gagal memuat Master Data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/master-data", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setLops(data.lops ?? []);
        setDistricts(data.districts ?? []);
        setDesignators(data.designators ?? []);
        setKontraks(data.kontraks ?? []);
        setAlatKerja(data.alatKerja ?? []);
        setMandors(data.mandors ?? []);
        setBanks(data.banks ?? []);
        setMandorPrices(data.mandorPrices ?? []);
        if (data.settings) setSettings(data.settings);
        if (data.mandors?.length) {
          setMpMandorId((prev) => prev || data.mandors[0].id);
        }
        if (data.designators?.length) {
          setMpDesignatorId((prev) => prev || data.designators[0].id);
        }
      })
      .catch(() => {
        if (active) toast.error("Gagal memuat Master Data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveEntity(
    entity: string,
    item: Record<string, unknown>,
    editId: string | null,
    onDone: () => void
  ) {
    const ok = await submitMasterEntity(entity, item, editId);
    if (!ok) return;
    onDone();
    await loadData();
  }

  async function deleteEntity(entity: string, id: string) {
    const ok = await removeMasterEntity(entity, id);
    if (!ok) return;
    await loadData();
  }

  function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    void saveEntity(
      "settings",
      {
        retensiPersen: settings.retensiPersen,
        hdpeToleransiPersen: settings.hdpeToleransiPersen,
        hdpeHargaPerMeter: settings.hdpeHargaPerMeter,
      },
      null,
      () => {}
    );
  }

  // Unique regions for LOP dropdown filter
  const uniqueRegions = useMemo(() => {
    const set = new Set<string>();
    for (const l of lops) {
      if (l.region) set.add(l.region);
    }
    return Array.from(set).sort();
  }, [lops]);

  const regionFilteredLops = useMemo(() => {
    if (lopRegionFilter === "ALL") return lops;
    return lops.filter((l) => l.region === lopRegionFilter);
  }, [lops, lopRegionFilter]);

  const lopTable = useTableSortFilter<MasterLop, "id" | "name" | "area" | "region">(
    regionFilteredLops,
    useCallback((r) => `${r.id} ${r.name} ${r.area} ${r.region}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  const desTable = useTableSortFilter<
    MasterDesignator,
    "code" | "jenis" | "satuan" | "hargaSatuan" | "hargaMaterial" | "hargaJasa"
  >(
    designators,
    useCallback((r) => `${r.code} ${r.jenis} ${r.satuan}`, []),
    useCallback((r, k) => r[k] ?? 0, [])
  );

  const alatTable = useTableSortFilter<MasterAlatKerja, "name">(
    alatKerja,
    useCallback((r) => r.name, []),
    useCallback((r) => r.name, [])
  );

  const mndTable = useTableSortFilter<MasterMandor, "name" | "noKtp" | "noTelp" | "noRek">(
    mandors,
    useCallback((r) => `${r.name} ${r.noKtp} ${r.noTelp} ${r.noRek}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  const enrichedMandorPrices = useMemo(() => {
    const list =
      mpFilterMandor === "ALL"
        ? mandorPrices
        : mandorPrices.filter((mp) => mp.mandorId === mpFilterMandor);
    return list.map((mp) => {
      const mandor = mandors.find((m) => m.id === mp.mandorId);
      const des = designators.find((d) => d.id === mp.designatorId);
      const khs = des?.kontrakId ? kontraks.find((k) => k.id === des.kontrakId) : null;
      return {
        ...mp,
        mandorName: mandor?.name ?? mp.mandorId,
        desCode: des?.code ?? mp.designatorId,
        desKhs: khs?.noKhs ?? "Standar",
        desJenis: des?.jenis ?? "-",
        desSatuan: des?.satuan ?? "-",
        desHargaStandar: des?.hargaSatuan ?? 0,
      };
    });
  }, [mandorPrices, mpFilterMandor, mandors, designators, kontraks]);

  const mpTable = useTableSortFilter<
    (typeof enrichedMandorPrices)[number],
    "mandorName" | "desCode" | "desJenis" | "desSatuan" | "desHargaStandar" | "hargaSatuan"
  >(
    enrichedMandorPrices,
    useCallback(
      (r) => `${r.mandorName} ${r.desCode} ${r.desKhs} ${r.desJenis} ${r.desSatuan}`,
      []
    ),
    useCallback((r, k) => r[k], [])
  );

  const mpFilterLabel = useMemo(() => {
    if (mpFilterMandor === "ALL") return "Semua Mandor";
    return mandors.find((m) => m.id === mpFilterMandor)?.name ?? "Pilih Mandor";
  }, [mpFilterMandor, mandors]);

  const mpSelectedMandorLabel =
    mandors.find((m) => m.id === mpMandorId)?.name ?? "Pilih Mandor";
  const mpSelectedDes = designators.find((d) => d.id === mpDesignatorId);
  const mpSelectedDesKhs = mpSelectedDes?.kontrakId
    ? kontraks.find((k) => k.id === mpSelectedDes.kontrakId)?.noKhs
    : null;
  const mpSelectedDesLabel = mpSelectedDes
    ? `${mpSelectedDes.code} [${mpSelectedDesKhs ?? "Standar"}] — ${mpSelectedDes.jenis}`
    : "Pilih Designator";

  const meta = SECTION_META[section];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{meta.title}</h1>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          </div>
          <p className="text-sm text-muted-foreground">{meta.description}</p>
        </div>

        {section === "lop" && (
          <TableFilterBar
            value={lopTable.search}
            onChange={lopTable.setSearch}
            placeholder="Filter LOP / area..."
            sort={lopTable.sort}
            onSortChange={lopTable.setSort}
            sortOptions={[
              { key: "id", label: "ID LOP" },
              { key: "name", label: "Nama LOP" },
              { key: "area", label: "Area" },
              { key: "region", label: "Region" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setLopEditId(null);
                  setLopCustomId("");
                  setLopName("");
                  setLopDistrictId(districts[0]?.id ?? "NONE");
                  setLopArea(districts[0]?.name ?? "");
                  setLopRegion(districts[0]?.region ?? "");
                  setLopDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah LOP
              </Button>
            }
          >
            <Select
              value={lopRegionFilter}
              onValueChange={(v) => setLopRegionFilter(String(v || "ALL"))}
            >
              <SelectTrigger className="h-9 w-[150px]">
                <SelectValue placeholder="Filter Region">
                  {lopRegionFilter === "ALL" ? "Semua Region" : lopRegionFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Region</SelectItem>
                {uniqueRegions.map((reg) => (
                  <SelectItem key={reg} value={reg}>
                    {reg}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TableFilterBar>
        )}

        {section === "designator" && (
          <TableFilterBar
            value={desTable.search}
            onChange={desTable.setSearch}
            placeholder="Filter designator..."
            sort={desTable.sort}
            onSortChange={desTable.setSort}
            sortOptions={[
              { key: "code", label: "Designator" },
              { key: "jenis", label: "Jenis" },
              { key: "satuan", label: "Satuan" },
              { key: "hargaMaterial", label: "Material" },
              { key: "hargaJasa", label: "Jasa" },
              { key: "hargaSatuan", label: "Harga Standar" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setDesEditId(null);
                  setDesCode("");
                  setDesJenis("");
                  setDesSatuan("");
                  setDesHarga("");
                  setDesHargaMaterial("");
                  setDesHargaJasa("");
                  setDesDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Designator
              </Button>
            }
          />
        )}

        {section === "alat" && (
          <TableFilterBar
            value={alatTable.search}
            onChange={alatTable.setSearch}
            placeholder="Filter alat kerja..."
            sort={alatTable.sort}
            onSortChange={alatTable.setSort}
            sortOptions={[{ key: "name", label: "Nama Alat Kerja" }]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setAlatEditId(null);
                  setAlatName("");
                  setAlatDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Alat Kerja
              </Button>
            }
          />
        )}

        {section === "mandor" && (
          <TableFilterBar
            value={mndTable.search}
            onChange={mndTable.setSearch}
            placeholder="Filter mandor / KTP..."
            sort={mndTable.sort}
            onSortChange={mndTable.setSort}
            sortOptions={[
              { key: "name", label: "Nama Mandor" },
              { key: "noKtp", label: "No. KTP" },
              { key: "noTelp", label: "No. Telp" },
              { key: "noRek", label: "No. Rekening" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setMndEditId(null);
                  setMndName("");
                  setMndKtp("");
                  setMndTelp("");
                  setMndBankId("");
                  setMndRek("");
                  setMndLopIds([]);
                  setMndDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Mandor
              </Button>
            }
          />
        )}

        {section === "hargaMandor" && (
          <TableFilterBar
            value={mpTable.search}
            onChange={mpTable.setSearch}
            placeholder="Filter harga mandor..."
            sort={mpTable.sort}
            onSortChange={mpTable.setSort}
            sortOptions={[
              { key: "mandorName", label: "Mandor" },
              { key: "desCode", label: "Designator" },
              { key: "desJenis", label: "Jenis Pekerjaan" },
              { key: "desSatuan", label: "Satuan" },
              { key: "desHargaStandar", label: "Harga Standar" },
              { key: "hargaSatuan", label: "Harga Khusus" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setMpEditId(null);
                  const firstMnd = mandors[0]?.id ?? "";
                  const firstDes = designators[0];
                  setMpMandorId(mpFilterMandor !== "ALL" ? mpFilterMandor : firstMnd);
                  setMpDesignatorId(firstDes?.id ?? "");
                  setMpHarga(firstDes ? String(firstDes.hargaSatuan) : "");
                  setMpDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Atur Harga Mandor
              </Button>
            }
          >
            <Select
              value={mpFilterMandor}
              onValueChange={(v) => setMpFilterMandor(String(v || "ALL"))}
            >
              <SelectTrigger className="h-9 w-[160px]">
                <SelectValue placeholder="Filter Mandor">{mpFilterLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Mandor</SelectItem>
                {mandors.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TableFilterBar>
        )}
      </div>

      {/* LOP TABLE & DIALOG */}
      {section === "lop" && (
        <>
          <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      label="ID LOP"
                      sortKey="id"
                      sort={lopTable.sort}
                      onSort={lopTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Nama LOP"
                      sortKey="name"
                      sort={lopTable.sort}
                      onSort={lopTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Area"
                      sortKey="area"
                      sort={lopTable.sort}
                      onSort={lopTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Region"
                      sortKey="region"
                      sort={lopTable.sort}
                      onSort={lopTable.toggleSort}
                    />
                    <TableHead className="w-24 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lopTable.pagedRows.length > 0 ? (
                    lopTable.pagedRows.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="font-mono text-xs text-muted-foreground">{l.id}</TableCell>
                        <TableCell className="font-medium">{l.name}</TableCell>
                        <TableCell>{l.area || "-"}</TableCell>
                        <TableCell>{l.region || "-"}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setLopEditId(l.id);
                                setLopCustomId(l.id);
                                setLopName(l.name);
                                setLopDistrictId(l.districtId || "NONE");
                                setLopArea(l.area);
                                setLopRegion(l.region || "");
                                setLopDialogOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => void deleteEntity("lops", l.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">
                        Tidak ada data LOP yang cocok.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <TablePagination {...lopTable.paginationProps} />
          </div>

          <Dialog open={lopDialogOpen} onOpenChange={setLopDialogOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{lopEditId ? "Edit LOP" : "Tambah LOP"}</DialogTitle>
                <DialogDescription>
                  Masukkan nama/kode LOP, area pekerjaan, dan region.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "lops",
                    {
                      ...(lopEditId
                        ? { nextId: lopCustomId.trim() || lopEditId }
                        : lopCustomId.trim()
                          ? { id: lopCustomId.trim() }
                          : {}),
                      name: lopName,
                      districtId: lopDistrictId === "NONE" ? "" : lopDistrictId,
                      area: lopArea,
                      region: lopRegion,
                    },
                    lopEditId,
                    () => {
                      setLopDialogOpen(false);
                      setLopEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs">ID LOP</Label>
                  <Input
                    placeholder="Contoh: lop-mdx054 (kosongkan untuk otomatis)"
                    value={lopCustomId}
                    onChange={(e) => setLopCustomId(e.target.value)}
                    required={Boolean(lopEditId)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Nama / Kode LOP</Label>
                  <Input
                    placeholder="Contoh: MDX054"
                    value={lopName}
                    onChange={(e) => setLopName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">District / Area (dari Master District)</Label>
                  <Select
                    value={lopDistrictId}
                    onValueChange={(v) => {
                      const nextId = String(v || "NONE");
                      setLopDistrictId(nextId);
                      const d = districts.find((x) => x.id === nextId);
                      if (d) {
                        setLopArea(d.name);
                        if (d.region) setLopRegion(d.region);
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue>
                        {lopDistrictId === "NONE"
                          ? lopArea || "Pilih District"
                          : districts.find((d) => d.id === lopDistrictId)?.name || lopArea || "Pilih District"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Pilih District</SelectItem>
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
                  <Label className="text-xs">Region</Label>
                  <Input
                    placeholder="Contoh: 1 SUMBAGUT"
                    value={lopRegion}
                    onChange={(e) => setLopRegion(e.target.value)}
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setLopDialogOpen(false)}>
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
        </>
      )}

      {/* DESIGNATOR TABLE & DIALOG */}
      {section === "designator" && (
        <>
          <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      label="Designator"
                      sortKey="code"
                      sort={desTable.sort}
                      onSort={desTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Jenis"
                      sortKey="jenis"
                      sort={desTable.sort}
                      onSort={desTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Satuan"
                      sortKey="satuan"
                      sort={desTable.sort}
                      onSort={desTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Harga Material"
                      sortKey="hargaMaterial"
                      sort={desTable.sort}
                      onSort={desTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label="Harga Jasa"
                      sortKey="hargaJasa"
                      sort={desTable.sort}
                      onSort={desTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label="Harga Standar"
                      sortKey="hargaSatuan"
                      sort={desTable.sort}
                      onSort={desTable.toggleSort}
                      align="right"
                    />
                    <TableHead className="w-24 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {desTable.pagedRows.length > 0 ? (
                    desTable.pagedRows.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-medium">{d.code}</TableCell>
                        <TableCell>{d.jenis}</TableCell>
                        <TableCell>{d.satuan}</TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {d.hargaMaterial ? formatRp(d.hargaMaterial) : "-"}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {d.hargaJasa ? formatRp(d.hargaJasa) : "-"}
                        </TableCell>
                        <TableCell className="text-right">{formatRp(d.hargaSatuan)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setDesEditId(d.id);
                                setDesCode(d.code);
                                setDesJenis(d.jenis);
                                setDesSatuan(d.satuan);
                                setDesHarga(String(d.hargaSatuan));
                                setDesHargaMaterial(d.hargaMaterial ? String(d.hargaMaterial) : "");
                                setDesHargaJasa(d.hargaJasa ? String(d.hargaJasa) : "");
                                setDesDialogOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => void deleteEntity("designators", d.id)}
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
                        Tidak ada data Designator yang cocok.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <TablePagination {...desTable.paginationProps} />
          </div>

          <Dialog open={desDialogOpen} onOpenChange={setDesDialogOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{desEditId ? "Edit Designator" : "Tambah Designator"}</DialogTitle>
                <DialogDescription>
                  Jenis, satuan, dan harga standar otomatis tersedia di Opname Mandor.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "designators",
                    {
                      code: desCode,
                      jenis: desJenis,
                      satuan: desSatuan,
                      hargaSatuan: Number(desHarga) || 0,
                      hargaMaterial: Number(desHargaMaterial) || 0,
                      hargaJasa: Number(desHargaJasa) || 0,
                    },
                    desEditId,
                    () => {
                      setDesDialogOpen(false);
                      setDesEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs">Kode Designator</Label>
                  <Input
                    placeholder="Contoh: PU-AS-7-150"
                    value={desCode}
                    onChange={(e) => setDesCode(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Jenis Pekerjaan</Label>
                  <Input
                    placeholder="Contoh: Pengadaan & Pemasangan Tiang Besi 7m"
                    value={desJenis}
                    onChange={(e) => setDesJenis(e.target.value)}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Satuan</Label>
                    <Input
                      placeholder="Meter / Batang / Unit"
                      value={desSatuan}
                      onChange={(e) => setDesSatuan(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Harga Standar (Rp)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={desHarga}
                      onChange={(e) => setDesHarga(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Harga Material KHS (Opsional)</Label>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={desHargaMaterial}
                      onChange={(e) => setDesHargaMaterial(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Harga Jasa KHS (Opsional)</Label>
                    <Input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={desHargaJasa}
                      onChange={(e) => setDesHargaJasa(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDesDialogOpen(false)}>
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
        </>
      )}

      {/* ALAT KERJA TABLE & DIALOG */}
      {section === "alat" && (
        <>
          <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      label="Nama Alat Kerja"
                      sortKey="name"
                      sort={alatTable.sort}
                      onSort={alatTable.toggleSort}
                    />
                    <TableHead className="w-24 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {alatTable.pagedRows.length > 0 ? (
                    alatTable.pagedRows.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setAlatEditId(a.id);
                                setAlatName(a.name);
                                setAlatDialogOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => void deleteEntity("alatKerja", a.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center text-muted-foreground">
                        Tidak ada data Alat Kerja yang cocok.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <TablePagination {...alatTable.paginationProps} />
          </div>

          <Dialog open={alatDialogOpen} onOpenChange={setAlatDialogOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>{alatEditId ? "Edit Alat Kerja" : "Tambah Alat Kerja"}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity("alatKerja", { name: alatName }, alatEditId, () => {
                    setAlatDialogOpen(false);
                    setAlatEditId(null);
                  });
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs">Nama Alat Kerja</Label>
                  <Input
                    placeholder="Contoh: Fusion Splicer"
                    value={alatName}
                    onChange={(e) => setAlatName(e.target.value)}
                    required
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setAlatDialogOpen(false)}>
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
        </>
      )}

      {/* MANDOR TABLE & DIALOG */}
      {section === "mandor" && (
        <>
          <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      label="Nama Mandor"
                      sortKey="name"
                      sort={mndTable.sort}
                      onSort={mndTable.toggleSort}
                    />
                    <SortableTableHead
                      label="No. KTP"
                      sortKey="noKtp"
                      sort={mndTable.sort}
                      onSort={mndTable.toggleSort}
                    />
                    <SortableTableHead
                      label="No. Telp"
                      sortKey="noTelp"
                      sort={mndTable.sort}
                      onSort={mndTable.toggleSort}
                    />
                    <SortableTableHead
                      label="No. Rekening"
                      sortKey="noRek"
                      sort={mndTable.sort}
                      onSort={mndTable.toggleSort}
                    />
                    <TableHead>LOP Ditangani</TableHead>
                    <TableHead className="w-40 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mndTable.pagedRows.length > 0 ? (
                    mndTable.pagedRows.map((m) => {
                      const linkedLops = lops.filter((l) => l.mandorId === m.id);
                      const bankObj = m.bankId
                        ? banks.find((b) => b.id === m.bankId)
                        : undefined;
                      return (
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">{m.name}</TableCell>
                          <TableCell>{m.noKtp || "-"}</TableCell>
                          <TableCell>{m.noTelp || "-"}</TableCell>
                          <TableCell>
                            {bankObj || m.bankName || m.noRek ? (
                              <div className="flex items-center gap-2">
                                {bankObj && <BankLogoBadge bank={bankObj} size="sm" />}
                                <div className="min-w-0">
                                  {(bankObj?.name || m.bankName) && (
                                    <div className="text-xs text-muted-foreground">
                                      {bankObj?.name || m.bankName}
                                    </div>
                                  )}
                                  <div className="font-mono text-xs font-medium">
                                    {m.noRek || "-"}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              "-"
                            )}
                          </TableCell>
                          <TableCell>
                            {linkedLops.length === 0 ? (
                              <span className="text-xs text-muted-foreground">Belum ada LOP</span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1">
                                <Badge variant="secondary" className="font-mono text-[10px]">
                                  {linkedLops.length} LOP
                                </Badge>
                                {linkedLops.slice(0, 2).map((l) => (
                                  <Badge key={l.id} variant="outline" className="text-[11px] font-normal">
                                    {l.name}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  setAssignMandorTarget({
                                    id: m.id,
                                    name: m.name,
                                    initialLopIds: linkedLops.map((l) => l.id),
                                  })
                                }
                                className="h-7 px-2 text-xs"
                              >
                                <MapPin className="mr-1 h-3 w-3" />
                                Atur LOP
                              </Button>
                              <RowActionMenu
                                ariaLabel={`Menu aksi ${m.name}`}
                                detailHref={`/master-data/mandor/${m.id}`}
                                onEdit={() => {
                                  setMndEditId(m.id);
                                  setMndName(m.name);
                                  setMndKtp(m.noKtp);
                                  setMndTelp(m.noTelp);
                                  setMndBankId(m.bankId ?? "");
                                  setMndRek(m.noRek);
                                  setMndLopIds(linkedLops.map((l) => l.id));
                                  setMndDialogOpen(true);
                                }}
                                onDelete={() => void deleteEntity("mandors", m.id)}
                              />
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        Tidak ada data Mandor yang cocok.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <TablePagination {...mndTable.paginationProps} />
          </div>

          <Dialog open={mndDialogOpen} onOpenChange={setMndDialogOpen}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{mndEditId ? "Edit Mandor" : "Tambah Mandor"}</DialogTitle>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "mandors",
                    {
                      name: mndName,
                      noKtp: mndKtp,
                      noTelp: mndTelp,
                      bankId: mndBankId,
                      noRek: mndRek,
                      assignLopIds: mndLopIds,
                    },
                    mndEditId,
                    () => {
                      setMndDialogOpen(false);
                      setMndEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs">Nama Mandor</Label>
                  <Input
                    placeholder="Nama Lengkap Mandor"
                    value={mndName}
                    onChange={(e) => setMndName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">No. KTP</Label>
                  <Input
                    placeholder="NIK / No. KTP"
                    value={mndKtp}
                    onChange={(e) => setMndKtp(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">No. Telepon</Label>
                  <Input
                    placeholder="08xx-xxxx-xxxx"
                    value={mndTelp}
                    onChange={(e) => setMndTelp(e.target.value)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-xs">Bank</Label>
                      <a
                        href="/master-data/bank"
                        className="text-[11px] text-primary hover:underline"
                      >
                        Kelola Bank
                      </a>
                    </div>
                    <Select
                      value={mndBankId || "__NONE__"}
                      onValueChange={(v) =>
                        setMndBankId(v === "__NONE__" ? "" : String(v || ""))
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Pilih Bank">
                          {(() => {
                            const selected = banks.find((b) => b.id === mndBankId);
                            if (!selected) return "Pilih Bank";
                            return (
                              <span className="inline-flex items-center gap-2 truncate">
                                <BankLogoBadge bank={selected} size="sm" />
                                <span className="truncate">{selected.name}</span>
                              </span>
                            );
                          })()}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__NONE__">- Pilih Bank -</SelectItem>
                        {banks.map((b) => (
                          <SelectItem key={b.id} value={b.id}>
                            <span className="inline-flex items-center gap-2">
                              <BankLogoBadge bank={b} size="sm" />
                              <span>{b.name}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">No. Rekening</Label>
                    <Input
                      placeholder="Nomor Rekening"
                      value={mndRek}
                      onChange={(e) => setMndRek(e.target.value)}
                    />
                  </div>
                </div>
                <LopMultiSelectChecklist
                  label="Tetapkan ke LOP Terkait (Mandor)"
                  lops={lops}
                  selectedIds={mndLopIds}
                  onChange={setMndLopIds}
                  getHintBadge={(l) => {
                    if (l.mandorId && l.mandorId !== mndEditId) {
                      const other = mandors.find((x) => x.id === l.mandorId);
                      return other ? `Mandor: ${other.name}` : null;
                    }
                    return null;
                  }}
                  compact
                />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setMndDialogOpen(false)}>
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

          {assignMandorTarget && (
            <AssignLopDialog
              key={`mnd-${assignMandorTarget.id}`}
              open
              onOpenChange={(open) => !open && setAssignMandorTarget(null)}
              entity="mandors"
              entityId={assignMandorTarget.id}
              title={`Atur LOP — Mandor ${assignMandorTarget.name}`}
              description="Pilih lokasi/LOP yang ditangani oleh Mandor ini."
              lops={lops}
              initialLopIds={assignMandorTarget.initialLopIds}
              getHintBadge={(l) => {
                if (l.mandorId && l.mandorId !== assignMandorTarget.id) {
                  const other = mandors.find((x) => x.id === l.mandorId);
                  return other ? `Saat ini: ${other.name}` : null;
                }
                return null;
              }}
              onSaved={loadData}
            />
          )}
        </>
      )}

      {/* HARGA MANDOR TABLE & DIALOG */}
      {section === "hargaMandor" && (
        <>
          <div className="overflow-x-auto">
            <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      label="Mandor"
                      sortKey="mandorName"
                      sort={mpTable.sort}
                      onSort={mpTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Designator"
                      sortKey="desCode"
                      sort={mpTable.sort}
                      onSort={mpTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Jenis Pekerjaan"
                      sortKey="desJenis"
                      sort={mpTable.sort}
                      onSort={mpTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Satuan"
                      sortKey="desSatuan"
                      sort={mpTable.sort}
                      onSort={mpTable.toggleSort}
                    />
                    <SortableTableHead
                      label="Harga Standar"
                      sortKey="desHargaStandar"
                      sort={mpTable.sort}
                      onSort={mpTable.toggleSort}
                      align="right"
                    />
                    <SortableTableHead
                      label="Harga Khusus Mandor"
                      sortKey="hargaSatuan"
                      sort={mpTable.sort}
                      onSort={mpTable.toggleSort}
                      align="right"
                    />
                    <TableHead className="w-24 text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mpTable.pagedRows.length > 0 ? (
                    mpTable.pagedRows.map((mp) => (
                      <TableRow key={mp.id}>
                        <TableCell className="font-medium">{mp.mandorName}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline">{mp.desCode}</Badge>
                            <span className="text-[11px] text-muted-foreground">{mp.desKhs}</span>
                          </div>
                        </TableCell>
                        <TableCell>{mp.desJenis}</TableCell>
                        <TableCell>{mp.desSatuan}</TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {formatRp(mp.desHargaStandar)}
                        </TableCell>
                        <TableCell className="text-right font-semibold">
                          {formatRp(mp.hargaSatuan)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setMpEditId(mp.id);
                                setMpMandorId(mp.mandorId);
                                setMpDesignatorId(mp.designatorId);
                                setMpHarga(String(mp.hargaSatuan));
                                setMpDialogOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => void deleteEntity("mandorPrices", mp.id)}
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
                        Belum ada harga khusus per mandor. Jika belum diatur, Opname Mandor memakai Harga Standar Designator.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <TablePagination {...mpTable.paginationProps} />
          </div>

          <Dialog open={mpDialogOpen} onOpenChange={setMpDialogOpen}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>
                  {mpEditId ? "Edit Harga Khusus Mandor" : "Atur Harga Khusus Mandor"}
                </DialogTitle>
                <DialogDescription>
                  Tentukan harga satuan khusus untuk kombinasi Mandor &amp; Designator ini.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "mandorPrices",
                    {
                      mandorId: mpMandorId,
                      designatorId: mpDesignatorId,
                      hargaSatuan: Number(mpHarga) || 0,
                    },
                    mpEditId,
                    () => {
                      setMpDialogOpen(false);
                      setMpEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs">Mandor</Label>
                  <Select value={mpMandorId} onValueChange={(v) => setMpMandorId(String(v || ""))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Mandor">{mpSelectedMandorLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {mandors.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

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
                      {designators.map((d) => {
                        const khsNo = d.kontrakId
                          ? kontraks.find((k) => k.id === d.kontrakId)?.noKhs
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
                    Simpan Harga
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </>
      )}

      {/* SETTINGS */}
      {section === "settings" && (
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="text-base">Pengaturan Retensi &amp; Potongan HDPE</CardTitle>
            <CardDescription>
              Nilai ini otomatis dibaca oleh halaman Status LOP-LOP Mandor.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="retensi">Retensi (%)</Label>
                <Input
                  id="retensi"
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={settings.retensiPersen}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, retensiPersen: Number(e.target.value) }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tol-hdpe">Toleransi HDPE (%)</Label>
                <Input
                  id="tol-hdpe"
                  type="number"
                  min={0}
                  max={100}
                  step="any"
                  value={settings.hdpeToleransiPersen}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, hdpeToleransiPersen: Number(e.target.value) }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="harga-hdpe">Harga Potongan HDPE per Meter (Rp)</Label>
                <Input
                  id="harga-hdpe"
                  type="number"
                  min={0}
                  value={settings.hdpeHargaPerMeter}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, hdpeHargaPerMeter: Number(e.target.value) }))
                  }
                />
              </div>
              <Button type="submit">
                <Save className="mr-1.5 h-4 w-4" />
                Simpan Pengaturan
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
