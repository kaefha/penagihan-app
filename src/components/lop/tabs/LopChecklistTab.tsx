"use client";

import { CheckCircle2, Circle } from "lucide-react";
import type { LopProjectDetail } from "@/types/opname";
import { TablePagination, usePagination } from "@/components/shared/TableSortFilter";
import { Card, CardContent } from "@/components/ui/card";

interface ChecklistRowItem {
  key: string;
  label: string;
  targetTab: string;
  countText: string;
  filled: boolean;
}

/**
 * Tab 2 (Checklist): Ringkasan 9 kategori kelengkapan bahan terunggah per lokasi.
 */
export function LopChecklistTab({
  detail,
  onSelectTab,
}: {
  detail: LopProjectDetail;
  onSelectTab: (tabValue: string) => void;
}) {
  const pekerjaanPhotoCount = detail.evidentPekerjaanTasks.reduce(
    (sum, t) => sum + t.photos.length,
    0
  );
  const pascaPhotoCount = detail.evidentPascaGroups.reduce(
    (sum, grp) => sum + grp.photos.length,
    0
  );
  const opmPhotoCount = detail.opmGroups.reduce(
    (sum, grp) => sum + (grp.utamaPhoto ? 1 : 0) + grp.portPhotos.length,
    0
  );

  const boqCount = detail.boqRows.length + detail.boqAttachments.length;

  const rows: ChecklistRowItem[] = [
    {
      key: "evident-pekerjaan",
      label: "Evidence Pekerjaan",
      targetTab: "evident-pekerjaan",
      countText:
        pekerjaanPhotoCount > 0 ? `${pekerjaanPhotoCount} foto` : "—",
      filled: pekerjaanPhotoCount > 0,
    },
    {
      key: "evident-pasca",
      label: "Evidence Pasca Pekerjaan",
      targetTab: "evident-pasca",
      countText:
        pascaPhotoCount > 0
          ? `${pascaPhotoCount} foto · ${detail.evidentPascaGroups.length} label`
          : "—",
      filled: pascaPhotoCount > 0,
    },
    {
      key: "opm",
      label: "OPM",
      targetTab: "opm",
      countText:
        opmPhotoCount > 0 || detail.opmGroups.length > 0
          ? `${opmPhotoCount} foto · ${detail.opmGroups.length} ODP`
          : "—",
      filled: opmPhotoCount > 0,
    },
    {
      key: "otdr",
      label: "OTDR",
      targetTab: "otdr",
      countText: detail.otdrFiles.length > 0 ? `${detail.otdrFiles.length} file` : "—",
      filled: detail.otdrFiles.length > 0,
    },
    {
      key: "kml",
      label: "KML",
      targetTab: "kml",
      countText: detail.kmlFiles.length > 0 ? `${detail.kmlFiles.length} file` : "—",
      filled: detail.kmlFiles.length > 0,
    },
    {
      key: "mancore",
      label: "Mancore",
      targetTab: "mancore",
      countText: detail.mancoreFiles.length > 0 ? `${detail.mancoreFiles.length} file` : "—",
      filled: detail.mancoreFiles.length > 0,
    },
    {
      key: "boq",
      label: "BoQ",
      targetTab: "boq",
      countText:
        detail.boqRows.length > 0
          ? `${detail.boqRows.length} baris`
          : detail.boqAttachments.length > 0
            ? `${detail.boqAttachments.length} file`
            : "—",
      filled: boqCount > 0,
    },
    {
      key: "form-opm",
      label: "Form OPM",
      targetTab: "form-opm",
      countText: detail.formOpmFiles.length > 0 ? `${detail.formOpmFiles.length} file` : "—",
      filled: detail.formOpmFiles.length > 0,
    },
    {
      key: "abd",
      label: "ABD",
      targetTab: "abd",
      countText: detail.abdFiles.length > 0 ? `${detail.abdFiles.length} file` : "—",
      filled: detail.abdFiles.length > 0,
    },
  ];

  const filledCategories = rows.filter((r) => r.filled).length;
  const chkPage = usePagination(rows, 10);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Kelengkapan Bahan
          </p>
          <p className="text-xs text-muted-foreground">
            Jumlah file terunggah per kategori untuk lokasi ini.
          </p>
        </div>
        <span className="text-xs font-medium text-muted-foreground tabular-nums">
          {filledCategories}/9 kategori terisi
        </span>
      </div>

      <Card className="gap-0 py-0">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b bg-muted/20 text-left text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
                  <th className="px-4 py-2.5">Kategori</th>
                  <th className="px-4 py-2.5 text-right">Jumlah</th>
                  <th className="w-20 px-4 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {chkPage.pagedRows.map((row) => (
                  <tr
                    key={row.key}
                    onClick={() => onSelectTab(row.targetTab)}
                    className="cursor-pointer transition-colors hover:bg-muted/30"
                  >
                    <td className="px-4 py-3 font-medium">{row.label}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      {row.countText}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-center">
                        {row.filled ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Circle className="h-4 w-4 text-muted-foreground/50" />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <TablePagination {...chkPage.paginationProps} />

      <p className="text-[11px] text-muted-foreground">
        Kolom Evidence/Pasca dihitung dari foto; OPM dari foto di dalam data ODP; sisanya dari file aset maupun baris data per tab. Angka menghitung yang tersimpan — belum tentu lengkap sesuai kebutuhan dokumen.
      </p>
    </div>
  );
}
