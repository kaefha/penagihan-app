import {
  DEFAULT_GOOGLE_EARTH_SYMBOL,
  getGoogleEarthSymbol,
} from "@/lib/google-earth-symbols";
import { buildXlsxWorkbookBuffer, triggerBlobDownload } from "@/lib/spreadsheet-io";
import type { KmlFeature, KmlTreeNode } from "@/types/cad";

export type SpanDivisionMode = "by-count" | "by-length" | "manual";
export type PointDistributionMode = "by-interval" | "by-count" | "count-and-interval";

export interface SpanRuleConfig {
  id: string;
  index: number;
  layerName: string;
  startM: number;
  endM: number;
  lengthM: number;
  gapAfterM: number;
  defaultGeSymbolId: string;
  colorHex: string;
  aciColor: number;
}

export interface GeneratedSpanPoint {
  id: string;
  spanId: string;
  spanIndex: number;
  layerName: string;
  pointOrderInSpan: number;
  globalOrder: number;
  name: string;
  stationM: number;
  distanceInSpanM: number;
  lat: number;
  lon: number;
  geSymbolId: string;
  cadSymbol: string;
  colorHex: string;
  aciColor: number;
  description: string;
}

export interface SpanSegmentLine {
  id: string;
  spanId: string;
  spanIndex: number;
  layerName: string;
  name: string;
  startM: number;
  endM: number;
  lengthM: number;
  colorHex: string;
  aciColor: number;
  coordinates: [number, number][];
}

const SPAN_PALETTE: Array<{ hex: string; aci: number; geId: string }> = [
  { hex: "#eab308", aci: 2, geId: "ge-ylw-pushpin" },
  { hex: "#ef4444", aci: 1, geId: "ge-red-pushpin" },
  { hex: "#3b82f6", aci: 5, geId: "ge-blu-pushpin" },
  { hex: "#22c55e", aci: 3, geId: "ge-grn-pushpin" },
  { hex: "#06b6d4", aci: 4, geId: "ge-ltblu-pushpin" },
  { hex: "#a855f7", aci: 210, geId: "ge-purple-pushpin" },
  { hex: "#ec4899", aci: 230, geId: "ge-pink-pushpin" },
];

export function haversineDistanceMeters(
  p1: [number, number],
  p2: [number, number]
): number {
  const R = 6371000;
  const dLat = ((p2[0] - p1[0]) * Math.PI) / 180;
  const dLon = ((p2[1] - p1[1]) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((p1[0] * Math.PI) / 180) *
      Math.cos((p2[0] * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calcRouteLengthMeters(coords: [number, number][]): number {
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    total += haversineDistanceMeters(coords[i], coords[i + 1]);
  }
  return total;
}

export function buildCumulativeDistances(coords: [number, number][]): number[] {
  const cum: number[] = [0];
  let acc = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    acc += haversineDistanceMeters(coords[i], coords[i + 1]);
    cum.push(acc);
  }
  return cum;
}

export function interpolateOnRoute(
  coords: [number, number][],
  targetDistM: number,
  cum?: number[]
): [number, number] {
  if (coords.length === 0) return [0, 0];
  if (coords.length === 1) return coords[0];
  const dists = cum ?? buildCumulativeDistances(coords);
  const total = dists[dists.length - 1];
  const clamped = Math.max(0, Math.min(total, targetDistM));

  for (let i = 0; i < coords.length - 1; i++) {
    const d0 = dists[i];
    const d1 = dists[i + 1];
    if (clamped <= d1 || i === coords.length - 2) {
      const seg = d1 - d0;
      const ratio = seg > 1e-6 ? Math.max(0, Math.min(1, (clamped - d0) / seg)) : 0;
      return [
        coords[i][0] + (coords[i + 1][0] - coords[i][0]) * ratio,
        coords[i][1] + (coords[i + 1][1] - coords[i][1]) * ratio,
      ];
    }
  }
  return coords[coords.length - 1];
}

export function sliceRouteSegment(
  coords: [number, number][],
  startM: number,
  endM: number,
  cum?: number[]
): [number, number][] {
  if (coords.length < 2) return coords;
  const dists = cum ?? buildCumulativeDistances(coords);
  const total = dists[dists.length - 1];
  const s = Math.max(0, Math.min(total, startM));
  const e = Math.max(s, Math.min(total, endM));
  if (e - s < 0.05) return [];

  const result: [number, number][] = [interpolateOnRoute(coords, s, dists)];
  for (let i = 0; i < coords.length; i++) {
    if (dists[i] > s + 1e-4 && dists[i] < e - 1e-4) {
      result.push(coords[i]);
    }
  }
  result.push(interpolateOnRoute(coords, e, dists));
  return result;
}

export function buildDefaultSpanConfigs(params: {
  totalRouteM: number;
  spanDivisionMode: SpanDivisionMode;
  spanCount: number;
  fixedSpanLengthM: number;
  spanGapM: number;
  spanPrefix: string;
  defaultGeSymbolId?: string;
}): SpanRuleConfig[] {
  const {
    totalRouteM,
    spanDivisionMode,
    spanCount,
    fixedSpanLengthM,
    spanGapM,
    spanPrefix,
    defaultGeSymbolId,
  } = params;

  const cleanPrefix = spanPrefix.trim() || "Span";
  const count = Math.max(1, Math.min(100, Math.round(spanCount || 1)));
  const gap = Math.max(0, Number.isFinite(spanGapM) ? spanGapM : 0);
  const fixedLen = Math.max(1, Number.isFinite(fixedSpanLengthM) ? fixedSpanLengthM : 100);
  const result: SpanRuleConfig[] = [];

  if (spanDivisionMode === "by-count") {
    const totalGaps = Math.max(0, count - 1) * gap;
    const avail = Math.max(1, totalRouteM - totalGaps);
    const eachLen = avail / count;
    let cursor = 0;
    for (let i = 0; i < count; i++) {
      const startM = Math.min(totalRouteM, cursor);
      const endM =
        i === count - 1
          ? Math.max(startM, Math.min(totalRouteM, startM + eachLen))
          : Math.min(totalRouteM, startM + eachLen);
      const palette = SPAN_PALETTE[i % SPAN_PALETTE.length];
      const geSym = getGoogleEarthSymbol(defaultGeSymbolId || palette.geId);
      result.push({
        id: `span-${i + 1}`,
        index: i + 1,
        layerName: `${cleanPrefix} ${i + 1}`,
        startM: Math.round(startM * 100) / 100,
        endM: Math.round(endM * 100) / 100,
        lengthM: Math.round(Math.max(0, endM - startM) * 100) / 100,
        gapAfterM: i === count - 1 ? 0 : gap,
        defaultGeSymbolId: geSym.id,
        colorHex: palette.hex,
        aciColor: palette.aci,
      });
      cursor = endM + gap;
    }
    return result;
  }

  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const startM = Math.min(totalRouteM, cursor);
    const endM = Math.min(totalRouteM, startM + fixedLen);
    const palette = SPAN_PALETTE[i % SPAN_PALETTE.length];
    const geSym = getGoogleEarthSymbol(defaultGeSymbolId || palette.geId);
    result.push({
      id: `span-${i + 1}`,
      index: i + 1,
      layerName: `${cleanPrefix} ${i + 1}`,
      startM: Math.round(startM * 100) / 100,
      endM: Math.round(endM * 100) / 100,
      lengthM: Math.round(Math.max(0, endM - startM) * 100) / 100,
      gapAfterM: i === count - 1 ? 0 : gap,
      defaultGeSymbolId: geSym.id,
      colorHex: palette.hex,
      aciColor: palette.aci,
    });
    cursor = endM + gap;
  }
  return result;
}

export function recalcSpanTimelineFromLengths(
  spans: SpanRuleConfig[],
  totalRouteM: number
): SpanRuleConfig[] {
  let cursor = 0;
  return spans.map((sp, idx) => {
    const len = Math.max(0, Number.isFinite(sp.lengthM) ? sp.lengthM : 0);
    const gap = Math.max(0, Number.isFinite(sp.gapAfterM) ? sp.gapAfterM : 0);
    const startM = Math.min(totalRouteM, cursor);
    const endM = Math.min(totalRouteM, startM + len);
    cursor = endM + gap;
    return {
      ...sp,
      index: idx + 1,
      startM: Math.round(startM * 100) / 100,
      endM: Math.round(endM * 100) / 100,
    };
  });
}

export function generatePointsAndSegmentsFromSpans(params: {
  coords: [number, number][];
  spans: SpanRuleConfig[];
  pointMode: PointDistributionMode;
  pointIntervalM: number;
  pointsPerSpan: number;
  includeStartPoint: boolean;
  includeEndPoint: boolean;
  includeSpanSegments: boolean;
  pointNamePrefix: string;
  useUniformGeSymbol: boolean;
  globalGeSymbolId: string;
}): {
  points: GeneratedSpanPoint[];
  segments: SpanSegmentLine[];
} {
  const {
    coords,
    spans,
    pointMode,
    pointIntervalM,
    pointsPerSpan,
    includeStartPoint,
    includeEndPoint,
    includeSpanSegments,
    pointNamePrefix,
    useUniformGeSymbol,
    globalGeSymbolId,
  } = params;

  if (coords.length < 2) return { points: [], segments: [] };

  const cum = buildCumulativeDistances(coords);
  const totalRouteM = cum[cum.length - 1];
  const intervalM = Math.max(0.5, Number.isFinite(pointIntervalM) ? pointIntervalM : 100);
  const countPerSpan = Math.max(1, Math.min(500, Math.round(pointsPerSpan || 1)));
  const cleanPtPrefix = pointNamePrefix.trim() || "T";

  const points: GeneratedSpanPoint[] = [];
  const segments: SpanSegmentLine[] = [];
  let globalOrder = 0;

  for (const sp of spans) {
    const startM = Math.max(0, Math.min(totalRouteM, sp.startM));
    const endM = Math.max(startM, Math.min(totalRouteM, sp.endM));
    const spanActualLen = endM - startM;
    if (spanActualLen < 0.01 && startM >= totalRouteM) continue;

    if (includeSpanSegments && spanActualLen >= 0.05) {
      const segCoords = sliceRouteSegment(coords, startM, endM, cum);
      if (segCoords.length >= 2) {
        segments.push({
          id: `seg-${sp.id}`,
          spanId: sp.id,
          spanIndex: sp.index,
          layerName: sp.layerName,
          name: `${sp.layerName} (${startM.toFixed(0)}-${endM.toFixed(0)} m)`,
          startM,
          endM,
          lengthM: Math.round(spanActualLen * 100) / 100,
          colorHex: sp.colorHex,
          aciColor: sp.aciColor,
          coordinates: segCoords,
        });
      }
    }

    const offsetsInSpan: number[] = [];
    if (pointMode === "by-interval") {
      if (includeStartPoint) {
        offsetsInSpan.push(0);
      }
      let cur = intervalM;
      let guard = 0;
      while (cur < spanActualLen - 1e-3 && guard < 2000) {
        offsetsInSpan.push(cur);
        cur += intervalM;
        guard += 1;
      }
      if (includeEndPoint && spanActualLen > 0.05) {
        const last = offsetsInSpan[offsetsInSpan.length - 1];
        if (last === undefined || spanActualLen - last > 0.5) {
          offsetsInSpan.push(spanActualLen);
        }
      }
      if (offsetsInSpan.length === 0) {
        offsetsInSpan.push(0);
      }
    } else if (pointMode === "by-count") {
      if (countPerSpan === 1) {
        offsetsInSpan.push(spanActualLen / 2);
      } else {
        const step = spanActualLen / (countPerSpan - 1);
        for (let k = 0; k < countPerSpan; k++) {
          offsetsInSpan.push(Math.min(spanActualLen, k * step));
        }
      }
    } else {
      // count-and-interval: tepat N titik dengan jarak intervalM di dalam span
      for (let k = 0; k < countPerSpan; k++) {
        const d = k * intervalM;
        if (startM + d <= totalRouteM + 0.01) {
          offsetsInSpan.push(d);
        }
      }
    }

    const chosenGeId = useUniformGeSymbol
      ? globalGeSymbolId || DEFAULT_GOOGLE_EARTH_SYMBOL.id
      : sp.defaultGeSymbolId || globalGeSymbolId || DEFAULT_GOOGLE_EARTH_SYMBOL.id;
    const geSym = getGoogleEarthSymbol(chosenGeId);

    offsetsInSpan.forEach((dInSpan, idxInSpan) => {
      globalOrder += 1;
      const stationM = Math.min(totalRouteM, startM + dInSpan);
      const [lat, lon] = interpolateOnRoute(coords, stationM, cum);
      const padOrder = String(idxInSpan + 1).padStart(2, "0");
      points.push({
        id: `gen-${sp.id}-p${idxInSpan + 1}`,
        spanId: sp.id,
        spanIndex: sp.index,
        layerName: sp.layerName,
        pointOrderInSpan: idxInSpan + 1,
        globalOrder,
        name: `S${sp.index}-${cleanPtPrefix}${padOrder} (${Math.round(stationM)}m)`,
        stationM: Math.round(stationM * 100) / 100,
        distanceInSpanM: Math.round(dInSpan * 100) / 100,
        lat,
        lon,
        geSymbolId: geSym.id,
        cadSymbol: geSym.defaultCadSymbol,
        colorHex: geSym.hexColor,
        aciColor: geSym.aciColor,
        description: `Layer: ${sp.layerName}\nStation: ${stationM.toFixed(2)} m\nJarak dlm Span: ${dInSpan.toFixed(2)} m\nSimbol: ${geSym.label}`,
      });
    });
  }

  return { points, segments };
}

export function generatedToKmlBundle(
  points: GeneratedSpanPoint[],
  segments: SpanSegmentLine[],
  baseRouteFeature?: KmlFeature | null
): {
  features: KmlFeature[];
  tree: KmlTreeNode[];
  layers: Array<{ name: string; count: number }>;
  bounds: [number, number, number, number] | null;
} {
  const features: KmlFeature[] = [];
  const layerMap = new Map<string, KmlFeature[]>();

  const pushFeature = (feat: KmlFeature) => {
    features.push(feat);
    const list = layerMap.get(feat.layer);
    if (list) list.push(feat);
    else layerMap.set(feat.layer, [feat]);
  };

  if (baseRouteFeature) {
    pushFeature({
      ...baseRouteFeature,
      id: `base-${baseRouteFeature.id}`,
      layer: "Rute Asli",
      color: "#94a3b8",
    });
  }

  for (const seg of segments) {
    pushFeature({
      id: seg.id,
      name: seg.name,
      description: `Panjang: ${seg.lengthM.toFixed(2)} m (${seg.startM.toFixed(1)} - ${seg.endM.toFixed(1)} m)`,
      layer: seg.layerName,
      type: "LineString",
      color: seg.colorHex,
      coordinates: seg.coordinates,
    });
  }

  for (const pt of points) {
    const geSym = getGoogleEarthSymbol(pt.geSymbolId);
    pushFeature({
      id: pt.id,
      name: pt.name,
      description: pt.description,
      layer: pt.layerName,
      type: "Point",
      color: geSym.hexColor,
      iconUrl: geSym.iconUrl,
      tintable: Boolean(geSym.tintable),
      coordinates: [[pt.lat, pt.lon]],
    });
  }

  const tree: KmlTreeNode[] = Array.from(layerMap.entries()).map(([layerName, items], idx) => ({
    id: `span-folder-${idx + 1}`,
    kind: "folder",
    name: layerName,
    children: items.map((f) => ({
      id: `node-${f.id}`,
      kind: "feature",
      name: f.name,
      featureId: f.id,
      featureType: f.type,
      color: f.color ?? null,
      iconUrl: f.iconUrl ?? null,
    })),
  }));

  const layers = Array.from(layerMap.entries()).map(([name, items]) => ({
    name,
    count: items.length,
  }));

  const allCoords = features.flatMap((f) => f.coordinates);
  let bounds: [number, number, number, number] | null = null;
  if (allCoords.length > 0) {
    const lats = allCoords.map((c) => c[0]);
    const lons = allCoords.map((c) => c[1]);
    bounds = [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)];
  }

  return { features, tree, layers, bounds };
}

export async function exportGeneratedPointsToXlsx(
  points: GeneratedSpanPoint[],
  fileBaseName = "koordinat-span-titik"
): Promise<void> {
  const headers = [
    "No",
    "Layer / Span",
    "Nama Titik",
    "Station (m)",
    "Jarak dlm Span (m)",
    "Latitude",
    "Longitude",
    "Koordinat (Lat, Lon)",
    "Simbol Google Earth",
    "URL Ikon Google Earth",
    "Simbol CAD",
  ] as const;

  const rows: Array<Array<string | number>> = points.map((pt, idx) => {
    const geSym = getGoogleEarthSymbol(pt.geSymbolId);
    return [
      idx + 1,
      pt.layerName,
      pt.name,
      pt.stationM.toFixed(2),
      pt.distanceInSpanM.toFixed(2),
      pt.lat.toFixed(7),
      pt.lon.toFixed(7),
      `${pt.lat.toFixed(7)}, ${pt.lon.toFixed(7)}`,
      geSym.label,
      geSym.iconUrl,
      pt.cadSymbol,
    ];
  });

  const buf = await buildXlsxWorkbookBuffer({
    sheetName: "Koordinat Span",
    headers,
    rows,
    colWidths: [6, 16, 26, 13, 16, 15, 15, 26, 22, 46, 20],
    numericColIndices: [0],
  });

  const safeName = fileBaseName.trim().replace(/[^a-zA-Z0-9_-]/g, "_") || "koordinat-span-titik";
  triggerBlobDownload(
    new Blob([new Uint8Array(buf)], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `${safeName}-koordinat.xlsx`
  );
}
