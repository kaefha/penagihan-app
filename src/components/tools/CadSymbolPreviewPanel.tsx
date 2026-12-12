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

function getStrokeDash(symbolOrType: string): string | undefined {
  if (symbolOrType.includes("DASHED")) return "8 4";
  if (symbolOrType.includes("DASHDOT")) return "10 4 2 4";
  if (symbolOrType.includes("DOTTED")) return "2 4";
  if (symbolOrType.includes("CENTER")) return "14 4 4 4";
  if (symbolOrType.includes("HIDDEN")) return "5 3";
  return undefined;
}

function renderPointGlyph(symbol: string, cx: number, cy: number, r: number, color: string) {
  switch (symbol) {
    case "SYM_NEW_POLE":
    case "SYM_SOLID_DOT":
      return <circle cx={cx} cy={cy} r={r} fill={color} stroke="#ffffff" strokeWidth={0.8} />;
    case "SYM_EXISTING_POLE":
      return (
        <g>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={1.6} />
          <circle cx={cx} cy={cy} r={r * 0.52} fill="none" stroke={color} strokeWidth={1.4} />
        </g>
      );
    case "SYM_TIANG":
      return (
        <g stroke={color} strokeWidth={1.5} fill="none">
          <circle cx={cx} cy={cy} r={r} />
          <line x1={cx - r * 0.7} y1={cy - r * 0.7} x2={cx + r * 0.7} y2={cy + r * 0.7} />
          <line x1={cx - r * 0.7} y1={cy + r * 0.7} x2={cx + r * 0.7} y2={cy - r * 0.7} />
        </g>
      );
    case "SYM_ODP":
      return (
        <g>
          <polygon
            points={`${cx},${cy - r * 1.15} ${cx + r * 1.05},${cy + r * 0.85} ${cx - r * 1.05},${cy + r * 0.85}`}
            fill="none"
            stroke={color}
            strokeWidth={1.6}
          />
          <circle cx={cx} cy={cy + r * 0.25} r={r * 0.25} fill={color} />
        </g>
      );
    case "SYM_ODC":
    case "SYM_STO_OLT":
      return (
        <g>
          <rect
            x={cx - r}
            y={cy - r * 0.85}
            width={r * 2}
            height={r * 1.7}
            fill="none"
            stroke={color}
            strokeWidth={1.6}
          />
          <line x1={cx - r} y1={cy - r * 0.85} x2={cx + r} y2={cy + r * 0.85} stroke={color} strokeWidth={1.2} />
        </g>
      );
    case "SYM_HH":
      return (
        <g>
          <rect
            x={cx - r}
            y={cy - r * 0.7}
            width={r * 2}
            height={r * 1.4}
            fill="none"
            stroke={color}
            strokeWidth={1.6}
          />
          <text
            x={cx}
            y={cy + r * 0.3}
            textAnchor="middle"
            fontSize={Math.max(7, r * 0.8)}
            fill={color}
            fontFamily="monospace"
            fontWeight="bold"
          >
            HH
          </text>
        </g>
      );
    case "SYM_CLOSURE":
      return (
        <g>
          <rect
            x={cx - r * 1.1}
            y={cy - r * 0.55}
            width={r * 2.2}
            height={r * 1.1}
            rx={r * 0.45}
            fill="none"
            stroke={color}
            strokeWidth={1.6}
          />
          <circle cx={cx} cy={cy} r={r * 0.28} fill={color} />
        </g>
      );
    case "SYM_OTB":
    case "TOWER":
      return (
        <g stroke={color} strokeWidth={1.5} fill="none">
          <polygon points={`${cx},${cy - r * 1.15} ${cx + r * 0.9},${cy + r} ${cx - r * 0.9},${cy + r}`} />
          <line x1={cx - r * 0.55} y1={cy + r * 0.2} x2={cx + r * 0.55} y2={cy + r * 0.2} />
        </g>
      );
    case "SYM_SLACK_SUPPORT":
      return (
        <g stroke={color} strokeWidth={1.6} fill="none">
          <circle cx={cx} cy={cy} r={r * 0.9} />
          <path d={`M ${cx - r * 0.6} ${cy} Q ${cx} ${cy - r * 0.7} ${cx + r * 0.6} ${cy}`} />
        </g>
      );
    default:
      return (
        <g>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={1.6} />
          <circle cx={cx} cy={cy} r={r * 0.3} fill={color} />
        </g>
      );
  }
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
                stroke={roadColorHex === "#1e293b" ? "#e2e8f0" : roadColorHex}
                strokeWidth={roadWallPx}
                strokeDasharray={getStrokeDash(roadLineType)}
              />
              <line
                x1="12"
                y1={108 + roadHalfPx}
                x2="348"
                y2={108 + roadHalfPx}
                stroke={roadColorHex === "#1e293b" ? "#e2e8f0" : roadColorHex}
                strokeWidth={roadWallPx}
                strokeDasharray={getStrokeDash(roadLineType)}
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
                stroke={roadColorHex === "#1e293b" ? "#e2e8f0" : roadColorHex}
                strokeWidth={Math.max(1, roadWallPx)}
                strokeDasharray={getStrokeDash(roadLineType)}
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
            stroke={activeColor === "#1e293b" ? "#f8fafc" : activeColor}
            strokeWidth={lineStrokePx}
            strokeDasharray={getStrokeDash(activeSymbol)}
          />

          {/* Preview Simbol Titik */}
          {!isLineOnly &&
            renderPointGlyph(
              activeSymbol,
              58,
              54,
              symRadiusPx,
              activeColor === "#1e293b" ? "#f8fafc" : activeColor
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
