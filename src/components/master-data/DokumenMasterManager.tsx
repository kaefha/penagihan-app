"use client";

import { useCallback, useMemo, useState } from "react";
import { Loader2, MapPin, Plus, Save } from "lucide-react";
import type {
  MasterKontrak,
  MasterLop,
  MasterPersonel,
} from "@/types/opname";
import { RowActionMenu } from "@/components/shared/RowActionMenu";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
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
import {
  DOCUMENT_MODULE_OPTIONS,
  normalizeTokenSuffix,
  type AssignableLopEntity,
} from "./master-helpers";
import { useMasterData } from "./use-master-data";

export type DokumenMasterSection =
  | "kontrak"
  | "suratPesanan"
  | "personel"
  | "penandatangan";

const SECTION_META: Record<DokumenMasterSection, { title: string; description: string }> = {
  kontrak: {
    title: "Master Data Kontrak",
    description: "Kelola daftar kontrak KHS, judul pekerjaan, dan tanggal kontrak.",
  },
  suratPesanan: {
    title: "Master Data Surat Pesanan",
    description: "Kelola No. SP, nama pekerjaan, relasi Kontrak (KHS), dan tanggal SP.",
  },
  personel: {
    title: "Master Data Personel",
    description: "Kelola data personel (nama, NIK, dan jabatan) untuk kebutuhan dokumen.",
  },
  penandatangan: {
    title: "Master Data Penandatangan",
    description: "Atur slot, token dokumen, modul, dan personel default.",
  },
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Pengelola Master Data untuk Kontrak, Surat Pesanan, Personel, dan Penandatangan.
 */
export function DokumenMasterManager({ section }: { section: DokumenMasterSection }) {
  const { loading, data, reload, saveEntity, deleteEntity } = useMasterData();

  // Kontrak state
  const [ktrDialogOpen, setKtrDialogOpen] = useState(false);
  const [ktrEditId, setKtrEditId] = useState<string | null>(null);
  const [ktrNoKhs, setKtrNoKhs] = useState("");
  const [ktrJudul, setKtrJudul] = useState("");
  const [ktrTanggal, setKtrTanggal] = useState(todayIso());
  const [ktrLopIds, setKtrLopIds] = useState<string[]>([]);

  // Surat Pesanan state
  const [spDialogOpen, setSpDialogOpen] = useState(false);
  const [spEditId, setSpEditId] = useState<string | null>(null);
  const [spNoSp, setSpNoSp] = useState("");
  const [spPekerjaan, setSpPekerjaan] = useState("");
  const [spKontrakId, setSpKontrakId] = useState("");
  const [spTanggal, setSpTanggal] = useState(todayIso());
  const [spLopIds, setSpLopIds] = useState<string[]>([]);
  const [spFilterKontrak, setSpFilterKontrak] = useState("ALL");

  // Personel state
  const [prsDialogOpen, setPrsDialogOpen] = useState(false);
  const [prsEditId, setPrsEditId] = useState<string | null>(null);
  const [prsNama, setPrsNama] = useState("");
  const [prsNik, setPrsNik] = useState("");
  const [prsJabatan, setPrsJabatan] = useState("");
  const [prsLopIds, setPrsLopIds] = useState<string[]>([]);
  const [prsFilterJabatan, setPrsFilterJabatan] = useState("ALL");

  // Modal Atur LOP terpusat
  const [assignModal, setAssignModal] = useState<{
    entity: AssignableLopEntity;
    id: string;
    title: string;
    description: string;
    initialLopIds: string[];
    initialSpIds?: string[];
  } | null>(null);

  // Penandatangan state
  const [ttdDialogOpen, setTtdDialogOpen] = useState(false);
  const [ttdEditId, setTtdEditId] = useState<string | null>(null);
  const [ttdSlot, setTtdSlot] = useState("");
  const [ttdTokenKey, setTtdTokenKey] = useState("");
  const [ttdTokenTouched, setTtdTokenTouched] = useState(false);
  const [ttdDipakaiDi, setTtdDipakaiDi] = useState<string[]>([]);
  const [ttdDefaultPersonelId, setTtdDefaultPersonelId] = useState("NONE");
  const [ttdFilterModul, setTtdFilterModul] = useState("ALL");

  // Kontrak table
  const ktrTable = useTableSortFilter<MasterKontrak, "noKhs" | "judul" | "tanggal">(
    data.kontraks,
    useCallback((r) => `${r.noKhs} ${r.judul} ${r.tanggal}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  // Surat Pesanan rows + filter Kontrak
  const filteredSpRows = useMemo(() => {
    const list =
      spFilterKontrak === "ALL"
        ? data.suratPesanans
        : data.suratPesanans.filter((sp) => sp.kontrakId === spFilterKontrak);
    return list.map((sp) => {
      const kontrak = data.kontraks.find((k) => k.id === sp.kontrakId);
      const kontrakLabel = kontrak ? `${kontrak.noKhs} — ${kontrak.judul}` : "-";
      return {
        ...sp,
        kontrakLabel,
      };
    });
  }, [data.suratPesanans, data.kontraks, spFilterKontrak]);

  const spTable = useTableSortFilter<
    (typeof filteredSpRows)[number],
    "noSp" | "pekerjaan" | "kontrakLabel" | "tanggalSp"
  >(
    filteredSpRows,
    useCallback((r) => `${r.noSp} ${r.pekerjaan} ${r.kontrakLabel} ${r.tanggalSp}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  // Personel rows + filter Jabatan
  const uniqueJabatans = useMemo(() => {
    const vals = new Set<string>();
    for (const p of data.personels) {
      if (p.jabatan?.trim()) vals.add(p.jabatan.trim());
    }
    return Array.from(vals).sort((a, b) => a.localeCompare(b, "id-ID"));
  }, [data.personels]);

  const filteredPersonels = useMemo(() => {
    if (prsFilterJabatan === "ALL") return data.personels;
    return data.personels.filter((p) => p.jabatan.trim() === prsFilterJabatan);
  }, [data.personels, prsFilterJabatan]);

  const prsTable = useTableSortFilter<MasterPersonel, "nama" | "nik" | "jabatan">(
    filteredPersonels,
    useCallback((r) => `${r.nama} ${r.nik} ${r.jabatan}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  // Penandatangan rows + filter Modul
  const enrichedPenandatangan = useMemo(() => {
    const list =
      ttdFilterModul === "ALL"
        ? data.penandatangans
        : data.penandatangans.filter((t) => t.dipakaiDi.includes(ttdFilterModul));
    return list.map((t) => {
      const prs = data.personels.find((p) => p.id === t.defaultPersonelId);
      const defaultPersonelLabel = prs
        ? `${prs.nama}${prs.jabatan ? ` (${prs.jabatan})` : ""}`
        : "Belum diatur";
      return {
        ...t,
        tokenDisplay: `{{nama/nik/jabatan_${t.tokenKey}}}`,
        dipakaiDiText: t.dipakaiDi.join(", "),
        defaultPersonelLabel,
      };
    });
  }, [data.penandatangans, data.personels, ttdFilterModul]);

  const ttdTable = useTableSortFilter<
    (typeof enrichedPenandatangan)[number],
    "slot" | "tokenDisplay" | "defaultPersonelLabel"
  >(
    enrichedPenandatangan,
    useCallback(
      (r) => `${r.slot} ${r.tokenKey} ${r.tokenDisplay} ${r.dipakaiDiText} ${r.defaultPersonelLabel}`,
      []
    ),
    useCallback((r, k) => r[k] ?? "", [])
  );

  const spFilterKontrakLabel = useMemo(() => {
    if (spFilterKontrak === "ALL") return "Semua Kontrak";
    const found = data.kontraks.find((k) => k.id === spFilterKontrak);
    return found ? found.noKhs : "Semua Kontrak";
  }, [spFilterKontrak, data.kontraks]);

  const spFormKontrakLabel = useMemo(() => {
    if (!spKontrakId || spKontrakId === "NONE") return "Pilih Kontrak (KHS)";
    const found = data.kontraks.find((k) => k.id === spKontrakId);
    return found ? `${found.noKhs} — ${found.judul}` : "Pilih Kontrak (KHS)";
  }, [spKontrakId, data.kontraks]);

  const ttdFormPersonelLabel = useMemo(() => {
    if (!ttdDefaultPersonelId || ttdDefaultPersonelId === "NONE") return "Belum diatur";
    const found = data.personels.find((p) => p.id === ttdDefaultPersonelId);
    return found
      ? `${found.nama}${found.jabatan ? ` — ${found.jabatan}` : ""}`
      : "Belum diatur";
  }, [ttdDefaultPersonelId, data.personels]);

  const previewSuffix = normalizeTokenSuffix(ttdTokenKey) || "contoh_slot";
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

        {section === "kontrak" && (
          <TableFilterBar
            value={ktrTable.search}
            onChange={ktrTable.setSearch}
            placeholder="Filter kontrak..."
            sort={ktrTable.sort}
            onSortChange={ktrTable.setSort}
            sortOptions={[
              { key: "noKhs", label: "No. KHS" },
              { key: "judul", label: "Judul" },
              { key: "tanggal", label: "Tanggal" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setKtrEditId(null);
                  setKtrNoKhs("");
                  setKtrJudul("");
                  setKtrTanggal(todayIso());
                  setKtrLopIds([]);
                  setKtrDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Kontrak
              </Button>
            }
          />
        )}

        {section === "suratPesanan" && (
          <TableFilterBar
            value={spTable.search}
            onChange={spTable.setSearch}
            placeholder="Filter No. SP..."
            sort={spTable.sort}
            onSortChange={spTable.setSort}
            sortOptions={[
              { key: "noSp", label: "No SP" },
              { key: "pekerjaan", label: "Pekerjaan" },
              { key: "kontrakLabel", label: "Kontrak (KHS)" },
              { key: "tanggalSp", label: "Tanggal SP" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setSpEditId(null);
                  setSpNoSp("");
                  setSpPekerjaan("");
                  setSpKontrakId(data.kontraks[0]?.id ?? "NONE");
                  setSpTanggal(todayIso());
                  setSpLopIds([]);
                  setSpDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Surat Pesanan
              </Button>
            }
          >
            <Select
              value={spFilterKontrak}
              onValueChange={(v) => setSpFilterKontrak(String(v || "ALL"))}
            >
              <SelectTrigger className="h-9 w-[160px]" aria-label="Filter Kontrak">
                <SelectValue placeholder="Filter Kontrak">{spFilterKontrakLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Kontrak</SelectItem>
                {data.kontraks.map((k) => (
                  <SelectItem key={k.id} value={k.id}>
                    {k.noKhs} — {k.judul}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TableFilterBar>
        )}

        {section === "personel" && (
          <TableFilterBar
            value={prsTable.search}
            onChange={prsTable.setSearch}
            placeholder="Filter personel..."
            sort={prsTable.sort}
            onSortChange={prsTable.setSort}
            sortOptions={[
              { key: "nama", label: "Nama" },
              { key: "nik", label: "NIK" },
              { key: "jabatan", label: "Jabatan" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setPrsEditId(null);
                  setPrsNama("");
                  setPrsNik("");
                  setPrsJabatan("");
                  setPrsLopIds([]);
                  setPrsDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Personel
              </Button>
            }
          >
            <Select
              value={prsFilterJabatan}
              onValueChange={(v) => setPrsFilterJabatan(String(v || "ALL"))}
            >
              <SelectTrigger className="h-9 w-[155px]" aria-label="Filter Jabatan">
                <SelectValue placeholder="Filter Jabatan">
                  {prsFilterJabatan === "ALL" ? "Semua Jabatan" : prsFilterJabatan}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Jabatan</SelectItem>
                {uniqueJabatans.map((jab) => (
                  <SelectItem key={jab} value={jab}>
                    {jab}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TableFilterBar>
        )}

        {section === "penandatangan" && (
          <TableFilterBar
            value={ttdTable.search}
            onChange={ttdTable.setSearch}
            placeholder="Filter slot / token..."
            sort={ttdTable.sort}
            onSortChange={ttdTable.setSort}
            sortOptions={[
              { key: "slot", label: "Slot" },
              { key: "tokenDisplay", label: "Token" },
              { key: "defaultPersonelLabel", label: "Personel Default" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setTtdEditId(null);
                  setTtdSlot("");
                  setTtdTokenKey("");
                  setTtdTokenTouched(false);
                  setTtdDipakaiDi([]);
                  setTtdDefaultPersonelId("NONE");
                  setTtdDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Penandatangan
              </Button>
            }
          >
            <Select
              value={ttdFilterModul}
              onValueChange={(v) => setTtdFilterModul(String(v || "ALL"))}
            >
              <SelectTrigger className="h-9 w-[165px]" aria-label="Filter Modul">
                <SelectValue placeholder="Filter Modul">
                  {ttdFilterModul === "ALL" ? "Semua Modul" : ttdFilterModul}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Semua Modul</SelectItem>
                {DOCUMENT_MODULE_OPTIONS.map((mod) => (
                  <SelectItem key={mod} value={mod}>
                    {mod}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </TableFilterBar>
        )}
      </div>

      {/* MASTER KONTRAK TABLE & DIALOG */}
      {section === "kontrak" && (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="No. KHS"
                    sortKey="noKhs"
                    sort={ktrTable.sort}
                    onSort={ktrTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Judul"
                    sortKey="judul"
                    sort={ktrTable.sort}
                    onSort={ktrTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Tanggal"
                    sortKey="tanggal"
                    sort={ktrTable.sort}
                    onSort={ktrTable.toggleSort}
                  />
                  <TableHead>SP &amp; LOP Terkait</TableHead>
                  <TableHead className="w-40 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ktrTable.pagedRows.length > 0 ? (
                  ktrTable.pagedRows.map((k) => {
                    const linkedSps = data.suratPesanans.filter((sp) => sp.kontrakId === k.id);
                    const linkedSpSet = new Set(linkedSps.map((s) => s.id));
                    const linkedLops = data.lops.filter(
                      (l) => l.kontrakId === k.id || (l.suratPesananId && linkedSpSet.has(l.suratPesananId))
                    );
                    const directLopIds = data.lops
                      .filter((l) => l.kontrakId === k.id)
                      .map((l) => l.id);
                    return (
                      <TableRow key={k.id}>
                        <TableCell className="font-medium">{k.noKhs}</TableCell>
                        <TableCell>{k.judul}</TableCell>
                        <TableCell>{k.tanggal || "-"}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1">
                            <Badge variant="secondary" className="font-mono text-[10px]">
                              {linkedSps.length} SP · {linkedLops.length} LOP
                            </Badge>
                            {linkedLops.slice(0, 2).map((l) => (
                              <Badge key={l.id} variant="outline" className="text-[11px] font-normal">
                                {l.name}
                              </Badge>
                            ))}
                            {linkedLops.length > 2 && (
                              <span className="text-[11px] text-muted-foreground">
                                +{linkedLops.length - 2}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setAssignModal({
                                  entity: "kontraks",
                                  id: k.id,
                                  title: `Atur SP & LOP — ${k.noKhs}`,
                                  description:
                                    "Tetapkan Surat Pesanan dan/atau LOP terdaftar yang memakai Kontrak KHS ini.",
                                  initialLopIds: directLopIds,
                                  initialSpIds: linkedSps.map((s) => s.id),
                                })
                              }
                              className="h-7 px-2 text-xs"
                            >
                              <MapPin className="mr-1 h-3 w-3" />
                              Atur LOP
                            </Button>
                            <RowActionMenu
                              ariaLabel={`Menu aksi ${k.noKhs}`}
                              detailHref={`/master-data/kontrak/${k.id}`}
                              onEdit={() => {
                                setKtrEditId(k.id);
                                setKtrNoKhs(k.noKhs);
                                setKtrJudul(k.judul);
                                setKtrTanggal(k.tanggal || todayIso());
                                setKtrLopIds(directLopIds);
                                setKtrDialogOpen(true);
                              }}
                              onDelete={() => void deleteEntity("kontraks", k.id)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      Belum ada data Kontrak yang cocok.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...ktrTable.paginationProps} />
          </div>

          <Dialog open={ktrDialogOpen} onOpenChange={setKtrDialogOpen}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{ktrEditId ? "Edit Kontrak" : "Tambah Kontrak"}</DialogTitle>
                <DialogDescription>
                  Masukkan No. KHS, judul, tanggal kontrak, serta langsung pilih LOP terkait.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "kontraks",
                    {
                      noKhs: ktrNoKhs,
                      judul: ktrJudul,
                      tanggal: ktrTanggal,
                      assignLopIds: ktrLopIds,
                    },
                    ktrEditId,
                    () => {
                      setKtrDialogOpen(false);
                      setKtrEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="ktr-no-khs" className="text-xs">
                    No. KHS
                  </Label>
                  <Input
                    id="ktr-no-khs"
                    placeholder="Contoh: KHS-001/TIF/2026"
                    value={ktrNoKhs}
                    onChange={(e) => setKtrNoKhs(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ktr-judul" className="text-xs">
                    Judul
                  </Label>
                  <Input
                    id="ktr-judul"
                    placeholder="Contoh: Pengadaan & Pemasangan OSP FO FTTx"
                    value={ktrJudul}
                    onChange={(e) => setKtrJudul(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Tanggal</Label>
                  <DatePicker value={ktrTanggal} onChange={setKtrTanggal} />
                </div>
                <LopMultiSelectChecklist
                  label="Tetapkan ke LOP (Opsional)"
                  lops={data.lops}
                  selectedIds={ktrLopIds}
                  onChange={setKtrLopIds}
                  getHintBadge={(l) => {
                    if (l.kontrakId && l.kontrakId !== ktrEditId) {
                      const other = data.kontraks.find((x) => x.id === l.kontrakId);
                      return other ? `Kontrak: ${other.noKhs}` : null;
                    }
                    return null;
                  }}
                  compact
                />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setKtrDialogOpen(false)}>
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

      {/* MASTER SURAT PESANAN TABLE & DIALOG */}
      {section === "suratPesanan" && (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="No SP"
                    sortKey="noSp"
                    sort={spTable.sort}
                    onSort={spTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Pekerjaan"
                    sortKey="pekerjaan"
                    sort={spTable.sort}
                    onSort={spTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Kontrak (KHS)"
                    sortKey="kontrakLabel"
                    sort={spTable.sort}
                    onSort={spTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Tanggal SP"
                    sortKey="tanggalSp"
                    sort={spTable.sort}
                    onSort={spTable.toggleSort}
                  />
                  <TableHead>LOP Terkait</TableHead>
                  <TableHead className="w-40 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {spTable.pagedRows.length > 0 ? (
                  spTable.pagedRows.map((sp) => {
                    const linkedLops: MasterLop[] = data.lops.filter(
                      (l) => l.suratPesananId === sp.id
                    );
                    return (
                      <TableRow key={sp.id}>
                        <TableCell className="font-medium">{sp.noSp}</TableCell>
                        <TableCell>{sp.pekerjaan}</TableCell>
                        <TableCell>{sp.kontrakLabel}</TableCell>
                        <TableCell>{sp.tanggalSp || "-"}</TableCell>
                        <TableCell>
                          {linkedLops.length === 0 ? (
                            <span className="text-xs text-muted-foreground">Belum ada LOP</span>
                          ) : (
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
                                  +{linkedLops.length - 3}
                                </span>
                              )}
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
                                setAssignModal({
                                  entity: "suratPesanans",
                                  id: sp.id,
                                  title: `Atur LOP — ${sp.noSp}`,
                                  description: `Pilih lokasi/LOP yang masuk ke proyek "${sp.pekerjaan}". Syarat: LOP sudah harus terinput.`,
                                  initialLopIds: linkedLops.map((l) => l.id),
                                })
                              }
                              className="h-7 px-2 text-xs"
                            >
                              <MapPin className="mr-1 h-3 w-3" />
                              Atur LOP
                            </Button>
                            <RowActionMenu
                              ariaLabel={`Menu aksi ${sp.noSp}`}
                              onEdit={() => {
                                setSpEditId(sp.id);
                                setSpNoSp(sp.noSp);
                                setSpPekerjaan(sp.pekerjaan);
                                setSpKontrakId(sp.kontrakId || "NONE");
                                setSpTanggal(sp.tanggalSp || todayIso());
                                setSpLopIds(linkedLops.map((l) => l.id));
                                setSpDialogOpen(true);
                              }}
                              onDelete={() => void deleteEntity("suratPesanans", sp.id)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      Belum ada data Surat Pesanan yang cocok.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...spTable.paginationProps} />
          </div>

          <Dialog open={spDialogOpen} onOpenChange={setSpDialogOpen}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {spEditId ? "Edit Surat Pesanan" : "Tambah Surat Pesanan"}
                </DialogTitle>
                <DialogDescription>
                  Isi No. SP, nama pekerjaan/proyek, kontrak (KHS), tanggal SP, serta pilih LOP terdaftar.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "suratPesanans",
                    {
                      noSp: spNoSp,
                      pekerjaan: spPekerjaan,
                      kontrakId: spKontrakId === "NONE" ? "" : spKontrakId,
                      tanggalSp: spTanggal,
                      assignLopIds: spLopIds,
                    },
                    spEditId,
                    () => {
                      setSpDialogOpen(false);
                      setSpEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="sp-no" className="text-xs">
                    No SP
                  </Label>
                  <Input
                    id="sp-no"
                    placeholder="Contoh: SP-012/TIF/2026"
                    value={spNoSp}
                    onChange={(e) => setSpNoSp(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sp-pekerjaan" className="text-xs">
                    Nama Proyek / Pekerjaan
                  </Label>
                  <Input
                    id="sp-pekerjaan"
                    placeholder="Contoh: Pembangunan Jaringan FTTx Cluster A"
                    value={spPekerjaan}
                    onChange={(e) => setSpPekerjaan(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Kontrak (KHS)</Label>
                  <Select
                    value={spKontrakId || "NONE"}
                    onValueChange={(v) => setSpKontrakId(String(v || "NONE"))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Kontrak (KHS)">
                        {spFormKontrakLabel}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Belum dipilih</SelectItem>
                      {data.kontraks.map((k) => (
                        <SelectItem key={k.id} value={k.id}>
                          {k.noKhs} — {k.judul}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Tanggal SP</Label>
                  <DatePicker value={spTanggal} onChange={setSpTanggal} />
                </div>
                <LopMultiSelectChecklist
                  label="Daftar LOP di Surat Pesanan Ini"
                  lops={data.lops}
                  selectedIds={spLopIds}
                  onChange={setSpLopIds}
                  getHintBadge={(l) => {
                    if (l.suratPesananId && l.suratPesananId !== spEditId) {
                      const other = data.suratPesanans.find((x) => x.id === l.suratPesananId);
                      return other ? `SP lain: ${other.noSp}` : null;
                    }
                    return null;
                  }}
                  compact
                />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setSpDialogOpen(false)}>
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

      {/* MASTER PERSONEL TABLE & DIALOG */}
      {section === "personel" && (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="Nama"
                    sortKey="nama"
                    sort={prsTable.sort}
                    onSort={prsTable.toggleSort}
                  />
                  <SortableTableHead
                    label="NIK"
                    sortKey="nik"
                    sort={prsTable.sort}
                    onSort={prsTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Jabatan"
                    sortKey="jabatan"
                    sort={prsTable.sort}
                    onSort={prsTable.toggleSort}
                  />
                  <TableHead>PM di LOP</TableHead>
                  <TableHead className="w-40 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {prsTable.pagedRows.length > 0 ? (
                  prsTable.pagedRows.map((p) => {
                    const pmLops = data.lops.filter((l) => l.pmPersonelId === p.id);
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.nama}</TableCell>
                        <TableCell>{p.nik || "-"}</TableCell>
                        <TableCell>{p.jabatan || "-"}</TableCell>
                        <TableCell>
                          {pmLops.length === 0 ? (
                            <span className="text-xs text-muted-foreground">-</span>
                          ) : (
                            <Badge variant="secondary" className="font-mono text-[10px]">
                              {pmLops.length} LOP
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setAssignModal({
                                  entity: "personels",
                                  id: p.id,
                                  title: `Atur LOP (PM) — ${p.nama}`,
                                  description:
                                    "Pilih LOP yang menjadikan personel ini sebagai Project Manager (PM).",
                                  initialLopIds: pmLops.map((l) => l.id),
                                })
                              }
                              className="h-7 px-2 text-xs"
                            >
                              <MapPin className="mr-1 h-3 w-3" />
                              Atur LOP
                            </Button>
                            <RowActionMenu
                              ariaLabel={`Menu aksi ${p.nama}`}
                              detailHref={`/master-data/personel/${p.id}`}
                              onEdit={() => {
                                setPrsEditId(p.id);
                                setPrsNama(p.nama);
                                setPrsNik(p.nik);
                                setPrsJabatan(p.jabatan);
                                setPrsLopIds(pmLops.map((l) => l.id));
                                setPrsDialogOpen(true);
                              }}
                              onDelete={() => void deleteEntity("personels", p.id)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      Belum ada data Personel yang cocok.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...prsTable.paginationProps} />
          </div>

          <Dialog open={prsDialogOpen} onOpenChange={setPrsDialogOpen}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{prsEditId ? "Edit Personel" : "Tambah Personel"}</DialogTitle>
                <DialogDescription>
                  Masukkan nama lengkap, NIK, jabatan personel, serta LOP yang ditangani sebagai PM.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "personels",
                    {
                      nama: prsNama,
                      nik: prsNik,
                      jabatan: prsJabatan,
                      assignLopIds: prsLopIds,
                    },
                    prsEditId,
                    () => {
                      setPrsDialogOpen(false);
                      setPrsEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="prs-nama" className="text-xs">
                    Nama
                  </Label>
                  <Input
                    id="prs-nama"
                    placeholder="Contoh: HARUN PARINDURI"
                    value={prsNama}
                    onChange={(e) => setPrsNama(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prs-nik" className="text-xs">
                    NIK
                  </Label>
                  <Input
                    id="prs-nik"
                    placeholder="Contoh: 850030"
                    value={prsNik}
                    onChange={(e) => setPrsNik(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prs-jabatan" className="text-xs">
                    Jabatan
                  </Label>
                  <Input
                    id="prs-jabatan"
                    placeholder="Contoh: SITE MANAGER"
                    value={prsJabatan}
                    onChange={(e) => setPrsJabatan(e.target.value)}
                  />
                </div>
                <LopMultiSelectChecklist
                  label="Tetapkan sbg PM pada LOP (Opsional)"
                  lops={data.lops}
                  selectedIds={prsLopIds}
                  onChange={setPrsLopIds}
                  compact
                />
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setPrsDialogOpen(false)}>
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

      {/* MASTER PENANDATANGAN TABLE & DIALOG */}
      {section === "penandatangan" && (
        <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <SortableTableHead
                    label="Slot"
                    sortKey="slot"
                    sort={ttdTable.sort}
                    onSort={ttdTable.toggleSort}
                  />
                  <SortableTableHead
                    label="Token"
                    sortKey="tokenDisplay"
                    sort={ttdTable.sort}
                    onSort={ttdTable.toggleSort}
                  />
                  <TableHead>Dipakai di</TableHead>
                  <SortableTableHead
                    label="Personel Default"
                    sortKey="defaultPersonelLabel"
                    sort={ttdTable.sort}
                    onSort={ttdTable.toggleSort}
                  />
                  <TableHead className="w-16 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ttdTable.pagedRows.length > 0 ? (
                  ttdTable.pagedRows.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.slot}</TableCell>
                      <TableCell>
                        <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs">
                          {t.tokenDisplay}
                        </code>
                      </TableCell>
                      <TableCell>
                        {t.dipakaiDi.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {t.dipakaiDi.map((mod) => (
                              <Badge key={mod} variant="outline">
                                {mod}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {t.defaultPersonelId ? (
                          t.defaultPersonelLabel
                        ) : (
                          <span className="text-muted-foreground">Belum diatur</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <RowActionMenu
                          ariaLabel={`Menu aksi ${t.slot}`}
                          onEdit={() => {
                            setTtdEditId(t.id);
                            setTtdSlot(t.slot);
                            setTtdTokenKey(t.tokenKey);
                            setTtdTokenTouched(true);
                            setTtdDipakaiDi(t.dipakaiDi);
                            setTtdDefaultPersonelId(t.defaultPersonelId || "NONE");
                            setTtdDialogOpen(true);
                          }}
                          onDelete={() => void deleteEntity("penandatangans", t.id)}
                        />
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      Belum ada data Slot Penandatangan yang cocok.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <TablePagination {...ttdTable.paginationProps} />
          </div>

          <Dialog open={ttdDialogOpen} onOpenChange={setTtdDialogOpen}>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {ttdEditId ? "Edit Slot Penandatangan" : "Tambah Slot Penandatangan"}
                </DialogTitle>
                <DialogDescription>
                  Tentukan nama slot dan kode suffix untuk membentuk token otomatis.
                </DialogDescription>
              </DialogHeader>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveEntity(
                    "penandatangans",
                    {
                      slot: ttdSlot,
                      tokenKey: normalizeTokenSuffix(ttdTokenKey),
                      dipakaiDi: ttdDipakaiDi,
                      defaultPersonelId:
                        ttdDefaultPersonelId === "NONE" ? "" : ttdDefaultPersonelId,
                    },
                    ttdEditId,
                    () => {
                      setTtdDialogOpen(false);
                      setTtdEditId(null);
                    }
                  );
                }}
                className="space-y-4"
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ttd-slot" className="text-xs">
                      Slot
                    </Label>
                    <Input
                      id="ttd-slot"
                      placeholder="Contoh: Waspang TA"
                      value={ttdSlot}
                      onChange={(e) => {
                        const nextSlot = e.target.value;
                        setTtdSlot(nextSlot);
                        if (!ttdEditId && !ttdTokenTouched) {
                          setTtdTokenKey(normalizeTokenSuffix(nextSlot));
                        }
                      }}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ttd-token" className="text-xs">
                      Kode Token (Suffix)
                    </Label>
                    <Input
                      id="ttd-token"
                      placeholder="Contoh: waspang_ta"
                      value={ttdTokenKey}
                      onChange={(e) => {
                        setTtdTokenTouched(true);
                        setTtdTokenKey(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1 rounded-md border bg-muted/40 p-3 text-xs">
                  <p className="font-medium text-foreground">
                    Output ringkas:{" "}
                    <code className="rounded bg-background px-1.5 py-0.5 font-mono">
                      {`{{nama/nik/jabatan_${previewSuffix}}}`}
                    </code>
                  </p>
                  <p className="text-muted-foreground">
                    Token terpisah: <code>{`{{nama_${previewSuffix}}}`}</code>,{" "}
                    <code>{`{{nik_${previewSuffix}}}`}</code>,{" "}
                    <code>{`{{jabatan_${previewSuffix}}}`}</code>
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs">Dipakai di</Label>
                  <div className="grid gap-2 rounded-md border p-3 sm:grid-cols-2">
                    {DOCUMENT_MODULE_OPTIONS.map((mod) => {
                      const checked = ttdDipakaiDi.includes(mod);
                      return (
                        <label
                          key={mod}
                          className="flex cursor-pointer items-center gap-2 text-sm select-none"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(isChecked) => {
                              setTtdDipakaiDi((prev) =>
                                isChecked
                                  ? [...prev, mod]
                                  : prev.filter((item) => item !== mod)
                              );
                            }}
                          />
                          <span>{mod}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Personel Default</Label>
                  <Select
                    value={ttdDefaultPersonelId}
                    onValueChange={(v) => setTtdDefaultPersonelId(String(v || "NONE"))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Pilih Personel Default">
                        {ttdFormPersonelLabel}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Belum diatur</SelectItem>
                      {data.personels.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.nama}
                          {p.jabatan ? ` — ${p.jabatan}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setTtdDialogOpen(false)}>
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

      {assignModal && (
        <AssignLopDialog
          key={`${assignModal.entity}-${assignModal.id}`}
          open
          onOpenChange={(open) => !open && setAssignModal(null)}
          entity={assignModal.entity}
          entityId={assignModal.id}
          title={assignModal.title}
          description={assignModal.description}
          lops={data.lops}
          initialLopIds={assignModal.initialLopIds}
          suratPesanans={
            assignModal.entity === "kontraks" ? data.suratPesanans : undefined
          }
          initialSpIds={assignModal.initialSpIds}
          getHintBadge={(l) => {
            if (
              assignModal.entity === "suratPesanans" &&
              l.suratPesananId &&
              l.suratPesananId !== assignModal.id
            ) {
              const other = data.suratPesanans.find((s) => s.id === l.suratPesananId);
              return other ? `Saat ini: ${other.noSp}` : null;
            }
            if (
              assignModal.entity === "kontraks" &&
              l.kontrakId &&
              l.kontrakId !== assignModal.id
            ) {
              const other = data.kontraks.find((k) => k.id === l.kontrakId);
              return other ? `Saat ini: ${other.noKhs}` : null;
            }
            return null;
          }}
          onSaved={reload}
        />
      )}
    </div>
  );
}
