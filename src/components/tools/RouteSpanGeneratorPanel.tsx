"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FolderTree,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Route,
  SlidersHorizontal,
  Table2,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  ACI_TO_HEX,
  CadSymbolPickerButton,
} from "@/components/tools/CadStylePickers";
import { GoogleEarthSymbolPicker } from "@/components/tools/GoogleEarthSymbolPicker";
import { KmlLayerTree } from "@/components/tools/KmlLayerTree";
import type { MapStyleMode } from "@/components/tools/KmlPreviewMap";
import {
  DEFAULT_GOOGLE_EARTH_SYMBOL,
  GOOGLE_EARTH_SYMBOLS,
  getGoogleEarthSymbol,
} from "@/lib/google-earth-symbols";
import {
  buildDefaultSpanConfigs,
  calcRouteLengthMeters,
  exportGeneratedPointsToXlsx,
  generatedToKmlBundle,
  generatePointsAndSegmentsFromSpans,
  haversineDistanceMeters,
  recalcSpanTimelineFromLengths,
  type GeneratedSpanPoint,
  type PointDistributionMode,
  type SpanDivisionMode,
  type SpanRuleConfig,
  type SpanSegmentLine,
} from "@/lib/route-span-generator";
import type { KmlFeature, KmlParseResult } from "@/types/cad";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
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

const KmlPreviewMap = dynamic(() => import("@/components/tools/KmlPreviewMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[480px] w-full items-center justify-center rounded-md border bg-muted/40 text-sm text-muted-foreground">
      Memuat peta preview...
    </div>
  ),
});

interface RouteSpanGeneratorPanelProps {
  sharedKmlData?: KmlParseResult | null;
  sharedKmlFileName?: string;
  onSendToKmlToDwg?: (payload: {
    fileName: string;
    data: KmlParseResult;
    featureSymbols: Record<string, string>;
    featureColors: Record<string, number>;
    layerSymbols: Record<string, string>;
    layerColors: Record<string, number>;
  }) => void;
}

export function RouteSpanGeneratorPanel({
  sharedKmlData,
  sharedKmlFileName = "hasil-span",
  onSendToKmlToDwg,
}: RouteSpanGeneratorPanelProps) {
  // Route source state
  const [sourceMode, setSourceMode] = useState<"kml" | "manual">("kml");
  const [localKmlData, setLocalKmlData] = useState<KmlParseResult | null>(null);
  const [customFileName, setCustomFileName] = useState<string | null>(null);
  const [parsingKml, setParsingKml] = useState(false);
  const [selectedRouteId, setSelectedRouteId] = useState<string>("__first__");

  // Manual 2-point fallback state
  const [manualStartLat, setManualStartLat] = useState("-6.890120");
  const [manualStartLon, setManualStartLon] = useState("110.635000");
  const [manualEndLat, setManualEndLat] = useState("-6.894620");
  const [manualEndLon, setManualEndLon] = useState("110.639500");

  // Span rules
  const [spanDivisionMode, setSpanDivisionMode] =
    useState<SpanDivisionMode>("by-count");
  const [spanCount, setSpanCount] = useState("3");
  const [fixedSpanLengthM, setFixedSpanLengthM] = useState("500");
  const [spanGapM, setSpanGapM] = useState("0");
  const [spanPrefix, setSpanPrefix] = useState("Span");
  const [spans, setSpans] = useState<SpanRuleConfig[]>([]);
  const [hasCustomSpans, setHasCustomSpans] = useState(false);

  // Right sidebar & collapsible sections (consistent with KML -> DWG workbench)
  const [showRightSidebar, setShowRightSidebar] = useState(true);
  const [leftView, setLeftView] = useState<"map" | "table">("map");
  const [sidebarOpen, setSidebarOpen] = useState({
    span: true,
    points: true,
    perSpan: false,
    layers: false,
    export: true,
  });

  // Point rules
  const [pointMode, setPointMode] =
    useState<PointDistributionMode>("by-interval");
  const [pointIntervalM, setPointIntervalM] = useState("100");
  const [pointsPerSpan, setPointsPerSpan] = useState("5");
  const [includeStartPoint, setIncludeStartPoint] = useState(true);
  const [includeEndPoint, setIncludeEndPoint] = useState(true);
  const [includeSpanSegments, setIncludeSpanSegments] = useState(true);
  const [pointNamePrefix, setPointNamePrefix] = useState("T");
  const [useUniformGeSymbol, setUseUniformGeSymbol] = useState(false);
  const [globalGeSymbolId, setGlobalGeSymbolId] = useState(
    DEFAULT_GOOGLE_EARTH_SYMBOL.id
  );

  // Generated output state
  const [generatedPoints, setGeneratedPoints] = useState<GeneratedSpanPoint[]>([]);
  const [generatedSegments, setGeneratedSegments] = useState<SpanSegmentLine[]>([]);
  const [selectedFeatureIds, setSelectedFeatureIds] = useState<
    Record<string, boolean>
  >({});
  const [focusedFeature, setFocusedFeature] = useState<KmlFeature | null>(null);

  // Table & map view controls
  const [mapMode, setMapMode] = useState<MapStyleMode>("google-hybrid");
  const [showMapLabels, setShowMapLabels] = useState(true);
  const [filterSpanLayer, setFilterSpanLayer] = useState<string>("ALL");
  const [searchPointQuery, setSearchPointQuery] = useState("");
  const [bulkGeSymbolId, setBulkGeSymbolId] = useState(
    DEFAULT_GOOGLE_EARTH_SYMBOL.id
  );

  // Export state
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportingKml, setExportingKml] = useState(false);
  const [exportingCad, setExportingCad] = useState(false);
  const [cadExportFormat, setCadExportFormat] = useState<"dwg" | "dxf">("dwg");

  const activeKmlSource = localKmlData ?? sharedKmlData ?? null;

  const routeFileName =
    customFileName ??
    (!localKmlData && sharedKmlData && sharedKmlFileName
      ? `${sharedKmlFileName}-span`
      : "rute-span");

  // Extract selectable route options from active KML
  const routeCandidates = useMemo(() => {
    const list: Array<{
      id: string;
      label: string;
      coords: [number, number][];
      lengthM: number;
      feature: KmlFeature;
    }> = [];
    if (!activeKmlSource) return list;

    const lineFeatures = activeKmlSource.features.filter(
      (f) => f.type === "LineString" && f.coordinates.length >= 2
    );
    for (const f of lineFeatures) {
      const len = calcRouteLengthMeters(f.coordinates);
      list.push({
        id: f.id,
        label: `${f.name || "Jalur"} [${f.layer}] (${len.toFixed(1)} m)`,
        coords: f.coordinates,
        lengthM: len,
        feature: f,
      });
    }

    if (lineFeatures.length > 1) {
      const mergedCoords = lineFeatures.flatMap((f) => f.coordinates);
      const len = calcRouteLengthMeters(mergedCoords);
      list.push({
        id: "__merge_lines__",
        label: `Gabungkan Semua Jalur LineString (${lineFeatures.length} jalur, ${len.toFixed(1)} m)`,
        coords: mergedCoords,
        lengthM: len,
        feature: {
          id: "merged-route",
          name: "Gabungan Jalur KML",
          description: `${lineFeatures.length} segmen`,
          layer: "Rute Gabungan",
          type: "LineString",
          coordinates: mergedCoords,
        },
      });
    }

    const pointFeatures = activeKmlSource.features.filter(
      (f) => f.type === "Point" && f.coordinates.length > 0
    );
    if (pointFeatures.length >= 2) {
      const ptCoords = pointFeatures.map((p) => p.coordinates[0]);
      const len = calcRouteLengthMeters(ptCoords);
      list.push({
        id: "__connect_points__",
        label: `Hubungkan ${pointFeatures.length} Titik KML Berurutan (${len.toFixed(1)} m)`,
        coords: ptCoords,
        lengthM: len,
        feature: {
          id: "connected-points-route",
          name: "Rute dari Titik KML",
          description: `${pointFeatures.length} titik`,
          layer: "Rute Titik",
          type: "LineString",
          coordinates: ptCoords,
        },
      });
    }

    return list;
  }, [activeKmlSource]);

  const activeRoute = useMemo(() => {
    if (sourceMode === "manual") {
      const sLat = Number(manualStartLat);
      const sLon = Number(manualStartLon);
      const eLat = Number(manualEndLat);
      const eLon = Number(manualEndLon);
      if (
        !Number.isFinite(sLat) ||
        !Number.isFinite(sLon) ||
        !Number.isFinite(eLat) ||
        !Number.isFinite(eLon)
      ) {
        return null;
      }
      const coords: [number, number][] = [
        [sLat, sLon],
        [eLat, eLon],
      ];
      const len = haversineDistanceMeters(coords[0], coords[1]);
      return {
        id: "__manual__",
        label: `Jalur Manual (${len.toFixed(1)} m)`,
        coords,
        lengthM: len,
        feature: {
          id: "manual-route",
          name: "Jalur Manual",
          description: "",
          layer: "Rute Manual",
          type: "LineString" as const,
          coordinates: coords,
        },
      };
    }

    if (routeCandidates.length === 0) return null;
    if (selectedRouteId === "__first__") return routeCandidates[0];
    return (
      routeCandidates.find((r) => r.id === selectedRouteId) ?? routeCandidates[0]
    );
  }, [
    sourceMode,
    manualStartLat,
    manualStartLon,
    manualEndLat,
    manualEndLon,
    routeCandidates,
    selectedRouteId,
  ]);

  const totalRouteM = activeRoute?.lengthM ?? 0;

  // Rebuild default span rows whenever route or span top-level rules change
  function handleRecalcSpans(overrideMode?: SpanDivisionMode) {
    const len = totalRouteM > 0 ? totalRouteM : 1000;
    const mode = overrideMode ?? spanDivisionMode;
    const next = buildDefaultSpanConfigs({
      totalRouteM: len,
      spanDivisionMode: mode,
      spanCount: Number(spanCount) || 1,
      fixedSpanLengthM: Number(fixedSpanLengthM) || 500,
      spanGapM: Number(spanGapM) || 0,
      spanPrefix,
      defaultGeSymbolId: useUniformGeSymbol ? globalGeSymbolId : undefined,
    });
    setHasCustomSpans(false);
    setSpans(next);
  }

  const effectiveSpans = useMemo<SpanRuleConfig[]>(() => {
    if (spans.length > 0 && (spanDivisionMode === "manual" || hasCustomSpans)) {
      return totalRouteM > 0
        ? recalcSpanTimelineFromLengths(spans, totalRouteM)
        : spans;
    }
    const len = totalRouteM > 0 ? totalRouteM : 1000;
    return buildDefaultSpanConfigs({
      totalRouteM: len,
      spanDivisionMode,
      spanCount: Number(spanCount) || 1,
      fixedSpanLengthM: Number(fixedSpanLengthM) || 500,
      spanGapM: Number(spanGapM) || 0,
      spanPrefix,
      defaultGeSymbolId: useUniformGeSymbol ? globalGeSymbolId : undefined,
    });
  }, [
    spans,
    spanDivisionMode,
    hasCustomSpans,
    totalRouteM,
    spanCount,
    fixedSpanLengthM,
    spanGapM,
    spanPrefix,
    useUniformGeSymbol,
    globalGeSymbolId,
  ]);

  async function handleUploadRouteKml(file: File | null) {
    if (!file) return;
    setParsingKml(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("fetchRoads", "false");
      const res = await fetch("/api/cad/parse-kml", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as KmlParseResult & { error?: string };
      if (!res.ok) throw new Error(data.error || "Gagal membaca KML/KMZ.");
      setLocalKmlData(data);
      setCustomFileName(
        `${file.name.replace(/\.(kml|kmz)$/i, "") || "rute"}-span`
      );
      setSelectedRouteId("__first__");
      setHasCustomSpans(false);
      setSpans([]);
      setGeneratedPoints([]);
      setGeneratedSegments([]);
      toast.success(
        `Berhasil memuat ${data.features.length} objek dari ${file.name}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat KML/KMZ.");
    } finally {
      setParsingKml(false);
    }
  }

  function handleGenerate() {
    if (!activeRoute || activeRoute.coords.length < 2 || activeRoute.lengthM < 1) {
      toast.error("Pilih jalur rute KML atau masukkan koordinat awal & akhir yang valid.");
      return;
    }

    const syncedSpans = recalcSpanTimelineFromLengths(
      effectiveSpans,
      activeRoute.lengthM
    );
    setSpans(syncedSpans);

    const { points, segments } = generatePointsAndSegmentsFromSpans({
      coords: activeRoute.coords,
      spans: syncedSpans,
      pointMode,
      pointIntervalM: Number(pointIntervalM) || 100,
      pointsPerSpan: Number(pointsPerSpan) || 5,
      includeStartPoint,
      includeEndPoint,
      includeSpanSegments,
      pointNamePrefix,
      useUniformGeSymbol,
      globalGeSymbolId,
    });

    if (points.length === 0) {
      toast.warning("Tidak ada titik yang dihasilkan. Periksa panjang span & jarak titik.");
      return;
    }

    setGeneratedPoints(points);
    setGeneratedSegments(segments);
    setFilterSpanLayer("ALL");

    const bundle = generatedToKmlBundle(points, segments, activeRoute.feature);
    const nextSel: Record<string, boolean> = {};
    for (const f of bundle.features) {
      nextSel[f.id] = true;
    }
    setSelectedFeatureIds(nextSel);
    setFocusedFeature(null);
    setSidebarOpen((prev) => ({ ...prev, layers: true }));
    toast.success(
      `Berhasil generate ${points.length} titik pada ${syncedSpans.length} layer Span!`
    );
  }

  function updateSpanField(idx: number, patch: Partial<SpanRuleConfig>) {
    setHasCustomSpans(true);
    setSpans((prev) => {
      const base =
        prev.length > 0 && (spanDivisionMode === "manual" || hasCustomSpans)
          ? prev
          : effectiveSpans;
      const updated = base.map((s, i) => (i === idx ? { ...s, ...patch } : s));
      return totalRouteM > 0
        ? recalcSpanTimelineFromLengths(updated, totalRouteM)
        : updated;
    });
  }

  function handleAddManualSpan() {
    setHasCustomSpans(true);
    setSpans((prev) => {
      const base =
        prev.length > 0 && (spanDivisionMode === "manual" || hasCustomSpans)
          ? prev
          : effectiveSpans;
      const nextIdx = base.length + 1;
      const cleanPrefix = spanPrefix.trim() || "Span";
      const sym = getGoogleEarthSymbol(
        GOOGLE_EARTH_SYMBOLS[base.length % GOOGLE_EARTH_SYMBOLS.length].id
      );
      const nextList = [
        ...base,
        {
          id: `span-${Date.now()}-${nextIdx}`,
          index: nextIdx,
          layerName: `${cleanPrefix} ${nextIdx}`,
          startM: 0,
          endM: 0,
          lengthM: Number(fixedSpanLengthM) || 300,
          gapAfterM: Number(spanGapM) || 0,
          defaultGeSymbolId: sym.id,
          colorHex: sym.hexColor,
          aciColor: sym.aciColor,
        },
      ];
      return totalRouteM > 0
        ? recalcSpanTimelineFromLengths(nextList, totalRouteM)
        : nextList;
    });
  }

  function handleRemoveSpan(idx: number) {
    setHasCustomSpans(true);
    setSpans((prev) => {
      const base =
        prev.length > 0 && (spanDivisionMode === "manual" || hasCustomSpans)
          ? prev
          : effectiveSpans;
      if (base.length <= 1) return base;
      const filtered = base.filter((_, i) => i !== idx);
      return totalRouteM > 0
        ? recalcSpanTimelineFromLengths(filtered, totalRouteM)
        : filtered;
    });
  }

  function updatePoint(id: string, patch: Partial<GeneratedSpanPoint>) {
    setGeneratedPoints((prev) =>
      prev.map((pt) => {
        if (pt.id !== id) return pt;
        const next = { ...pt, ...patch };
        if (patch.geSymbolId) {
          const sym = getGoogleEarthSymbol(patch.geSymbolId);
          next.colorHex = sym.hexColor;
          next.aciColor = sym.aciColor;
          if (!patch.cadSymbol) {
            next.cadSymbol = sym.defaultCadSymbol;
          }
          next.description = `Layer: ${next.layerName}\nStation: ${next.stationM.toFixed(2)} m\nJarak dlm Span: ${next.distanceInSpanM.toFixed(2)} m\nSimbol: ${sym.label}`;
        }
        return next;
      })
    );
  }

  function handleApplyGeSymbolToSpan(layerName: string, geSymbolId: string) {
    const sym = getGoogleEarthSymbol(geSymbolId);
    setGeneratedPoints((prev) =>
      prev.map((pt) =>
        pt.layerName === layerName
          ? {
              ...pt,
              geSymbolId: sym.id,
              cadSymbol: sym.defaultCadSymbol,
              colorHex: sym.hexColor,
              aciColor: sym.aciColor,
              description: `Layer: ${pt.layerName}\nStation: ${pt.stationM.toFixed(2)} m\nJarak dlm Span: ${pt.distanceInSpanM.toFixed(2)} m\nSimbol: ${sym.label}`,
            }
          : pt
      )
    );
    toast.success(`Simbol ${sym.label} diterapkan ke semua titik di ${layerName}.`);
  }

  const filteredPoints = useMemo(() => {
    const q = searchPointQuery.trim().toLowerCase();
    return generatedPoints.filter((pt) => {
      if (filterSpanLayer !== "ALL" && pt.layerName !== filterSpanLayer) {
        return false;
      }
      if (
        q &&
        !pt.name.toLowerCase().includes(q) &&
        !pt.layerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [generatedPoints, filterSpanLayer, searchPointQuery]);

  function handleApplyBulkSymbol() {
    const sym = getGoogleEarthSymbol(bulkGeSymbolId);
    const targetIds = new Set(filteredPoints.map((p) => p.id));
    setGeneratedPoints((prev) =>
      prev.map((pt) =>
        targetIds.has(pt.id)
          ? {
              ...pt,
              geSymbolId: sym.id,
              cadSymbol: sym.defaultCadSymbol,
              colorHex: sym.hexColor,
              aciColor: sym.aciColor,
              description: `Layer: ${pt.layerName}\nStation: ${pt.stationM.toFixed(2)} m\nJarak dlm Span: ${pt.distanceInSpanM.toFixed(2)} m\nSimbol: ${sym.label}`,
            }
          : pt
      )
    );
    toast.success(
      `Simbol "${sym.label}" diterapkan ke ${targetIds.size} titik terfilter.`
    );
  }

  const kmlBundle = useMemo(
    () =>
      generatedToKmlBundle(
        generatedPoints,
        generatedSegments,
        activeRoute?.feature ?? null
      ),
    [generatedPoints, generatedSegments, activeRoute]
  );

  const visibleFeatures = useMemo(() => {
    if (kmlBundle.features.length === 0 && activeRoute) {
      return [activeRoute.feature];
    }
    return kmlBundle.features.filter((f) => selectedFeatureIds[f.id] !== false);
  }, [kmlBundle.features, selectedFeatureIds, activeRoute]);

  const mapBounds = useMemo(() => {
    if (kmlBundle.bounds) return kmlBundle.bounds;
    if (activeRoute && activeRoute.coords.length > 0) {
      const lats = activeRoute.coords.map((c) => c[0]);
      const lons = activeRoute.coords.map((c) => c[1]);
      return [
        Math.min(...lats),
        Math.min(...lons),
        Math.max(...lats),
        Math.max(...lons),
      ] as [number, number, number, number];
    }
    return activeKmlSource?.bounds ?? null;
  }, [kmlBundle.bounds, activeRoute, activeKmlSource]);

  function handleToggleFeatureIds(ids: string[], checked: boolean) {
    setSelectedFeatureIds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = checked;
      return next;
    });
  }

  async function handleExportExcel() {
    if (generatedPoints.length === 0) {
      toast.error("Generate titik terlebih dahulu sebelum mengekspor Excel.");
      return;
    }
    setExportingXlsx(true);
    try {
      await exportGeneratedPointsToXlsx(generatedPoints, routeFileName);
      toast.success(
        `Berhasil mengekspor ${generatedPoints.length} koordinat ke Excel (.xlsx).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal ekspor Excel.");
    } finally {
      setExportingXlsx(false);
    }
  }

  async function handleExportKml() {
    const exportFeats = visibleFeatures.filter(
      (f) => f.id !== `base-${activeRoute?.feature.id}`
    );
    const finalFeats = exportFeats.length > 0 ? exportFeats : kmlBundle.features;
    if (finalFeats.length === 0) {
      toast.error("Belum ada titik/span untuk diekspor ke KML.");
      return;
    }

    setExportingKml(true);
    const cleanName = routeFileName.trim().replace(/[^a-zA-Z0-9_-]/g, "_") || "rute-span";
    try {
      const res = await fetch("/api/cad/export-kml", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: cleanName,
          docName: cleanName,
          features: finalFeats,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Gagal mengekspor KML.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${cleanName}.kml`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(
        `Berhasil ekspor ${finalFeats.length} item (dikelompokkan per layer Span) ke ${cleanName}.kml.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal ekspor KML.");
    } finally {
      setExportingKml(false);
    }
  }

  function buildCadSymbolAndColorMaps() {
    const featureSymbols: Record<string, string> = {};
    const featureColors: Record<string, number> = {};
    const layerSymbols: Record<string, string> = {};
    const layerColors: Record<string, number> = {};

    for (const sp of effectiveSpans) {
      layerSymbols[sp.layerName] = getGoogleEarthSymbol(sp.defaultGeSymbolId).defaultCadSymbol;
      layerColors[sp.layerName] = sp.aciColor;
    }
    for (const pt of generatedPoints) {
      featureSymbols[pt.id] = pt.cadSymbol;
      featureColors[pt.id] = pt.aciColor;
    }
    for (const seg of generatedSegments) {
      featureSymbols[seg.id] = "LINE_CONTINUOUS";
      featureColors[seg.id] = seg.aciColor;
    }
    return { featureSymbols, featureColors, layerSymbols, layerColors };
  }

  async function handleExportCadDirect() {
    if (generatedPoints.length === 0) {
      toast.error("Generate titik & span terlebih dahulu.");
      return;
    }
    setExportingCad(true);
    const cleanName = routeFileName.trim().replace(/[^a-zA-Z0-9_-]/g, "_") || "rute-span";
    const { featureSymbols, featureColors, layerSymbols, layerColors } =
      buildCadSymbolAndColorMaps();
    try {
      const res = await fetch("/api/cad/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: cleanName,
          features: visibleFeatures,
          roads: [],
          options: {
            includeCoordLabels: true,
            includePointNames: true,
            includePointCoords: true,
            includeDescLabels: false,
            includeRoadLabels: false,
            includeFrame: false,
            symbolScale: 1,
            labelTextSize: 1.4,
            layerSymbols,
            layerColors,
            featureSymbols,
            featureColors,
            format: cadExportFormat,
          },
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as { error?: string };
        throw new Error(err.error || "Gagal mengekspor CAD.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${cleanName}.${cadExportFormat}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(
        `Berhasil ekspor layer per Span ke ${cleanName}.${cadExportFormat}.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal ekspor CAD.");
    } finally {
      setExportingCad(false);
    }
  }

  function handleSendToConverterTab() {
    if (!onSendToKmlToDwg || generatedPoints.length === 0) return;
    const { featureSymbols, featureColors, layerSymbols, layerColors } =
      buildCadSymbolAndColorMaps();
    onSendToKmlToDwg({
      fileName: routeFileName || "hasil-span",
      data: {
        features: kmlBundle.features,
        layers: kmlBundle.layers,
        tree: kmlBundle.tree,
        bounds: mapBounds,
        roads: activeKmlSource?.roads ?? [],
      },
      featureSymbols,
      featureColors,
      layerSymbols,
      layerColors,
    });
  }

  const distinctSpanLayers = useMemo(
    () => Array.from(new Set(generatedPoints.map((p) => p.layerName))),
    [generatedPoints]
  );

  const activeFocusedPoint = useMemo(() => {
    if (!focusedFeature) return null;
    return generatedPoints.find((p) => p.id === focusedFeature.id) ?? null;
  }, [focusedFeature, generatedPoints]);

  const syncedFocusedFeature = useMemo(() => {
    if (!focusedFeature) return null;
    return (
      kmlBundle.features.find((f) => f.id === focusedFeature.id) ??
      focusedFeature
    );
  }, [focusedFeature, kmlBundle.features]);

  return (
    <div className="space-y-4">
      {/* Step 1: Bar Ringkas Sumber Jalur / Rute */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Route className="h-4 w-4 text-primary" />
                1. Sumber Jalur Rute (.KML / .KMZ atau Koordinat)
              </CardTitle>
              {activeRoute && (
                <Badge variant="secondary" className="text-xs">
                  Panjang: {totalRouteM.toLocaleString("id-ID", { maximumFractionDigits: 2 })} m ({activeRoute.coords.length} simpul)
                </Badge>
              )}
            </div>
            <div className="inline-flex rounded-md border bg-muted/40 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setSourceMode("kml")}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  sourceMode === "kml"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Dari File KML / KMZ
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("manual")}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  sourceMode === "manual"
                    ? "bg-background text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Input Koordinat Manual
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {sourceMode === "kml" ? (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs">Upload File KML / KMZ</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept=".kml,.kmz"
                    disabled={parsingKml}
                    onChange={(e) =>
                      void handleUploadRouteKml(e.target.files?.[0] ?? null)
                    }
                    className="h-9 text-xs"
                  />
                  {parsingKml && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
                </div>
              </div>

              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs">
                  Pilih Jalur Rute ({routeCandidates.length} jalur tersedia)
                </Label>
                {routeCandidates.length > 0 ? (
                  <Select
                    value={activeRoute?.id ?? "__first__"}
                    onValueChange={(v) => {
                      setSelectedRouteId(String(v || "__first__"));
                      setSpans([]);
                    }}
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Pilih jalur rute" />
                    </SelectTrigger>
                    <SelectContent>
                      {routeCandidates.map((r) => (
                        <SelectItem key={r.id} value={r.id} className="text-xs">
                          {r.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex h-9 items-center rounded-md border border-dashed px-3 text-xs text-muted-foreground">
                    Upload file .kml / .kmz di kiri atau beralih ke &quot;Input Koordinat Manual&quot;.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-xs">Lat Awal</Label>
                <Input
                  value={manualStartLat}
                  onChange={(e) => setManualStartLat(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Lon Awal</Label>
                <Input
                  value={manualStartLon}
                  onChange={(e) => setManualStartLon(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Lat Akhir</Label>
                <Input
                  value={manualEndLat}
                  onChange={(e) => setManualEndLat(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Lon Akhir</Label>
                <Input
                  value={manualEndLon}
                  onChange={(e) => setManualEndLon(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Main Workbench: Kiri (Peta / Tabel Titik) + Sidebar Kanan (Pengaturan Span, Layer & Export) */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Area Kiri */}
        <Card className={showRightSidebar ? "lg:col-span-2" : "lg:col-span-3"}>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                {leftView === "map" ? (
                  <MapIcon className="h-4 w-4 text-primary" />
                ) : (
                  <Table2 className="h-4 w-4 text-primary" />
                )}
                {leftView === "map"
                  ? "Preview Peta Titik & Layer Span"
                  : `Daftar & Edit Titik (${filteredPoints.length}/${generatedPoints.length})`}
              </CardTitle>
              <CardDescription>
                {generatedPoints.length > 0
                  ? `Menampilkan ${generatedPoints.length} titik dalam ${distinctSpanLayers.length} layer Span.`
                  : "Atur Span & jarak titik pada panel kanan lalu klik Generate."}
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Switch Peta / Tabel Titik tanpa scroll */}
              <div className="inline-flex rounded-md border bg-muted/40 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setLeftView("map")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
                    leftView === "map"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  Peta
                </button>
                <button
                  type="button"
                  onClick={() => setLeftView("table")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium transition-colors ${
                    leftView === "table"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Tabel Titik ({generatedPoints.length})
                </button>
              </div>

              {leftView === "map" && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant={showMapLabels ? "default" : "outline"}
                    onClick={() => setShowMapLabels((p) => !p)}
                  >
                    <Tag className="mr-1.5 h-3.5 w-3.5" />
                    {showMapLabels ? "Label: ON" : "Label: OFF"}
                  </Button>
                  <Select
                    value={mapMode}
                    onValueChange={(v) => setMapMode(v as MapStyleMode)}
                  >
                    <SelectTrigger className="h-8 w-[155px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="google-hybrid">Google Hybrid</SelectItem>
                      <SelectItem value="google-satellite">Google Satellite</SelectItem>
                      <SelectItem value="google-streets">Google Streets</SelectItem>
                      <SelectItem value="osm">OpenStreetMap</SelectItem>
                      <SelectItem value="carto-dark">Dark Mode</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              )}

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowRightSidebar((p) => !p)}
                title={
                  showRightSidebar
                    ? "Sembunyikan sidebar kanan agar area kerja lebih lebar"
                    : "Tampilkan sidebar pengaturan Span & Export"
                }
              >
                {showRightSidebar ? (
                  <>
                    <PanelRightClose className="mr-1.5 h-3.5 w-3.5" />
                    Perlebar Peta
                  </>
                ) : (
                  <>
                    <PanelRightOpen className="mr-1.5 h-3.5 w-3.5" />
                    Panel Span &amp; Export
                  </>
                )}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-3">
            {leftView === "map" ? (
              <>
                <KmlPreviewMap
                  features={visibleFeatures}
                  roads={[]}
                  bounds={mapBounds}
                  mapMode={mapMode}
                  focusedFeature={syncedFocusedFeature}
                  onSelectFeature={setFocusedFeature}
                  showMapLabels={showMapLabels}
                  includePointNames
                  includePointCoords={false}
                  symbolScale={1}
                  labelTextSize={1.2}
                />

                {syncedFocusedFeature && (
                  <div className="rounded-md border bg-muted/30 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-medium">{syncedFocusedFeature.name}</div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">{syncedFocusedFeature.type}</Badge>
                        <Badge variant="secondary">{syncedFocusedFeature.layer}</Badge>
                      </div>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {syncedFocusedFeature.type === "Point" &&
                        syncedFocusedFeature.coordinates[0] && (
                          <span>
                            Koordinat:{" "}
                            {syncedFocusedFeature.coordinates[0][0].toFixed(6)},{" "}
                            {syncedFocusedFeature.coordinates[0][1].toFixed(6)}
                            {activeFocusedPoint
                              ? ` • Station: ${activeFocusedPoint.stationM.toFixed(1)} m (dlm Span: ${activeFocusedPoint.distanceInSpanM.toFixed(1)} m)`
                              : ""}
                          </span>
                        )}
                    </div>

                    {activeFocusedPoint && (
                      <div className="mt-2.5 grid gap-2 border-t pt-2.5 sm:grid-cols-12 sm:items-end">
                        <div className="space-y-1 sm:col-span-4">
                          <Label className="text-[11px] text-muted-foreground">
                            Nama Titik
                          </Label>
                          <Input
                            value={activeFocusedPoint.name}
                            onChange={(e) =>
                              updatePoint(activeFocusedPoint.id, {
                                name: e.target.value,
                              })
                            }
                            className="h-7 text-xs"
                          />
                        </div>
                        <div className="space-y-1 sm:col-span-4">
                          <Label className="text-[11px] text-muted-foreground">
                            Simbol Google Earth
                          </Label>
                          <GoogleEarthSymbolPicker
                            compact
                            value={activeFocusedPoint.geSymbolId}
                            onChange={(symId) =>
                              updatePoint(activeFocusedPoint.id, {
                                geSymbolId: symId,
                              })
                            }
                          />
                        </div>
                        <div className="space-y-1 sm:col-span-3">
                          <Label className="text-[11px] text-muted-foreground">
                            Simbol CAD
                          </Label>
                          <CadSymbolPickerButton
                            compact
                            value={activeFocusedPoint.cadSymbol}
                            colorHex={
                              ACI_TO_HEX[activeFocusedPoint.aciColor] ??
                              activeFocusedPoint.colorHex
                            }
                            onChange={(cadSym) =>
                              updatePoint(activeFocusedPoint.id, {
                                cadSymbol: cadSym,
                              })
                            }
                          />
                        </div>
                        <div className="flex justify-end sm:col-span-1">
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            className="text-destructive"
                            title="Hapus titik ini"
                            onClick={() => {
                              const delId = activeFocusedPoint.id;
                              setGeneratedPoints((prev) =>
                                prev.filter((p) => p.id !== delId)
                              );
                              setFocusedFeature(null);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : generatedPoints.length === 0 ? (
              <div className="flex h-[480px] flex-col items-center justify-center gap-2 rounded-md border border-dashed bg-muted/20 p-6 text-center text-sm text-muted-foreground">
                <MapPin className="h-7 w-7 opacity-40" />
                <p>Belum ada titik yang di-generate.</p>
                <p className="text-xs">
                  Atur jumlah span, jarak antar span, dan jarak per titik di sidebar kanan, lalu klik <strong>Generate Titik &amp; Span</strong>.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={searchPointQuery}
                      onChange={(e) => setSearchPointQuery(e.target.value)}
                      placeholder="Cari nama titik / layer..."
                      className="h-8 w-44 text-xs"
                    />
                    <Select
                      value={filterSpanLayer}
                      onValueChange={(v) => setFilterSpanLayer(String(v || "ALL"))}
                    >
                      <SelectTrigger className="h-8 w-40 text-xs">
                        <SelectValue placeholder="Filter Span" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ALL" className="text-xs">
                          Semua Span ({generatedPoints.length})
                        </SelectItem>
                        {distinctSpanLayers.map((layer) => (
                          <SelectItem key={layer} value={layer} className="text-xs">
                            {layer}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/20 px-2.5 py-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Set Simbol Massal ({filteredPoints.length}):
                    </span>
                    <div className="w-44">
                      <GoogleEarthSymbolPicker
                        compact
                        value={bulkGeSymbolId}
                        onChange={setBulkGeSymbolId}
                      />
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      onClick={handleApplyBulkSymbol}
                    >
                      Terapkan
                    </Button>
                  </div>
                </div>

                <div className="max-h-[470px] overflow-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10 text-xs">No</TableHead>
                        <TableHead className="w-28 text-xs">Layer</TableHead>
                        <TableHead className="min-w-[160px] text-xs">Nama Titik</TableHead>
                        <TableHead className="w-20 text-right text-xs">Station</TableHead>
                        <TableHead className="min-w-[155px] text-xs">Koordinat</TableHead>
                        <TableHead className="min-w-[175px] text-xs">Simbol Google Earth</TableHead>
                        <TableHead className="min-w-[140px] text-xs">Simbol CAD</TableHead>
                        <TableHead className="w-16 text-right text-xs">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPoints.map((pt, idx) => (
                        <TableRow key={pt.id}>
                          <TableCell className="text-xs text-muted-foreground tabular-nums">
                            {idx + 1}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className="text-[11px]"
                              style={{
                                borderColor: pt.colorHex,
                                color: pt.colorHex === "#f8fafc" ? undefined : pt.colorHex,
                              }}
                            >
                              {pt.layerName}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Input
                              value={pt.name}
                              onChange={(e) =>
                                updatePoint(pt.id, { name: e.target.value })
                              }
                              className="h-7 text-xs"
                            />
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs tabular-nums">
                            {pt.stationM.toFixed(1)} m
                          </TableCell>
                          <TableCell className="font-mono text-[11px] text-muted-foreground">
                            {pt.lat.toFixed(6)}, {pt.lon.toFixed(6)}
                          </TableCell>
                          <TableCell>
                            <GoogleEarthSymbolPicker
                              compact
                              value={pt.geSymbolId}
                              onChange={(symId) =>
                                updatePoint(pt.id, { geSymbolId: symId })
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <CadSymbolPickerButton
                              compact
                              value={pt.cadSymbol}
                              colorHex={ACI_TO_HEX[pt.aciColor] ?? pt.colorHex}
                              onChange={(cadSym) =>
                                updatePoint(pt.id, { cadSymbol: cadSym })
                              }
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                title="Lihat & zoom di peta"
                                onClick={() => {
                                  const f =
                                    kmlBundle.features.find((x) => x.id === pt.id) ??
                                    null;
                                  setFocusedFeature(f);
                                  setLeftView("map");
                                }}
                              >
                                <MapPin className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                className="text-destructive"
                                title="Hapus titik"
                                onClick={() =>
                                  setGeneratedPoints((prev) =>
                                    prev.filter((p) => p.id !== pt.id)
                                  )
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Sidebar Kanan: Pengaturan Span, Titik, Layer per Span & Export */}
        {showRightSidebar && (
          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <SlidersHorizontal className="h-4 w-4 text-primary" />
                  2. Atur Span, Titik &amp; Export
                </CardTitle>
                <CardDescription>
                  Semua pengaturan span, simbol, layer &amp; export dalam 1 panel.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7 shrink-0"
                onClick={() => setShowRightSidebar(false)}
                title="Sembunyikan sidebar kanan"
              >
                <PanelRightClose className="h-4 w-4" />
              </Button>
            </CardHeader>

            <CardContent className="space-y-2.5">
              {/* Block 1: Atur Span & Jarak Antar Span */}
              <Collapsible
                open={sidebarOpen.span}
                onOpenChange={(open) =>
                  setSidebarOpen((p) => ({ ...p, span: open }))
                }
                className="rounded-lg border"
              >
                <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                  <span>Atur Span &amp; Jarak Antar Span</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      sidebarOpen.span ? "rotate-180" : ""
                    }`}
                  />
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-2.5 border-t px-3 py-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Cara Pembagian Span</Label>
                    <Select
                      value={spanDivisionMode}
                      onValueChange={(v) => {
                        const next = v as SpanDivisionMode;
                        setSpanDivisionMode(next);
                        handleRecalcSpans(next);
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="by-count" className="text-xs">
                          Bagi Rata Rute Jadi N Span
                        </SelectItem>
                        <SelectItem value="by-length" className="text-xs">
                          Panjang per Span Tetap (m)
                        </SelectItem>
                        <SelectItem value="manual" className="text-xs">
                          Custom per Span di Daftar
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Jumlah Span</Label>
                      <Input
                        type="number"
                        min={1}
                        max={100}
                        value={spanCount}
                        onChange={(e) => {
                          setSpanCount(e.target.value);
                          setHasCustomSpans(false);
                        }}
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Jarak Antar Span (m)</Label>
                      <Input
                        type="number"
                        min={0}
                        step={5}
                        value={spanGapM}
                        onChange={(e) => {
                          setSpanGapM(e.target.value);
                          setHasCustomSpans(false);
                        }}
                        className="h-8 text-xs tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {spanDivisionMode === "by-length" && (
                      <div className="space-y-1">
                        <Label className="text-[11px]">Panjang / Span (m)</Label>
                        <Input
                          type="number"
                          min={1}
                          step={10}
                          value={fixedSpanLengthM}
                          onChange={(e) => {
                            setFixedSpanLengthM(e.target.value);
                            setHasCustomSpans(false);
                          }}
                          className="h-8 text-xs tabular-nums"
                        />
                      </div>
                    )}
                    <div
                      className={`space-y-1 ${
                        spanDivisionMode !== "by-length" ? "col-span-2" : ""
                      }`}
                    >
                      <Label className="text-[11px]">Prefix Layer Span</Label>
                      <Input
                        value={spanPrefix}
                        onChange={(e) => {
                          setSpanPrefix(e.target.value);
                          setHasCustomSpans(false);
                        }}
                        placeholder="Span"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      <Checkbox
                        id="gen-inc-segments"
                        checked={includeSpanSegments}
                        onCheckedChange={(v) => setIncludeSpanSegments(Boolean(v))}
                      />
                      <Label htmlFor="gen-inc-segments" className="text-[11px] font-normal">
                        Sertakan segmen garis
                      </Label>
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() => handleRecalcSpans()}
                    >
                      Hitung Ulang
                    </Button>
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Block 2: Atur Titik & Simbol Google Earth */}
              <Collapsible
                open={sidebarOpen.points}
                onOpenChange={(open) =>
                  setSidebarOpen((p) => ({ ...p, points: open }))
                }
                className="rounded-lg border"
              >
                <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                  <span>Atur Titik &amp; Simbol Default</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      sidebarOpen.points ? "rotate-180" : ""
                    }`}
                  />
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-2.5 border-t px-3 py-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Mode Penempatan Titik</Label>
                    <Select
                      value={pointMode}
                      onValueChange={(v) => setPointMode(v as PointDistributionMode)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="by-interval" className="text-xs">
                          Jarak per Titik (mis. 100 m)
                        </SelectItem>
                        <SelectItem value="by-count" className="text-xs">
                          Jumlah Titik / Span (rata)
                        </SelectItem>
                        <SelectItem value="count-and-interval" className="text-xs">
                          Jumlah Titik × Jarak Tetap (m)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {(pointMode === "by-interval" ||
                      pointMode === "count-and-interval") && (
                      <div className="space-y-1">
                        <Label className="text-[11px]">Jarak / Titik (m)</Label>
                        <Input
                          type="number"
                          min={1}
                          step={5}
                          value={pointIntervalM}
                          onChange={(e) => setPointIntervalM(e.target.value)}
                          className="h-8 text-xs tabular-nums"
                        />
                      </div>
                    )}

                    {(pointMode === "by-count" ||
                      pointMode === "count-and-interval") && (
                      <div className="space-y-1">
                        <Label className="text-[11px]">Jml Titik / Span</Label>
                        <Input
                          type="number"
                          min={1}
                          max={500}
                          value={pointsPerSpan}
                          onChange={(e) => setPointsPerSpan(e.target.value)}
                          className="h-8 text-xs tabular-nums"
                        />
                      </div>
                    )}

                    <div
                      className={`space-y-1 ${
                        pointMode !== "count-and-interval" ? "" : "col-span-2"
                      }`}
                    >
                      <Label className="text-[11px]">Prefix Nama Titik</Label>
                      <Input
                        value={pointNamePrefix}
                        onChange={(e) => setPointNamePrefix(e.target.value)}
                        placeholder="T / KM"
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px]">Simbol Google Earth Default</Label>
                    <GoogleEarthSymbolPicker
                      compact
                      value={globalGeSymbolId}
                      onChange={setGlobalGeSymbolId}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 pt-0.5">
                    {pointMode === "by-interval" && (
                      <>
                        <div className="flex items-center gap-1.5">
                          <Checkbox
                            id="gen-start-pt"
                            checked={includeStartPoint}
                            onCheckedChange={(v) => setIncludeStartPoint(Boolean(v))}
                          />
                          <Label htmlFor="gen-start-pt" className="text-[11px] font-normal">
                            Titik awal (0 m)
                          </Label>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Checkbox
                            id="gen-end-pt"
                            checked={includeEndPoint}
                            onCheckedChange={(v) => setIncludeEndPoint(Boolean(v))}
                          />
                          <Label htmlFor="gen-end-pt" className="text-[11px] font-normal">
                            Titik akhir
                          </Label>
                        </div>
                      </>
                    )}
                    <div className="col-span-2 flex items-center gap-1.5">
                      <Checkbox
                        id="gen-uniform-sym"
                        checked={useUniformGeSymbol}
                        onCheckedChange={(v) => setUseUniformGeSymbol(Boolean(v))}
                      />
                      <Label htmlFor="gen-uniform-sym" className="text-[11px] font-normal">
                        Pakai 1 simbol global untuk semua Span
                      </Label>
                    </div>
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Tombol Utama Generate */}
              <Button
                type="button"
                className="w-full"
                onClick={handleGenerate}
              >
                <MapPin className="mr-1.5 h-4 w-4" />
                Generate Titik &amp; Span
              </Button>

              {/* Block 3: Detail & Edit Per Span */}
              <Collapsible
                open={sidebarOpen.perSpan}
                onOpenChange={(open) =>
                  setSidebarOpen((p) => ({ ...p, perSpan: open }))
                }
                className="rounded-lg border"
              >
                <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                  <span>Detail Per Span ({effectiveSpans.length} layer)</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      sidebarOpen.perSpan ? "rotate-180" : ""
                    }`}
                  />
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-2 border-t px-2.5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      Atur panjang, jeda &amp; simbol tiap Span
                    </span>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={handleAddManualSpan}
                    >
                      <Plus className="mr-1 h-3 w-3" />
                      Tambah
                    </Button>
                  </div>

                  <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {effectiveSpans.map((sp, idx) => (
                      <div
                        key={sp.id}
                        className="space-y-1.5 rounded-md border bg-muted/15 p-2"
                      >
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
                            #{idx + 1}
                          </Badge>
                          <Input
                            value={sp.layerName}
                            onChange={(e) =>
                              updateSpanField(idx, { layerName: e.target.value })
                            }
                            className="h-6 flex-1 text-xs font-medium"
                          />
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            disabled={effectiveSpans.length <= 1}
                            className="h-6 w-6 text-destructive"
                            onClick={() => handleRemoveSpan(idx)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="space-y-0.5">
                            <Label className="text-[10px] text-muted-foreground">
                              Panjang (m)
                            </Label>
                            <Input
                              type="number"
                              min={0}
                              step={10}
                              value={sp.lengthM}
                              onChange={(e) =>
                                updateSpanField(idx, {
                                  lengthM: Number(e.target.value) || 0,
                                })
                              }
                              className="h-6 text-[11px] tabular-nums"
                            />
                          </div>
                          <div className="space-y-0.5">
                            <Label className="text-[10px] text-muted-foreground">
                              Jeda / Gap (m)
                            </Label>
                            <Input
                              type="number"
                              min={0}
                              step={5}
                              value={sp.gapAfterM}
                              onChange={(e) =>
                                updateSpanField(idx, {
                                  gapAfterM: Number(e.target.value) || 0,
                                })
                              }
                              className="h-6 text-[11px] tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {sp.startM.toFixed(0)}–{sp.endM.toFixed(0)} m
                          </span>
                          <div className="w-40">
                            <GoogleEarthSymbolPicker
                              compact
                              value={sp.defaultGeSymbolId}
                              onChange={(symId) => {
                                const sym = getGoogleEarthSymbol(symId);
                                updateSpanField(idx, {
                                  defaultGeSymbolId: sym.id,
                                  colorHex: sym.hexColor,
                                  aciColor: sym.aciColor,
                                });
                                if (
                                  generatedPoints.some(
                                    (p) => p.layerName === sp.layerName
                                  )
                                ) {
                                  handleApplyGeSymbolToSpan(sp.layerName, sym.id);
                                }
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </CollapsibleContent>
              </Collapsible>

              {/* Block 4: Layer per Span (Folder Tree) */}
              <Collapsible
                open={sidebarOpen.layers}
                onOpenChange={(open) =>
                  setSidebarOpen((p) => ({ ...p, layers: open }))
                }
                className="rounded-lg border"
              >
                <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                  <span className="flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5" />
                    Layer per Span ({distinctSpanLayers.length} folder)
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      sidebarOpen.layers ? "rotate-180" : ""
                    }`}
                  />
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-2 border-t px-2.5 py-2.5">
                  {kmlBundle.tree.length > 0 ? (
                    <>
                      <div className="flex justify-end gap-2 text-xs">
                        <button
                          type="button"
                          className="text-primary hover:underline"
                          onClick={() =>
                            handleToggleFeatureIds(
                              kmlBundle.features.map((f) => f.id),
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
                              kmlBundle.features.map((f) => f.id),
                              false
                            )
                          }
                        >
                          Kosongkan
                        </button>
                      </div>
                      <div className="max-h-56 overflow-y-auto rounded-md border p-1.5">
                        <KmlLayerTree
                          tree={kmlBundle.tree}
                          selectedFeatureIds={selectedFeatureIds}
                          onToggleFeatureIds={handleToggleFeatureIds}
                          onFocusFeature={(fid) => {
                            const f =
                              kmlBundle.features.find((x) => x.id === fid) ??
                              null;
                            setFocusedFeature(f);
                            setLeftView("map");
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="rounded-md border border-dashed p-3 text-center text-xs text-muted-foreground">
                      Klik &quot;Generate Titik &amp; Span&quot; untuk melihat folder layer per Span.
                    </div>
                  )}
                </CollapsibleContent>
              </Collapsible>

              {/* Block 5: Export Excel / KML / DWG */}
              <Collapsible
                open={sidebarOpen.export}
                onOpenChange={(open) =>
                  setSidebarOpen((p) => ({ ...p, export: open }))
                }
                className="rounded-lg border"
              >
                <CollapsibleTrigger className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold uppercase text-muted-foreground hover:bg-muted/40">
                  <span className="flex items-center gap-1.5">
                    <FolderTree className="h-3.5 w-3.5" />
                    Export Excel, KML &amp; DWG
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      sidebarOpen.export ? "rotate-180" : ""
                    }`}
                  />
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-2 border-t px-3 py-2.5">
                  <div className="space-y-1">
                    <Label className="text-[11px]">Nama File Output</Label>
                    <Input
                      value={routeFileName}
                      onChange={(e) => setCustomFileName(e.target.value)}
                      className="h-8 text-xs"
                      placeholder="rute-span"
                    />
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="w-full justify-start"
                    disabled={generatedPoints.length === 0 || exportingXlsx}
                    onClick={handleExportExcel}
                  >
                    {exportingXlsx ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="mr-2 h-3.5 w-3.5 text-emerald-600" />
                    )}
                    Export Excel Koordinat (.xlsx)
                  </Button>

                  <Button
                    type="button"
                    size="sm"
                    className="w-full justify-start"
                    disabled={generatedPoints.length === 0 || exportingKml}
                    onClick={handleExportKml}
                  >
                    {exportingKml ? (
                      <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="mr-2 h-3.5 w-3.5" />
                    )}
                    Export Google Earth (.kml)
                  </Button>

                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="flex-1 justify-start"
                      disabled={generatedPoints.length === 0 || exportingCad}
                      onClick={handleExportCadDirect}
                    >
                      {exportingCad ? (
                        <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="mr-2 h-3.5 w-3.5" />
                      )}
                      Export .{cadExportFormat.toUpperCase()}
                    </Button>
                    <Select
                      value={cadExportFormat}
                      onValueChange={(v) => setCadExportFormat(v as "dwg" | "dxf")}
                    >
                      <SelectTrigger className="h-8 w-20 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="dwg">.DWG</SelectItem>
                        <SelectItem value="dxf">.DXF</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {onSendToKmlToDwg && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="w-full text-xs text-primary"
                      disabled={generatedPoints.length === 0}
                      onClick={handleSendToConverterTab}
                    >
                      Lanjut ke KML → DWG (Jalan OSM &amp; Kop)
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Button>
                  )}
                </CollapsibleContent>
              </Collapsible>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
