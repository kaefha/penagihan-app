"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import {
  Download,
  FileUp,
  Layers,
  Loader2,
  Map as MapIcon,
  Route,
  Scan,
  SquareDashedMousePointer,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import { KmlLayerTree } from "@/components/tools/KmlLayerTree";
import type { LatLonBounds, MapStyleMode } from "@/components/tools/KmlPreviewMap";
import type { DwgReadResult, KmlFeature, KmlParseResult } from "@/types/cad";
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

const CAD_SYMBOL_OPTIONS = [
  { value: "SYM_NEW_POLE", label: "Titik: Tiang Baru / Solid Dot (●)" },
  { value: "SYM_EXISTING_POLE", label: "Titik: Tiang Eksisting (TEMPLATE)" },
  { value: "SYM_TIANG", label: "Titik: Tiang Silang (⊗)" },
  { value: "SYM_ODP", label: "Titik: ODP (TEMPLATE)" },
  { value: "SYM_ODC", label: "Titik: ODC (TEMPLATE)" },
  { value: "SYM_HH", label: "Titik: Handhole / HH (TEMPLATE)" },
  { value: "SYM_CLOSURE", label: "Titik: Closure (TEMPLATE)" },
  { value: "SYM_OTB", label: "Titik: OTB (TEMPLATE)" },
  { value: "SYM_SLACK_SUPPORT", label: "Titik: Slack Support (TEMPLATE)" },
  { value: "SYM_STO_OLT", label: "Titik: STO / OLT (TEMPLATE)" },
  { value: "TOWER", label: "Titik: Tower / Site (TEMPLATE)" },
  { value: "SYM_SOLID_DOT", label: "Titik: Bulat Penuh Hatch (●)" },
  { value: "SYM_DEFAULT", label: "Titik: Lingkaran Titik (⊙)" },
  { value: "LINE_CONTINUOUS", label: "Garis: Penuh / Kabel (───)" },
  { value: "LINE_DASHED", label: "Garis: Putus / Galian (- - -)" },
  { value: "LINE_DASHDOT", label: "Garis: Rencana (_ . _)" },
];

const CAD_COLOR_OPTIONS = [
  { value: "1", label: "Merah (1)" },
  { value: "2", label: "Kuning (2)" },
  { value: "3", label: "Hijau (3)" },
  { value: "4", label: "Cyan (4)" },
  { value: "5", label: "Biru (5)" },
  { value: "6", label: "Magenta (6)" },
  { value: "7", label: "Putih (7)" },
  { value: "30", label: "Oranye (30)" },
  { value: "8", label: "Abu-abu (8)" },
];

const DEFAULT_LAYER_COLOR_CYCLE = [1, 6, 4, 2, 5, 3, 30];

const POINT_SYMBOL_CYCLE = [
  "SYM_NEW_POLE",
  "SYM_ODP",
  "SYM_HH",
  "SYM_CLOSURE",
  "SYM_ODC",
  "SYM_EXISTING_POLE",
  "SYM_OTB",
];

function inferInitialLayerSymbol(
  layerName: string,
  featuresInLayer: KmlFeature[],
  fallbackIdx: number
): string {
  const sampleText = ` ${layerName} ${featuresInLayer
    .slice(0, 5)
    .map((f) => `${f.name} ${f.description}`)
    .join(" ")} `.toLowerCase();

  const hasPoints = featuresInLayer.some((f) => f.type === "Point");
  const hasLines = featuresInLayer.some((f) => f.type !== "Point");

  if (!hasPoints && hasLines) {
    if (/(galian|trench|boring|bore|duct|subduct|tanam|\bkt\b)/.test(sampleText)) {
      return "LINE_DASHED";
    }
    if (/(rencana|plan|usulan)/.test(sampleText)) {
      return "LINE_DASHDOT";
    }
    return "LINE_CONTINUOUS";
  }

  if (/(tower|site|combat)/.test(sampleText)) return "TOWER";
  if (/(otb|odf)/.test(sampleText)) return "SYM_OTB";
  if (/(slack)/.test(sampleText)) return "SYM_SLACK_SUPPORT";
  if (/(sto|olt)/.test(sampleText)) return "SYM_STO_OLT";
  if (/(handhole|manhole|\bhh\b|\bmh\b|hh-|mh-|hh_|mh_)/.test(sampleText)) return "SYM_HH";
  if (/(odc|cabinet|kabinet)/.test(sampleText)) return "SYM_ODC";
  if (/(odp|splitter)/.test(sampleText)) return "SYM_ODP";
  if (/(closure|sambung|\bjc\b|jc-)/.test(sampleText)) return "SYM_CLOSURE";
  if (/(eksisting|existing|lama|\bte\b|te-|te_)/.test(sampleText)) return "SYM_EXISTING_POLE";
  if (/(tiang|pole|\bt7\b|\bt9\b|t-7|t-9|pu-|\btn\b|tn-|tn_)/.test(sampleText)) return "SYM_NEW_POLE";

  return POINT_SYMBOL_CYCLE[fallbackIdx % POINT_SYMBOL_CYCLE.length];
}

type RoadCategory = "major" | "collector" | "local" | "waterway";

function getRoadCategory(highway: string): RoadCategory {
  if (highway.startsWith("waterway:")) {
    return "waterway";
  }
  if (
    ["motorway", "trunk", "primary", "motorway_link", "trunk_link", "primary_link"].includes(
      highway
    )
  ) {
    return "major";
  }
  if (["secondary", "tertiary", "secondary_link", "tertiary_link"].includes(highway)) {
    return "collector";
  }
  return "local";
}

function isCoordsInBox(coords: [number, number][], box: LatLonBounds): boolean {
  if (coords.length === 0) return false;
  const [south, west, north, east] = box;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const [lat, lon] of coords) {
    if (lat >= south && lat <= north && lon >= west && lon <= east) {
      return true;
    }
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
  }
  return maxLat >= south && minLat <= north && maxLon >= west && minLon <= east;
}

function calcPathLengthMeters(coords: [number, number][]): number {
  let total = 0;
  const R = 6371000;
  for (let i = 0; i < coords.length - 1; i++) {
    const [lat1, lon1] = coords[i];
    const [lat2, lon2] = coords[i + 1];
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) ** 2;
    total += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  return total;
}

function pointToSegmentDistMeters(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function segmentToSegmentDistMeters(
  a1x: number,
  a1y: number,
  a2x: number,
  a2y: number,
  b1x: number,
  b1y: number,
  b2x: number,
  b2y: number
): number {
  // Check intersection first
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  if (
    ccw(a1x, a1y, b1x, b1y, b2x, b2y) !== ccw(a2x, a2y, b1x, b1y, b2x, b2y) &&
    ccw(a1x, a1y, a2x, a2y, b1x, b1y) !== ccw(a1x, a1y, a2x, a2y, b2x, b2y)
  ) {
    return 0;
  }
  return Math.min(
    pointToSegmentDistMeters(a1x, a1y, b1x, b1y, b2x, b2y),
    pointToSegmentDistMeters(a2x, a2y, b1x, b1y, b2x, b2y),
    pointToSegmentDistMeters(b1x, b1y, a1x, a1y, a2x, a2y),
    pointToSegmentDistMeters(b2x, b2y, a1x, a1y, a2x, a2y)
  );
}

function isRoadNearKmlFeatures(
  roadCoords: [number, number][],
  features: KmlFeature[],
  maxDistMeters: number
): boolean {
  if (roadCoords.length === 0 || features.length === 0) return false;
  const refLat = roadCoords[0][0];
  const refLon = roadCoords[0][1];
  const cosLat = Math.cos((refLat * Math.PI) / 180);
  const toXY = ([lat, lon]: [number, number]): [number, number] => [
    (lon - refLon) * 111320 * cosLat,
    (lat - refLat) * 111320,
  ];

  const roadXY = roadCoords.map(toXY);
  let rMinX = Infinity;
  let rMaxX = -Infinity;
  let rMinY = Infinity;
  let rMaxY = -Infinity;
  for (const [x, y] of roadXY) {
    if (x < rMinX) rMinX = x;
    if (x > rMaxX) rMaxX = x;
    if (y < rMinY) rMinY = y;
    if (y > rMaxY) rMaxY = y;
  }

  for (const feat of features) {
    if (feat.coordinates.length === 0) continue;
    const featXY = feat.coordinates.map(toXY);
    let fMinX = Infinity;
    let fMaxX = -Infinity;
    let fMinY = Infinity;
    let fMaxY = -Infinity;
    for (const [x, y] of featXY) {
      if (x < fMinX) fMinX = x;
      if (x > fMaxX) fMaxX = x;
      if (y < fMinY) fMinY = y;
      if (y > fMaxY) fMaxY = y;
    }
    if (
      fMaxX + maxDistMeters < rMinX ||
      fMinX - maxDistMeters > rMaxX ||
      fMaxY + maxDistMeters < rMinY ||
      fMinY - maxDistMeters > rMaxY
    ) {
      continue;
    }

    if (featXY.length === 1) {
      const [px, py] = featXY[0];
      for (let i = 0; i < roadXY.length - 1; i++) {
        if (
          pointToSegmentDistMeters(
            px,
            py,
            roadXY[i][0],
            roadXY[i][1],
            roadXY[i + 1][0],
            roadXY[i + 1][1]
          ) <= maxDistMeters
        ) {
          return true;
        }
      }
    } else {
      for (let i = 0; i < roadXY.length - 1; i++) {
        for (let j = 0; j < featXY.length - 1; j++) {
          if (
            segmentToSegmentDistMeters(
              roadXY[i][0],
              roadXY[i][1],
              roadXY[i + 1][0],
              roadXY[i + 1][1],
              featXY[j][0],
              featXY[j][1],
              featXY[j + 1][0],
              featXY[j + 1][1]
            ) <= maxDistMeters
          ) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export default function KmlDwgToolsPage() {
  // KML -> DWG State
  const [kmlFile, setKmlFile] = useState<File | null>(null);
  const [kmlFileName, setKmlFileName] = useState("hasil-kml");
  const [fetchRoads, setFetchRoads] = useState(true);
  const [bufferMeters, setBufferMeters] = useState("150");
  const [parsingKml, setParsingKml] = useState(false);
  const [loadingRoads, setLoadingRoads] = useState(false);
  const [exportingCad, setExportingCad] = useState(false);
  const [kmlData, setKmlData] = useState<KmlParseResult | null>(null);
  const [selectedFeatureIds, setSelectedFeatureIds] = useState<Record<string, boolean>>({});
  const [focusedFeature, setFocusedFeature] = useState<KmlFeature | null>(null);
  const [selectedRoadCats, setSelectedRoadCats] = useState<Record<RoadCategory, boolean>>({
    major: true,
    collector: true,
    local: true,
    waterway: true,
  });
  const [includeCoordLabels, setIncludeCoordLabels] = useState(true);
  const [includeDescLabels, setIncludeDescLabels] = useState(true);
  const [includeRoadLabels, setIncludeRoadLabels] = useState(true);
  const [includeFrame, setIncludeFrame] = useState(false);
  const [onlyTraversedRoads, setOnlyTraversedRoads] = useState(false);
  const [roadProximityMeters, setRoadProximityMeters] = useState("25");
  const [exportAllKmlFeatures, setExportAllKmlFeatures] = useState(false);
  const [roadStyle, setRoadStyle] = useState<"centerline" | "double-line">("centerline");
  const [roadWidth, setRoadWidth] = useState("6");
  const [roadThickness, setRoadThickness] = useState("0.3");
  const [symbolScale, setSymbolScale] = useState("1");
  const [layerSymbols, setLayerSymbols] = useState<Record<string, string>>({});
  const [layerColors, setLayerColors] = useState<Record<string, number>>({});
  const [exportFormat, setExportFormat] = useState<"dwg" | "dxf">("dxf");
  const [mapMode, setMapMode] = useState<MapStyleMode>("google-hybrid");
  const [viewportBounds, setViewportBounds] = useState<LatLonBounds | null>(null);
  const [drawBoxMode, setDrawBoxMode] = useState(false);
  const [customBox, setCustomBox] = useState<LatLonBounds | null>(null);

  // Read DWG / DXF -> KML State
  const [readingDwg, setReadingDwg] = useState(false);
  const [exportingKml, setExportingKml] = useState(false);
  const [dwgData, setDwgData] = useState<DwgReadResult | null>(null);
  const [dwgFileName, setDwgFileName] = useState("");
  const [dwgFile, setDwgFile] = useState<File | null>(null);
  const [dwgCrs, setDwgCrs] = useState("EPSG:32647");
  const [selectedDwgLayers, setSelectedDwgLayers] = useState<Record<string, boolean>>({});
  const [dwgMapMode, setDwgMapMode] = useState<MapStyleMode>("google-hybrid");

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

  async function handleKmlUpload(file: File | null, bufferOverride?: string) {
    if (!file) return;
    setKmlFile(file);
    setParsingKml(true);
    setCustomBox(null);
    setDrawBoxMode(false);
    setKmlFileName(file.name.replace(/\.(kml|kmz)$/i, "") || "hasil-kml");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("fetchRoads", String(fetchRoads));
      formData.append("bufferMeters", bufferOverride || bufferMeters);

      const res = await fetch("/api/cad/parse-kml", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as KmlParseResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal membaca file KML/KMZ.");
      }

      setKmlData(data);
      const featState: Record<string, boolean> = {};
      for (const f of data.features) {
        featState[f.id] = true;
      }
      setSelectedFeatureIds(featState);
      setFocusedFeature(null);

      const initialSymbols: Record<string, string> = {};
      const initialColors: Record<string, number> = {};
      data.layers.forEach((layer, idx) => {
        const layerFeats = data.features.filter((f) => f.layer === layer.name);
        initialSymbols[layer.name] = inferInitialLayerSymbol(layer.name, layerFeats, idx);
        initialColors[layer.name] =
          DEFAULT_LAYER_COLOR_CYCLE[idx % DEFAULT_LAYER_COLOR_CYCLE.length];
      });
      setLayerSymbols(initialSymbols);
      setLayerColors(initialColors);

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

  async function fetchRoadsForBounds(targetBounds: LatLonBounds, sourceLabel: string) {
    setLoadingRoads(true);
    try {
      const res = await fetch("/api/cad/fetch-roads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bounds: targetBounds }),
      });
      const data = (await res.json()) as {
        roads?: KmlParseResult["roads"];
        roadWarning?: string | null;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengambil jaringan jalan.");
      }
      if (data.roadWarning) {
        toast.warning(data.roadWarning);
      } else {
        const nextRoads = data.roads ?? [];
        setKmlData((prev) =>
          prev
            ? { ...prev, roads: nextRoads, roadWarning: null }
            : { features: [], layers: [], bounds: targetBounds, roads: nextRoads }
        );
        toast.success(`Berhasil memuat ${nextRoads.length} ruas jalan (${sourceLabel}).`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengambil jaringan jalan.");
    } finally {
      setLoadingRoads(false);
    }
  }

  const visibleFeatures = useMemo(() => {
    if (!kmlData) return [];
    return kmlData.features.filter((f) => {
      if (selectedFeatureIds[f.id] === false) return false;
      if (customBox && !isCoordsInBox(f.coordinates, customBox)) return false;
      return true;
    });
  }, [kmlData, selectedFeatureIds, customBox]);

  function handleToggleFeatureIds(ids: string[], checked: boolean) {
    setSelectedFeatureIds((prev) => {
      const next = { ...prev };
      for (const id of ids) {
        next[id] = checked;
      }
      return next;
    });
  }

  function handleFocusFeature(featureId: string) {
    const feat = kmlData?.features.find((f) => f.id === featureId) ?? null;
    setFocusedFeature(feat);
  }

  const visibleRoads = useMemo(() => {
    if (!kmlData) return [];
    const maxDist = Number(roadProximityMeters) > 0 ? Number(roadProximityMeters) : 25;
    const refFeatures = exportAllKmlFeatures ? kmlData.features : visibleFeatures;
    return kmlData.roads.filter((r) => {
      if (!selectedRoadCats[getRoadCategory(r.highway)]) return false;
      if (customBox && !isCoordsInBox(r.coordinates, customBox)) return false;
      if (onlyTraversedRoads && !isRoadNearKmlFeatures(r.coordinates, refFeatures, maxDist)) {
        return false;
      }
      return true;
    });
  }, [
    kmlData,
    selectedRoadCats,
    customBox,
    onlyTraversedRoads,
    roadProximityMeters,
    exportAllKmlFeatures,
    visibleFeatures,
  ]);

  const roadCounts = useMemo(() => {
    const counts: Record<RoadCategory, number> = {
      major: 0,
      collector: 0,
      local: 0,
      waterway: 0,
    };
    if (!kmlData) return counts;
    for (const r of kmlData.roads) {
      counts[getRoadCategory(r.highway)] += 1;
    }
    return counts;
  }, [kmlData]);

  const featuresToExport = useMemo(() => {
    if (!kmlData) return [];
    return exportAllKmlFeatures ? kmlData.features : visibleFeatures;
  }, [kmlData, exportAllKmlFeatures, visibleFeatures]);

  async function handleExportCad() {
    if (!kmlData || (featuresToExport.length === 0 && visibleRoads.length === 0)) {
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
          features: featuresToExport,
          roads: visibleRoads,
          options: {
            includeCoordLabels,
            includeDescLabels,
            includeRoadLabels,
            includeFrame,
            roadStyle,
            roadWidth: Number(roadWidth) || 6,
            roadThickness: Number(roadThickness) || 0,
            symbolScale: Number(symbolScale) || 1,
            layerSymbols,
            layerColors,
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
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-1 flex-wrap items-center gap-3">
                  <Input
                    type="file"
                    accept=".kml,.kmz"
                    disabled={parsingKml}
                    onChange={(e) => handleKmlUpload(e.target.files?.[0] ?? null)}
                    className="max-w-xs"
                  />
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id="fetch-roads"
                      checked={fetchRoads}
                      onCheckedChange={(v) => setFetchRoads(Boolean(v))}
                    />
                    <Label htmlFor="fetch-roads" className="text-sm font-normal">
                      Ambil jalan otomatis
                    </Label>
                  </div>
                  <Select
                    value={bufferMeters}
                    onValueChange={(v) => {
                      const nextBuf = String(v);
                      setBufferMeters(nextBuf);
                      if (kmlFile && fetchRoads) {
                        void handleKmlUpload(kmlFile, nextBuf);
                      }
                    }}
                  >
                    <SelectTrigger className="w-[175px]">
                      <SelectValue placeholder="Radius Buffer" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="150">Buffer: 150 m</SelectItem>
                      <SelectItem value="300">Buffer: 300 m</SelectItem>
                      <SelectItem value="500">Buffer: 500 m</SelectItem>
                      <SelectItem value="1000">Buffer: 1.000 m</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {(parsingKml || loadingRoads) && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{parsingKml ? "Membaca KML..." : "Mengambil jaringan jalan..."}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!viewportBounds || loadingRoads}
                  onClick={() => {
                    if (viewportBounds) {
                      setCustomBox(null);
                      void fetchRoadsForBounds(viewportBounds, "Area Peta Saat Ini");
                    }
                  }}
                >
                  <Scan className="mr-1.5 h-3.5 w-3.5" />
                  Ambil Jalan di Area Peta Ini
                </Button>

                <Button
                  type="button"
                  variant={drawBoxMode ? "default" : "outline"}
                  size="sm"
                  disabled={loadingRoads}
                  onClick={() => setDrawBoxMode((prev) => !prev)}
                >
                  <SquareDashedMousePointer className="mr-1.5 h-3.5 w-3.5" />
                  {drawBoxMode ? "Mode Gambar Kotak Aktif (Drag di Peta)" : "Gambar Kotak Area di Peta"}
                </Button>

                {customBox && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCustomBox(null)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Hapus Kotak
                  </Button>
                )}
              </div>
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
                    <SelectItem value="esri-imagery">Esri Satellite (World Imagery)</SelectItem>
                    <SelectItem value="esri-streets">Esri Streets</SelectItem>
                    <SelectItem value="esri-topo">Esri Topographic</SelectItem>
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
                  drawBoxMode={drawBoxMode}
                  customBox={customBox}
                  focusedFeature={focusedFeature}
                  onSelectFeature={setFocusedFeature}
                  onViewportChange={setViewportBounds}
                  onCustomBoxChange={(box) => {
                    setCustomBox(box);
                    setDrawBoxMode(false);
                    if (box) {
                      void fetchRoadsForBounds(box, "Kotak Pilihan");
                    }
                  }}
                />

                {focusedFeature && (
                  <div className="mt-4 rounded-md border bg-muted/30 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-medium">{focusedFeature.name}</div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{focusedFeature.type}</Badge>
                        <Badge variant="secondary">{focusedFeature.layer}</Badge>
                      </div>
                    </div>
                    <div className="mt-1.5 text-xs text-muted-foreground">
                      {focusedFeature.type === "Point" && focusedFeature.coordinates[0] && (
                        <span>
                          Koordinat: {focusedFeature.coordinates[0][0].toFixed(6)},{" "}
                          {focusedFeature.coordinates[0][1].toFixed(6)}
                        </span>
                      )}
                      {focusedFeature.type === "LineString" && (
                        <span>
                          Panjang Rute:{" "}
                          {calcPathLengthMeters(focusedFeature.coordinates).toFixed(1)} meter (
                          {focusedFeature.coordinates.length} titik)
                        </span>
                      )}
                      {focusedFeature.type === "Polygon" && (
                        <span>Area Polygon ({focusedFeature.coordinates.length} titik)</span>
                      )}
                    </div>
                    {focusedFeature.description ? (
                      <div className="mt-2 whitespace-pre-line rounded border bg-background p-2 text-xs">
                        {focusedFeature.description}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs italic text-muted-foreground">
                        Tidak ada deskripsi pada item ini.
                      </p>
                    )}
                  </div>
                )}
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
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-semibold uppercase text-muted-foreground">
                      Places / Layer KML ({visibleFeatures.length}/{kmlData?.features.length ?? 0})
                    </Label>
                    {kmlData && kmlData.features.length > 0 && (
                      <div className="flex gap-2 text-xs">
                        <button
                          type="button"
                          className="text-primary hover:underline"
                          onClick={() =>
                            handleToggleFeatureIds(
                              kmlData.features.map((f) => f.id),
                              true
                            )
                          }
                        >
                          Semua
                        </button>
                        <button
                          type="button"
                          className="text-muted-foreground hover:underline"
                          onClick={() =>
                            handleToggleFeatureIds(
                              kmlData.features.map((f) => f.id),
                              false
                            )
                          }
                        >
                          Kosongkan
                        </button>
                      </div>
                    )}
                  </div>
                  {kmlData && kmlData.tree && kmlData.tree.length > 0 ? (
                    <div className="max-h-56 overflow-y-auto rounded-md border p-1.5">
                      <KmlLayerTree
                        tree={kmlData.tree}
                        selectedFeatureIds={selectedFeatureIds}
                        onToggleFeatureIds={handleToggleFeatureIds}
                        onFocusFeature={handleFocusFeature}
                      />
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
                    Jalan &amp; Sungai (OSM)
                  </Label>
                  <div className="space-y-2 rounded-md border p-2.5">
                    {(
                      [
                        ["major", "Jalan Utama (Arteri/Primer)"],
                        ["collector", "Jalan Kolektor (Sekunder/Tersier)"],
                        ["local", "Jalan Lingkungan / Gang / Setapak"],
                        ["waterway", "Sungai / Parit / Kanal"],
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
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="only-traversed-roads"
                        checked={onlyTraversedRoads}
                        onCheckedChange={(v) => setOnlyTraversedRoads(Boolean(v))}
                      />
                      <Label htmlFor="only-traversed-roads" className="text-sm font-normal">
                        Hanya jalan yang dilewati kabel / titik
                      </Label>
                    </div>
                    {onlyTraversedRoads && (
                      <div className="space-y-1 pl-6">
                        <Label htmlFor="road-proximity" className="text-xs text-muted-foreground">
                          Jarak toleransi ke jalur/titik (meter)
                        </Label>
                        <Input
                          id="road-proximity"
                          type="number"
                          min={5}
                          max={200}
                          step={5}
                          value={roadProximityMeters}
                          onChange={(e) => setRoadProximityMeters(e.target.value)}
                          className="h-8"
                        />
                      </div>
                    )}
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
                        id="opt-desc-labels"
                        checked={includeDescLabels}
                        onCheckedChange={(v) => setIncludeDescLabels(Boolean(v))}
                      />
                      <Label htmlFor="opt-desc-labels" className="text-sm font-normal">
                        Sertakan deskripsi KML di CAD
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
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="opt-export-all-kml"
                        checked={exportAllKmlFeatures}
                        onCheckedChange={(v) => setExportAllKmlFeatures(Boolean(v))}
                      />
                      <Label htmlFor="opt-export-all-kml" className="text-sm font-normal">
                        Ekspor semua komponen KML (abaikan filter preview)
                      </Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="opt-include-frame"
                        checked={includeFrame}
                        onCheckedChange={(v) => setIncludeFrame(Boolean(v))}
                      />
                      <Label htmlFor="opt-include-frame" className="text-sm font-normal">
                        Sertakan Frame, Legenda &amp; Kop (TEMPLATE.dxf)
                      </Label>
                    </div>
                  </div>

                  <div className="space-y-1 pt-1">
                    <Label className="text-xs text-muted-foreground">Model Garis Jalan (.DWG)</Label>
                    <Select
                      value={roadStyle}
                      onValueChange={(v) => setRoadStyle(v as "centerline" | "double-line")}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="centerline">1 Garis Tengah (Centerline)</SelectItem>
                        <SelectItem value="double-line">2 Garis Badan Jalan (Kiri-Kanan)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {roadStyle === "double-line" && (
                    <div className="space-y-1">
                      <Label htmlFor="road-width" className="text-xs text-muted-foreground">
                        Jeda Antar Garis Jalan (meter)
                      </Label>
                      <Input
                        id="road-width"
                        type="number"
                        min={1}
                        max={50}
                        step={0.5}
                        value={roadWidth}
                        onChange={(e) => setRoadWidth(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label htmlFor="road-thickness" className="text-xs text-muted-foreground">
                      Ketebalan Garis Jalan (meter, 0 = tipis)
                    </Label>
                    <Input
                      id="road-thickness"
                      type="number"
                      min={0}
                      max={5}
                      step={0.1}
                      value={roadThickness}
                      onChange={(e) => setRoadThickness(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="symbol-scale" className="text-xs text-muted-foreground">
                      Skala Ukuran Simbol Titik CAD (1 = ±1m)
                    </Label>
                    <Input
                      id="symbol-scale"
                      type="number"
                      min={0.1}
                      max={50}
                      step="any"
                      value={symbolScale}
                      onChange={(e) => setSymbolScale(e.target.value)}
                    />
                  </div>

                  {kmlData && kmlData.layers.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <Label className="text-xs text-muted-foreground">
                        Atur Simbol, Garis &amp; Warna AutoCAD per Layer
                      </Label>
                      <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border p-2">
                        {kmlData.layers.map((layer) => (
                          <div key={layer.name} className="space-y-1">
                            <div className="truncate text-xs font-medium" title={layer.name}>
                              {layer.name}
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              <div className="col-span-2">
                                <Select
                                  value={layerSymbols[layer.name] || "SYM_DEFAULT"}
                                  onValueChange={(v) =>
                                    setLayerSymbols((prev) => ({
                                      ...prev,
                                      [layer.name]: String(v),
                                    }))
                                  }
                                >
                                  <SelectTrigger className="h-7 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {CAD_SYMBOL_OPTIONS.map((opt) => (
                                      <SelectItem
                                        key={opt.value}
                                        value={opt.value}
                                        className="text-xs"
                                      >
                                        {opt.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <Select
                                value={String(layerColors[layer.name] ?? 1)}
                                onValueChange={(v) =>
                                  setLayerColors((prev) => ({
                                    ...prev,
                                    [layer.name]: Number(v) || 1,
                                  }))
                                }
                              >
                                <SelectTrigger className="h-7 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {CAD_COLOR_OPTIONS.map((opt) => (
                                    <SelectItem
                                      key={opt.value}
                                      value={opt.value}
                                      className="text-xs"
                                    >
                                      {opt.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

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

                <div className="space-y-2">
                  {kmlData && (
                    <p className="text-xs text-muted-foreground">
                      Akan diekspor: <strong>{featuresToExport.length}</strong> objek KML &amp;{" "}
                      <strong>{visibleRoads.length}</strong> ruas jalan.
                    </p>
                  )}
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
                </div>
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
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Input
                type="file"
                accept=".dwg,.dxf"
                disabled={readingDwg}
                onChange={(e) => handleDwgUpload(e.target.files?.[0] ?? null)}
                className="max-w-sm"
              />
              <Button
                type="button"
                variant="outline"
                disabled={readingDwg}
                onClick={() => void handleDwgUpload(null, dwgCrs, true)}
              >
                Muat TEMPLATE.dxf
              </Button>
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
                        <SelectItem value="esri-imagery">Esri Satellite (World Imagery)</SelectItem>
                        <SelectItem value="esri-streets">Esri Streets</SelectItem>
                        <SelectItem value="esri-topo">Esri Topographic</SelectItem>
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
                  <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
                    <CardTitle className="text-base">Daftar Layer CAD</CardTitle>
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
                  </CardHeader>
                  <CardContent>
                    <div className="max-h-72 overflow-y-auto">
                      <Table>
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
                    </div>
                    <TablePagination {...dwgLayersTable.paginationProps} />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
                    <CardTitle className="text-base">
                      Teks Terdeteksi ({dwgData.texts.length})
                    </CardTitle>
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
                  </CardHeader>
                  <CardContent>
                    <div className="max-h-72 overflow-y-auto">
                      <Table>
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
                    </div>
                    <TablePagination {...dwgTextsTable.paginationProps} />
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
