"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { ArrowLeft, Briefcase, IdCard, Loader2, Pencil, Save, User } from "lucide-react";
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
import { useMasterData } from "./use-master-data";

/**
 * Halaman detail untuk satu Personel beserta daftar slot penandatangan yang menugaskannya.
 */
export function PersonelDetailView({ personelId }: { personelId: string }) {
  const { loading, data, saveEntity } = useMasterData();

  const [editOpen, setEditOpen] = useState(false);
  const [nama, setNama] = useState("");
  const [nik, setNik] = useState("");
  const [jabatan, setJabatan] = useState("");

  const personel = useMemo(
    () => data.personels.find((p) => p.id === personelId) ?? null,
    [data.personels, personelId]
  );

  const assignedSlots = useMemo(() => {
    return data.penandatangans
      .filter((t) => t.defaultPersonelId === personelId)
      .map((t) => ({
        ...t,
        tokenDisplay: `{{nama/nik/jabatan_${t.tokenKey}}}`,
        dipakaiDiText: t.dipakaiDi.join(", "),
      }));
  }, [data.penandatangans, personelId]);

  const slotTable = useTableSortFilter<
    (typeof assignedSlots)[number],
    "slot" | "tokenDisplay"
  >(
    assignedSlots,
    useCallback((r) => `${r.slot} ${r.tokenDisplay} ${r.dipakaiDiText}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  if (loading && !personel && data.personels.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat detail personel...
      </div>
    );
  }

  if (!personel) {
    return (
      <div className="space-y-4">
        <Link
          href="/master-data/personel"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Kembali ke Master Personel
        </Link>
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Data personel tidak ditemukan atau sudah dihapus.
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Link
              href="/master-data/personel"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Master Personel
            </Link>
            <Badge variant="secondary">{assignedSlots.length} Slot Penandatangan</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{personel.nama}</h1>
          <p className="text-sm text-muted-foreground">
            {personel.jabatan || "Detail identitas personel dan penugasan slot dokumen."}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setNama(personel.nama);
            setNik(personel.nik);
            setJabatan(personel.jabatan);
            setEditOpen(true);
          }}
        >
          <Pencil className="mr-1.5 h-4 w-4" />
          Edit Personel
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">Nama</CardTitle>
            <User className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{personel.nama}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">NIK</CardTitle>
            <IdCard className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{personel.nik || "-"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
            <CardTitle className="text-xs font-medium text-muted-foreground">Jabatan</CardTitle>
            <Briefcase className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-sm font-semibold">{personel.jabatan || "-"}</p>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-medium">Slot Penandatangan Default</h2>
            <p className="text-sm text-muted-foreground">
              Slot dokumen yang menetapkan {personel.nama} sebagai personel default.
            </p>
          </div>
          <TableFilterBar
            value={slotTable.search}
            onChange={slotTable.setSearch}
            placeholder="Filter slot..."
            sort={slotTable.sort}
            onSortChange={slotTable.setSort}
            sortOptions={[
              { key: "slot", label: "Slot" },
              { key: "tokenDisplay", label: "Token" },
            ]}
            actions={
              <Link
                href="/master-data/penandatangan"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Kelola Penandatangan
              </Link>
            }
          />
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableTableHead
                  label="Slot"
                  sortKey="slot"
                  sort={slotTable.sort}
                  onSort={slotTable.toggleSort}
                />
                <SortableTableHead
                  label="Token"
                  sortKey="tokenDisplay"
                  sort={slotTable.sort}
                  onSort={slotTable.toggleSort}
                />
                <TableHead>Dipakai di</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {slotTable.pagedRows.length > 0 ? (
                slotTable.pagedRows.map((t) => (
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
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground">
                    Personel ini belum ditetapkan sebagai default di slot penandatangan mana pun.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <TablePagination {...slotTable.paginationProps} />
        </div>
      </div>

      {/* Edit Personel */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Personel</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveEntity(
                "personels",
                { nama, nik, jabatan },
                personel.id,
                () => setEditOpen(false)
              );
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="detail-prs-nama" className="text-xs">
                Nama
              </Label>
              <Input
                id="detail-prs-nama"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="detail-prs-nik" className="text-xs">
                NIK
              </Label>
              <Input
                id="detail-prs-nik"
                value={nik}
                onChange={(e) => setNik(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="detail-prs-jabatan" className="text-xs">
                Jabatan
              </Label>
              <Input
                id="detail-prs-jabatan"
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
              />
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
    </div>
  );
}
