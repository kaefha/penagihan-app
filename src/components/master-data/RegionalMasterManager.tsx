"use client";

import { useCallback, useMemo, useState } from "react";
import { Loader2, MapPin, Plus, Save } from "lucide-react";
import type { MasterDistrict, MasterLop, MasterPelaksana, MasterSto } from "@/types/opname";
import { RowActionMenu } from "@/components/shared/RowActionMenu";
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
import { AssignLopDialog, LopMultiSelectChecklist } from "./AssignLopDialog";
import { useMasterData } from "./use-master-data";

export type RegionalMasterSection = "district" | "sto" | "pelaksana";

const META: Record<RegionalMasterSection, { title: string; description: string }> = {
  district: {
    title: "Master Data District",
    description:
      "Kelola daftar District & Regional serta tetapkan langsung ke LOP yang sudah terinput.",
  },
  sto: {
    title: "Master Data STO",
    description:
      "Kelola daftar kode STO beserta nama sentral dan tetapkan langsung ke LOP terdaftar.",
  },
  pelaksana: {
    title: "Master Data Pelaksana",
    description:
      "Kelola daftar perusahaan pelaksana proyek (mis. PT Mitra Akses Insani) untuk ditetapkan ke LOP.",
  },
};

function renderLopSummaryCell(linkedLops: MasterLop[]) {
  if (linkedLops.length === 0) {
    return <span className="text-xs text-muted-foreground">Belum ada LOP</span>;
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge variant="secondary" className="font-mono text-[10px]">
        {linkedLops.length} LOP
      </Badge>
      {linkedLops.slice(0, 3).map((l) => (
        <Badge key={l.id} variant="outline" className="text-[11px] font-normal">
          {l.name}
        </Badge>
      ))}
      {linkedLops.length > 3 && (
        <span className="text-[11px] text-muted-foreground">
          +{linkedLops.length - 3} lainnya
        </span>
      )}
    </div>
  );
}

/**
 * Pengelola Master Data District, STO, dan Pelaksana beserta pengaturan relasi ke LOP.
 */
export function RegionalMasterManager({ section }: { section: RegionalMasterSection }) {
  const { loading, data, reload, saveEntity, deleteEntity } = useMasterData();

  // District form
  const [distOpen, setDistOpen] = useState(false);
  const [distEditId, setDistEditId] = useState<string | null>(null);
  const [distName, setDistName] = useState("");
  const [distRegion, setDistRegion] = useState("");
  const [distLopIds, setDistLopIds] = useState<string[]>([]);

  // STO form
  const [stoOpen, setStoOpen] = useState(false);
  const [stoEditId, setStoEditId] = useState<string | null>(null);
  const [stoCode, setStoCode] = useState("");
  const [stoName, setStoName] = useState("");
  const [stoDistrictId, setStoDistrictId] = useState("NONE");
  const [stoLopIds, setStoLopIds] = useState<string[]>([]);

  // Pelaksana form
  const [plkOpen, setPlkOpen] = useState(false);
  const [plkEditId, setPlkEditId] = useState<string | null>(null);
  const [plkName, setPlkName] = useState("");
  const [plkKet, setPlkKet] = useState("");
  const [plkLopIds, setPlkLopIds] = useState<string[]>([]);

  // Dedicated Assign LOP modal target
  const [assignTarget, setAssignTarget] = useState<{
    id: string;
    title: string;
    description: string;
    initialLopIds: string[];
  } | null>(null);

  const enrichedDistricts = useMemo(
    () =>
      data.districts.map((d) => {
        const linked = data.lops.filter((l) => l.districtId === d.id);
        return { ...d, linked, lopCount: linked.length };
      }),
    [data.districts, data.lops]
  );

  const distTable = useTableSortFilter<
    MasterDistrict & { linked: MasterLop[]; lopCount: number },
    "name" | "region" | "lopCount"
  >(
    enrichedDistricts,
    useCallback((r) => `${r.name} ${r.region}`, []),
    useCallback((r, k) => r[k], [])
  );

  const enrichedStos = useMemo(
    () =>
      data.stos.map((s) => {
        const dist = data.districts.find((d) => d.id === s.districtId);
        const linked = data.lops.filter((l) => l.stoId === s.id);
        return {
          ...s,
          districtName: dist?.name ?? "-",
          linked,
          lopCount: linked.length,
        };
      }),
    [data.stos, data.districts, data.lops]
  );

  const stoTable = useTableSortFilter<
    MasterSto & { districtName: string; linked: MasterLop[]; lopCount: number },
    "code" | "name" | "districtName" | "lopCount"
  >(
    enrichedStos,
    useCallback((r) => `${r.code} ${r.name} ${r.districtName}`, []),
    useCallback((r, k) => r[k], [])
  );

  const enrichedPelaksanas = useMemo(
    () =>
      data.pelaksanas.map((p) => {
        const linked = data.lops.filter((l) => l.pelaksanaId === p.id);
        return { ...p, linked, lopCount: linked.length };
      }),
    [data.pelaksanas, data.lops]
  );

  const plkTable = useTableSortFilter<
    MasterPelaksana & { linked: MasterLop[]; lopCount: number },
    "name" | "lopCount"
  >(
    enrichedPelaksanas,
    useCallback((r) => `${r.name} ${r.keterangan ?? ""}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  const stoDistrictLabel = useMemo(() => {
    if (stoDistrictId === "NONE") return "Opsional: Pilih District";
    return data.districts.find((d) => d.id === stoDistrictId)?.name ?? "Pilih District";
  }, [stoDistrictId, data.districts]);

  const meta = META[section];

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

        {section === "district" && (
          <TableFilterBar
            value={distTable.search}
            onChange={distTable.setSearch}
            placeholder="Cari District atau Regional..."
            sort={distTable.sort}
            onSortChange={distTable.setSort}
            sortOptions={[
              { key: "name", label: "Nama District" },
              { key: "region", label: "Regional" },
              { key: "lopCount", label: "Jumlah LOP" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setDistEditId(null);
                  setDistName("");
                  setDistRegion("");
                  setDistLopIds([]);
                  setDistOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah District
              </Button>
            }
          />
        )}

        {section === "sto" && (
          <TableFilterBar
            value={stoTable.search}
            onChange={stoTable.setSearch}
            placeholder="Cari kode / nama STO..."
            sort={stoTable.sort}
            onSortChange={stoTable.setSort}
            sortOptions={[
              { key: "code", label: "Kode STO" },
              { key: "name", label: "Nama STO" },
              { key: "districtName", label: "District" },
              { key: "lopCount", label: "Jumlah LOP" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setStoEditId(null);
                  setStoCode("");
                  setStoName("");
                  setStoDistrictId(data.districts[0]?.id ?? "NONE");
                  setStoLopIds([]);
                  setStoOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah STO
              </Button>
            }
          />
        )}

        {section === "pelaksana" && (
          <TableFilterBar
            value={plkTable.search}
            onChange={plkTable.setSearch}
            placeholder="Cari pelaksana..."
            sort={plkTable.sort}
            onSortChange={plkTable.setSort}
            sortOptions={[
              { key: "name", label: "Nama Pelaksana" },
              { key: "lopCount", label: "Jumlah LOP" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setPlkEditId(null);
                  setPlkName("");
                  setPlkKet("");
                  setPlkLopIds([]);
                  setPlkOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Pelaksana
              </Button>
            }
          />
        )}
      </div>

      {/* DISTRICT */}
      {section === "district" && (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="District"
                    sortKey="name"
                    sort={distTable.sort}
                    onSort={distTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Regional"
                    sortKey="region"
                    sort={distTable.sort}
                    onSort={distTable.toggleSort}
                  />
                  <SortableTableHead
                    label="LOP Terkait"
                    sortKey="lopCount"
                    sort={distTable.sort}
                    onSort={distTable.toggleSort}
                  />
                  <TableHead className="w-40 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {distTable.pagedRows.length > 0 ? (
                  distTable.pagedRows.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-medium">{d.name}</TableCell>
                      <TableCell>{d.region || "-"}</TableCell>
                      <TableCell>{renderLopSummaryCell(d.linked)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setAssignTarget({
                                id: d.id,
                                title: `Atur LOP — District ${d.name}`,
                                description:
                                  "Pilih LOP terdaftar yang masuk wilayah District ini.",
                                initialLopIds: d.linked.map((l) => l.id),
                              })
                            }
                            className="h-7 px-2 text-xs"
                          >
                            <MapPin className="mr-1 h-3 w-3" />
                            Atur LOP
                          </Button>
                          <RowActionMenu
                            ariaLabel={`Menu aksi District ${d.name}`}
                            onEdit={() => {
                              setDistEditId(d.id);
                              setDistName(d.name);
                              setDistRegion(d.region);
                              setDistLopIds(d.linked.map((l) => l.id));
                              setDistOpen(true);
                            }}
                            onDelete={() => void deleteEntity("districts", d.id)}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      Belum ada data District.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...distTable.paginationProps} />
          </div>

          <Dialog open={distOpen} onOpenChange={setDistOpen}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{distEditId ? "Edit District" : "Tambah District"}</DialogTitle>
                <DialogDescription>
                  Isi nama District, Regional, dan langsung pilih LOP terkait (jika sudah terinput).
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "districts",
                    { name: distName, region: distRegion, assignLopIds: distLopIds },
                    distEditId,
                    () => {
                      setDistOpen(false);
                      setDistEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs">Nama District</Label>
                  <Input
                    placeholder="Contoh: Medan"
                    value={distName}
                    onChange={(e) => setDistName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Regional (Opsional)</Label>
                  <Input
                    placeholder="Contoh: 1 SUMBAGUT"
                    value={distRegion}
                    onChange={(e) => setDistRegion(e.target.value)}
                  />
                </div>
                <LopMultiSelectChecklist
                  lops={data.lops}
                  selectedIds={distLopIds}
                  onChange={setDistLopIds}
                  getHintBadge={(l) =>
                    l.districtId && l.districtId !== distEditId && l.area
                      ? `District lain: ${l.area}`
                      : null
                  }
                  compact
                />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDistOpen(false)}>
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

      {/* STO */}
      {section === "sto" && (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="Kode STO"
                    sortKey="code"
                    sort={stoTable.sort}
                    onSort={stoTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Nama STO"
                    sortKey="name"
                    sort={stoTable.sort}
                    onSort={stoTable.toggleSort}
                  />
                  <SortableTableHead
                    label="District"
                    sortKey="districtName"
                    sort={stoTable.sort}
                    onSort={stoTable.toggleSort}
                  />
                  <SortableTableHead
                    label="LOP Terkait"
                    sortKey="lopCount"
                    sort={stoTable.sort}
                    onSort={stoTable.toggleSort}
                  />
                  <TableHead className="w-40 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stoTable.pagedRows.length > 0 ? (
                  stoTable.pagedRows.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-mono font-semibold">{s.code}</TableCell>
                      <TableCell>{s.name || "-"}</TableCell>
                      <TableCell>{s.districtName}</TableCell>
                      <TableCell>{renderLopSummaryCell(s.linked)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setAssignTarget({
                                id: s.id,
                                title: `Atur LOP — STO ${s.code}`,
                                description: "Pilih LOP terdaftar yang berada di STO ini.",
                                initialLopIds: s.linked.map((l) => l.id),
                              })
                            }
                            className="h-7 px-2 text-xs"
                          >
                            <MapPin className="mr-1 h-3 w-3" />
                            Atur LOP
                          </Button>
                          <RowActionMenu
                            ariaLabel={`Menu aksi STO ${s.code}`}
                            onEdit={() => {
                              setStoEditId(s.id);
                              setStoCode(s.code);
                              setStoName(s.name);
                              setStoDistrictId(s.districtId || "NONE");
                              setStoLopIds(s.linked.map((l) => l.id));
                              setStoOpen(true);
                            }}
                            onDelete={() => void deleteEntity("stos", s.id)}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      Belum ada data STO.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...stoTable.paginationProps} />
          </div>

          <Dialog open={stoOpen} onOpenChange={setStoOpen}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{stoEditId ? "Edit STO" : "Tambah STO"}</DialogTitle>
                <DialogDescription>
                  Isi kode STO (mis. PDB, MDN, TJM), nama STO, District, serta LOP terkait.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "stos",
                    {
                      code: stoCode,
                      name: stoName,
                      districtId: stoDistrictId === "NONE" ? "" : stoDistrictId,
                      assignLopIds: stoLopIds,
                    },
                    stoEditId,
                    () => {
                      setStoOpen(false);
                      setStoEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Kode STO</Label>
                    <Input
                      placeholder="Contoh: PDB"
                      value={stoCode}
                      onChange={(e) => setStoCode(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Nama STO</Label>
                    <Input
                      placeholder="Contoh: Pulo Brayan"
                      value={stoName}
                      onChange={(e) => setStoName(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">District Induk (Opsional)</Label>
                  <Select
                    value={stoDistrictId}
                    onValueChange={(v) => setStoDistrictId(String(v || "NONE"))}
                  >
                    <SelectTrigger>
                      <SelectValue>{stoDistrictLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Belum dipilih</SelectItem>
                      {data.districts.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                          {d.region ? ` (${d.region})` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <LopMultiSelectChecklist
                  lops={data.lops}
                  selectedIds={stoLopIds}
                  onChange={setStoLopIds}
                  getHintBadge={(l) =>
                    l.stoId && l.stoId !== stoEditId && l.sto ? `STO lain: ${l.sto}` : null
                  }
                  compact
                />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setStoOpen(false)}>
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

      {/* PELAKSANA */}
      {section === "pelaksana" && (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="Nama Pelaksana"
                    sortKey="name"
                    sort={plkTable.sort}
                    onSort={plkTable.toggleSort}
                  />
                  <TableHead>Keterangan</TableHead>
                  <SortableTableHead
                    label="LOP Terkait"
                    sortKey="lopCount"
                    sort={plkTable.sort}
                    onSort={plkTable.toggleSort}
                  />
                  <TableHead className="w-40 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plkTable.pagedRows.length > 0 ? (
                  plkTable.pagedRows.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {p.keterangan || "-"}
                      </TableCell>
                      <TableCell>{renderLopSummaryCell(p.linked)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setAssignTarget({
                                id: p.id,
                                title: `Atur LOP — ${p.name}`,
                                description:
                                  "Pilih LOP terdaftar yang memakai perusahaan Pelaksana ini.",
                                initialLopIds: p.linked.map((l) => l.id),
                              })
                            }
                            className="h-7 px-2 text-xs"
                          >
                            <MapPin className="mr-1 h-3 w-3" />
                            Atur LOP
                          </Button>
                          <RowActionMenu
                            ariaLabel={`Menu aksi ${p.name}`}
                            onEdit={() => {
                              setPlkEditId(p.id);
                              setPlkName(p.name);
                              setPlkKet(p.keterangan ?? "");
                              setPlkLopIds(p.linked.map((l) => l.id));
                              setPlkOpen(true);
                            }}
                            onDelete={() => void deleteEntity("pelaksanas", p.id)}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground">
                      Belum ada data Pelaksana.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...plkTable.paginationProps} />
          </div>

          <Dialog open={plkOpen} onOpenChange={setPlkOpen}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{plkEditId ? "Edit Pelaksana" : "Tambah Pelaksana"}</DialogTitle>
                <DialogDescription>
                  Isi nama perusahaan Pelaksana dan langsung pilih LOP terkait.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "pelaksanas",
                    { name: plkName, keterangan: plkKet, assignLopIds: plkLopIds },
                    plkEditId,
                    () => {
                      setPlkOpen(false);
                      setPlkEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label className="text-xs">Nama Pelaksana</Label>
                  <Input
                    placeholder="Contoh: PT Mitra Akses Insani"
                    value={plkName}
                    onChange={(e) => setPlkName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Keterangan (Opsional)</Label>
                  <Input
                    placeholder="Contoh: Pelaksana Utama"
                    value={plkKet}
                    onChange={(e) => setPlkKet(e.target.value)}
                  />
                </div>
                <LopMultiSelectChecklist
                  lops={data.lops}
                  selectedIds={plkLopIds}
                  onChange={setPlkLopIds}
                  getHintBadge={(l) =>
                    l.pelaksanaId && l.pelaksanaId !== plkEditId && l.pelaksana
                      ? `Pelaksana lain: ${l.pelaksana}`
                      : null
                  }
                  compact
                />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setPlkOpen(false)}>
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

      {assignTarget && (
        <AssignLopDialog
          key={`${section}-${assignTarget.id}`}
          open
          onOpenChange={(open) => !open && setAssignTarget(null)}
          entity={
            section === "district"
              ? "districts"
              : section === "sto"
                ? "stos"
                : "pelaksanas"
          }
          entityId={assignTarget.id}
          title={assignTarget.title}
          description={assignTarget.description}
          lops={data.lops}
          initialLopIds={assignTarget.initialLopIds}
          getHintBadge={(l) => {
            if (section === "district" && l.districtId && l.districtId !== assignTarget.id && l.area) {
              return `Saat ini: ${l.area}`;
            }
            if (section === "sto" && l.stoId && l.stoId !== assignTarget.id && l.sto) {
              return `Saat ini: ${l.sto}`;
            }
            if (
              section === "pelaksana" &&
              l.pelaksanaId &&
              l.pelaksanaId !== assignTarget.id &&
              l.pelaksana
            ) {
              return `Saat ini: ${l.pelaksana}`;
            }
            return null;
          }}
          onSaved={reload}
        />
      )}
    </div>
  );
}
