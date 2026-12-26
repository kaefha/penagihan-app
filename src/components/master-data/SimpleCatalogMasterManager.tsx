"use client";

import { useMemo, useState } from "react";
import { Loader2, Plus, Search } from "lucide-react";
import type { MasterLop } from "@/types/opname";
import { RowActionMenu } from "@/components/shared/RowActionMenu";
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useMasterData } from "./use-master-data";

export type SimpleCatalogEntity =
  | "tipeOrders"
  | "ptTypes"
  | "tematiks"
  | "milestoneTowers"
  | "kategoriTowers";

interface CatalogConfig {
  title: string;
  description: string;
  itemLabel: string;
  placeholder: string;
  lopField: keyof Pick<
    MasterLop,
    "tipeOrderId" | "ptTypeId" | "tematikId" | "milestoneTowerId" | "kategoriTowerId"
  >;
}

const CATALOG_CONFIG: Record<SimpleCatalogEntity, CatalogConfig> = {
  tipeOrders: {
    title: "Master Data Tipe Order",
    description: "Kelola daftar Tipe Order yang digunakan pada detail LOP.",
    itemLabel: "Tipe Order",
    placeholder: "Mis. New Site / Colo / Upgrade",
    lopField: "tipeOrderId",
  },
  ptTypes: {
    title: "Master Data PT (FBB)",
    description: "Kelola kategori PT (PT1, PT2, PT3, PT4) untuk proyek FBB.",
    itemLabel: "PT",
    placeholder: "Mis. PT1 / PT2 / PT3 / PT4",
    lopField: "ptTypeId",
  },
  tematiks: {
    title: "Master Data Tematik (MBB)",
    description: "Kelola pilihan Tematik untuk proyek MBB.",
    itemLabel: "Tematik",
    placeholder: "Mis. New Infra / Modernization / Combat",
    lopField: "tematikId",
  },
  milestoneTowers: {
    title: "Master Data Milestone Tower",
    description: "Kelola daftar Milestone Tower untuk proyek MBB.",
    itemLabel: "Milestone Tower",
    placeholder: "Mis. RFI / CME / On Air",
    lopField: "milestoneTowerId",
  },
  kategoriTowers: {
    title: "Master Data Kategori Tower",
    description: "Kelola daftar Kategori Tower untuk proyek MBB.",
    itemLabel: "Kategori Tower",
    placeholder: "Mis. Greenfield / Rooftop / Pole",
    lopField: "kategoriTowerId",
  },
};

export function SimpleCatalogMasterManager({
  entity,
}: {
  entity: SimpleCatalogEntity;
}) {
  const config = CATALOG_CONFIG[entity];
  const { loading, data, saveEntity, deleteEntity } = useMasterData();
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [keterangan, setKeterangan] = useState("");

  const items = useMemo(() => {
    const list = data[entity] ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.keterangan ?? "").toLowerCase().includes(q)
    );
  }, [data, entity, search]);

  function openCreate() {
    setEditId(null);
    setName("");
    setKeterangan("");
    setDialogOpen(true);
  }

  function openEdit(item: { id: string; name: string; keterangan?: string }) {
    setEditId(item.id);
    setName(item.name);
    setKeterangan(item.keterangan ?? "");
    setDialogOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{config.title}</h1>
          <p className="text-sm text-muted-foreground">{config.description}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Popover>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="relative h-9 w-9"
                  title={`Cari ${config.itemLabel.toLowerCase()}`}
                  aria-label={`Cari ${config.itemLabel.toLowerCase()}`}
                >
                  <Search className="h-4 w-4" />
                  {search.trim() !== "" && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                  )}
                </Button>
              }
            />
            <PopoverContent align="end" className="w-60 gap-1.5 p-2.5">
              <div className="text-xs font-medium">Pencarian</div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder={`Cari ${config.itemLabel.toLowerCase()}...`}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-9 pl-8"
                />
              </div>
              {search.trim() !== "" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-full text-xs"
                  onClick={() => setSearch("")}
                >
                  Hapus Pencarian
                </Button>
              )}
            </PopoverContent>
          </Popover>
          <Button type="button" className="h-9" onClick={openCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah {config.itemLabel}
          </Button>
          {loading && (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{config.itemLabel}</TableHead>
            <TableHead>Keterangan</TableHead>
            <TableHead>Jumlah LOP</TableHead>
            <TableHead className="w-[80px] text-right">Aksi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length > 0 ? (
            items.map((item) => {
              const linkedCount = data.lops.filter(
                (l) => l[config.lopField] === item.id
              ).length;
              return (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {item.keterangan || "-"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{linkedCount} LOP</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <RowActionMenu
                      ariaLabel={`Aksi ${config.itemLabel} ${item.name}`}
                      onEdit={() => openEdit(item)}
                      onDelete={() => void deleteEntity(entity, item.id)}
                    />
                  </TableCell>
                </TableRow>
              );
            })
          ) : (
            <TableRow>
              <TableCell
                colSpan={4}
                className="text-center text-muted-foreground"
              >
                Belum ada data {config.itemLabel}.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editId ? `Edit ${config.itemLabel}` : `Tambah ${config.itemLabel}`}
            </DialogTitle>
            <DialogDescription>
              Masukkan nama {config.itemLabel} dan keterangan singkat jika diperlukan.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void saveEntity(
                entity,
                { name: name.trim(), keterangan: keterangan.trim() },
                editId,
                () => setDialogOpen(false)
              );
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="catalog-item-name">Nama {config.itemLabel}</Label>
              <Input
                id="catalog-item-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={config.placeholder}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="catalog-item-ket">Keterangan</Label>
              <Input
                id="catalog-item-ket"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Opsional"
              />
            </div>
            <DialogFooter>
              <Button type="submit" className="h-9">
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
