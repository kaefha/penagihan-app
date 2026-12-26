"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { cn } from "@/lib/utils";
import type { KmlFeature, OsmRoad } from "@/types/cad";

export type MapStyleMode =
  | "osm"
  | "google-satellite"
  | "google-hybrid"
  | "google-streets"
  | "esri-imagery"
  | "esri-streets"
  | "esri-topo"
  | "carto-dark";

export type LatLonBounds = [number, number, number, number];

const TILE_CONFIGS: Record<MapStyleMode, { url: string; attribution: string; maxZoom: number }> = {
  osm: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
  },
  "google-satellite": {
    url: "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}",
    attribution: "&copy; Google Satellite",
    maxZoom: 21,
  },
  "google-hybrid": {
    url: "https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}",
    attribution: "&copy; Google Hybrid",
    maxZoom: 21,
  },
  "google-streets": {
    url: "https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}",
    attribution: "&copy; Google Maps",
    maxZoom: 21,
  },
  "esri-imagery": {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    maxZoom: 19,
  },
  "esri-streets": {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    maxZoom: 19,
  },
  "esri-topo": {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
    maxZoom: 19,
  },
  "carto-dark": {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; CARTO",
    maxZoom: 20,
  },
};

const LAYER_COLORS = ["#2563eb", "#9333ea", "#059669", "#d97706", "#0891b2", "#db2777"];

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function haversineMeters(coords: [number, number][]): number {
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

function buildFeaturePopupHtml(feat: KmlFeature): string {
  const lines = [
    `<strong>${escapeHtml(feat.name)}</strong>`,
    `<span style="color:#64748b">Layer: ${escapeHtml(feat.layer)}</span>`,
  ];
  if (feat.type === "Point" && feat.coordinates[0]) {
    const [lat, lon] = feat.coordinates[0];
    lines.push(`Koordinat: ${lat.toFixed(6)}, ${lon.toFixed(6)}`);
  } else if (feat.type === "LineString") {
    const len = haversineMeters(feat.coordinates);
    lines.push(`Panjang: ${len.toFixed(1)} m (${feat.coordinates.length} titik)`);
  } else if (feat.type === "Polygon") {
    lines.push(`Area (${feat.coordinates.length} titik)`);
  }
  if (feat.description) {
    lines.push(
      `<div style="margin-top:4px;padding-top:4px;border-top:1px solid #e2e8f0;white-space:pre-line">${escapeHtml(feat.description)}</div>`
    );
  }
  return `<div style="font-size:0.875rem;max-width:260px">${lines.join("<br/>")}</div>`;
}

function ensureLeafletCanvasSafety() {
  const proto = L.Canvas.prototype as unknown as {
    __ctxGuarded?: boolean;
    _clear?: () => void;
    _draw?: () => void;
    _update?: () => void;
    _updatePaths?: () => void;
    _redraw?: () => void;
  };
  if (proto.__ctxGuarded) return;
  proto.__ctxGuarded = true;

  const origClear = proto._clear;
  const origDraw = proto._draw;
  const origUpdate = proto._update;
  const origUpdatePaths = proto._updatePaths;
  const origRedraw = proto._redraw;

  type CanvasLike = {
    _ctx?: CanvasRenderingContext2D | null;
    _container?: HTMLCanvasElement | null;
    _map?: L.Map | null;
    _redrawRequest?: number | null;
  };

  proto._clear = function (this: CanvasLike) {
    if (!this._ctx || !this._container || !this._map) return;
    return origClear?.apply(this);
  };
  proto._draw = function (this: CanvasLike) {
    if (!this._ctx || !this._container || !this._map) return;
    return origDraw?.apply(this);
  };
  proto._update = function (this: CanvasLike) {
    if (!this._ctx || !this._container || !this._map) return;
    return origUpdate?.apply(this);
  };
  proto._updatePaths = function (this: CanvasLike) {
    if (!this._ctx || !this._container || !this._map) return;
    return origUpdatePaths?.apply(this);
  };
  proto._redraw = function (this: CanvasLike) {
    this._redrawRequest = null;
    if (!this._ctx || !this._container || !this._map) return;
    return origRedraw?.apply(this);
  };
}

interface KmlPreviewMapProps {
  features: KmlFeature[];
  roads: OsmRoad[];
  bounds: LatLonBounds | null;
  mapMode: MapStyleMode;
  drawBoxMode?: boolean;
  customBox?: LatLonBounds | null;
  onCustomBoxChange?: (box: LatLonBounds | null) => void;
  onViewportChange?: (bounds: LatLonBounds) => void;
  focusedFeature?: KmlFeature | null;
  onSelectFeature?: (feature: KmlFeature) => void;
  roadStyle?: "centerline" | "double-line";
  roadWidth?: number;
  layerSymbols?: Record<string, string>;
  layerLineWidths?: Record<string, string>;
  layerSymbolScales?: Record<string, string>;
  featureSymbols?: Record<string, string>;
  featureLineWidths?: Record<string, string>;
  featureSymbolScales?: Record<string, string>;
  symbolScale?: number;
  labelTextSize?: number;
  includePointNames?: boolean;
  includePointCoords?: boolean;
  showMapLabels?: boolean;
  visible?: boolean;
  className?: string;
}

export default function KmlPreviewMap({
  features,
  roads,
  bounds,
  mapMode,
  drawBoxMode = false,
  customBox = null,
  onCustomBoxChange,
  onViewportChange,
  focusedFeature = null,
  onSelectFeature,
  roadStyle = "centerline",
  roadWidth = 6,
  layerSymbols = {},
  layerLineWidths = {},
  layerSymbolScales = {},
  featureSymbols = {},
  featureLineWidths = {},
  featureSymbolScales = {},
  symbolScale = 1,
  labelTextSize = 1.4,
  includePointNames = true,
  includePointCoords = true,
  showMapLabels = false,
  visible = true,
  className,
}: KmlPreviewMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const boxLayerRef = useRef<L.Rectangle | null>(null);
  const lastBoundsKeyRef = useRef<string>("");
  const onViewportRef = useRef(onViewportChange);
  const onCustomBoxRef = useRef(onCustomBoxChange);
  const onSelectFeatureRef = useRef(onSelectFeature);

  useEffect(() => {
    onViewportRef.current = onViewportChange;
  }, [onViewportChange]);

  useEffect(() => {
    onCustomBoxRef.current = onCustomBoxChange;
  }, [onCustomBoxChange]);

  useEffect(() => {
    onSelectFeatureRef.current = onSelectFeature;
  }, [onSelectFeature]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    ensureLeafletCanvasSafety();

    const map = L.map(containerRef.current, {
      center: [-2.5, 118.0],
      zoom: 5,
      preferCanvas: true,
      zoomControl: false,
    });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    const overlay = L.layerGroup().addTo(map);

    const emitViewport = () => {
      if (!containerRef.current || containerRef.current.clientWidth === 0) return;
      const b = map.getBounds();
      onViewportRef.current?.([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()]);
    };
    map.on("moveend zoomend", emitViewport);

    let resizeRaf = 0;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeRaf = window.requestAnimationFrame(() => {
        if (
          containerRef.current &&
          containerRef.current.clientWidth > 0 &&
          containerRef.current.clientHeight > 0
        ) {
          map.invalidateSize({ animate: false });
        }
      });
    });
    resizeObserver.observe(containerRef.current);

    mapRef.current = map;
    overlayRef.current = overlay;

    return () => {
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      resizeObserver.disconnect();
      map.off("moveend zoomend", emitViewport);
      map.stop();
      overlay.clearLayers();
      if (tileRef.current) {
        map.removeLayer(tileRef.current);
      }
      if (boxLayerRef.current) {
        map.removeLayer(boxLayerRef.current);
      }
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      overlayRef.current = null;
      boxLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const cfg = TILE_CONFIGS[mapMode];
    tileRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
  }, [mapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (drawBoxMode) {
      map.dragging.disable();
      map.getContainer().style.cursor = "crosshair";
    } else {
      map.dragging.enable();
      map.getContainer().style.cursor = "";
      return;
    }

    let startLatLng: L.LatLng | null = null;
    let tempRect: L.Rectangle | null = null;

    const onMouseDown = (e: L.LeafletMouseEvent) => {
      startLatLng = e.latlng;
      if (tempRect) {
        map.removeLayer(tempRect);
      }
      tempRect = L.rectangle(L.latLngBounds(startLatLng, startLatLng), {
        color: "#f59e0b",
        weight: 2,
        dashArray: "6 4",
        fillOpacity: 0.15,
      }).addTo(map);
    };

    const onMouseMove = (e: L.LeafletMouseEvent) => {
      if (!startLatLng || !tempRect) return;
      tempRect.setBounds(L.latLngBounds(startLatLng, e.latlng));
    };

    const onMouseUp = (e: L.LeafletMouseEvent) => {
      if (!startLatLng) return;
      const b = L.latLngBounds(startLatLng, e.latlng);
      startLatLng = null;
      if (tempRect) {
        map.removeLayer(tempRect);
        tempRect = null;
      }
      if (b.getNorth() - b.getSouth() > 0.00005 && b.getEast() - b.getWest() > 0.00005) {
        onCustomBoxRef.current?.([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()]);
      }
    };

    map.on("mousedown", onMouseDown);
    map.on("mousemove", onMouseMove);
    map.on("mouseup", onMouseUp);

    return () => {
      map.off("mousedown", onMouseDown);
      map.off("mousemove", onMouseMove);
      map.off("mouseup", onMouseUp);
      if (tempRect) {
        map.removeLayer(tempRect);
      }
      map.dragging.enable();
      map.getContainer().style.cursor = "";
    };
  }, [drawBoxMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (boxLayerRef.current) {
      map.removeLayer(boxLayerRef.current);
      boxLayerRef.current = null;
    }
    if (customBox) {
      boxLayerRef.current = L.rectangle(
        [
          [customBox[0], customBox[1]],
          [customBox[2], customBox[3]],
        ],
        {
          color: "#f59e0b",
          weight: 2,
          dashArray: "6 4",
          fillOpacity: 0.1,
        }
      ).addTo(map);
    }
  }, [customBox]);

  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayRef.current;
    if (!map || !overlay) return;

    overlay.clearLayers();

    for (const road of roads) {
      const isWaterway = road.highway.startsWith("waterway:");
      const isMajor = ["motorway", "trunk", "primary"].includes(road.highway);
      const isCollector = ["secondary", "tertiary"].includes(road.highway);
      const color = isWaterway
        ? "#0ea5e9"
        : isMajor
          ? "#ef4444"
          : isCollector
            ? "#f97316"
            : "#64748b";
      const weight = isWaterway
        ? road.highway === "waterway:river" || road.highway === "waterway:canal"
          ? 3.5
          : 2.5
        : isMajor
          ? 4
          : isCollector
            ? 3
            : 2;

      const popupHtml = `<div class="text-xs"><strong>${escapeHtml(road.name)}</strong><br/>Tipe: ${escapeHtml(road.highway)}</div>`;
      if (roadStyle === "double-line" && !isWaterway) {
        const outerWeight = Math.min(12, Math.max(weight + 4, roadWidth * 0.9));
        L.polyline(road.coordinates, {
          color,
          weight: outerWeight,
          opacity: 0.85,
        })
          .bindPopup(popupHtml)
          .addTo(overlay);
        L.polyline(road.coordinates, {
          color: "#f8fafc",
          weight: Math.max(1.5, outerWeight - 3),
          opacity: 0.95,
        })
          .bindPopup(popupHtml)
          .addTo(overlay);
      } else {
        L.polyline(road.coordinates, {
          color,
          weight,
          opacity: 0.9,
        })
          .bindPopup(popupHtml)
          .addTo(overlay);
      }
    }

    const layerColorMap = new Map<string, string>();
    for (const feat of features) {
      if (!layerColorMap.has(feat.layer)) {
        layerColorMap.set(
          feat.layer,
          LAYER_COLORS[layerColorMap.size % LAYER_COLORS.length]
        );
      }
      const color = feat.color || layerColorMap.get(feat.layer) || "#2563eb";

      const popupHtml = buildFeaturePopupHtml(feat);

      const symCode = featureSymbols[feat.id] || layerSymbols[feat.layer] || "";
      const customSymScale =
        Number(featureSymbolScales[feat.id] || layerSymbolScales[feat.layer] || 0) ||
        symbolScale ||
        1;
      const customLineWidth = Number(
        featureLineWidths[feat.id] || layerLineWidths[feat.layer] || 0
      );
      const dashArray = symCode.includes("DASHED")
        ? "8, 5"
        : symCode.includes("DASHDOT")
          ? "10, 4, 2, 4"
          : symCode.includes("DOTTED")
            ? "2, 5"
            : symCode.includes("HIDDEN")
              ? "5, 4"
              : undefined;

      const labelParts: string[] = [];
      if (showMapLabels) {
        if (includePointNames && feat.name) labelParts.push(escapeHtml(feat.name));
        if (feat.type === "Point" && feat.coordinates[0] && includePointCoords) {
          labelParts.push(`${feat.coordinates[0][0].toFixed(5)}, ${feat.coordinates[0][1].toFixed(5)}`);
        }
      }
      const tooltipHtml = labelParts.length > 0 ? labelParts.join("<br/>") : "";
      const tipFontPx = Math.max(8, Math.min(18, Math.round(7 + labelTextSize * 2.2)));

      if (feat.type === "Point" && feat.coordinates[0]) {
        const [lat, lon] = feat.coordinates[0];
        const isShapeIcon = Boolean(feat.iconUrl?.includes("/shapes/"));
        const marker = feat.iconUrl
          ? L.marker([lat, lon], {
              icon: L.icon({
                iconUrl: feat.iconUrl,
                iconSize: [24, 24],
                iconAnchor: isShapeIcon ? [12, 12] : [12, 24],
                popupAnchor: isShapeIcon ? [0, -12] : [0, -24],
              }),
            })
          : L.circleMarker([lat, lon], {
              radius: Math.max(4, Math.min(14, Math.round(4 + customSymScale * 2))),
              color: "#ffffff",
              weight: 2,
              fillColor: color,
              fillOpacity: 0.95,
            });
        marker.bindPopup(popupHtml).on("click", () => onSelectFeatureRef.current?.(feat));
        if (tooltipHtml) {
          marker.bindTooltip(
            `<span style="font-size:${tipFontPx}px;line-height:1.15">${tooltipHtml}</span>`,
            { permanent: true, direction: "right", offset: [6, 0], opacity: 0.9 }
          );
        }
        marker.addTo(overlay);
      } else if (feat.type === "LineString" && feat.coordinates.length >= 2) {
        const line = L.polyline(feat.coordinates, {
          color,
          weight: customLineWidth > 0 ? Math.max(2, Math.min(10, customLineWidth * 6)) : 3.5,
          opacity: 0.95,
          dashArray,
        })
          .bindPopup(popupHtml)
          .on("click", () => onSelectFeatureRef.current?.(feat));
        if (tooltipHtml) {
          line.bindTooltip(
            `<span style="font-size:${tipFontPx}px">${tooltipHtml}</span>`,
            { permanent: true, direction: "center", opacity: 0.85 }
          );
        }
        line.addTo(overlay);
      } else if (feat.type === "Polygon" && feat.coordinates.length >= 3) {
        L.polygon(feat.coordinates, {
          color,
          weight: customLineWidth > 0 ? Math.max(1.5, Math.min(8, customLineWidth * 5)) : 2,
          fillColor: color,
          fillOpacity: 0.2,
          dashArray,
        })
          .bindPopup(popupHtml)
          .on("click", () => onSelectFeatureRef.current?.(feat))
          .addTo(overlay);
      }
    }

    if (bounds && visible && containerRef.current && containerRef.current.clientWidth > 0) {
      const key = bounds.join(",");
      if (key !== lastBoundsKeyRef.current) {
        lastBoundsKeyRef.current = key;
        map.stop();
        map.fitBounds(
          [
            [bounds[0], bounds[1]],
            [bounds[2], bounds[3]],
          ],
          { padding: [24, 24], animate: false }
        );
      }
    }
  }, [
    features,
    roads,
    bounds,
    visible,
    roadStyle,
    roadWidth,
    layerSymbols,
    layerLineWidths,
    layerSymbolScales,
    featureSymbols,
    featureLineWidths,
    featureSymbolScales,
    symbolScale,
    labelTextSize,
    includePointNames,
    includePointCoords,
    showMapLabels,
  ]);

  useEffect(() => {
    if (!visible) return;
    const map = mapRef.current;
    const el = containerRef.current;
    if (!map || !el) return;

    const rafId = window.requestAnimationFrame(() => {
      if (!mapRef.current || !containerRef.current) return;
      if (containerRef.current.clientWidth === 0 || containerRef.current.clientHeight === 0) return;
      mapRef.current.invalidateSize({ animate: false });
      if (bounds) {
        const key = bounds.join(",");
        if (key !== lastBoundsKeyRef.current) {
          lastBoundsKeyRef.current = key;
          mapRef.current.fitBounds(
            [
              [bounds[0], bounds[1]],
              [bounds[2], bounds[3]],
            ],
            { padding: [24, 24], animate: false }
          );
        }
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [visible, bounds]);

  useEffect(() => {
    const map = mapRef.current;
    if (
      !map ||
      !visible ||
      !containerRef.current ||
      containerRef.current.clientWidth === 0 ||
      !focusedFeature ||
      focusedFeature.coordinates.length === 0
    ) {
      return;
    }

    map.stop();
    if (focusedFeature.type === "Point") {
      const [lat, lon] = focusedFeature.coordinates[0];
      map.setView([lat, lon], Math.max(map.getZoom(), 18), { animate: false });
    } else {
      map.fitBounds(L.latLngBounds(focusedFeature.coordinates), {
        padding: [40, 40],
        maxZoom: 18,
        animate: false,
      });
    }
  }, [focusedFeature, visible]);

  return (
    <div
      ref={containerRef}
      className={cn("h-[520px] w-full rounded-md border z-0", className)}
    />
  );
}
