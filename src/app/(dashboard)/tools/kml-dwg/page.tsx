"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Download, FileUp, Layers, Loader2, Map as MapIcon, Route } from "lucide-react";
import { toast } from "sonner";
import type { MapStyleMode } from "@/components/tools/KmlPreviewMap";
import type { DwgReadResult, KmlParseResult } from "@/types/cad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

type RoadCategory = "major" | "collector" | "local";

function getRoadCategory(highway: string): RoadCategory {
  if (["motorway", "trunk", "primary"].includes(highway)) return "major";
  if (["secondary", "tertiary"].includes(highway)) return "collector";
  return "local";
}

export default function KmlDwgToolsPage() {
  // KML -> DWG State
  const [kmlFileName, setKmlFileName] = useState("hasil-kml");
  const [fetchRoads, setFetchRoads] = useState(true);
  const [parsingKml, setParsingKml] = useState(false);
  const [exportingCad, setExportingCad] = useState(false);
  const [kmlData, setKmlData] = useState<KmlParseResult | null>(null);
  const [selectedLayers, setSelectedLayers] = useState<Record<string, boolean>>({});
  const [selectedRoadCats, setSelectedRoadCats] = useState<Record<RoadCategory, boolean>>({
    major: true,
    collector: true,
    local: true,
  });
  const [includeCoordLabels, setIncludeCoordLabels] = useState(true);
  const [includeRoadLabels, setIncludeRoadLabels] = useState(true);
  const [exportFormat, setExportFormat] = useState<"dwg" | "dxf">("dwg");
  const [mapMode, setMapMode] = useState<MapStyleMode>("google-hybrid");

  // Read DWG / DXF -> KML State
  const [readingDwg, setReadingDwg] = useState(false);
  const [exportingKml, setExportingKml] = useState(false);
  const [dwgData, setDwgData] = useState<DwgReadResult | null>(null);
  const [dwgFileName, setDwgFileName] = useState("");
  const [dwgFile, setDwgFile] = useState<File | null>(null);
  const [dwgCrs, setDwgCrs] = useState("EPSG:32647");
  const [selectedDwgLayers, setSelectedDwgLayers] = useState<Record<string, boolean>>({});
  const [dwgMapMode, setDwgMapMode] = useState<MapStyleMode>("google-hybrid");

  async function handleKmlUpload(file: File | null) {
    if (!file) return;
    setParsingKml(true);
    setKmlFileName(file.name.replace(/\.(kml|kmz)$/i, "") || "hasil-kml");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("fetchRoads", String(fetchRoads));

      const res = await fetch("/api/cad/parse-kml", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as KmlParseResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal membaca file KML/KMZ.");
      }

      setKmlData(data);
      const layerState: Record<string, boolean> = {};
      for (const l of data.layers) {
        layerState[l.name] = true;
      }
      setSelectedLayers(layerState);

      if (data.roadWarning) {
        toast.warning(data.roadWarning);
      } else {
        toast.success(
          `Berhasil memuat ${data.features.length} item KML dan ${data.roads.length} ruas jalan.`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memproses KML/KMZ.");
    } finally {
      setParsingKml(false);
    }
  }

  const visibleFeatures = useMemo(() => {
    if (!kmlData) return [];
    return kmlData.features.filter((f) => selectedLayers[f.layer] !== false);
  }, [kmlData, selectedLayers]);

  const visibleRoads = useMemo(() => {
    if (!kmlData) return [];
    return kmlData.roads.filter((r) => selectedRoadCats[getRoadCategory(r.highway)]);
  }, [kmlData, selectedRoadCats]);

  const roadCounts = useMemo(() => {
    const counts: Record<RoadCategory, number> = { major: 0, collector: 0, local: 0 };
    if (!kmlData) return counts;
    for (const r of kmlData.roads) {
      counts[getRoadCategory(r.highway)] += 1;
    }
    return counts;
  }, [kmlData]);

  async function handleExportCad() {
    if (!kmlData || (visibleFeatures.length === 0 && visibleRoads.length === 0)) {
      toast.error("Pilih minimal satu layer KML atau jalan untuk diekspor.");
      return;
    }

    setExportingCad(true);
    try {
      const res = await fetch("/api/cad/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: kmlFileName,
          features: visibleFeatures,
          roads: visibleRoads,
          options: {
            includeCoordLabels,
            includeRoadLabels,
            format: exportFormat,
          },
        }),
      });

      if (!res.ok) {
        const errData = (await res.json()) as { error?: string };
        throw new Error(errData.error || "Gagal mengekspor file CAD.");
      }

      const utmZone = res.headers.get("X-UTM-Zone") || "";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${kmlFileName}.${exportFormat}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      toast.success(
        `Berhasil ekspor ${exportFormat.toUpperCase()} (UTM Zone ${utmZone || "-"}).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengekspor CAD.");
    } finally {
      setExportingCad(false);
    }
  }

  async function handleDwgUpload(file: File | null, crsOverride?: string) {
    if (!file) return;
    setDwgFile(file);
    setReadingDwg(true);
    setDwgFileName(file.name);

    try {
      const formData = new FormData();
      formData.append("file", file);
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
        `File ${file.name} berhasil dibaca (${data.totalEntities} entitas, ${data.features.length} geometri).`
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">KML &amp; DWG Tools</h1>
        <p className="text-sm text-muted-foreground">
          Preview interaktif file .kml / .kmz beserta jaringan jalan sekitar, pilih layer yang
          diinginkan, lalu ekspor ke .dwg (UTM meter) atau inspeksi isi file .dwg.
        </p>
      </div>

      <Tabs defaultValue="kml-to-dwg" className="space-y-4">
        <TabsList>
          <TabsTrigger value="kml-to-dwg">KML / KMZ → Preview → DWG</TabsTrigger>
          <TabsTrigger value="read-dwg">DWG / DXF → Preview → KML</TabsTrigger>
        </TabsList>

        <TabsContent value="kml-to-dwg" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">1. Upload File KML / KMZ</CardTitle>
              <CardDescription>
                Unggah file .kml atau .kmz untuk mem-parsing layer titik, jalur, dan jaringan jalan.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                <Input
                  type="file"
                  accept=".kml,.kmz"
                  disabled={parsingKml}
                  onChange={(e) => handleKmlUpload(e.target.files?.[0] ?? null)}
                  className="max-w-sm"
                />
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="fetch-roads"
                    checked={fetchRoads}
                    onCheckedChange={(v) => setFetchRoads(Boolean(v))}
                  />
                  <Label htmlFor="fetch-roads" className="text-sm font-normal">
                    Ambil jaringan jalan sekitar (OpenStreetMap)
                  </Label>
                </div>
              </div>
              {parsingKml && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Membaca KML &amp; mengambil jalan...</span>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MapIcon className="h-4 w-4" />
                    Preview Peta Interaktif
                  </CardTitle>
                  <CardDescription>
                    Menampilkan {visibleFeatures.length} objek KML &amp; {visibleRoads.length} ruas jalan
                  </CardDescription>
                </div>
                <Select
                  value={mapMode}
                  onValueChange={(v) => setMapMode(v as MapStyleMode)}
                >
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder="Mode Peta" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="google-hybrid">Google Hybrid</SelectItem>
                    <SelectItem value="google-satellite">Google Satellite</SelectItem>
                    <SelectItem value="google-streets">Google Streets</SelectItem>
                    <SelectItem value="osm">OpenStreetMap</SelectItem>
                    <SelectItem value="carto-dark">Dark Mode Map</SelectItem>
                  </SelectContent>
                </Select>
              </CardHeader>
              <CardContent>
                <KmlPreviewMap
                  features={visibleFeatures}
                  roads={visibleRoads}
                  bounds={kmlData?.bounds ?? null}
                  mapMode={mapMode}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Layers className="h-4 w-4" />
                  2. Pilih Layer &amp; Export DWG
                </CardTitle>
                <CardDescription>
                  Hanya item yang dicentang yang akan masuk ke file CAD.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold uppercase text-muted-foreground">
                    Layer KML / KMZ ({kmlData?.layers.length ?? 0})
                  </Label>
                  {kmlData && kmlData.layers.length > 0 ? (
                    <div className="max-h-36 overflow-y-auto rounded-md border p-2.5">
                      <div className="space-y-2">
                        {kmlData.layers.map((layer) => (
                          <div
                            key={layer.name}
                            className="flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Checkbox
                                id={`layer-${layer.name}`}
                                checked={selectedLayers[layer.name] !== false}
                                onCheckedChange={(v) =>
                                  setSelectedLayers((prev) => ({
                                    ...prev,
                                    [layer.name]: Boolean(v),
                                  }))
                                }
                              />
                              <Label
                                htmlFor={`layer-${layer.name}`}
                                className="truncate text-sm font-normal"
                              >
                                {layer.name}
                              </Label>
                            </div>
                            <Badge variant="secondary">{layer.count}</Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Belum ada file KML/KMZ yang dimuat.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted-foreground">
                    <Route className="h-3.5 w-3.5" />
                    Jaringan Jalan (OSM)
                  </Label>
                  <div className="space-y-2 rounded-md border p-2.5">
                    {(
                      [
                        ["major", "Jalan Utama (Arteri/Primer)"],
                        ["collector", "Jalan Kolektor (Sekunder/Tersier)"],
                        ["local", "Jalan Lingkungan / Lokal"],
                      ] as const
                    ).map(([cat, label]) => (
                      <div key={cat} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id={`road-${cat}`}
                            checked={selectedRoadCats[cat]}
                            onCheckedChange={(v) =>
                              setSelectedRoadCats((prev) => ({
                                ...prev,
                                [cat]: Boolean(v),
                              }))
                            }
                          />
                          <Label htmlFor={`road-${cat}`} className="text-sm font-normal">
                            {label}
                          </Label>
                        </div>
                        <Badge variant="outline">{roadCounts[cat]}</Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <Label className="text-xs font-semibold uppercase text-muted-foreground">
                    Opsi Output CAD
                  </Label>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="opt-coord-labels"
                        checked={includeCoordLabels}
                        onCheckedChange={(v) => setIncludeCoordLabels(Boolean(v))}
                      />
                      <Label htmlFor="opt-coord-labels" className="text-sm font-normal">
                        Sertakan label nama &amp; koordinat titik
                      </Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="opt-road-labels"
                        checked={includeRoadLabels}
                        onCheckedChange={(v) => setIncludeRoadLabels(Boolean(v))}
                      />
                      <Label htmlFor="opt-road-labels" className="text-sm font-normal">
                        Sertakan teks nama jalan
                      </Label>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <div className="col-span-2">
                      <Input
                        value={kmlFileName}
                        onChange={(e) => setKmlFileName(e.target.value)}
                        placeholder="Nama file output"
                      />
                    </div>
                    <Select
                      value={exportFormat}
                      onValueChange={(v) => setExportFormat(v as "dwg" | "dxf")}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="dwg">.DWG</SelectItem>
                        <SelectItem value="dxf">.DXF</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Button
                  className="w-full"
                  onClick={handleExportCad}
                  disabled={!kmlData || exportingCad}
                >
                  {exportingCad ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Mengonversi ke {exportFormat.toUpperCase()}...
                    </>
                  ) : (
                    <>
                      <Download className="mr-2 h-4 w-4" />
                      Download .{exportFormat.toUpperCase()}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="read-dwg" className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <FileUp className="h-4 w-4" />
                Upload File .DWG atau .DXF
              </CardTitle>
              <CardDescription>
                Baca struktur layer, panjang polyline, preview di peta, dan ekspor layer pilihan ke .kml.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Input
                type="file"
                accept=".dwg,.dxf"
                disabled={readingDwg}
                onChange={(e) => handleDwgUpload(e.target.files?.[0] ?? null)}
                className="max-w-sm"
              />
              <Select
                value={dwgCrs}
                onValueChange={(v) => {
                  const nextCrs = String(v);
                  setDwgCrs(nextCrs);
                  if (dwgFile) {
                    void handleDwgUpload(dwgFile, nextCrs);
                  }
                }}
              >
                <SelectTrigger className="w-[310px]">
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
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Membaca file CAD...</span>
                </div>
              )}
            </CardContent>
          </Card>

          {dwgData && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>File</CardDescription>
                    <CardTitle className="truncate text-base">{dwgFileName}</CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>Total Entitas</CardDescription>
                    <CardTitle className="text-2xl">{dwgData.totalEntities}</CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>Total Panjang Polyline</CardDescription>
                    <CardTitle className="text-2xl">
                      {dwgData.polylineLengthMeters.toLocaleString("id-ID")} m
                    </CardTitle>
                  </CardHeader>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardDescription>Geometri Terpetakan</CardDescription>
                    <CardTitle className="text-2xl">{visibleDwgFeatures.length}</CardTitle>
                  </CardHeader>
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <MapIcon className="h-4 w-4" />
                        Preview Peta CAD ({dwgCrs})
                      </CardTitle>
                      <CardDescription>
                        Menampilkan {visibleDwgFeatures.length} geometri dari layer terpilih
                      </CardDescription>
                    </div>
                    <Select
                      value={dwgMapMode}
                      onValueChange={(v) => setDwgMapMode(v as MapStyleMode)}
                    >
                      <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Mode Peta" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="google-hybrid">Google Hybrid</SelectItem>
                        <SelectItem value="google-satellite">Google Satellite</SelectItem>
                        <SelectItem value="google-streets">Google Streets</SelectItem>
                        <SelectItem value="osm">OpenStreetMap</SelectItem>
                        <SelectItem value="carto-dark">Dark Mode Map</SelectItem>
                      </SelectContent>
                    </Select>
                  </CardHeader>
                  <CardContent>
                    <KmlPreviewMap
                      features={visibleDwgFeatures}
                      roads={[]}
                      bounds={dwgData.bounds}
                      mapMode={dwgMapMode}
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Layers className="h-4 w-4" />
                      Pilih Layer &amp; Export KML
                    </CardTitle>
                    <CardDescription>
                      Centang layer CAD yang ingin dikonversi ke .kml.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="max-h-96 overflow-y-auto rounded-md border p-2.5">
                      <div className="space-y-2">
                        {dwgData.layers.map((l) => (
                          <div key={l.name} className="flex items-center justify-between gap-2">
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
                                className="truncate text-sm font-normal"
                              >
                                {l.name}
                              </Label>
                            </div>
                            <Badge variant="secondary">{l.entityCount}</Badge>
                          </div>
                        ))}
                      </div>
                    </div>

                    <Button
                      className="w-full"
                      onClick={handleExportKml}
                      disabled={visibleDwgFeatures.length === 0 || exportingKml}
                    >
                      {exportingKml ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Mengonversi ke .KML...
                        </>
                      ) : (
                        <>
                          <Download className="mr-2 h-4 w-4" />
                          Download .KML
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Daftar Layer CAD</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="max-h-72 overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Nama Layer</TableHead>
                            <TableHead className="text-right">Warna ACI</TableHead>
                            <TableHead className="text-right">Entitas</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {dwgData.layers.map((l) => (
                            <TableRow key={l.name}>
                              <TableCell className="font-medium">{l.name}</TableCell>
                              <TableCell className="text-right">{l.color}</TableCell>
                              <TableCell className="text-right">{l.entityCount}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">
                      Teks Terdeteksi ({dwgData.texts.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="max-h-72 overflow-y-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Layer</TableHead>
                            <TableHead>Isi Teks</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {dwgData.texts.length > 0 ? (
                            dwgData.texts.map((t, idx) => (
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
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
