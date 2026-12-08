"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import {
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  MoreHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import type { BaDocType } from "@/lib/ba-docx-generator";
import { useMasterData } from "@/components/master-data/use-master-data";
import { DocxPreviewDialog } from "@/components/shared/DocxPreviewDialog";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const BA_LABELS: Record<BaDocType, string> = {
  "ba-survei": "BA Survei",
  bact: "BACT",
  baut: "BAUT",
};

function DocStatusBadge({ ready, subLabel }: { ready: boolean; subLabel?: string }) {
  return (
    <div className="flex flex-col items-start gap-0.5">
      <Badge
        variant="outline"
        className={
          ready
            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
            : "text-muted-foreground"
        }
      >
        {ready ? (
          <CheckCircle2 className="mr-1 h-3 w-3" />
        ) : (
          <Circle className="mr-1 h-3 w-3" />
        )}
        {ready ? "Siap" : "Belum"}
      </Badge>
      {subLabel && (
        <span className="text-[11px] text-muted-foreground">{subLabel}</span>
      )}
    </div>
  );
}

/**
 * Halaman menu Dokumen: menampilkan tabel LOP dengan kolom Nama LOP, Surat Pesanan,
 * Status BA Survei / BACT / BAUT, serta aksi titik tiga untuk ekspor `.docx`.
 */
export function DokumenManagementView() {
  const { loading, data } = useMasterData();
  const [exportingRowId, setExportingRowId] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    lopId: string;
    lopName: string;
    docType: BaDocType;
  } | null>(null);

  const enrichedRows = useMemo(() => {
    return data.lops.map((l) => {
      const sp = data.suratPesanans.find((s) => s.id === l.suratPesananId);
      const bautDoc = (l.generatedDocs ?? []).find((d) => d.type === "BAUT");
      const surveiReady = Boolean(l.docReadiness?.survei);
      const bactReady = Boolean(l.docReadiness?.commissioning);
      const bautReady = Boolean(l.docReadiness?.ujiTerima);

      return {
        id: l.id,
        name: l.name,
        idIhld: l.idIhld ?? "",
        noSp: sp?.noSp ?? "",
        pekerjaanSp: sp?.pekerjaan ?? "",
        surveiReady,
        bactReady,
        bautReady,
        bautNote: bautDoc ? `${bautDoc.status} v${bautDoc.version}` : undefined,
      };
    });
  }, [data.lops, data.suratPesanans]);

  const table = useTableSortFilter<
    (typeof enrichedRows)[number],
    "name" | "noSp" | "surveiReady" | "bactReady" | "bautReady"
  >(
    enrichedRows,
    useCallback(
      (r) => `${r.name} ${r.idIhld} ${r.noSp} ${r.pekerjaanSp}`,
      []
    ),
    useCallback((r, k) => {
      if (k === "surveiReady" || k === "bactReady" || k === "bautReady") {
        return r[k] ? 1 : 0;
      }
      return r[k];
    }, [])
  );

  async function handleExportDocx(lopId: string, lopName: string, docType: BaDocType) {
    setExportingRowId(lopId);
    try {
      const url = `/api/dokumen/export?lopId=${encodeURIComponent(lopId)}&type=${encodeURIComponent(
        docType
      )}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || `Gagal mengekspor ${BA_LABELS[docType]}.`);
      }

      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition") ?? "";
      const match = disp.match(/filename="([^"]+)"/);
      const fileName = match?.[1] ?? `${BA_LABELS[docType].replace(/\s+/g, "_")}.docx`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(objectUrl);

      toast.success(`${BA_LABELS[docType]} untuk ${lopName} berhasil diekspor.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengekspor dokumen.");
    } finally {
      setExportingRowId(null);
    }
  }

  function handleOpenPreview(lopId: string, lopName: string, docType: BaDocType) {
    setPreviewTarget({ lopId, lopName, docType });
  }

  if (loading && data.lops.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat daftar LOP dokumen...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dokumen Berita Acara</h1>
        <p className="text-sm text-muted-foreground">
          Status kesiapan dan ekspor BA Survei, BACT, serta BAUT (.docx) per LOP.
        </p>
      </div>

      {/* Bar Filter & Sort */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-medium">Daftar LOP</h2>
          <p className="text-sm text-muted-foreground">
            Klik ikon titik tiga pada baris LOP untuk mengekspor BA Survei, BACT, atau BAUT.
          </p>
        </div>

        <TableFilterBar
          value={table.search}
          onChange={table.setSearch}
          placeholder="Cari nama LOP, ID IHLD, No SP..."
          sort={table.sort}
          onSortChange={table.setSort}
          sortOptions={[
            { key: "name", label: "Nama LOP" },
            { key: "noSp", label: "Surat Pesanan" },
            { key: "surveiReady", label: "Status BA Survei" },
            { key: "bactReady", label: "Status BACT" },
            { key: "bautReady", label: "Status BAUT" },
          ]}
        />
      </div>

      {/* Tabel 6 Kolom: Nama LOP, Surat Pesanan, Status BA Survei, BACT, BAUT, Aksi */}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead
                label="Nama LOP"
                sortKey="name"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Surat Pesanan"
                sortKey="noSp"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="BA Survei"
                sortKey="surveiReady"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="BACT"
                sortKey="bactReady"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="BAUT"
                sortKey="bautReady"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <TableHead className="w-16 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.pagedRows.length > 0 ? (
              table.pagedRows.map((row) => {
                const isExporting = exportingRowId === row.id;

                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <Link
                          href={`/lop/${row.id}`}
                          className="block font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {row.name}
                        </Link>
                        {row.idIhld && (
                          <span className="inline-block rounded border bg-muted/40 px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                            ID: {row.idIhld}
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="font-medium">{row.noSp || "-"}</div>
                      {row.pekerjaanSp && (
                        <div className="max-w-md truncate text-xs text-muted-foreground" title={row.pekerjaanSp}>
                          {row.pekerjaanSp}
                        </div>
                      )}
                    </TableCell>

                    <TableCell>
                      <DocStatusBadge ready={row.surveiReady} />
                    </TableCell>

                    <TableCell>
                      <DocStatusBadge ready={row.bactReady} />
                    </TableCell>

                    <TableCell>
                      <DocStatusBadge ready={row.bautReady} subLabel={row.bautNote} />
                    </TableCell>

                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={isExporting}
                              aria-label={`Aksi dokumen ${row.name}`}
                            />
                          }
                        >
                          {isExporting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <MoreHorizontal className="h-4 w-4" />
                          )}
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                          <DropdownMenuItem
                            onClick={() => handleOpenPreview(row.id, row.name, "ba-survei")}
                          >
                            <Eye />
                            <span>Preview BA Survei</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleOpenPreview(row.id, row.name, "bact")}
                          >
                            <Eye />
                            <span>Preview BACT</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleOpenPreview(row.id, row.name, "baut")}
                          >
                            <Eye />
                            <span>Preview BAUT</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => void handleExportDocx(row.id, row.name, "ba-survei")}
                          >
                            <FileText />
                            <span>Export BA Survei (.docx)</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => void handleExportDocx(row.id, row.name, "bact")}
                          >
                            <ClipboardCheck />
                            <span>Export BACT (.docx)</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => void handleExportDocx(row.id, row.name, "baut")}
                          >
                            <FileCheck2 />
                            <span>Export BAUT (.docx)</span>
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem render={<Link href={`/lop/${row.id}`} />}>
                            <Eye />
                            <span>Lihat Detail LOP</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Tidak ada data LOP yang cocok.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <TablePagination {...table.paginationProps} />
      </div>

      <DocxPreviewDialog
        open={Boolean(previewTarget)}
        onOpenChange={(open) => !open && setPreviewTarget(null)}
        title={
          previewTarget
            ? `Preview ${BA_LABELS[previewTarget.docType]} — ${previewTarget.lopName}`
            : "Preview Dokumen"
        }
        subtitle="Pratinjau visual sesuai layout asli dokumen Word (.docx)."
        docxUrl={
          previewTarget
            ? `/api/dokumen/export?lopId=${encodeURIComponent(
                previewTarget.lopId
              )}&type=${encodeURIComponent(previewTarget.docType)}`
            : null
        }
      />
    </div>
  );
}
