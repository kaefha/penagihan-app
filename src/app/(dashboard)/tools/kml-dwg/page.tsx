"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  FileUp,
  Layers,
  Loader2,
  Map as MapIcon,
  PanelRightClose,
  PanelRightOpen,
  Route,
  Scan,
  Sparkles,
  SquareDashedMousePointer,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
import {
  CadSymbolPreviewPanel,
  type PreviewLayerSpec,
} from "@/components/tools/CadSymbolPreviewPanel";
import {
  ACI_TO_HEX,
  CAD_COLOR_OPTIONS,
  CAD_SYMBOL_OPTIONS,
  CadColorPickerButton,
  CadSymbolPickerButton,
} from "@/components/tools/CadStylePickers";
import { KmlLayerTree } from "@/components/tools/KmlLayerTree";
import { RouteSpanGeneratorPanel } from "@/components/tools/RouteSpanGeneratorPanel";
import type { LatLonBounds, MapStyleMode } from "@/components/tools/KmlPreviewMap";
import type { DwgReadResult, KmlFeature, KmlParseResult } from "@/types/cad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

const COMPONENT_PRESETS: Array<{
  key: string;
  label: string;
  defaultSymbol: string;
  defaultColor: number;
  kind: "point" | "line";
}> = [
  { key: "ODP", label: "ODP", defaultSymbol: "SYM_ODP", defaultColor: 30, kind: "point" },
  { key: "ODC", label: "ODC", defaultSymbol: "SYM_ODC", defaultColor: 5, kind: "point" },
  { key: "TIANG_BARU", label: "Tiang Baru", defaultSymbol: "SYM_NEW_POLE", defaultColor: 1, kind: "point" },
  { key: "TIANG_EXIST", label: "Tiang Eksisting", defaultSymbol: "SYM_EXISTING_POLE", defaultColor: 3, kind: "point" },
  { key: "HANDHOLE", label: "Handhole / MH", defaultSymbol: "SYM_HH", defaultColor: 4, kind: "point" },
  { key: "CLOSURE", label: "Closure / Joint", defaultSymbol: "SYM_CLOSURE", defaultColor: 2, kind: "point" },
  { key: "OTB", label: "OTB / ODF", defaultSymbol: "SYM_OTB", defaultColor: 210, kind: "point" },
  { key: "SLACK", label: "Slack Support", defaultSymbol: "SYM_SLACK_SUPPORT", defaultColor: 92, kind: "point" },
  { key: "STO", label: "STO / OLT", defaultSymbol: "SYM_STO_OLT", defaultColor: 140, kind: "point" },
  { key: "TOWER", label: "Tower / Site", defaultSymbol: "TOWER", defaultColor: 230, kind: "point" },
  { key: "GALIAN", label: "Galian / Boring", defaultSymbol: "LINE_DASHED", defaultColor: 2, kind: "line" },
  { key: "RENCANA", label: "Jalur Rencana", defaultSymbol: "LINE_DASHDOT", defaultColor: 4, kind: "line" },
  { key: "KABEL", label: "Jalur Kabel", defaultSymbol: "LINE_CONTINUOUS", defaultColor: 5, kind: "line" },
  { key: "POLIGON", label: "Area / Poligon", defaultSymbol: "LINE_CONTINUOUS", defaultColor: 3, kind: "line" },
  { key: "LAINNYA", label: "Titik Lainnya", defaultSymbol: "SYM_DEFAULT", defaultColor: 6, kind: "point" },
];

function classifyFeatureComponentKey(feat: KmlFeature): string {
  const txt = ` ${feat.name} ${feat.layer} ${feat.description} `.toLowerCase();
  if (feat.type === "Polygon") return "POLIGON";
  if (feat.type === "LineString") {
    if (/(galian|trench|boring|bore|duct|subduct|tanam|\bkt\b)/.test(txt)) return "GALIAN";
    if (/(rencana|plan|usulan)/.test(txt)) return "RENCANA";
    return "KABEL";
  }
  if (/(tower|site|combat)/.test(txt)) return "TOWER";
  if (/(otb|odf)/.test(txt)) return "OTB";
  if (/(slack)/.test(txt)) return "SLACK";
  if (/(sto|olt)/.test(txt)) return "STO";
  if (/(handhole|manhole|\bhh\b|\bmh\b|hh-|mh-|hh_|mh_)/.test(txt)) return "HANDHOLE";
  if (/(odc|cabinet|kabinet)/.test(txt)) return "ODC";
  if (/(odp|splitter)/.test(txt)) return "ODP";
  if (/(closure|sambung|\bjc\b|jc-)/.test(txt)) return "CLOSURE";
  if (/(eksisting|existing|lama|\bte\b|te-|te_)/.test(txt)) return "TIANG_EXIST";
  if (/(tiang|pole|\bt7\b|\bt9\b|t-7|t-9|pu-|\btn\b|tn-|tn_)/.test(txt)) return "TIANG_BARU";
  return "LAINNYA";
}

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

function isPointInPolygonXY(px: number, py: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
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
      if (roadXY.length === 1) {
        if (Math.hypot(px - roadXY[0][0], py - roadXY[0][1]) <= maxDistMeters) return true;
        continue;
      }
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
      // Jika komponen KML berupa poligon, jalan yang berada di dalam area poligon juga tercakup
      if (feat.type === "Polygon" && featXY.length >= 3) {
        for (const [rx, ry] of roadXY) {
          if (isPointInPolygonXY(rx, ry, featXY)) return true;
        }
      }
      const segCount = feat.type === "Polygon" ? featXY.length : featXY.length - 1;
      for (let i = 0; i < roadXY.length - 1; i++) {
        for (let j = 0; j < segCount; j++) {
          const nextJ = (j + 1) % featXY.length;
          if (
            segmentToSegmentDistMeters(
              roadXY[i][0],
              roadXY[i][1],
              roadXY[i + 1][0],
              roadXY[i + 1][1],
              featXY[j][0],
              featXY[j][1],
              featXY[nextJ][0],
              featXY[nextJ][1]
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

type KmlDwgToolMode = "kml-to-dwg" | "read-dwg" | "span-generator";

const KML_DWG_TOOL_OPTIONS: Array<{
  id: KmlDwgToolMode;
  title: string;
  description: string;
  icon: typeof MapIcon;
}> = [
  {
    id: "kml-to-dwg",
    title: "KML / KMZ → Preview → DWG",
    description:
      "Unggah file .kml / .kmz, preview peta & jaringan jalan sekitar, atur simbol dan layer CAD, lalu ekspor ke .dwg / .dxf.",
    icon: MapIcon,
  },
  {
    id: "read-dwg",
    title: "DWG / DXF → Preview → KML",
    description:
      "Unggah file .dwg / .dxf untuk inspeksi layer, entitas teks, preview koordinat, serta ekspor balik ke file .kml.",
    icon: Layers,
  },
  {
    id: "span-generator",
    title: "Generator Titik & Span Rute",
    description:
      "Pecah rute ke beberapa Span, atur jarak antar Span, jumlah/jarak titik per meter, kelompokkan layer per Span, set simbol Google Earth per titik, lalu ekspor ke Excel, KML, atau DWG/DXF.",
    icon: Route,
  },
];

export default function KmlDwgToolsPage() {
  const [activeTool, setActiveTool] = useState<KmlDwgToolMode | null>(null);

  // KML -> DWG State
  const [kmlFile, setKmlFile] = useState<File | null>(null);
  const [kmlFileName, setKmlFileName] = useState("hasil-kml");
  const [fetchRoads, setFetchRoads] = useState(true);
  const [bufferMeters, setBufferMeters] = useState("150");
  const [parsingKml, setParsingKml] = useState(false);
  const [loadingRoads, setLoadingRoads] = useState(false);
  const [kmlLoadModal, setKmlLoadModal] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
    elapsedSec: number;
    steps: Array<{
      label: string;
      detail: string;
      status: "pending" | "active" | "done" | "skipped" | "error";
    }>;
  }>({
    open: false,
    title: "",
    subtitle: "",
    elapsedSec: 0,
    steps: [],
  });

  useEffect(() => {
    if (!kmlLoadModal.open) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setKmlLoadModal((prev) =>
        prev.open ? { ...prev, elapsedSec: (Date.now() - startedAt) / 1000 } : prev
      );
    }, 200);
    return () => window.clearInterval(timer);
  }, [kmlLoadModal.open]);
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
  const [includePointNames, setIncludePointNames] = useState(true);
  const [includePointCoords, setIncludePointCoords] = useState(true);
  const [includeDescLabels, setIncludeDescLabels] = useState(true);
  const [includeRoadLabels, setIncludeRoadLabels] = useState(true);
  const [includeFrame, setIncludeFrame] = useState(false);
  const [onlyTraversedRoads, setOnlyTraversedRoads] = useState(false);
  const [roadProximityMeters, setRoadProximityMeters] = useState("25");
  const [exportAllKmlFeatures, setExportAllKmlFeatures] = useState(false);
  const [roadStyle, setRoadStyle] = useState<"centerline" | "double-line">("centerline");
  const [roadWidth, setRoadWidth] = useState("6");
  const [roadThickness, setRoadThickness] = useState("0.3");
  const [roadColor, setRoadColor] = useState("7");
  const [roadLineType, setRoadLineType] = useState("CONTINUOUS");
  const [symbolScale, setSymbolScale] = useState("1");
  const [labelTextSize, setLabelTextSize] = useState("1.4");
  const [layerSymbols, setLayerSymbols] = useState<Record<string, string>>({});
  const [layerColors, setLayerColors] = useState<Record<string, number>>({});
  const [layerLineWidths, setLayerLineWidths] = useState<Record<string, string>>({});
  const [layerSymbolScales, setLayerSymbolScales] = useState<Record<string, string>>({});
  const [featureSymbols, setFeatureSymbols] = useState<Record<string, string>>({});
  const [featureColors, setFeatureColors] = useState<Record<string, number>>({});
  const [featureLineWidths, setFeatureLineWidths] = useState<Record<string, string>>({});
  const [featureSymbolScales, setFeatureSymbolScales] = useState<Record<string, string>>({});
  const [styleTab, setStyleTab] = useState<"component" | "layer">("component");
  const [kopPelaksana, setKopPelaksana] = useState("PT Mitra Akses Insani");
  const [kopSto, setKopSto] = useState("PANTON LABU");
  const [kopSkala, setKopSkala] = useState("1:1000");
  const [kopJudul, setKopJudul] = useState("");
  const [kopOfficerRole, setKopOfficerRole] = useState("OFFICER 1 PROJECT DEPLOYMENT");
  const [kopOfficerRegional, setKopOfficerRegional] = useState("REGIONAL I");
  const [kopOfficerName, setKopOfficerName] = useState("ISWANDI N SIREGAR");
  const [kopOfficerNik, setKopOfficerNik] = useState("NIK. 928718");
  const [kopMengetahuiTitle, setKopMengetahuiTitle] = useState("MENGETAHUI/MENYETUJUI :");
  const [kopMengetahuiCompany, setKopMengetahuiCompany] = useState(
    "PT TELKOM INFRASTRUKTUR INDONESIA"
  );
  const [kopMgrRole, setKopMgrRole] = useState("MGR REG ENGINEERING & DEPLOYMENT");
  const [kopMgrName, setKopMgrName] = useState("SUNEDY ABDILA");
  const [kopMgrNik, setKopMgrNik] = useState("NIK. 850030");
  const [legendMode, setLegendMode] = useState<"default" | "from-layers" | "custom">("from-layers");
  const [customLegendItems, setCustomLegendItems] = useState<
    Array<{ id: string; name: string; symbol: string; color: number }>
  >([]);
  const [showExportSidebar, setShowExportSidebar] = useState(true);
  const [showMapLabels, setShowMapLabels] = useState(false);
  const [panelOpen, setPanelOpen] = useState({
    places: true,
    roads: false,
    cadOpts: true,
    layerStyles: true,
    template: false,
  });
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

    const effBuffer = bufferOverride || bufferMeters;
    const fileSizeKb = Math.max(1, Math.round(file.size / 1024));
    setKmlLoadModal({
      open: true,
      title: "Memuat File KML / KMZ",
      subtitle: `${file.name} (${fileSizeKb} KB)`,
      elapsedSec: 0,
      steps: [
        {
          label: "1. Membaca & mengekstrak koordinat KML/KMZ",
          detail: "Mengurai folder, placemark, titik, jalur kabel, dan poligon...",
          status: "active",
        },
        {
          label: "2. Mengambil jaringan jalan & sungai (Overpass / OSM)",
          detail: fetchRoads
            ? `Mengambil koridor jalan ±${effBuffer} m di sekitar seluruh komponen KML...`
            : "Dilewati (opsi Ambil Jalan Otomatis tidak aktif)",
          status: fetchRoads ? "pending" : "skipped",
        },
        {
          label: "3. Menyiapkan preview peta & simbol AutoCAD",
          detail: "Menyusun layer, warna, dan pemetaan simbol CAD...",
          status: "pending",
        },
      ],
    });

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("fetchRoads", "false");
      formData.append("bufferMeters", effBuffer);

      const res = await fetch("/api/cad/parse-kml", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as KmlParseResult & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal membaca file KML/KMZ.");
      }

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
      setFeatureSymbols({});
      setFeatureColors({});
      setFeatureLineWidths({});
      setFeatureSymbolScales({});

      const featState: Record<string, boolean> = {};
      for (const f of data.features) {
        featState[f.id] = true;
      }
      setSelectedFeatureIds(featState);
      setFocusedFeature(null);
      setKmlData(data);

      setKmlLoadModal((prev) => ({
        ...prev,
        steps: [
          {
            label: "1. Membaca & mengekstrak koordinat KML/KMZ",
            detail: `Selesai: ${data.features.length} komponen pada ${data.layers.length} layer ditemukan.`,
            status: "done",
          },
          {
            ...prev.steps[1],
            status: fetchRoads ? "active" : "skipped",
          },
          {
            ...prev.steps[2],
            status: fetchRoads ? "pending" : "active",
          },
        ],
      }));

      let finalRoads = data.roads ?? [];
      let roadWarning = data.roadWarning ?? null;

      if (fetchRoads && data.features.length > 0) {
        const roadRes = await fetch("/api/cad/fetch-roads", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            features: data.features,
            bufferMeters: Number(effBuffer) || 150,
          }),
        });
        const roadJson = (await roadRes.json()) as {
          roads?: KmlParseResult["roads"];
          roadWarning?: string | null;
          error?: string;
        };
        if (roadRes.ok) {
          finalRoads = roadJson.roads ?? [];
          roadWarning = roadJson.roadWarning ?? null;
          setKmlData((prev) =>
            prev ? { ...prev, roads: finalRoads, roadWarning } : prev
          );
        } else {
          roadWarning = roadJson.error || "Gagal mengambil jaringan jalan OSM.";
        }
      }

      setKmlLoadModal((prev) => ({
        ...prev,
        steps: [
          prev.steps[0],
          {
            label: "2. Mengambil jaringan jalan & sungai (Overpass / OSM)",
            detail: fetchRoads
              ? roadWarning
                ? `Peringatan: ${roadWarning}`
                : `Selesai: ${finalRoads.length} ruas jalan & sungai berhasil dimuat.`
              : "Dilewati.",
            status: fetchRoads ? (roadWarning ? "error" : "done") : "skipped",
          },
          {
            label: "3. Menyiapkan preview peta & simbol AutoCAD",
            detail: `Siap digunakan (${data.features.length} komponen KML, ${finalRoads.length} ruas jalan).`,
            status: "done",
          },
        ],
      }));

      if (roadWarning) {
        toast.warning(roadWarning);
      } else {
        toast.success(
          `Berhasil memuat ${data.features.length} item KML dan ${finalRoads.length} ruas jalan.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal memproses KML/KMZ.";
      setKmlLoadModal((prev) => ({
        ...prev,
        steps: prev.steps.map((s) =>
          s.status === "active" ? { ...s, status: "error", detail: msg } : s
        ),
      }));
      toast.error(msg);
    } finally {
      setParsingKml(false);
      window.setTimeout(() => {
        setKmlLoadModal((prev) => ({ ...prev, open: false }));
      }, 600);
    }
  }

  async function fetchRoadsForBounds(targetBounds: LatLonBounds, sourceLabel: string) {
    setLoadingRoads(true);
    setKmlLoadModal({
      open: true,
      title: `Mengambil Jaringan Jalan (${sourceLabel})`,
      subtitle: `Area [${targetBounds.map((v) => v.toFixed(4)).join(", ")}]`,
      elapsedSec: 0,
      steps: [
        {
          label: "1. Menghubungi server Overpass / OSM",
          detail: `Mengambil semua jalan arteri, kolektor, jalan lingkungan/gang, & sungai di ${sourceLabel}...`,
          status: "active",
        },
        {
          label: "2. Memperbarui preview peta & filter jalan",
          detail: "Menyusun kategori jalan dan menampilkannya pada peta...",
          status: "pending",
        },
      ],
    });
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
        setKmlLoadModal((prev) => ({
          ...prev,
          steps: [
            { ...prev.steps[0], status: "error", detail: data.roadWarning || "Peringatan" },
            { ...prev.steps[1], status: "skipped", detail: "Dibatalkan." },
          ],
        }));
      } else {
        const nextRoads = data.roads ?? [];
        setKmlData((prev) =>
          prev
            ? { ...prev, roads: nextRoads, roadWarning: null }
            : { features: [], layers: [], bounds: targetBounds, roads: nextRoads }
        );
        setKmlLoadModal((prev) => ({
          ...prev,
          steps: [
            {
              ...prev.steps[0],
              status: "done",
              detail: `Selesai: ${nextRoads.length} ruas jalan & sungai ditemukan.`,
            },
            {
              ...prev.steps[1],
              status: "done",
              detail: `Peta diperbarui (${nextRoads.length} ruas jalan aktif).`,
            },
          ],
        }));
        toast.success(`Berhasil memuat ${nextRoads.length} ruas jalan (${sourceLabel}).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengambil jaringan jalan.";
      setKmlLoadModal((prev) => ({
        ...prev,
        steps: prev.steps.map((s) =>
          s.status === "active" ? { ...s, status: "error", detail: msg } : s
        ),
      }));
      toast.error(msg);
    } finally {
      setLoadingRoads(false);
      window.setTimeout(() => {
        setKmlLoadModal((prev) => ({ ...prev, open: false }));
      }, 600);
    }
  }

  const visibleFeatures = useMemo(() => {
    if (!kmlData) return [];
    return kmlData.features
      .filter((f) => {
        if (selectedFeatureIds[f.id] === false) return false;
        if (customBox && !isCoordsInBox(f.coordinates, customBox)) return false;
        return true;
      })
      .map((f) => {
        const aci = featureColors[f.id] ?? layerColors[f.layer];
        const hex = aci !== undefined ? ACI_TO_HEX[aci] : undefined;
        return hex ? { ...f, color: hex } : f;
      });
  }, [kmlData, selectedFeatureIds, customBox, featureColors, layerColors]);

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
    const refFeatures =
      exportAllKmlFeatures || visibleFeatures.length === 0 ? kmlData.features : visibleFeatures;
    return kmlData.roads.filter((r) => {
      if (!selectedRoadCats[getRoadCategory(r.highway)]) return false;
      if (customBox) {
        // Saat Area Kotak aktif, tampilkan seluruh jalan di dalam kotak tanpa terpotong filter radius
        return isCoordsInBox(r.coordinates, customBox);
      }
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

  const componentGroups = useMemo(() => {
    if (!kmlData) return [];
    const byKey = new Map<string, KmlFeature[]>();
    for (const f of kmlData.features) {
      const k = classifyFeatureComponentKey(f);
      const list = byKey.get(k);
      if (list) list.push(f);
      else byKey.set(k, [f]);
    }
    return COMPONENT_PRESETS.filter((p) => byKey.has(p.key)).map((preset) => {
      const items = byKey.get(preset.key) ?? [];
      const sample = items[0];
      const currentSymbol =
        (sample ? featureSymbols[sample.id] || layerSymbols[sample.layer] : undefined) ||
        preset.defaultSymbol;
      const currentColor =
        (sample ? featureColors[sample.id] ?? layerColors[sample.layer] : undefined) ??
        preset.defaultColor;
      const currentScale = sample
        ? featureSymbolScales[sample.id] ?? layerSymbolScales[sample.layer] ?? ""
        : "";
      const currentWidth = sample
        ? featureLineWidths[sample.id] ?? layerLineWidths[sample.layer] ?? ""
        : "";
      return {
        ...preset,
        items,
        currentSymbol,
        currentColor,
        currentScale,
        currentWidth,
      };
    });
  }, [
    kmlData,
    featureSymbols,
    featureColors,
    featureSymbolScales,
    featureLineWidths,
    layerSymbols,
    layerColors,
    layerSymbolScales,
    layerLineWidths,
  ]);

  function applyComponentGroupPatch(
    items: KmlFeature[],
    patch: { symbol?: string; color?: number; scale?: string; lineWidth?: string }
  ) {
    if (patch.symbol !== undefined) {
      setFeatureSymbols((prev) => {
        const next = { ...prev };
        for (const f of items) next[f.id] = patch.symbol!;
        return next;
      });
    }
    if (patch.color !== undefined) {
      setFeatureColors((prev) => {
        const next = { ...prev };
        for (const f of items) next[f.id] = patch.color!;
        return next;
      });
    }
    if (patch.scale !== undefined) {
      setFeatureSymbolScales((prev) => {
        const next = { ...prev };
        for (const f of items) next[f.id] = patch.scale!;
        return next;
      });
    }
    if (patch.lineWidth !== undefined) {
      setFeatureLineWidths((prev) => {
        const next = { ...prev };
        for (const f of items) next[f.id] = patch.lineWidth!;
        return next;
      });
    }
  }

  function handleAutoDetectComponents() {
    if (!kmlData || kmlData.features.length === 0) return;
    const nextSym: Record<string, string> = {};
    const nextCol: Record<string, number> = {};
    for (const grp of componentGroups) {
      for (const f of grp.items) {
        nextSym[f.id] = grp.defaultSymbol;
        nextCol[f.id] = grp.defaultColor;
      }
    }
    setFeatureSymbols(nextSym);
    setFeatureColors(nextCol);
    setStyleTab("component");
    toast.success(
      `Berhasil mendeteksi ${componentGroups.length} jenis komponen (ODP, ODC, Tiang, dll) beserta warna & ikonnya.`
    );
  }

  const previewLayerSpecs: PreviewLayerSpec[] = useMemo(() => {
    if (!kmlData) return [];
    return kmlData.layers.map((layer) => {
      const feats = kmlData.features.filter((f) => f.layer === layer.name);
      const aci = layerColors[layer.name] ?? 1;
      return {
        name: layer.name,
        symbol: layerSymbols[layer.name] || "SYM_DEFAULT",
        colorHex: ACI_TO_HEX[aci] ?? "#ef4444",
        symbolScale: Number(layerSymbolScales[layer.name] || 0) || undefined,
        lineWidth: Number(layerLineWidths[layer.name] || 0) || undefined,
        hasPoints: feats.some((f) => f.type === "Point"),
        hasLines: feats.some((f) => f.type !== "Point"),
      };
    });
  }, [kmlData, layerColors, layerSymbols, layerSymbolScales, layerLineWidths]);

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
            includeCoordLabels: includePointNames || includePointCoords,
            includePointNames,
            includePointCoords,
            includeDescLabels,
            includeRoadLabels,
            includeFrame,
            roadStyle,
            roadWidth: Number(roadWidth) || 6,
            roadThickness: Number(roadThickness) || 0,
            roadColor: Number(roadColor) || 7,
            roadLineType,
            symbolScale: Number(symbolScale) || 1,
            labelTextSize: Number(labelTextSize) || 1.4,
            layerSymbols,
            layerColors,
            layerLineWidths,
            layerSymbolScales,
            featureSymbols,
            featureColors,
            featureLineWidths,
            featureSymbolScales,
            templateConfig: includeFrame
              ? {
                  kopPelaksana,
                  kopSto,
                  kopSkala,
                  kopJudul,
                  kopOfficerRole,
                  kopOfficerRegional,
                  kopOfficerName,
                  kopOfficerNik,
                  kopMengetahuiTitle,
                  kopMengetahuiCompany,
                  kopMgrRole,
                  kopMgrName,
                  kopMgrNik,
                  legendMode,
                  legendItems:
                    legendMode === "from-layers"
                      ? (kmlData?.layers ?? []).map((l) => ({
                          name: l.name,
                          symbol: layerSymbols[l.name] || "SYM_DEFAULT",
                          color: layerColors[l.name] ?? 1,
                        }))
                      : legendMode === "custom"
                        ? customLegendItems
                        : [],
                }
              : undefined,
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

      {activeTool === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {KML_DWG_TOOL_OPTIONS.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className="group block cursor-pointer rounded-xl text-left outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
              >
                <Card className="h-full transition-all duration-200 group-hover:-translate-y-1 group-hover:bg-muted/40 group-hover:shadow-md group-hover:ring-primary/50 group-focus-visible:-translate-y-1 group-focus-visible:ring-primary/60">
                  <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                      <Icon className="h-4 w-4" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground transition-all duration-200 group-hover:translate-x-1 group-hover:text-primary" />
                  </CardHeader>
                  <CardContent className="space-y-1">
                    <CardTitle className="text-base">{tool.title}</CardTitle>
                    <CardDescription>{tool.description}</CardDescription>
                  </CardContent>
                </Card>
              </button>
            );
          })}
        </div>
      ) : (
        <Tabs
          value={activeTool}
          onValueChange={(value) => setActiveTool(value as KmlDwgToolMode)}
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setActiveTool(null)}
            >
              <ArrowLeft />
              Kembali ke Pilihan
            </Button>
            <TabsList>
              {KML_DWG_TOOL_OPTIONS.map((tool) => (
                <TabsTrigger key={tool.id} value={tool.id}>
                  {tool.title}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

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
            <Card className={showExportSidebar ? "lg:col-span-2" : "lg:col-span-3"}>
              <CardHeader className="flex flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MapIcon className="h-4 w-4" />
                    Preview Peta Interaktif
                  </CardTitle>
                  <CardDescription>
                    Menampilkan {visibleFeatures.length} objek KML &amp; {visibleRoads.length} ruas jalan
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={showMapLabels ? "default" : "outline"}
                    onClick={() => setShowMapLabels((p) => !p)}
                    title="Tampilkan / sembunyikan teks nama & koordinat di atas peta"
                  >
                    <Tag className="mr-1.5 h-3.5 w-3.5" />
                    {showMapLabels ? "Label Peta: ON" : "Label Peta: OFF"}
                  </Button>
                  <Select
                    value={mapMode}
                    onValueChange={(v) => setMapMode(v as MapStyleMode)}
                  >
                    <SelectTrigger className="w-[170px]">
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
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setShowExportSidebar((p) => !p)}
                    title={showExportSidebar ? "Sembunyikan panel layer agar peta lebih lebar" : "Tampilkan panel layer & export DWG"}
                  >
                    {showExportSidebar ? (
                      <>
                        <PanelRightClose className="mr-1.5 h-3.5 w-3.5" />
                        Perlebar Peta
                      </>
                    ) : (
                      <>
                        <PanelRightOpen className="mr-1.5 h-3.5 w-3.5" />
                        Panel Layer &amp; Export
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <KmlPreviewMap
                  features={visibleFeatures}
                  roads={visibleRoads}
                  bounds={kmlData?.bounds ?? null}
                  mapMode={mapMode}
                  roadStyle={roadStyle}
                  roadWidth={Number(roadWidth) || 6}
                  layerSymbols={layerSymbols}
                  layerLineWidths={layerLineWidths}
                  layerSymbolScales={layerSymbolScales}
                  featureSymbols={featureSymbols}
                  featureLineWidths={featureLineWidths}
                  featureSymbolScales={featureSymbolScales}
                  symbolScale={Number(symbolScale) || 1}
                  labelTextSize={Number(labelTextSize) || 1.4}
                  includePointNames={includePointNames}
                  includePointCoords={includePointCoords}
                  showMapLabels={showMapLabels}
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
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t pt-2">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        Simbol &amp; Warna Item Ini:
                      </span>
                      <div className="w-40">
                        <CadSymbolPickerButton
                          compact
                          value={
                            featureSymbols[focusedFeature.id] ||
                            layerSymbols[focusedFeature.layer] ||
                            "SYM_DEFAULT"
                          }
                          colorHex={
                            ACI_TO_HEX[
                              featureColors[focusedFeature.id] ??
                                layerColors[focusedFeature.layer] ??
                                1
                            ] ?? "#ef4444"
                          }
                          onChange={(sym) =>
                            setFeatureSymbols((prev) => ({
                              ...prev,
                              [focusedFeature.id]: sym,
                            }))
                          }
                        />
                      </div>
                      <div className="w-32">
                        <CadColorPickerButton
                          compact
                          value={
                            featureColors[focusedFeature.id] ??
                            layerColors[focusedFeature.layer] ??
                            1
                          }
                          onChange={(col) =>
                            setFeatureColors((prev) => ({
                              ...prev,
                              [focusedFeature.id]: col,
                            }))
                          }
                        />
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {showExportSidebar && (
            <Card>
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Layers className="h-4 w-4" />
                    2. Pilih Layer &amp; Export DWG
                  </CardTitle>
                  <CardDescription>
                    Hanya item yang dicentang yang akan masuk ke file CAD.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 shrink-0"
                  onClick={() => setShowExportSidebar(false)}
                  title="Sembunyikan panel ini"
                >
                  <PanelRightClose className="h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {/* Block 1: Places / Layer KML */}
                <Collapsible
                  open={panelOpen.places}
                  onOpenChange={(open) => setPanelOpen((p) => ({ ...p, places: open }))}
                  className="rounded-lg border"
                >
                  <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                    <span>
                      Places / Layer KML ({visibleFeatures.length}/{kmlData?.features.length ?? 0})
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        panelOpen.places ? "rotate-180" : ""
                      }`}
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-2 border-t px-3 py-2.5">
                    {kmlData && kmlData.features.length > 0 && (
                      <div className="flex justify-end gap-2 text-xs">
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
                    {kmlData && kmlData.tree && kmlData.tree.length > 0 ? (
                      <div className="max-h-52 overflow-y-auto rounded-md border p-1.5">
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
                  </CollapsibleContent>
                </Collapsible>

                {/* Block 2: Jalan & Sungai (OSM) */}
                <Collapsible
                  open={panelOpen.roads}
                  onOpenChange={(open) => setPanelOpen((p) => ({ ...p, roads: open }))}
                  className="rounded-lg border"
                >
                  <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                    <span className="flex items-center gap-1.5">
                      <Route className="h-3.5 w-3.5" />
                      Jalan &amp; Sungai ({visibleRoads.length})
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        panelOpen.roads ? "rotate-180" : ""
                      }`}
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-2 border-t px-3 py-2.5">
                    <div className="space-y-2">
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
                            <Label htmlFor={`road-${cat}`} className="text-xs font-normal">
                              {label}
                            </Label>
                          </div>
                          <Badge variant="outline">{roadCounts[cat]}</Badge>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2 border-t pt-2">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="only-traversed-roads"
                          checked={onlyTraversedRoads}
                          onCheckedChange={(v) => setOnlyTraversedRoads(Boolean(v))}
                        />
                        <Label htmlFor="only-traversed-roads" className="text-xs font-normal">
                          Filter jalan dalam radius sekitar semua komponen KML
                        </Label>
                      </div>
                      {customBox && (
                        <p className="pl-6 text-[11px] text-amber-600">
                          Mode Area Kotak aktif: seluruh jalan di dalam kotak ditampilkan lengkap.
                        </p>
                      )}
                      {onlyTraversedRoads && !customBox && (
                        <div className="space-y-1 pl-6">
                          <Label htmlFor="road-proximity" className="text-[11px] text-muted-foreground">
                            Radius cakupan dari setiap komponen KML (meter)
                          </Label>
                          <Input
                            id="road-proximity"
                            type="number"
                            min={5}
                            max={200}
                            step={5}
                            value={roadProximityMeters}
                            onChange={(e) => setRoadProximityMeters(e.target.value)}
                            className="h-7 text-xs"
                          />
                        </div>
                      )}
                    </div>
                  </CollapsibleContent>
                </Collapsible>

                {/* Block 3: Label, Ukuran & Preview Simbol */}
                <Collapsible
                  open={panelOpen.cadOpts}
                  onOpenChange={(open) => setPanelOpen((p) => ({ ...p, cadOpts: open }))}
                  className="rounded-lg border"
                >
                  <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                    <span>Opsi Label, Ukuran &amp; Preview CAD</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        panelOpen.cadOpts ? "rotate-180" : ""
                      }`}
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-2.5 border-t px-3 py-2.5">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="opt-point-names"
                          checked={includePointNames}
                          onCheckedChange={(v) => setIncludePointNames(Boolean(v))}
                        />
                        <Label htmlFor="opt-point-names" className="text-xs font-normal">
                          Tampilkan nama komponen / titik
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="opt-point-coords"
                          checked={includePointCoords}
                          onCheckedChange={(v) => setIncludePointCoords(Boolean(v))}
                        />
                        <Label htmlFor="opt-point-coords" className="text-xs font-normal">
                          Tampilkan koordinat titik (Lat, Lon)
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="opt-desc-labels"
                          checked={includeDescLabels}
                          onCheckedChange={(v) => setIncludeDescLabels(Boolean(v))}
                        />
                        <Label htmlFor="opt-desc-labels" className="text-xs font-normal">
                          Sertakan deskripsi KML di CAD
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="opt-road-labels"
                          checked={includeRoadLabels}
                          onCheckedChange={(v) => setIncludeRoadLabels(Boolean(v))}
                        />
                        <Label htmlFor="opt-road-labels" className="text-xs font-normal">
                          Sertakan teks nama jalan
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id="opt-export-all-kml"
                          checked={exportAllKmlFeatures}
                          onCheckedChange={(v) => setExportAllKmlFeatures(Boolean(v))}
                        />
                        <Label htmlFor="opt-export-all-kml" className="text-xs font-normal">
                          Ekspor semua komponen KML (abaikan filter)
                        </Label>
                      </div>
                    </div>

                    <div className="space-y-1 border-t pt-2">
                      <Label className="text-xs text-muted-foreground">Model Garis Jalan (.DWG)</Label>
                      <Select
                        value={roadStyle}
                        onValueChange={(v) => setRoadStyle(v as "centerline" | "double-line")}
                      >
                        <SelectTrigger className="h-8 text-xs">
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
                          className="h-8 text-xs"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="road-thickness" className="text-xs text-muted-foreground">
                          Tebal Garis Jalan (m)
                        </Label>
                        <Input
                          id="road-thickness"
                          type="number"
                          min={0}
                          max={5}
                          step={0.1}
                          value={roadThickness}
                          onChange={(e) => setRoadThickness(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Warna &amp; Tipe Jalan</Label>
                        <div className="grid grid-cols-2 gap-1">
                          <CadColorPickerButton
                            value={Number(roadColor) || 7}
                            onChange={(col) => setRoadColor(String(col))}
                          />
                          <Select value={roadLineType} onValueChange={(v) => setRoadLineType(String(v || "CONTINUOUS"))}>
                            <SelectTrigger className="h-7 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="CONTINUOUS" className="text-xs">Penuh</SelectItem>
                              <SelectItem value="DASHED" className="text-xs">Putus</SelectItem>
                              <SelectItem value="DASHDOT" className="text-xs">Garis-Titik</SelectItem>
                              <SelectItem value="DOTTED" className="text-xs">Titik</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="symbol-scale" className="text-xs text-muted-foreground">
                          Skala Simbol Global (m)
                        </Label>
                        <Input
                          id="symbol-scale"
                          type="number"
                          min={0.1}
                          max={50}
                          step="any"
                          value={symbolScale}
                          onChange={(e) => setSymbolScale(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="label-text-size" className="text-xs text-muted-foreground">
                          Ukuran Teks Label (m)
                        </Label>
                        <Input
                          id="label-text-size"
                          type="number"
                          min={0.3}
                          max={20}
                          step={0.1}
                          value={labelTextSize}
                          onChange={(e) => setLabelTextSize(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    <CadSymbolPreviewPanel
                      layers={previewLayerSpecs}
                      globalSymbolScale={Number(symbolScale) || 1}
                      labelTextSize={Number(labelTextSize) || 1.4}
                      includePointNames={includePointNames}
                      includePointCoords={includePointCoords}
                      includeDescLabels={includeDescLabels}
                      roadStyle={roadStyle}
                      roadWidth={Number(roadWidth) || 6}
                      roadThickness={Number(roadThickness) || 0}
                      roadColorHex={ACI_TO_HEX[Number(roadColor) || 7] ?? "#e2e8f0"}
                      roadLineType={roadLineType}
                    />
                  </CollapsibleContent>
                </Collapsible>

                {/* Block 4: Simbol, Garis, Warna & Ukuran per Komponen / Layer */}
                {kmlData && kmlData.layers.length > 0 && (
                  <Collapsible
                    open={panelOpen.layerStyles}
                    onOpenChange={(open) => setPanelOpen((p) => ({ ...p, layerStyles: open }))}
                    className="rounded-lg border"
                  >
                    <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                      <span>Simbol, Ikon &amp; Warna Komponen</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          panelOpen.layerStyles ? "rotate-180" : ""
                        }`}
                      />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="space-y-2 border-t px-2.5 py-2">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="inline-flex rounded-md border bg-muted/40 p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setStyleTab("component")}
                            className={`rounded px-2 py-0.5 font-medium transition-colors ${
                              styleTab === "component"
                                ? "bg-background text-foreground shadow-xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Per Komponen ({componentGroups.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setStyleTab("layer")}
                            className={`rounded px-2 py-0.5 font-medium transition-colors ${
                              styleTab === "layer"
                                ? "bg-background text-foreground shadow-xs"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Per Layer ({kmlData.layers.length})
                          </button>
                        </div>
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={handleAutoDetectComponents}
                          title="Deteksi otomatis simbol & warna berdasarkan nama ODP, ODC, Tiang, HH, Galian, dll"
                        >
                          <Sparkles className="mr-1 h-3 w-3 text-amber-500" />
                          Auto Deteksi
                        </Button>
                      </div>

                      {styleTab === "component" ? (
                        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                          {componentGroups.map((grp) => (
                            <div key={grp.key} className="space-y-1.5 rounded-md border bg-muted/15 p-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5 text-xs font-semibold">
                                  <span
                                    className="inline-block h-2.5 w-2.5 rounded-full border"
                                    style={{
                                      backgroundColor: ACI_TO_HEX[grp.currentColor] ?? "#ef4444",
                                    }}
                                  />
                                  {grp.label}
                                </span>
                                <Badge variant="secondary" className="h-4 px-1.5 text-[10px]">
                                  {grp.items.length} item
                                </Badge>
                              </div>
                              <div className="grid grid-cols-5 gap-1.5">
                                <div className="col-span-3">
                                  <CadSymbolPickerButton
                                    value={grp.currentSymbol}
                                    colorHex={ACI_TO_HEX[grp.currentColor] ?? "#ef4444"}
                                    onChange={(sym) =>
                                      applyComponentGroupPatch(grp.items, { symbol: sym })
                                    }
                                  />
                                </div>
                                <div className="col-span-2">
                                  <CadColorPickerButton
                                    value={grp.currentColor}
                                    onChange={(col) =>
                                      applyComponentGroupPatch(grp.items, { color: col })
                                    }
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                {grp.kind === "point" ? (
                                  <Input
                                    type="number"
                                    min={0.1}
                                    max={50}
                                    step="any"
                                    value={grp.currentScale}
                                    onChange={(e) =>
                                      applyComponentGroupPatch(grp.items, { scale: e.target.value })
                                    }
                                    placeholder={`Ukuran simbol (${symbolScale}m)`}
                                    className="col-span-2 h-6 text-[11px]"
                                  />
                                ) : (
                                  <Input
                                    type="number"
                                    min={0.05}
                                    max={10}
                                    step={0.05}
                                    value={grp.currentWidth}
                                    onChange={(e) =>
                                      applyComponentGroupPatch(grp.items, { lineWidth: e.target.value })
                                    }
                                    placeholder="Tebal garis (0.25m)"
                                    className="col-span-2 h-6 text-[11px]"
                                  />
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                          {kmlData.layers.map((layer) => (
                            <div key={layer.name} className="space-y-1.5 rounded-md border bg-muted/15 p-2">
                              <div className="flex items-center gap-1.5 truncate text-xs font-medium" title={layer.name}>
                                <span
                                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border"
                                  style={{
                                    backgroundColor:
                                      ACI_TO_HEX[layerColors[layer.name] ?? 1] ?? "#ef4444",
                                  }}
                                />
                                <span className="truncate">{layer.name}</span>
                              </div>
                              <div className="grid grid-cols-5 gap-1.5">
                                <div className="col-span-3">
                                  <CadSymbolPickerButton
                                    value={layerSymbols[layer.name] || "SYM_DEFAULT"}
                                    colorHex={ACI_TO_HEX[layerColors[layer.name] ?? 1] ?? "#ef4444"}
                                    onChange={(sym) =>
                                      setLayerSymbols((prev) => ({
                                        ...prev,
                                        [layer.name]: sym,
                                      }))
                                    }
                                  />
                                </div>
                                <div className="col-span-2">
                                  <CadColorPickerButton
                                    value={layerColors[layer.name] ?? 1}
                                    onChange={(col) =>
                                      setLayerColors((prev) => ({
                                        ...prev,
                                        [layer.name]: col,
                                      }))
                                    }
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                <Input
                                  type="number"
                                  min={0.1}
                                  max={50}
                                  step="any"
                                  value={layerSymbolScales[layer.name] ?? ""}
                                  onChange={(e) =>
                                    setLayerSymbolScales((prev) => ({
                                      ...prev,
                                      [layer.name]: e.target.value,
                                    }))
                                  }
                                  placeholder={`Skala simbol (${symbolScale})`}
                                  className="h-6 text-[11px]"
                                />
                                <Input
                                  type="number"
                                  min={0.05}
                                  max={10}
                                  step={0.05}
                                  value={layerLineWidths[layer.name] ?? ""}
                                  onChange={(e) =>
                                    setLayerLineWidths((prev) => ({
                                      ...prev,
                                      [layer.name]: e.target.value,
                                    }))
                                  }
                                  placeholder="Tebal garis (0.25m)"
                                  className="h-6 text-[11px]"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CollapsibleContent>
                  </Collapsible>
                )}

                {/* Block 5: Template Kertas Kerja (Kop & Legenda) */}
                <Collapsible
                  open={panelOpen.template}
                  onOpenChange={(open) => setPanelOpen((p) => ({ ...p, template: open }))}
                  className="rounded-lg border"
                >
                  <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                    <span>Template Kertas Kerja (Kop &amp; Legenda)</span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        panelOpen.template ? "rotate-180" : ""
                      }`}
                    />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="space-y-2.5 border-t px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="opt-include-frame"
                        checked={includeFrame}
                        onCheckedChange={(v) => setIncludeFrame(Boolean(v))}
                      />
                      <Label htmlFor="opt-include-frame" className="text-xs font-medium">
                        Sertakan Frame, Legenda &amp; Kop (TEMPLATE.dxf)
                      </Label>
                    </div>

                    {includeFrame && (
                      <div className="space-y-2.5 pt-1">
                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-semibold text-muted-foreground">
                            Pelaksana &amp; Daerah STO
                          </Label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <Input
                              value={kopPelaksana}
                              onChange={(e) => setKopPelaksana(e.target.value)}
                              placeholder="Pelaksana"
                              className="h-7 text-xs"
                            />
                            <Input
                              value={kopSto}
                              onChange={(e) => setKopSto(e.target.value)}
                              placeholder="Daerah STO (mis. PANTON LABU)"
                              className="h-7 text-xs"
                            />
                            <Input
                              value={kopSkala}
                              onChange={(e) => setKopSkala(e.target.value)}
                              placeholder="Skala (1:1000)"
                              className="h-7 text-xs"
                            />
                            <Input
                              value={kopJudul}
                              onChange={(e) => setKopJudul(e.target.value)}
                              placeholder="Judul Kop (opsional)"
                              className="h-7 text-xs"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-semibold text-muted-foreground">
                            Officer Project Deployment
                          </Label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <Input
                              value={kopOfficerRole}
                              onChange={(e) => setKopOfficerRole(e.target.value)}
                              placeholder="Jabatan Officer"
                              className="col-span-2 h-7 text-xs"
                            />
                            <Input
                              value={kopOfficerRegional}
                              onChange={(e) => setKopOfficerRegional(e.target.value)}
                              placeholder="Regional"
                              className="h-7 text-xs"
                            />
                            <Input
                              value={kopOfficerNik}
                              onChange={(e) => setKopOfficerNik(e.target.value)}
                              placeholder="NIK Officer"
                              className="h-7 text-xs"
                            />
                            <Input
                              value={kopOfficerName}
                              onChange={(e) => setKopOfficerName(e.target.value)}
                              placeholder="Nama Officer"
                              className="col-span-2 h-7 text-xs"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-semibold text-muted-foreground">
                            Mengetahui / Menyetujui (Manager)
                          </Label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <Input
                              value={kopMengetahuiTitle}
                              onChange={(e) => setKopMengetahuiTitle(e.target.value)}
                              placeholder="Label Mengetahui"
                              className="col-span-2 h-7 text-xs"
                            />
                            <Input
                              value={kopMengetahuiCompany}
                              onChange={(e) => setKopMengetahuiCompany(e.target.value)}
                              placeholder="Perusahaan"
                              className="col-span-2 h-7 text-xs"
                            />
                            <Input
                              value={kopMgrRole}
                              onChange={(e) => setKopMgrRole(e.target.value)}
                              placeholder="Jabatan Manager"
                              className="col-span-2 h-7 text-xs"
                            />
                            <Input
                              value={kopMgrName}
                              onChange={(e) => setKopMgrName(e.target.value)}
                              placeholder="Nama Manager"
                              className="h-7 text-xs"
                            />
                            <Input
                              value={kopMgrNik}
                              onChange={(e) => setKopMgrNik(e.target.value)}
                              placeholder="NIK Manager"
                              className="h-7 text-xs"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5 border-t pt-2">
                          <Label className="text-[11px] font-semibold text-muted-foreground">
                            Isi Simbol &amp; Nama di Legenda (Auto Wrap)
                          </Label>
                          <Select
                            value={legendMode}
                            onValueChange={(v) =>
                              setLegendMode(v as "default" | "from-layers" | "custom")
                            }
                          >
                            <SelectTrigger className="h-7 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="from-layers" className="text-xs">
                                Otomatis dari Layer KML yang Dipakai
                              </SelectItem>
                              <SelectItem value="custom" className="text-xs">
                                Atur Manual Simbol &amp; Nama Legenda
                              </SelectItem>
                              <SelectItem value="default" className="text-xs">
                                Pakai Legenda Bawaan TEMPLATE.dxf
                              </SelectItem>
                            </SelectContent>
                          </Select>

                          {legendMode === "custom" && (
                            <div className="space-y-1.5 pt-1">
                              <div className="flex items-center justify-between gap-1">
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  onClick={() =>
                                    setCustomLegendItems(
                                      (kmlData?.layers ?? []).map((l, idx) => ({
                                        id: `leg-${Date.now()}-${idx}`,
                                        name: l.name,
                                        symbol: layerSymbols[l.name] || "SYM_DEFAULT",
                                        color: layerColors[l.name] ?? 1,
                                      }))
                                    )
                                  }
                                >
                                  Muat dari Layer
                                </Button>
                                <Button
                                  type="button"
                                  size="xs"
                                  variant="outline"
                                  onClick={() =>
                                    setCustomLegendItems((prev) => [
                                      ...prev,
                                      {
                                        id: `leg-${Date.now()}`,
                                        name: "Item Baru",
                                        symbol: "SYM_NEW_POLE",
                                        color: 1,
                                      },
                                    ])
                                  }
                                >
                                  + Tambah Item
                                </Button>
                              </div>
                              <div className="max-h-40 space-y-1.5 overflow-y-auto">
                                {customLegendItems.map((item, idx) => (
                                  <div key={item.id} className="grid grid-cols-12 items-center gap-1">
                                    <Input
                                      value={item.name}
                                      onChange={(e) =>
                                        setCustomLegendItems((prev) =>
                                          prev.map((x, i) =>
                                            i === idx ? { ...x, name: e.target.value } : x
                                          )
                                        )
                                      }
                                      className="col-span-5 h-6 text-[11px]"
                                      placeholder="Nama di legenda"
                                    />
                                    <div className="col-span-4">
                                      <CadSymbolPickerButton
                                        compact
                                        value={item.symbol}
                                        colorHex={ACI_TO_HEX[item.color] ?? "#ef4444"}
                                        onChange={(sym) =>
                                          setCustomLegendItems((prev) =>
                                            prev.map((x, i) =>
                                              i === idx ? { ...x, symbol: sym } : x
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <div className="col-span-2">
                                      <CadColorPickerButton
                                        compact
                                        value={item.color}
                                        onChange={(col) =>
                                          setCustomLegendItems((prev) =>
                                            prev.map((x, i) =>
                                              i === idx ? { ...x, color: col } : x
                                            )
                                          )
                                        }
                                      />
                                    </div>
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="col-span-1 h-6 w-6 text-destructive"
                                      onClick={() =>
                                        setCustomLegendItems((prev) =>
                                          prev.filter((_, i) => i !== idx)
                                        )
                                      }
                                    >
                                      ×
                                    </Button>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </CollapsibleContent>
                </Collapsible>

                <div className="space-y-2 border-t pt-2.5">
                  <div className="grid grid-cols-3 gap-2">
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
            )}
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

        <TabsContent value="span-generator" className="space-y-4">
          <RouteSpanGeneratorPanel
            sharedKmlData={kmlData}
            sharedKmlFileName={kmlFileName}
            onSendToKmlToDwg={({
              fileName,
              data,
              featureSymbols: genFeatureSymbols,
              featureColors: genFeatureColors,
              layerSymbols: genLayerSymbols,
              layerColors: genLayerColors,
            }) => {
              const allIds: Record<string, boolean> = {};
              for (const feat of data.features) {
                allIds[feat.id] = true;
              }
              setKmlFileName(fileName);
              setKmlData(data);
              setSelectedFeatureIds(allIds);
              setLayerSymbols(genLayerSymbols);
              setLayerColors(genLayerColors);
              setFeatureSymbols(genFeatureSymbols);
              setFeatureColors(genFeatureColors);
              setFocusedFeature(null);
              setCustomBox(null);
              setActiveTool("kml-to-dwg");
              toast.success(
                `Berhasil mengirim ${data.features.length} entitas ke KML → DWG (${Object.keys(genLayerSymbols).length} layer Span).`
              );
            }}
          />
        </TabsContent>
        </Tabs>
      )}

      {/* Pop-up Detail Loading KML & Jaringan Jalan */}
      <Dialog
        open={kmlLoadModal.open}
        onOpenChange={(nextOpen) => {
          if (!parsingKml && !loadingRoads) {
            setKmlLoadModal((prev) => ({ ...prev, open: nextOpen }));
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between gap-2 text-base">
              <span className="flex items-center gap-2">
                {(parsingKml || loadingRoads) && (
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                )}
                {kmlLoadModal.title}
              </span>
              <Badge variant="secondary" className="font-mono text-[11px] tabular-nums">
                {kmlLoadModal.elapsedSec.toFixed(1)} dtk
              </Badge>
            </DialogTitle>
            <DialogDescription className="truncate text-xs">
              {kmlLoadModal.subtitle}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2.5 py-1">
            {kmlLoadModal.steps.map((step, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                  step.status === "active"
                    ? "border-primary/40 bg-primary/5"
                    : step.status === "done"
                      ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-emerald-950/20"
                      : step.status === "error"
                        ? "border-destructive/40 bg-destructive/5"
                        : "bg-muted/20"
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {step.status === "done" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : step.status === "active" ? (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  ) : step.status === "error" ? (
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white">
                      !
                    </span>
                  ) : (
                    <Clock className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-medium text-foreground">{step.label}</div>
                  <div className="text-[11px] text-muted-foreground">{step.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
