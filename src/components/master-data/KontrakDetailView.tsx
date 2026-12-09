"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { ArrowLeft, Calendar, FileText, Layers, Loader2, MapPin, Pencil, Plus, Save } from "lucide-react";
import type { MasterSuratPesanan } from "@/types/opname";
import { RowActionMenu } from "@/components/shared/RowActionMenu";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AssignLopDialog, LopMultiSelectChecklist } from "./AssignLopDialog";
import type { AssignableLopEntity } from "./master-helpers";
import { useMasterData } from "./use-master-data";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Halaman detail untuk satu Kontrak (KHS) beserta daftar Surat Pesanan di bawahnya.
 */
export function KontrakDetailView({ kontrakId }: { kontrakId: string }) {
  const { loading, data, reload, saveEntity, deleteEntity } = useMasterData();

  const [editOpen, setEditOpen] = useState(false);
  const [noKhs, setNoKhs] = useState("");
  const [judul, setJudul] = useState("");
  const [tanggal, setTanggal] = useState(todayIso());

  const [spDialogOpen, setSpDialogOpen] = useState(false);
  const [spEditId, setSpEditId] = useState<string | null>(null);
  const [spNoSp, setSpNoSp] = useState("");
  const [spPekerjaan, setSpPekerjaan] = useState("");
  const [spTanggal, setSpTanggal] = useState(todayIso());
  const [spLopIds, setSpLopIds] = useState<string[]>([]);

  const [assignModal, setAssignModal] = useState<{
    entity: AssignableLopEntity;
    id: string;
    title: string;
    description: string;
    initialLopIds: string[];
    initialSpIds?: string[];
  } | null>(null);

  const kontrak = useMemo(
    () => data.kontraks.find((k) => k.id === kontrakId) ?? null,
    [data.kontraks, kontrakId]
  );

  const relatedSp = useMemo(
    () => data.suratPesanans.filter((sp) => sp.kontrakId === kontrakId),
    [data.suratPesanans, kontrakId]
  );

  const khsDesignatorCount = useMemo(
    () => data.designators.filter((d) => (d.kontrakId || "") === kontrakId).length,
    [data.designators, kontrakId]
  );

  const spTable = useTableSortFilter<MasterSuratPesanan, "noSp" | "pekerjaan" | "tanggalSp">(
    relatedSp,
    useCallback((r) => `${r.noSp} ${r.pekerjaan} ${r.tanggalSp}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  if (loading && !kontrak && data.kontraks.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat detail kontrak...
      </div>
    );
  }

  if (!kontrak) {
    return (
      <div className="space-y-4">
        <Link
          href="/master-data/kontrak"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Kembali ke Master Kontrak
        </Link>
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Data kontrak tidak ditemukan atau sudah dihapus.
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
              href="/master-data/kontrak"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Master Kontrak
            </Link>
            <Badge variant="secondary">{relatedSp.length} Surat Pesanan</Badge>
            <Badge variant="outline">{khsDesignatorCount} Designator KHS</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{kontrak.noKhs}</h1>
          <p className="text-sm text-muted-foreground">{kontrak.judul}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/master-data/designator?khs=${encodeURIComponent(kontrak.id)}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <Layers className="mr-1.5 h-3.5 w-3.5" />
            Designator KHS ({khsDesignatorCount})
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setAssignModal({
                entity: "kontraks",
                id: kontrak.id,
                title: `Atur SP & LOP — ${kontrak.noKhs}`,
                description:
                  "Pilih Surat Pesanan serta lokasi/LOP terdaftar yang menggunakan Kontrak KHS ini.",
                initialLopIds: data.lops
                  .filter((l) => l.kontrakId === kontrak.id)
                  .map((l) => l.id),
                initialSpIds: relatedSp.map((s) => s.id),
              })
            }
          >
            <MapPin className="mr-1.5 h-3.5 w-3.5" />
            Atur SP &amp; LOP
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setNoKhs(kontrak.noKhs);
              setJudul(kontrak.judul);
              setTanggal(kontrak.tanggal || todayIso());
              setEditOpen(true);
            }}
          >
            <Pencil className="mr-1.5 h-3.5 w-3.5" />
            Edit Kontrak
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">No. KHS</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{kontrak.noKhs}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Judul Kontrak
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{kontrak.judul}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Tanggal Kontrak
            </CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{kontrak.tanggal || "-"}</p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-medium">Daftar Surat Pesanan</h2>
            <p className="text-sm text-muted-foreground">
              Surat Pesanan yang menggunakan kontrak {kontrak.noKhs}.
            </p>
          </div>
          <TableFilterBar
            value={spTable.search}
            onChange={spTable.setSearch}
            placeholder="Filter SP..."
            sort={spTable.sort}
            onSortChange={spTable.setSort}
            sortOptions={[
              { key: "noSp", label: "No SP" },
              { key: "pekerjaan", label: "Pekerjaan" },
              { key: "tanggalSp", label: "Tanggal SP" },
            ]}
            actions={
              <Button
                type="button"
                onClick={() => {
                  setSpEditId(null);
                  setSpNoSp("");
                  setSpPekerjaan("");
                  setSpTanggal(todayIso());
                  setSpLopIds([]);
                  setSpDialogOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Surat Pesanan
              </Button>
            }
          />
        </div>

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
                  const spLops = data.lops.filter((l) => l.suratPesananId === sp.id);
                  return (
                    <TableRow key={sp.id}>
                      <TableCell className="font-medium">{sp.noSp}</TableCell>
                      <TableCell>{sp.pekerjaan}</TableCell>
                      <TableCell>{sp.tanggalSp || "-"}</TableCell>
                      <TableCell>
                        {spLops.length === 0 ? (
                          <span className="text-xs text-muted-foreground">Belum ada LOP</span>
                        ) : (
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {spLops.length} LOP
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
                                entity: "suratPesanans",
                                id: sp.id,
                                title: `Atur LOP — ${sp.noSp}`,
                                description: `Pilih LOP terdaftar untuk proyek "${sp.pekerjaan}".`,
                                initialLopIds: spLops.map((l) => l.id),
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
                              setSpTanggal(sp.tanggalSp || todayIso());
                              setSpLopIds(spLops.map((l) => l.id));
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
                  <TableCell colSpan={5} className="text-center text-muted-foreground">
                    Belum ada Surat Pesanan pada kontrak ini.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <TablePagination {...spTable.paginationProps} />
        </div>
      </div>

      {/* Edit Kontrak */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Kontrak</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveEntity(
                "kontraks",
                { noKhs, judul, tanggal },
                kontrak.id,
                () => setEditOpen(false)
              );
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="detail-ktr-nokhs" className="text-xs">
                No. KHS
              </Label>
              <Input
                id="detail-ktr-nokhs"
                value={noKhs}
                onChange={(e) => setNoKhs(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="detail-ktr-judul" className="text-xs">
                Judul
              </Label>
              <Input
                id="detail-ktr-judul"
                value={judul}
                onChange={(e) => setJudul(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Tanggal</Label>
              <DatePicker value={tanggal} onChange={setTanggal} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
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

      {/* Tambah / Edit Surat Pesanan */}
      <Dialog open={spDialogOpen} onOpenChange={setSpDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {spEditId ? "Edit Surat Pesanan" : "Tambah Surat Pesanan"}
            </DialogTitle>
            <DialogDescription>Kontrak: {kontrak.noKhs}</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveEntity(
                "suratPesanans",
                {
                  noSp: spNoSp,
                  pekerjaan: spPekerjaan,
                  kontrakId: kontrak.id,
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
              <Label htmlFor="detail-sp-no" className="text-xs">
                No SP
              </Label>
              <Input
                id="detail-sp-no"
                value={spNoSp}
                onChange={(e) => setSpNoSp(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="detail-sp-pekerjaan" className="text-xs">
                Pekerjaan
              </Label>
              <Input
                id="detail-sp-pekerjaan"
                value={spPekerjaan}
                onChange={(e) => setSpPekerjaan(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Tanggal SP</Label>
              <DatePicker value={spTanggal} onChange={setSpTanggal} />
            </div>
            <LopMultiSelectChecklist
              label="Pilih LOP di Surat Pesanan Ini"
              lops={data.lops}
              selectedIds={spLopIds}
              onChange={setSpLopIds}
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
          onSaved={reload}
        />
      )}
    </div>
  );
}
