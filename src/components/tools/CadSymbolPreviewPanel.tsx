"use client";

import { useMemo, useState } from "react";
import { Eye, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  getCadStrokeDash,
  renderCadPointGlyph,
  resolveCadDarkBgColor,
} from "./CadStylePickers";

export interface PreviewLayerSpec {
  name: string;
  symbol: string;
  colorHex: string;
  symbolScale?: number;
  lineWidth?: number;
  hasPoints: boolean;
  hasLines: boolean;
}

interface CadSymbolPreviewPanelProps {
  layers: PreviewLayerSpec[];
  globalSymbolScale: number;
  labelTextSize: number;
  includePointNames: boolean;
  includePointCoords: boolean;
  includeDescLabels: boolean;
  roadStyle: "centerline" | "double-line";
  roadWidth: number;
  roadThickness: number;
  roadColorHex: string;
  roadLineType: string;
}

/**
 * Preview interaktif perbandingan ukuran simbol CAD, ketebalan garis, jalan double-line, dan ukuran teks label sebelum ekspor DXF/DWG.
 */
export function CadSymbolPreviewPanel({
  layers,
  globalSymbolScale,
  labelTextSize,
  includePointNames,
  includePointCoords,
  includeDescLabels,
  roadStyle,
  roadWidth,
  roadThickness,
  roadColorHex,
  roadLineType,
}: CadSymbolPreviewPanelProps) {
  const [selectedLayerName, setSelectedLayerName] = useState<string>("");
  const [pxPerMeter, setPxPerMeter] = useState<number>(8);

  const activeLayer = useMemo(() => {
    if (layers.length === 0) return null;
    return layers.find((l) => l.name === selectedLayerName) ?? layers[0];
  }, [layers, selectedLayerName]);

  const effSymbolScale = activeLayer?.symbolScale || globalSymbolScale || 1;
  const effLineWidth = activeLayer?.lineWidth || 0.25;
  const symRadiusPx = Math.max(2.5, Math.min(36, 1.5 * effSymbolScale * pxPerMeter));
  const textFontPx = Math.max(6, Math.min(44, labelTextSize * pxPerMeter));
  const lineStrokePx = Math.max(1, Math.min(18, effLineWidth * pxPerMeter));
  const roadHalfPx = Math.max(4, Math.min(40, (roadWidth / 2) * pxPerMeter));
  const roadWallPx = Math.max(1, Math.min(6, (roadThickness > 0 ? roadThickness : 0.25) * pxPerMeter));

  const sampleLines: string[] = [];
  if (includePointNames) sampleLines.push(activeLayer ? `${activeLayer.name}-01` : "ODP-MDN-01");
  if (includePointCoords) sampleLines.push("3.595210, 98.672240");
  if (includeDescLabels) sampleLines.push("Tiang 7m / ODP 8 Core");

  const activeColor = activeLayer?.colorHex || "#ef4444";
  const activeSymbol = activeLayer?.symbol || "SYM_NEW_POLE";
  const isLineOnly = activeSymbol.startsWith("LINE_");

  return (
    <div className="space-y-2 rounded-lg border bg-muted/20 p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <Eye className="h-3.5 w-3.5 text-primary" />
          <span>Preview Skala Simbol, Garis &amp; Teks CAD</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-6 w-6"
            onClick={() => setPxPerMeter((p) => Math.max(4, p - 2))}
            title="Perkecil tampilan preview"
          >
            <ZoomOut className="h-3 w-3" />
          </Button>
          <span className="min-w-[44px] text-center font-mono text-[10px] text-muted-foreground">
            {pxPerMeter}px/m
          </span>
          <Button
            type="button"
            size="icon"
            variant="outline"
            className="h-6 w-6"
            onClick={() => setPxPerMeter((p) => Math.min(18, p + 2))}
            title="Perbesar tampilan preview"
          >
            <ZoomIn className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {layers.length > 0 && (
        <div className="flex items-center gap-2">
          <Label className="shrink-0 text-[11px] text-muted-foreground">Layer diuji:</Label>
          <Select
            value={activeLayer?.name ?? ""}
            onValueChange={(v) => setSelectedLayerName(String(v || ""))}
          >
            <SelectTrigger className="h-6 flex-1 bg-background text-[11px]">
              <SelectValue placeholder="Pilih layer" />
            </SelectTrigger>
            <SelectContent>
              {layers.map((l) => (
                <SelectItem key={l.name} value={l.name} className="text-xs">
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Modelspace CAD dark preview */}
      <div className="overflow-hidden rounded-md border border-slate-700 bg-slate-950">
        <svg viewBox="0 0 360 150" className="h-36 w-full select-none">
          <defs>
            <pattern id="cad-grid" width={pxPerMeter * 5} height={pxPerMeter * 5} patternUnits="userSpaceOnUse">
              <path
                d={`M ${pxPerMeter * 5} 0 L 0 0 0 ${pxPerMeter * 5}`}
                fill="none"
                stroke="#1e293b"
                strokeWidth="0.75"
              />
            </pattern>
          </defs>
          <rect width="360" height="150" fill="url(#cad-grid)" />

          {/* Preview Jalan (Centerline / Double-Line) */}
          {roadStyle === "double-line" ? (
            <g opacity={0.85}>
              <line
                x1="12"
                y1={108 - roadHalfPx}
                x2="348"
                y2={108 - roadHalfPx}
                stroke={resolveCadDarkBgColor(roadColorHex)}
                strokeWidth={roadWallPx}
                strokeDasharray={getCadStrokeDash(roadLineType)}
              />
              <line
                x1="12"
                y1={108 + roadHalfPx}
                x2="348"
                y2={108 + roadHalfPx}
                stroke={resolveCadDarkBgColor(roadColorHex)}
                strokeWidth={roadWallPx}
                strokeDasharray={getCadStrokeDash(roadLineType)}
              />
              <text x="16" y={108 + 3} fontSize="8" fill="#64748b" fontFamily="monospace">
                JALAN ({roadWidth}m double-line)
              </text>
            </g>
          ) : (
            <g opacity={0.85}>
              <line
                x1="12"
                y1={108}
                x2="348"
                y2={108}
                stroke={resolveCadDarkBgColor(roadColorHex)}
                strokeWidth={Math.max(1, roadWallPx)}
                strokeDasharray={getCadStrokeDash(roadLineType)}
              />
              <text x="16" y={103} fontSize="8" fill="#64748b" fontFamily="monospace">
                JALAN (centerline)
              </text>
            </g>
          )}

          {/* Preview Garis KML */}
          <line
            x1="28"
            y1="54"
            x2="210"
            y2="54"
            stroke={resolveCadDarkBgColor(activeColor)}
            strokeWidth={lineStrokePx}
            strokeDasharray={getCadStrokeDash(activeSymbol)}
          />

          {/* Preview Simbol Titik */}
          {!isLineOnly &&
            renderCadPointGlyph(
              activeSymbol,
              58,
              54,
              symRadiusPx,
              resolveCadDarkBgColor(activeColor)
            )}

          {/* Preview Teks Label (Nama, Koordinat, Deskripsi) */}
          {sampleLines.length > 0 ? (
            <g>
              {sampleLines.map((line, i) => (
                <text
                  key={i}
                  x={isLineOnly ? 32 : 58 + symRadiusPx + 6}
                  y={(isLineOnly ? 44 : 50) + i * (textFontPx * 1.25)}
                  fontSize={textFontPx}
                  fill="#f8fafc"
                  fontFamily="sans-serif"
                >
                  {line}
                </text>
              ))}
            </g>
          ) : (
            <text x="88" y="44" fontSize="9" fill="#94a3b8" fontStyle="italic">
              (Semua teks label titik dimatikan)
            </text>
          )}

          {/* Skala pembanding 5 meter */}
          <g transform="translate(265, 134)">
            <line x1="0" y1="6" x2={5 * pxPerMeter} y2="6" stroke="#94a3b8" strokeWidth="1.5" />
            <line x1="0" y1="3" x2="0" y2="9" stroke="#94a3b8" strokeWidth="1.2" />
            <line
              x1={5 * pxPerMeter}
              y1="3"
              x2={5 * pxPerMeter}
              y2="9"
              stroke="#94a3b8"
              strokeWidth="1.2"
            />
            <text x={2.5 * pxPerMeter} y="2" textAnchor="middle" fontSize="8" fill="#cbd5e1" fontFamily="monospace">
              5 m
            </text>
          </g>
        </svg>
      </div>

      <p className="text-[10px] leading-relaxed text-muted-foreground">
        Simbol: <strong>×{effSymbolScale}</strong> · Garis: <strong>{effLineWidth} m</strong> ·
        Teks Label: <strong>{labelTextSize} m</strong> ·{" "}
        {sampleLines.length === 0 ? "Tanpa teks label" : `${sampleLines.length} baris label aktif`}
      </p>
    </div>
  );
}
