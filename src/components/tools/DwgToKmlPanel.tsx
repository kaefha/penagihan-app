"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import {
  Download,
  Layers,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { toast } from "sonner";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import type { MapStyleMode } from "@/components/tools/KmlPreviewMap";
import type { DwgReadResult } from "@/types/cad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const KmlPreviewMap = dynamic(() => import("@/components/tools/KmlPreviewMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] w-full items-center justify-center rounded-md border bg-muted/40 text-sm text-muted-foreground">
      Memuat peta preview...
    </div>
  ),
});

const CRS_OPTIONS = [
  { value: "EPSG:32646", label: "UTM Zone 46N (Aceh Barat)" },
  { value: "EPSG:32647", label: "UTM Zone 47N (Sumut / Aceh)" },
  { value: "EPSG:32747", label: "UTM Zone 47S (Sumbar / Bengkulu)" },
  { value: "EPSG:32648", label: "UTM Zone 48N (Riau / Kalbar Utara)" },
  { value: "EPSG:32748", label: "UTM Zone 48S (Jakarta / Jabar / Sumsel)" },
  { value: "EPSG:32749", label: "UTM Zone 49S (Jateng / Jatim / Bali / Kaltim)" },
  { value: "EPSG:32750", label: "UTM Zone 50S (Kaltim / Sulsel / NTB)" },
  { value: "EPSG:32751", label: "UTM Zone 51S (Sulut / Maluku / NTT)" },
  { value: "EPSG:32752", label: "UTM Zone 52S (Maluku / Papua Barat)" },
  { value: "EPSG:32753", label: "UTM Zone 53S (Papua Tengah)" },
  { value: "EPSG:32754", label: "UTM Zone 54S (Papua Timur)" },
  { value: "EPSG:4326", label: "WGS84 (Lat / Lon Derajat)" },
];

export function DwgToKmlPanel() {
  const [readingDwg, setReadingDwg] = useState(false);
  const [exportingKml, setExportingKml] = useState(false);
  const [dwgData, setDwgData] = useState<DwgReadResult | null>(null);
  const [dwgFileName, setDwgFileName] = useState("");
  const [dwgFile, setDwgFile] = useState<File | null>(null);
  const [dwgCrs, setDwgCrs] = useState("EPSG:32647");
  const [selectedDwgLayers, setSelectedDwgLayers] = useState<Record<string, boolean>>({});
  const [dwgMapMode, setDwgMapMode] = useState<MapStyleMode>("google-hybrid");

  const [showLeftPanel, setShowLeftPanel] = useState(true);

  const dwgLayersTable = useTableSortFilter<
    DwgReadResult["layers"][number],
    "name" | "color" | "entityCount"
  >(
    dwgData?.layers ?? [],
    useCallback((r) => `${r.name} ${r.color}`, []),
    useCallback((r, k) => r[k], [])
  );

  const dwgTextsTable = useTableSortFilter<
    DwgReadResult["texts"][number],
    "layer" | "text"
  >(
    dwgData?.texts ?? [],
    useCallback((r) => `${r.layer} ${r.text}`, []),
    useCallback((r, k) => r[k], [])
  );

  async function handleDwgUpload(
    file: File | null,
    crsOverride?: string,
    useTemplateOverride?: boolean
  ) {
    const isTemplate = Boolean(useTemplateOverride);
    if (!file && !isTemplate) return;
    if (file) setDwgFile(file);
    setReadingDwg(true);
    setDwgFileName(isTemplate ? "TEMPLATE.dxf" : file?.name || "file.dxf");

    try {
      const formData = new FormData();
      if (isTemplate) {
        formData.append("useTemplate", "true");
      } else if (file) {
        formData.append("file", file);
      }
      formData.append("crs", crsOverride || dwgCrs);

      const res = await fetch("/api/cad/read-dwg", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as DwgReadResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal membaca file DWG/DXF.");
      }

      setDwgData(data);
      const layerState: Record<string, boolean> = {};
      for (const l of data.layers) {
        layerState[l.name] = true;
      }
      setSelectedDwgLayers(layerState);

      toast.success(
        `File ${isTemplate ? "TEMPLATE.dxf" : file?.name} berhasil dibaca (${data.totalEntities} entitas, ${data.features.length} geometri).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membaca DWG/DXF.");
    } finally {
      setReadingDwg(false);
    }
  }

  const visibleDwgFeatures = useMemo(() => {
    if (!dwgData) return [];
    return dwgData.features.filter((f) => selectedDwgLayers[f.layer] !== false);
  }, [dwgData, selectedDwgLayers]);

  async function handleExportKml() {
    if (!dwgData || visibleDwgFeatures.length === 0) {
      toast.error("Tidak ada geometri CAD terpilih untuk diekspor ke KML.");
      return;
    }

    setExportingKml(true);
    const outName = dwgFileName.replace(/\.(dwg|dxf)$/i, "") || "export-cad";
    try {
      const res = await fetch("/api/cad/export-kml", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: outName,
          docName: outName,
          features: visibleDwgFeatures,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json()) as { error?: string };
        throw new Error(errData.error || "Gagal mengekspor KML.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${outName}.kml`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success(`Berhasil mengekspor ${visibleDwgFeatures.length} geometri ke ${outName}.kml.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengekspor KML.");
    } finally {
      setExportingKml(false);
    }
  }

  return (
    <div className="grid gap-4 lg:h-[calc(100vh-140px)] lg:grid-cols-12">
      {showLeftPanel && (
        <div className="min-h-0 space-y-4 lg:col-span-6 lg:h-full lg:overflow-y-auto lg:pr-2">
          {/* Upload & CRS Bar */}
          <div className="space-y-2.5 border-b pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="file"
                accept=".dwg,.dxf"
                disabled={readingDwg}
                onChange={(e) => handleDwgUpload(e.target.files?.[0] ?? null)}
                className="min-w-[180px] flex-1"
              />
              <Button
                type="button"
                variant="outline"
                disabled={readingDwg}
                onClick={() => void handleDwgUpload(null, dwgCrs, true)}
              >
                Muat TEMPLATE.dxf
              </Button>
              {dwgData && (
                <Button
                  type="button"
                  onClick={handleExportKml}
                  disabled={visibleDwgFeatures.length === 0 || exportingKml}
                >
                  {exportingKml ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Export KML
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Select
                value={dwgCrs}
                onValueChange={(v) => {
                  const nextCrs = String(v);
                  setDwgCrs(nextCrs);
                  if (dwgFile) {
                    void handleDwgUpload(dwgFile, nextCrs, false);
                  } else if (dwgFileName === "TEMPLATE.dxf") {
                    void handleDwgUpload(null, nextCrs, true);
                  }
                }}
              >
                <SelectTrigger className="w-full sm:w-[310px]">
                  <SelectValue placeholder="Pilih Sistem Koordinat CAD" />
                </SelectTrigger>
                <SelectContent>
                  {CRS_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {readingDwg && (
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Membaca file CAD...
                </span>
              )}
            </div>
          </div>

          {!dwgData ? (
            <div className="rounded-xl border border-dashed bg-muted/20 p-8 text-center text-sm text-muted-foreground">
              Unggah file <strong>.dwg</strong> / <strong>.dxf</strong> atau klik{" "}
              <strong>Muat TEMPLATE.dxf</strong> untuk melihat layer, teks, dan preview koordinat di peta.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl bg-muted/35 p-3">
                  <div className="text-[11px] text-muted-foreground">File</div>
                  <div className="mt-0.5 truncate text-sm font-semibold">{dwgFileName}</div>
                </div>
                <div className="rounded-xl bg-muted/35 p-3">
                  <div className="text-[11px] text-muted-foreground">Total Entitas</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums">
                    {dwgData.totalEntities}
                  </div>
                </div>
                <div className="rounded-xl bg-muted/35 p-3">
                  <div className="text-[11px] text-muted-foreground">Polyline</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums">
                    {dwgData.polylineLengthMeters.toLocaleString("id-ID")} m
                  </div>
                </div>
                <div className="rounded-xl bg-muted/35 p-3">
                  <div className="text-[11px] text-muted-foreground">Terpetakan</div>
                  <div className="mt-0.5 text-lg font-semibold tabular-nums">
                    {visibleDwgFeatures.length}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 border-b pb-3">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Layers className="h-4 w-4 text-primary" />
                    Pilih Layer untuk Ekspor KML
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Centang layer CAD yang ingin dikonversi ke .kml.
                  </p>
                </div>
                <div className="max-h-56 overflow-y-auto rounded-lg bg-muted/20 p-2.5">
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {dwgData.layers.map((l) => (
                      <div key={l.name} className="flex items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-muted/40">
                        <div className="flex min-w-0 items-center gap-2">
                          <Checkbox
                            id={`dwg-layer-${l.name}`}
                            checked={selectedDwgLayers[l.name] !== false}
                            onCheckedChange={(v) =>
                              setSelectedDwgLayers((prev) => ({
                                ...prev,
                                [l.name]: Boolean(v),
                              }))
                            }
                          />
                          <Label
                            htmlFor={`dwg-layer-${l.name}`}
                            className="truncate text-xs font-normal"
                          >
                            {l.name}
                          </Label>
                        </div>
                        <Badge variant="secondary" className="text-[10px]">
                          {l.entityCount}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="text-sm font-semibold">Daftar Layer CAD</h2>
                  <TableFilterBar
                    value={dwgLayersTable.search}
                    onChange={dwgLayersTable.setSearch}
                    placeholder="Filter layer..."
                    sort={dwgLayersTable.sort}
                    onSortChange={dwgLayersTable.setSort}
                    sortOptions={[
                      { key: "name", label: "Nama Layer" },
                      { key: "color", label: "Warna ACI" },
                      { key: "entityCount", label: "Entitas" },
                    ]}
                  />
                </div>
                <Table containerClassName="max-h-64">
                  <TableHeader>
                    <TableRow>
                      <SortableTableHead
                        label="Nama Layer"
                        sortKey="name"
                        sort={dwgLayersTable.sort}
                        onSort={dwgLayersTable.toggleSort}
                      />
                      <SortableTableHead
                        label="Warna ACI"
                        sortKey="color"
                        sort={dwgLayersTable.sort}
                        onSort={dwgLayersTable.toggleSort}
                        align="right"
                      />
                      <SortableTableHead
                        label="Entitas"
                        sortKey="entityCount"
                        sort={dwgLayersTable.sort}
                        onSort={dwgLayersTable.toggleSort}
                        align="right"
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dwgLayersTable.pagedRows.length > 0 ? (
                      dwgLayersTable.pagedRows.map((l) => (
                        <TableRow key={l.name}>
                          <TableCell className="font-medium">{l.name}</TableCell>
                          <TableCell className="text-right">{l.color}</TableCell>
                          <TableCell className="text-right">{l.entityCount}</TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={3} className="text-center text-muted-foreground">
                          Tidak ada layer yang cocok.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
                <TablePagination {...dwgLayersTable.paginationProps} />
              </div>

              <div className="space-y-2.5 pt-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h2 className="text-sm font-semibold">
                    Teks Terdeteksi ({dwgData.texts.length})
                  </h2>
                  <TableFilterBar
                    value={dwgTextsTable.search}
                    onChange={dwgTextsTable.setSearch}
                    placeholder="Filter teks..."
                    sort={dwgTextsTable.sort}
                    onSortChange={dwgTextsTable.setSort}
                    sortOptions={[
                      { key: "layer", label: "Layer" },
                      { key: "text", label: "Isi Teks" },
                    ]}
                  />
                </div>
                <Table containerClassName="max-h-64">
                  <TableHeader>
                    <TableRow>
                      <SortableTableHead
                        label="Layer"
                        sortKey="layer"
                        sort={dwgTextsTable.sort}
                        onSort={dwgTextsTable.toggleSort}
                      />
                      <SortableTableHead
                        label="Isi Teks"
                        sortKey="text"
                        sort={dwgTextsTable.sort}
                        onSort={dwgTextsTable.toggleSort}
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dwgTextsTable.pagedRows.length > 0 ? (
                      dwgTextsTable.pagedRows.map((t, idx) => (
                        <TableRow key={`${t.layer}-${idx}`}>
                          <TableCell className="text-muted-foreground">{t.layer}</TableCell>
                          <TableCell>{t.text}</TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={2} className="text-center text-muted-foreground">
                          Tidak ada entitas teks ditemukan.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
                <TablePagination {...dwgTextsTable.paginationProps} />
              </div>
            </>
          )}
        </div>
      )}

      {/* Right Pane: Peta Interaktif Full-Bleed */}
      <div
        className={`relative h-[520px] min-h-0 overflow-hidden rounded-2xl border bg-muted/20 lg:h-full ${
          showLeftPanel ? "lg:col-span-6" : "lg:col-span-12"
        }`}
      >
        <div className="pointer-events-none absolute top-3 right-3 left-3 z-[450] flex items-center justify-between gap-2">
          <Button
            type="button"
            size="icon"
            variant="secondary"
            onClick={() => setShowLeftPanel((p) => !p)}
            title={
              showLeftPanel
                ? "Perlebar peta (sembunyikan panel kiri)"
                : "Tampilkan panel layer & tabel"
            }
            className="pointer-events-auto h-9 w-9 rounded-xl border bg-background/95 shadow-sm backdrop-blur-sm"
          >
            {showLeftPanel ? (
              <PanelRightOpen className="h-4 w-4" />
            ) : (
              <PanelRightClose className="h-4 w-4" />
            )}
          </Button>

          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border bg-background/95 p-1 shadow-sm backdrop-blur-sm">
            <span className="hidden px-2 text-xs font-medium text-muted-foreground sm:inline">
              {visibleDwgFeatures.length} geometri · {dwgCrs}
            </span>
            <Select
              value={dwgMapMode}
              onValueChange={(v) => setDwgMapMode(v as MapStyleMode)}
            >
              <SelectTrigger className="h-7 w-[145px] border-0 bg-transparent text-xs shadow-none">
                <SelectValue placeholder="Mode Peta" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="google-hybrid">Google Hybrid</SelectItem>
                <SelectItem value="google-satellite">Google Satellite</SelectItem>
                <SelectItem value="google-streets">Google Streets</SelectItem>
                <SelectItem value="esri-imagery">Esri Satellite</SelectItem>
                <SelectItem value="esri-streets">Esri Streets</SelectItem>
                <SelectItem value="esri-topo">Esri Topographic</SelectItem>
                <SelectItem value="osm">OpenStreetMap</SelectItem>
                <SelectItem value="carto-dark">Dark Mode Map</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <KmlPreviewMap
          features={visibleDwgFeatures}
          roads={[]}
          bounds={dwgData?.bounds ?? null}
          mapMode={dwgMapMode}
          className="h-full min-h-[520px] rounded-none border-0"
        />
      </div>
    </div>
  );
}
