"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface CadSymbolOption {
  value: string;
  label: string;
  shortLabel: string;
  kind: "point" | "line";
}

export interface CadColorOption {
  value: number;
  label: string;
  hex: string;
}

export const CAD_SYMBOL_OPTIONS: CadSymbolOption[] = [
  { value: "SYM_ODF_OTB", label: "Titik: ODF / OTB ([ | | ])", shortLabel: "ODF / OTB", kind: "point" },
  { value: "SYM_ODC_LEGEND", label: "Titik: ODC (Segitiga Bertingkat)", shortLabel: "ODC Segitiga", kind: "point" },
  { value: "SYM_ODP_AERIAL", label: "Titik: ODP Areal Exist (△)", shortLabel: "ODP Areal", kind: "point" },
  { value: "SYM_ODP_AERIAL_NEW", label: "Titik: ODP Areal New (▲)", shortLabel: "ODP Areal New", kind: "point" },
  { value: "SYM_ODP_PEDESTAL", label: "Titik: ODP Pedestal (▽+▽)", shortLabel: "ODP Pedestal", kind: "point" },
  { value: "SYM_ODP_DINDING", label: "Titik: ODP Dinding Exist (▽)", shortLabel: "ODP Dinding", kind: "point" },
  { value: "SYM_ODP_DINDING_NEW", label: "Titik: ODP Dinding New (▼)", shortLabel: "ODP Dinding New", kind: "point" },
  { value: "SYM_OTP", label: "Titik: OTP (△+○)", shortLabel: "OTP", kind: "point" },
  { value: "SYM_HANDHOLE_BOX", label: "Titik: Handhole ([|HH|])", shortLabel: "Handhole HH", kind: "point" },
  { value: "SYM_MANHOLE_BOX", label: "Titik: Manhole ([|MH|])", shortLabel: "Manhole MH", kind: "point" },
  { value: "SYM_MSAN", label: "Titik: MSAN (Trapesium)", shortLabel: "MSAN", kind: "point" },
  { value: "SYM_SAMBUNGAN_TOTAL", label: "Titik: Sambungan Total (─⊘─)", shortLabel: "Smb. Total", kind: "point" },
  { value: "SYM_SAMBUNGAN_SUNTIK", label: "Titik: Sambungan Suntik (┌⊘─)", shortLabel: "Smb. Suntik", kind: "point" },
  { value: "SYM_SLACT_NON_JOINT", label: "Titik: Slact Non Joint (⊕)", shortLabel: "Slact Non Joint", kind: "point" },
  { value: "SYM_ROSET", label: "Titik: Roset (回+•)", shortLabel: "Roset", kind: "point" },
  { value: "SYM_CONNECTOR", label: "Titik: Connector (→←)", shortLabel: "Connector", kind: "point" },
  { value: "SYM_OAN_DLC_MSOAN", label: "Titik: OAN / DLC / MSOAN (Y)", shortLabel: "OAN/DLC", kind: "point" },
  { value: "SYM_TIANG_7M_BARU", label: "Titik: Tiang 7m Baru (●)", shortLabel: "Tiang 7m Baru", kind: "point" },
  { value: "SYM_TIANG_7M_EXIST", label: "Titik: Tiang 7m Exist (○)", shortLabel: "Tiang 7m Exist", kind: "point" },
  { value: "SYM_NEW_POLE", label: "Titik: Tiang Baru / Solid Dot (●)", shortLabel: "Tiang Baru", kind: "point" },
  { value: "SYM_EXISTING_POLE", label: "Titik: Tiang Eksisting (TEMPLATE)", shortLabel: "Tiang Exist", kind: "point" },
  { value: "SYM_TIANG", label: "Titik: Tiang Silang (⊗)", shortLabel: "Tiang Silang", kind: "point" },
  { value: "SYM_ODP", label: "Titik: ODP (TEMPLATE)", shortLabel: "ODP", kind: "point" },
  { value: "SYM_ODC", label: "Titik: ODC (TEMPLATE)", shortLabel: "ODC", kind: "point" },
  { value: "SYM_HH", label: "Titik: Handhole / HH (TEMPLATE)", shortLabel: "Handhole", kind: "point" },
  { value: "SYM_CLOSURE", label: "Titik: Closure (TEMPLATE)", shortLabel: "Closure", kind: "point" },
  { value: "SYM_OTB", label: "Titik: OTB / ODF (TEMPLATE)", shortLabel: "OTB / ODF", kind: "point" },
  { value: "SYM_SLACK_SUPPORT", label: "Titik: Slack Support (TEMPLATE)", shortLabel: "Slack Supp.", kind: "point" },
  { value: "SYM_STO_OLT", label: "Titik: STO / OLT (TEMPLATE)", shortLabel: "STO / OLT", kind: "point" },
  { value: "TOWER", label: "Titik: Tower / Site (TEMPLATE)", shortLabel: "Tower", kind: "point" },
  { value: "SYM_SOLID_DOT", label: "Titik: Bulat Penuh Hatch (●)", shortLabel: "Bulat Penuh", kind: "point" },
  { value: "SYM_DEFAULT", label: "Titik: Lingkaran Titik (⊙)", shortLabel: "Lingkaran", kind: "point" },
  { value: "LINE_CONTINUOUS", label: "Garis: Penuh / Kabel (───)", shortLabel: "Garis Penuh", kind: "line" },
  { value: "LINE_DASHED", label: "Garis: Putus / Galian (- - -)", shortLabel: "Garis Putus", kind: "line" },
  { value: "LINE_DASHDOT", label: "Garis: Rencana (_ . _)", shortLabel: "Garis-Titik", kind: "line" },
  { value: "LINE_DOTTED", label: "Garis: Titik-Titik (. . .)", shortLabel: "Titik-Titik", kind: "line" },
  { value: "LINE_CENTER", label: "Garis: Center (─── - ───)", shortLabel: "Center", kind: "line" },
  { value: "LINE_HIDDEN", label: "Garis: Hidden (-- -- --)", shortLabel: "Hidden", kind: "line" },
];

export const CAD_COLOR_OPTIONS: CadColorOption[] = [
  { value: 1, label: "Merah (1)", hex: "#ef4444" },
  { value: 2, label: "Kuning (2)", hex: "#eab308" },
  { value: 3, label: "Hijau (3)", hex: "#22c55e" },
  { value: 4, label: "Cyan (4)", hex: "#06b6d4" },
  { value: 5, label: "Biru (5)", hex: "#3b82f6" },
  { value: 6, label: "Magenta (6)", hex: "#d946ef" },
  { value: 7, label: "Putih / Hitam (7)", hex: "#1e293b" },
  { value: 8, label: "Abu-abu (8)", hex: "#64748b" },
  { value: 9, label: "Abu Muda (9)", hex: "#94a3b8" },
  { value: 30, label: "Oranye (30)", hex: "#f97316" },
  { value: 92, label: "Hijau Muda (92)", hex: "#4ade80" },
  { value: 140, label: "Biru Muda (140)", hex: "#38bdf8" },
  { value: 210, label: "Ungu (210)", hex: "#a855f7" },
  { value: 34, label: "Coklat (34)", hex: "#a16207" },
  { value: 230, label: "Pink (230)", hex: "#ec4899" },
];

export const ACI_TO_HEX: Record<number, string> = Object.fromEntries(
  CAD_COLOR_OPTIONS.map((c) => [c.value, c.hex])
);

export function resolveCadDarkBgColor(colorHex: string): string {
  return colorHex === "#1e293b" ? "#f8fafc" : colorHex;
}

export function getCadStrokeDash(symbolOrType: string): string | undefined {
  if (symbolOrType.includes("DASHED")) return "8 4";
  if (symbolOrType.includes("DASHDOT")) return "10 4 2 4";
  if (symbolOrType.includes("DOTTED")) return "2 4";
  if (symbolOrType.includes("CENTER")) return "14 4 4 4";
  if (symbolOrType.includes("HIDDEN")) return "5 3";
  return undefined;
}

export function renderCadPointGlyph(
  symbol: string,
  cx: number,
  cy: number,
  r: number,
  color: string
) {
  switch (symbol) {
    case "SYM_ODF_OTB":
      return (
        <g stroke={color} strokeWidth={1.4} fill="none">
          <rect x={cx - r * 1.2} y={cy - r * 0.65} width={r * 2.4} height={r * 1.3} />
          <line x1={cx - r * 0.72} y1={cy - r * 0.65} x2={cx - r * 0.72} y2={cy + r * 0.65} />
          <line x1={cx + r * 0.72} y1={cy - r * 0.65} x2={cx + r * 0.72} y2={cy + r * 0.65} />
        </g>
      );
    case "SYM_ODC_LEGEND":
      return (
        <g stroke={color} strokeWidth={1.4} fill="none">
          <polygon
            points={`${cx},${cy - r * 1.1} ${cx + r * 1.1},${cy + r * 0.9} ${cx - r * 1.1},${cy + r * 0.9}`}
          />
          <polygon
            points={`${cx},${cy - r * 0.35} ${cx + r * 0.55},${cy + r * 0.65} ${cx - r * 0.55},${cy + r * 0.65}`}
          />
          <line x1={cx} y1={cy - r * 1.1} x2={cx} y2={cy + r * 0.9} />
        </g>
      );
    case "SYM_ODP_AERIAL":
      return (
        <polygon
          points={`${cx},${cy - r * 1.1} ${cx + r * 1.05},${cy + r * 0.85} ${cx - r * 1.05},${cy + r * 0.85}`}
          fill="none"
          stroke={color}
          strokeWidth={1.6}
        />
      );
    case "SYM_ODP_AERIAL_NEW":
      return (
        <polygon
          points={`${cx},${cy - r * 1.1} ${cx + r * 1.05},${cy + r * 0.85} ${cx - r * 1.05},${cy + r * 0.85}`}
          fill={color}
          stroke={color}
          strokeWidth={1.2}
        />
      );
    case "SYM_ODP_PEDESTAL":
      return (
        <g stroke={color} strokeWidth={1.4} fill="none">
          <polygon
            points={`${cx - r * 1.05},${cy - r * 0.85} ${cx + r * 1.05},${cy - r * 0.85} ${cx},${cy + r * 1.1}`}
          />
          <polygon
            points={`${cx - r * 0.55},${cy - r * 0.85} ${cx + r * 0.55},${cy - r * 0.85} ${cx},${cy + r * 0.25}`}
          />
          <line x1={cx} y1={cy + r * 0.25} x2={cx} y2={cy + r * 1.1} />
        </g>
      );
    case "SYM_ODP_DINDING":
      return (
        <polygon
          points={`${cx - r * 1.05},${cy - r * 0.85} ${cx + r * 1.05},${cy - r * 0.85} ${cx},${cy + r * 1.1}`}
          fill="none"
          stroke={color}
          strokeWidth={1.6}
        />
      );
    case "SYM_ODP_DINDING_NEW":
      return (
        <polygon
          points={`${cx - r * 1.05},${cy - r * 0.85} ${cx + r * 1.05},${cy - r * 0.85} ${cx},${cy + r * 1.1}`}
          fill={color}
          stroke={color}
          strokeWidth={1.2}
        />
      );
    case "SYM_OTP":
      return (
        <g stroke={color} strokeWidth={1.4} fill="none">
          <polygon
            points={`${cx},${cy - r * 1.1} ${cx + r * 1.05},${cy + r * 0.85} ${cx - r * 1.05},${cy + r * 0.85}`}
          />
          <circle cx={cx} cy={cy + r * 0.15} r={r * 0.65} />
        </g>
      );
    case "SYM_HANDHOLE_BOX":
    case "SYM_MANHOLE_BOX": {
      const code = symbol === "SYM_MANHOLE_BOX" ? "MH" : "HH";
      return (
        <g>
          <rect
            x={cx - r * 1.25}
            y={cy - r * 0.7}
            width={r * 2.5}
            height={r * 1.4}
            fill="none"
            stroke={color}
            strokeWidth={1.4}
          />
          <line
            x1={cx - r * 0.75}
            y1={cy - r * 0.7}
            x2={cx - r * 0.75}
            y2={cy + r * 0.7}
            stroke={color}
            strokeWidth={1.2}
          />
          <line
            x1={cx + r * 0.75}
            y1={cy - r * 0.7}
            x2={cx + r * 0.75}
            y2={cy + r * 0.7}
            stroke={color}
            strokeWidth={1.2}
          />
          <text
            x={cx}
            y={cy + r * 0.28}
            textAnchor="middle"
            fontSize={Math.max(5.5, r * 0.7)}
            fill={color}
            fontFamily="monospace"
            fontWeight="bold"
          >
            {code}
          </text>
        </g>
      );
    }
    case "SYM_MSAN":
      return (
        <g stroke={color} strokeWidth={1.5} fill="none">
          <polygon
            points={`${cx - r * 0.75},${cy - r * 1.05} ${cx + r * 0.75},${cy - r * 0.55} ${cx + r * 0.75},${cy + r * 0.55} ${cx - r * 0.75},${cy + r * 1.05}`}
          />
          <line x1={cx - r * 0.1} y1={cy - r * 0.83} x2={cx - r * 0.1} y2={cy + r * 0.83} />
        </g>
      );
    case "SYM_SAMBUNGAN_TOTAL":
      return (
        <g stroke={color} strokeWidth={1.4} fill="none">
          <line x1={cx - r * 1.3} y1={cy} x2={cx + r * 1.3} y2={cy} />
          <circle cx={cx} cy={cy} r={r * 0.55} fill="#020617" />
          <line x1={cx - r * 0.85} y1={cy + r * 0.85} x2={cx + r * 0.85} y2={cy - r * 0.85} />
        </g>
      );
    case "SYM_SAMBUNGAN_SUNTIK":
      return (
        <g stroke={color} strokeWidth={1.4} fill="none">
          <polyline
            points={`${cx - r * 1.25},${cy + r * 0.55} ${cx - r * 1.25},${cy - r * 0.65} ${cx + r * 1.25},${cy - r * 0.65}`}
          />
          <line x1={cx - r * 1.25} y1={cy + r * 0.15} x2={cx + r * 1.25} y2={cy + r * 0.15} />
          <circle cx={cx} cy={cy + r * 0.15} r={r * 0.45} fill="#020617" />
          <line x1={cx - r * 0.65} y1={cy + r * 0.8} x2={cx + r * 0.65} y2={cy - r * 0.5} />
        </g>
      );
    case "SYM_SLACT_NON_JOINT":
      return (
        <g stroke={color} strokeWidth={1.5} fill="none">
          <circle cx={cx} cy={cy} r={r * 0.85} />
          <line x1={cx - r * 0.85} y1={cy} x2={cx + r * 0.85} y2={cy} />
          <line x1={cx} y1={cy - r * 0.85} x2={cx} y2={cy + r * 0.85} />
        </g>
      );
    case "SYM_ROSET":
      return (
        <g>
          <rect
            x={cx - r * 0.85}
            y={cy - r * 0.85}
            width={r * 1.7}
            height={r * 1.7}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
          />
          <circle cx={cx} cy={cy} r={r * 0.55} fill="none" stroke={color} strokeWidth={1.3} />
          <circle cx={cx} cy={cy} r={r * 0.2} fill={color} />
        </g>
      );
    case "SYM_CONNECTOR":
      return (
        <g stroke={color} strokeWidth={1.4} fill="none">
          <line x1={cx - r * 1.3} y1={cy} x2={cx + r * 1.3} y2={cy} />
          <polyline points={`${cx - r * 0.7},${cy - r * 0.45} ${cx - r * 0.25},${cy} ${cx - r * 0.7},${cy + r * 0.45}`} />
          <polyline points={`${cx + r * 0.7},${cy - r * 0.45} ${cx + r * 0.25},${cy} ${cx + r * 0.7},${cy + r * 0.45}`} />
        </g>
      );
    case "SYM_OAN_DLC_MSOAN":
      return (
        <g stroke={color} strokeWidth={1.5} fill="none">
          <circle cx={cx} cy={cy} r={r * 0.9} />
          <line x1={cx} y1={cy} x2={cx} y2={cy + r * 0.85} />
          <line x1={cx} y1={cy} x2={cx - r * 0.65} y2={cy - r * 0.6} />
          <line x1={cx} y1={cy} x2={cx + r * 0.65} y2={cy - r * 0.6} />
        </g>
      );
    case "SYM_TIANG_7M_BARU":
      return <circle cx={cx} cy={cy} r={r * 0.9} fill={color} stroke={color} strokeWidth={1.2} />;
    case "SYM_TIANG_7M_EXIST":
      return <circle cx={cx} cy={cy} r={r * 0.9} fill="none" stroke={color} strokeWidth={1.6} />;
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
          <line
            x1={cx - r}
            y1={cy - r * 0.85}
            x2={cx + r}
            y2={cy + r * 0.85}
            stroke={color}
            strokeWidth={1.2}
          />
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
            y={cy + r * 0.32}
            textAnchor="middle"
            fontSize={Math.max(6, r * 0.85)}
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
          <polygon
            points={`${cx},${cy - r * 1.15} ${cx + r * 0.9},${cy + r} ${cx - r * 0.9},${cy + r}`}
          />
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

export function CadSymbolThumb({
  symbol,
  colorHex,
  size = 20,
}: {
  symbol: string;
  colorHex: string;
  size?: number;
}) {
  const strokeColor = resolveCadDarkBgColor(colorHex);
  const isLine = symbol.startsWith("LINE_");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      className="shrink-0 rounded bg-slate-950 ring-1 ring-slate-700"
    >
      {isLine ? (
        <line
          x1="4"
          y1="14"
          x2="24"
          y2="14"
          stroke={strokeColor}
          strokeWidth="2.4"
          strokeDasharray={getCadStrokeDash(symbol)}
        />
      ) : (
        renderCadPointGlyph(symbol, 14, 14, 7.5, strokeColor)
      )}
    </svg>
  );
}

/**
 * Tombol Popover visual untuk memilih simbol atau pola garis CAD dengan thumbnail SVG.
 */
export function CadSymbolPickerButton({
  value,
  colorHex = "#ef4444",
  onChange,
  compact = false,
}: {
  value: string;
  colorHex?: string;
  onChange: (nextSymbol: string) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "point" | "line">("all");
  const current = CAD_SYMBOL_OPTIONS.find((o) => o.value === value) ?? CAD_SYMBOL_OPTIONS[0];

  const filtered = CAD_SYMBOL_OPTIONS.filter((o) => tab === "all" || o.kind === tab);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        className={`flex w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-background text-left transition-colors hover:bg-accent/50 ${
          compact ? "h-8 px-2 text-xs" : "h-9 px-2.5 text-xs"
        }`}
        title={current.label}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <CadSymbolThumb symbol={current.value} colorHex={colorHex} size={compact ? 16 : 18} />
          <span className="truncate font-medium">{current.shortLabel}</span>
        </span>
        <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-2.5">
        <div className="mb-2 flex items-center justify-between gap-1 border-b pb-1.5">
          <span className="text-xs font-semibold">Pilih Simbol / Tipe Garis</span>
          <div className="flex gap-1">
            {(
              [
                ["all", "Semua"],
                ["point", "Simbol"],
                ["line", "Garis"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  tab === k
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <div className="grid max-h-64 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5">
          {filtered.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex flex-col items-center gap-1 rounded-md border p-1.5 text-center transition-colors ${
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border hover:bg-accent/60"
                }`}
                title={opt.label}
              >
                <CadSymbolThumb symbol={opt.value} colorHex={colorHex} size={28} />
                <span className="line-clamp-1 text-[10px] font-medium leading-tight">
                  {opt.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/**
 * Tombol Popover palet warna AutoCAD ACI satu-klik.
 */
export function CadColorPickerButton({
  value,
  onChange,
  compact = false,
}: {
  value: number;
  onChange: (nextColor: number) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = CAD_COLOR_OPTIONS.find((c) => c.value === value) ?? CAD_COLOR_OPTIONS[0];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        className={`flex w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-background text-left transition-colors hover:bg-accent/50 ${
          compact ? "h-8 px-2 text-xs" : "h-9 px-2.5 text-xs"
        }`}
        title={current.label}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/20 shadow-xs"
            style={{ backgroundColor: current.hex }}
          />
          <span className="truncate text-[11px]">{current.label.split(" (")[0]}</span>
        </span>
        <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-2.5">
        <div className="mb-2 text-xs font-semibold">Pilih Warna AutoCAD (ACI)</div>
        <div className="grid grid-cols-5 gap-1.5">
          {CAD_COLOR_OPTIONS.map((opt) => {
            const active = opt.value === current.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`flex flex-col items-center gap-0.5 rounded-md border p-1 transition-colors ${
                  active ? "border-primary bg-primary/10" : "border-transparent hover:bg-accent"
                }`}
                title={opt.label}
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-black/20 shadow-xs"
                  style={{ backgroundColor: opt.hex }}
                >
                  {active && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                </span>
                <span className="max-w-full truncate text-[9px] text-muted-foreground">
                  {opt.label.split(" (")[0]}
                </span>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
