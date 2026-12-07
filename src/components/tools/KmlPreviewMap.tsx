"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { KmlFeature, OsmRoad } from "@/types/cad";

export type MapStyleMode =
  | "osm"
  | "google-satellite"
  | "google-hybrid"
  | "google-streets"
  | "carto-dark";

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
  "carto-dark": {
    url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    attribution: "&copy; CARTO",
    maxZoom: 20,
  },
};

const LAYER_COLORS = ["#2563eb", "#9333ea", "#059669", "#d97706", "#0891b2", "#db2777"];

interface KmlPreviewMapProps {
  features: KmlFeature[];
  roads: OsmRoad[];
  bounds: [number, number, number, number] | null;
  mapMode: MapStyleMode;
}

export default function KmlPreviewMap({
  features,
  roads,
  bounds,
  mapMode,
}: KmlPreviewMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const lastBoundsKeyRef = useRef<string>("");

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-2.5, 118.0],
      zoom: 5,
    });
    const overlay = L.layerGroup().addTo(map);

    mapRef.current = map;
    overlayRef.current = overlay;

    return () => {
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      overlayRef.current = null;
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
    const overlay = overlayRef.current;
    if (!map || !overlay) return;

    overlay.clearLayers();

    // Draw selected roads first
    for (const road of roads) {
      const isMajor = ["motorway", "trunk", "primary"].includes(road.highway);
      const isCollector = ["secondary", "tertiary"].includes(road.highway);
      const color = isMajor ? "#ef4444" : isCollector ? "#f97316" : "#64748b";
      const weight = isMajor ? 4 : isCollector ? 3 : 2;

      L.polyline(road.coordinates, {
        color,
        weight,
        opacity: 0.85,
      })
        .bindPopup(
          `<div class="text-xs"><strong>${road.name}</strong><br/>Tipe: ${road.highway}</div>`
        )
        .addTo(overlay);
    }

    // Draw selected KML features
    const layerColorMap = new Map<string, string>();
    for (const feat of features) {
      if (!layerColorMap.has(feat.layer)) {
        layerColorMap.set(
          feat.layer,
          LAYER_COLORS[layerColorMap.size % LAYER_COLORS.length]
        );
      }
      const color = layerColorMap.get(feat.layer) || "#2563eb";

      if (feat.type === "Point" && feat.coordinates[0]) {
        const [lat, lon] = feat.coordinates[0];
        L.circleMarker([lat, lon], {
          radius: 6,
          color: "#ffffff",
          weight: 2,
          fillColor: color,
          fillOpacity: 0.95,
        })
          .bindPopup(
            `<div class="text-xs"><strong>${feat.name}</strong><br/>Layer: ${feat.layer}<br/>${lat.toFixed(6)}, ${lon.toFixed(6)}</div>`
          )
          .addTo(overlay);
      } else if (feat.type === "LineString" && feat.coordinates.length >= 2) {
        L.polyline(feat.coordinates, {
          color,
          weight: 3.5,
          opacity: 0.95,
        })
          .bindPopup(
            `<div class="text-xs"><strong>${feat.name}</strong><br/>Layer: ${feat.layer}</div>`
          )
          .addTo(overlay);
      } else if (feat.type === "Polygon" && feat.coordinates.length >= 3) {
        L.polygon(feat.coordinates, {
          color,
          weight: 2,
          fillColor: color,
          fillOpacity: 0.2,
        })
          .bindPopup(
            `<div class="text-xs"><strong>${feat.name}</strong><br/>Layer: ${feat.layer}</div>`
          )
          .addTo(overlay);
      }
    }

    if (bounds) {
      const key = bounds.join(",");
      if (key !== lastBoundsKeyRef.current) {
        lastBoundsKeyRef.current = key;
        map.fitBounds(
          [
            [bounds[0], bounds[1]],
            [bounds[2], bounds[3]],
          ],
          { padding: [24, 24] }
        );
      }
    }
  }, [features, roads, bounds]);

  return <div ref={containerRef} className="h-[520px] w-full rounded-md border z-0" />;
}
