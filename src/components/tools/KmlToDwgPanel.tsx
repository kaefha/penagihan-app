"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Layers,
  Loader2,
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
  CadSymbolPreviewPanel,
  type PreviewLayerSpec,
} from "@/components/tools/CadSymbolPreviewPanel";
import {
  ACI_TO_HEX,
  CadColorPickerButton,
  CadSymbolPickerButton,
} from "@/components/tools/CadStylePickers";
import { KmlLayerTree } from "@/components/tools/KmlLayerTree";
import type { LatLonBounds, MapStyleMode } from "@/components/tools/KmlPreviewMap";
import {
  clearKmlToDwgTransfer,
  peekKmlToDwgTransfer,
  type KmlToDwgTransferPayload,
} from "@/lib/kml-dwg-transfer";
import type { KmlFeature, KmlParseResult } from "@/types/cad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

const KmlPreviewMap = dynamic(() => import("@/components/tools/KmlPreviewMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] w-full items-center justify-center rounded-md border bg-muted/40 text-sm text-muted-foreground">
      Memuat peta preview...
    </div>
  ),
});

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

function buildSelectedFeatureMap(data: KmlParseResult | null): Record<string, boolean> {
  if (!data) return {};
  const map: Record<string, boolean> = {};
  for (const feat of data.features) {
    map[feat.id] = true;
  }
  return map;
}

export function KmlToDwgPanel() {
  const [initialTransfer] = useState<KmlToDwgTransferPayload | null>(() =>
    peekKmlToDwgTransfer()
  );

  useEffect(() => {
    if (initialTransfer) {
      clearKmlToDwgTransfer();
      toast.success(
        `Berhasil menerima ${initialTransfer.data.features.length} entitas dari Generator Titik & Span.`
      );
    }
  }, [initialTransfer]);

  const [kmlFile, setKmlFile] = useState<File | null>(null);
  const [kmlFileName, setKmlFileName] = useState(
    initialTransfer?.fileName ?? "hasil-kml"
  );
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
  const [kmlData, setKmlData] = useState<KmlParseResult | null>(
    initialTransfer?.data ?? null
  );
  const [selectedFeatureIds, setSelectedFeatureIds] = useState<Record<string, boolean>>(
    () => buildSelectedFeatureMap(initialTransfer?.data ?? null)
  );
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
  const [layerSymbols, setLayerSymbols] = useState<Record<string, string>>(
    initialTransfer?.layerSymbols ?? {}
  );
  const [layerColors, setLayerColors] = useState<Record<string, number>>(
    initialTransfer?.layerColors ?? {}
  );
  const [layerLineWidths, setLayerLineWidths] = useState<Record<string, string>>({});
  const [layerSymbolScales, setLayerSymbolScales] = useState<Record<string, string>>({});
  const [featureSymbols, setFeatureSymbols] = useState<Record<string, string>>(
    initialTransfer?.featureSymbols ?? {}
  );
  const [featureColors, setFeatureColors] = useState<Record<string, number>>(
    initialTransfer?.featureColors ?? {}
  );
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

  function handleGenerateMissingCorridorRoads() {
    if (!kmlData || kmlData.features.length === 0) {
      toast.error("Muat file KML/KMZ terlebih dahulu.");
      return;
    }

    const lineFeatures = (
      exportAllKmlFeatures || visibleFeatures.length === 0
        ? kmlData.features
        : visibleFeatures
    ).filter((f) => f.type === "LineString" && f.coordinates.length >= 2);

    if (lineFeatures.length === 0) {
      toast.info("Tidak ada jalur garis (LineString) pada KML untuk dibuatkan jalan.");
      return;
    }

    const existingRoads = kmlData.roads;
    const refLat = lineFeatures[0].coordinates[0][0];
    const refLon = lineFeatures[0].coordinates[0][1];
    const cosLat = Math.cos((refLat * Math.PI) / 180);
    const toXY = ([lat, lon]: [number, number]): [number, number] => [
      (lon - refLon) * 111320 * cosLat,
      (lat - refLat) * 111320,
    ];

    const roadSegmentsXY = existingRoads
      .filter((r) => r.coordinates.length >= 2)
      .map((r) => {
        const pts = r.coordinates.map(toXY);
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const [x, y] of pts) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        return { pts, minX, maxX, minY, maxY };
      });

    const thresholdMeters = 22;
    const isNearAnyRoad = (pt: [number, number]): boolean => {
      const [px, py] = toXY(pt);
      for (const road of roadSegmentsXY) {
        if (
          px + thresholdMeters < road.minX ||
          px - thresholdMeters > road.maxX ||
          py + thresholdMeters < road.minY ||
          py - thresholdMeters > road.maxY
        ) {
          continue;
        }
        for (let i = 0; i < road.pts.length - 1; i++) {
          const d = pointToSegmentDistMeters(
            px,
            py,
            road.pts[i][0],
            road.pts[i][1],
            road.pts[i + 1][0],
            road.pts[i + 1][1]
          );
          if (d <= thresholdMeters) return true;
        }
      }
      return false;
    };

    const generated: typeof existingRoads = [];
    let nextIdx =
      existingRoads.filter((r) => r.id.startsWith("corridor-road-")).length + 1;

    for (const feat of lineFeatures) {
      // Sample every ~20m so long segments with sparse vertices are checked accurately
      const sampled: [number, number][] = [];
      for (let i = 0; i < feat.coordinates.length - 1; i++) {
        const a = feat.coordinates[i];
        const b = feat.coordinates[i + 1];
        const segLen = calcPathLengthMeters([a, b]);
        const steps = Math.max(1, Math.ceil(segLen / 20));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          sampled.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      sampled.push(feat.coordinates[feat.coordinates.length - 1]);

      let currentRun: [number, number][] = [];
      const flushRun = () => {
        if (currentRun.length >= 2 && calcPathLengthMeters(currentRun) >= 15) {
          generated.push({
            id: `corridor-road-${Date.now()}-${nextIdx}`,
            name: `Jalan Koridor ${nextIdx}`,
            highway: "unclassified",
            coordinates: currentRun,
          });
          nextIdx += 1;
        }
        currentRun = [];
      };

      for (const pt of sampled) {
        if (!isNearAnyRoad(pt)) {
          currentRun.push(pt);
        } else {
          flushRun();
        }
      }
      flushRun();
    }

    if (generated.length === 0) {
      toast.info("Semua segmen jalur kabel sudah memiliki jalan di sekitarnya.");
      return;
    }

    setKmlData((prev) =>
      prev ? { ...prev, roads: [...prev.roads, ...generated] } : prev
    );
    setSelectedRoadCats((prev) =>
      prev.local ? prev : { ...prev, local: true }
    );
    toast.success(
      `Berhasil membuat ${generated.length} ruas jalan pada segmen kabel yang kosong.`
    );
  }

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

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:h-[calc(100vh-140px)] lg:grid-cols-12">
        {showExportSidebar && (
          <div className="min-h-0 space-y-4 lg:col-span-6 lg:h-full lg:overflow-y-auto lg:pr-2">
            {/* Upload & Filter Bar */}
            <div className="space-y-2.5 border-b pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="file"
                  accept=".kml,.kmz"
                  disabled={parsingKml}
                  onChange={(e) => handleKmlUpload(e.target.files?.[0] ?? null)}
                  className="min-w-[180px] flex-1"
                />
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
                  <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder="Radius Buffer" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="150">Buffer: 150 m</SelectItem>
                    <SelectItem value="300">Buffer: 300 m</SelectItem>
                    <SelectItem value="500">Buffer: 500 m</SelectItem>
                    <SelectItem value="1000">Buffer: 1.000 m</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  onClick={handleExportCad}
                  disabled={!kmlData || exportingCad}
                >
                  {exportingCad ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  Export {exportFormat.toUpperCase()}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium hover:bg-muted/50">
                  <Checkbox
                    id="fetch-roads"
                    checked={fetchRoads}
                    onCheckedChange={(v) => setFetchRoads(Boolean(v))}
                  />
                  <span>Jalan Otomatis</span>
                </label>

                <button
                  type="button"
                  disabled={!viewportBounds || loadingRoads}
                  onClick={() => {
                    if (viewportBounds) {
                      setCustomBox(null);
                      void fetchRoadsForBounds(viewportBounds, "Area Peta Saat Ini");
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium transition-colors hover:bg-muted/50 disabled:opacity-50"
                >
                  <Scan className="h-3.5 w-3.5" />
                  Ambil Jalan Area Peta
                </button>

                <button
                  type="button"
                  disabled={loadingRoads}
                  onClick={() => setDrawBoxMode((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    drawBoxMode
                      ? "border-primary bg-primary text-primary-foreground"
                      : "bg-background hover:bg-muted/50"
                  }`}
                >
                  <SquareDashedMousePointer className="h-3.5 w-3.5" />
                  {drawBoxMode ? "Drag Kotak di Peta..." : "Gambar Kotak Area"}
                </button>

                <button
                  type="button"
                  disabled={!kmlData || loadingRoads}
                  onClick={handleGenerateMissingCorridorRoads}
                  className="inline-flex items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs font-medium transition-colors hover:bg-muted/50 disabled:opacity-50"
                  title="Otomatis buat ruas jalan pada segmen kabel KML yang belum terdeteksi jalan OSM di sekitarnya"
                >
                  <Route className="h-3.5 w-3.5" />
                  Buat Jalan Segmen Kosong
                </button>

                {customBox && (
                  <button
                    type="button"
                    onClick={() => setCustomBox(null)}
                    className="inline-flex items-center gap-1 rounded-full border border-destructive/40 bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive hover:bg-destructive/15"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Kotak
                  </button>
                )}

                {(parsingKml || loadingRoads) && (
                  <span className="inline-flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {parsingKml ? "Membaca KML..." : "Mengambil jalan..."}
                  </span>
                )}
              </div>
            </div>

            {focusedFeature && (
              <div className="rounded-xl bg-muted/30 p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge className="text-[10px]">Terpilih</Badge>
                    <span className="font-semibold">{focusedFeature.name}</span>
                  </div>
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
                  <div className="mt-2 whitespace-pre-line rounded-lg border bg-muted/20 p-2 text-xs">
                    {focusedFeature.description}
                  </div>
                ) : null}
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

            {!kmlData ? (
              <div className="rounded-xl border border-dashed bg-muted/20 p-8 text-center text-sm text-muted-foreground">
                Unggah file <strong>.kml</strong> atau <strong>.kmz</strong> di atas untuk melihat daftar layer, mengatur simbol CAD, dan mengekspor ke <strong>.dxf</strong> / <strong>.dwg</strong>.
              </div>
            ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Layers className="h-4 w-4 text-primary" />
                    Layer, Simbol &amp; Export CAD
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Hanya item yang dicentang yang akan masuk ke file CAD.
                  </p>
                </div>
              </div>
              <div className="space-y-2.5">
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
                        className="h-8 text-xs"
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
                        compact
                        value={Number(roadColor) || 7}
                        onChange={(col) => setRoadColor(String(col))}
                      />
                      <Select value={roadLineType} onValueChange={(v) => setRoadLineType(String(v || "CONTINUOUS"))}>
                        <SelectTrigger className="h-8 text-xs">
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
                                compact
                                value={grp.currentSymbol}
                                colorHex={ACI_TO_HEX[grp.currentColor] ?? "#ef4444"}
                                onChange={(sym) =>
                                  applyComponentGroupPatch(grp.items, { symbol: sym })
                                }
                              />
                            </div>
                            <div className="col-span-2">
                              <CadColorPickerButton
                                compact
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
                                className="col-span-2 h-8 text-xs"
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
                                className="col-span-2 h-8 text-xs"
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
                                compact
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
                                compact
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
                              className="h-8 text-xs"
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
                              className="h-8 text-xs"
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
                          className="h-8 text-xs"
                        />
                        <Input
                          value={kopSto}
                          onChange={(e) => setKopSto(e.target.value)}
                          placeholder="Daerah STO (mis. PANTON LABU)"
                          className="h-8 text-xs"
                        />
                        <Input
                          value={kopSkala}
                          onChange={(e) => setKopSkala(e.target.value)}
                          placeholder="Skala (1:1000)"
                          className="h-8 text-xs"
                        />
                        <Input
                          value={kopJudul}
                          onChange={(e) => setKopJudul(e.target.value)}
                          placeholder="Judul Kop (opsional)"
                          className="h-8 text-xs"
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
                          className="col-span-2 h-8 text-xs"
                        />
                        <Input
                          value={kopOfficerRegional}
                          onChange={(e) => setKopOfficerRegional(e.target.value)}
                          placeholder="Regional"
                          className="h-8 text-xs"
                        />
                        <Input
                          value={kopOfficerNik}
                          onChange={(e) => setKopOfficerNik(e.target.value)}
                          placeholder="NIK Officer"
                          className="h-8 text-xs"
                        />
                        <Input
                          value={kopOfficerName}
                          onChange={(e) => setKopOfficerName(e.target.value)}
                          placeholder="Nama Officer"
                          className="col-span-2 h-8 text-xs"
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
                          className="col-span-2 h-8 text-xs"
                        />
                        <Input
                          value={kopMengetahuiCompany}
                          onChange={(e) => setKopMengetahuiCompany(e.target.value)}
                          placeholder="Perusahaan"
                          className="col-span-2 h-8 text-xs"
                        />
                        <Input
                          value={kopMgrRole}
                          onChange={(e) => setKopMgrRole(e.target.value)}
                          placeholder="Jabatan Manager"
                          className="col-span-2 h-8 text-xs"
                        />
                        <Input
                          value={kopMgrName}
                          onChange={(e) => setKopMgrName(e.target.value)}
                          placeholder="Nama Manager"
                          className="h-8 text-xs"
                        />
                        <Input
                          value={kopMgrNik}
                          onChange={(e) => setKopMgrNik(e.target.value)}
                          placeholder="NIK Manager"
                          className="h-8 text-xs"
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
                        <SelectTrigger className="h-8 text-xs">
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
                                  className="col-span-5 h-8 text-xs"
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
                                  size="icon-sm"
                                  variant="ghost"
                                  className="col-span-1 text-destructive"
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
              </div>
            </div>
            )}
          </div>
        )}

        {/* Right Pane: Peta Interaktif Full-Bleed */}
        <div
          className={`relative h-[520px] min-h-0 overflow-hidden rounded-2xl border bg-muted/20 lg:h-full ${
            showExportSidebar ? "lg:col-span-6" : "lg:col-span-12"
          }`}
        >
          <div className="pointer-events-none absolute top-3 right-3 left-3 z-[450] flex items-center justify-between gap-2">
            <Button
              type="button"
              size="icon"
              variant="secondary"
              onClick={() => setShowExportSidebar((p) => !p)}
              title={
                showExportSidebar
                  ? "Perlebar peta (sembunyikan panel kiri)"
                  : "Tampilkan panel kontrol & layer"
              }
              className="pointer-events-auto h-9 w-9 rounded-xl border bg-background/95 shadow-sm backdrop-blur-sm"
            >
              {showExportSidebar ? (
                <PanelRightOpen className="h-4 w-4" />
              ) : (
                <PanelRightClose className="h-4 w-4" />
              )}
            </Button>

            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border bg-background/95 p-1 shadow-sm backdrop-blur-sm">
              <span className="hidden px-2 text-xs font-medium text-muted-foreground sm:inline">
                {visibleFeatures.length} objek · {visibleRoads.length} jalan
              </span>
              <Button
                type="button"
                size="sm"
                variant={showMapLabels ? "default" : "ghost"}
                onClick={() => setShowMapLabels((p) => !p)}
                className="h-7 rounded-lg px-2 text-xs"
              >
                <Tag className="mr-1 h-3 w-3" />
                {showMapLabels ? "Label ON" : "Label OFF"}
              </Button>
              <Select
                value={mapMode}
                onValueChange={(v) => setMapMode(v as MapStyleMode)}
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
            className="h-full min-h-[520px] rounded-none border-0"
          />
        </div>
      </div>

      {/* Pop-up Detail Loading KML & Jaringan Jalan */}
      <Dialog
        open={kmlLoadModal.open}
        onOpenChange={(nextOpen) => {
          if (!parsingKml && !loadingRoads) {
            setKmlLoadModal((prev) => ({ ...prev, open: nextOpen }));
          }
        }}
      >
        <DialogContent className="w-[calc(100vw-2rem)] overflow-hidden sm:max-w-xl">
          <DialogHeader className="min-w-0 pr-8">
            <DialogTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
              <span className="flex items-center gap-2">
                {(parsingKml || loadingRoads) && (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                )}
                <span>{kmlLoadModal.title}</span>
              </span>
              <Badge variant="secondary" className="font-mono text-[11px] tabular-nums">
                {kmlLoadModal.elapsedSec.toFixed(1)} dtk
              </Badge>
            </DialogTitle>
            <DialogDescription className="break-all text-xs">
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
