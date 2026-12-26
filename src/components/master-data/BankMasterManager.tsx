"use client";

import { useCallback, useMemo, useState } from "react";
import { Loader2, Plus, Save } from "lucide-react";
import type { MasterBank } from "@/types/opname";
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
import { useMasterData } from "./use-master-data";

export function BankMasterManager() {
  const { loading, data, saveEntity, deleteEntity } = useMasterData();
  const banks = useMemo(() => data.banks ?? [], [data.banks]);

  const table = useTableSortFilter<MasterBank, "code" | "name">(
    banks,
    useCallback((b) => `${b.code} ${b.name} ${b.keterangan ?? ""}`, []),
    useCallback((b, k) => b[k] ?? "", [])
  );

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [color, setColor] = useState("#00529C");
  const [logoUrl, setLogoUrl] = useState("");
  const [keterangan, setKeterangan] = useState("");

  function openCreate() {
    setEditId(null);
    setCode("");
    setName("");
    setColor("#00529C");
    setLogoUrl("");
    setKeterangan("");
    setDialogOpen(true);
  }

  function openEdit(bank: MasterBank) {
    setEditId(bank.id);
    setCode(bank.code);
    setName(bank.name);
    setColor(bank.color || "#00529C");
    setLogoUrl(bank.logoUrl || "");
    setKeterangan(bank.keterangan || "");
    setDialogOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Master Data Bank</h1>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          </div>
          <p className="text-sm text-muted-foreground">
            Kelola daftar bank dan logo untuk pilihan rekening pada Master Data Mandor.
          </p>
        </div>

        <TableFilterBar
          value={table.search}
          onChange={table.setSearch}
          placeholder="Cari kode atau nama bank..."
          sort={table.sort}
          onSortChange={table.setSort}
          sortOptions={[
            { key: "code", label: "Kode Bank" },
            { key: "name", label: "Nama Bank" },
          ]}
          actions={
            <Button type="button" onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              Tambah Bank
            </Button>
          }
        />
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-24">Logo</TableHead>
            <SortableTableHead
              label="Kode"
              sortKey="code"
              sort={table.sort}
              onSort={table.toggleSort}
            />
            <SortableTableHead
              label="Nama Bank"
              sortKey="name"
              sort={table.sort}
              onSort={table.toggleSort}
            />
            <TableHead>Keterangan</TableHead>
            <TableHead>Dipakai Mandor</TableHead>
            <TableHead className="w-24 text-right">Aksi</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.pagedRows.length > 0 ? (
            table.pagedRows.map((bank) => {
              const usedCount = data.mandors.filter((m) => m.bankId === bank.id).length;
              return (
                <TableRow key={bank.id}>
                  <TableCell>
                    <BankLogoBadge bank={bank} size="md" />
                  </TableCell>
                  <TableCell className="font-mono text-xs font-semibold">
                    {bank.code}
                  </TableCell>
                  <TableCell className="font-medium">{bank.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {bank.keterangan || "-"}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{usedCount} mandor</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <RowActionMenu
                      ariaLabel={`Aksi bank ${bank.name}`}
                      onEdit={() => openEdit(bank)}
                      onDelete={() => void deleteEntity("banks", bank.id)}
                    />
                  </TableCell>
                </TableRow>
              );
            })
          ) : (
            <TableRow>
              <TableCell colSpan={6} className="text-center text-muted-foreground">
                Belum ada data Bank.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <TablePagination {...table.paginationProps} />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editId ? "Edit Bank" : "Tambah Bank"}</DialogTitle>
            <DialogDescription>
              Atur kode, nama bank, warna badge, atau URL logo bank.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void saveEntity(
                "banks",
                {
                  code: code.trim().toUpperCase(),
                  name: name.trim(),
                  color,
                  logoUrl: logoUrl.trim(),
                  keterangan: keterangan.trim(),
                },
                editId,
                () => setDialogOpen(false)
              );
            }}
          >
            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
              <span className="text-xs text-muted-foreground">Preview Logo</span>
              <BankLogoBadge
                bank={{
                  code: code || "BANK",
                  name: name || "Bank",
                  color,
                  logoUrl: logoUrl.trim() || undefined,
                }}
                size="md"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="bank-code" className="text-xs">
                  Kode Bank
                </Label>
                <Input
                  id="bank-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="BCA"
                  required
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bank-name" className="text-xs">
                  Nama Bank
                </Label>
                <Input
                  id="bank-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Bank Central Asia (BCA)"
                  required
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="bank-color" className="text-xs">
                  Warna Badge
                </Label>
                <Input
                  id="bank-color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-9 cursor-pointer p-1"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="bank-logo-url" className="text-xs">
                  URL Logo (Opsional)
                </Label>
                <Input
                  id="bank-logo-url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://... (kosongkan untuk badge otomatis)"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bank-ket" className="text-xs">
                Keterangan
              </Label>
              <Input
                id="bank-ket"
                value={keterangan}
                onChange={(e) => setKeterangan(e.target.value)}
                placeholder="Opsional"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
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
