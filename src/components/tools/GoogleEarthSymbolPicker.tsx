"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  GOOGLE_EARTH_SYMBOLS,
  getGoogleEarthSymbol,
  type GoogleEarthGlyphShape,
  type GoogleEarthSymbolOption,
} from "@/lib/google-earth-symbols";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function GoogleEarthGlyphSvg({
  shape,
  color,
  size = 16,
}: {
  shape: GoogleEarthGlyphShape;
  color: string;
  size?: number;
}) {
  const stroke = color === "#f8fafc" ? "#334155" : "#ffffff";
  switch (shape) {
    case "pushpin":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <path
            d="M11.5 2.5L17.5 8.5L15 11L11.5 10.5L7.5 14.5L5.5 12.5L9.5 8.5L9 5L11.5 2.5Z"
            fill={color}
            stroke={stroke}
            strokeWidth="1.1"
          />
          <line x1="6.5" y1="13.5" x2="3" y2="17" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case "diamond":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <polygon points="10,2 18,10 10,18 2,10" fill={color} stroke={stroke} strokeWidth="1.2" />
        </svg>
      );
    case "square":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <rect x="3" y="3" width="14" height="14" rx="2" fill={color} stroke={stroke} strokeWidth="1.2" />
        </svg>
      );
    case "triangle":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <polygon points="10,3 17.5,16.5 2.5,16.5" fill={color} stroke={stroke} strokeWidth="1.2" />
        </svg>
      );
    case "star":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <polygon
            points="10,2 12.4,7.2 18,7.8 13.8,11.6 15,17.2 10,14.2 5,17.2 6.2,11.6 2,7.8 7.6,7.2"
            fill={color}
            stroke={stroke}
            strokeWidth="1"
          />
        </svg>
      );
    case "target":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <circle cx="10" cy="10" r="7" fill="none" stroke={color} strokeWidth="1.8" />
          <circle cx="10" cy="10" r="3" fill={color} />
        </svg>
      );
    case "donut":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <circle cx="10" cy="10" r="6.5" fill="none" stroke={color} strokeWidth="3.5" />
        </svg>
      );
    case "flag":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <line x1="4.5" y1="3" x2="4.5" y2="17" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
          <polygon points="5,3.5 16.5,6.5 5,10.5" fill={color} />
        </svg>
      );
    case "cross":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <line x1="10" y1="2.5" x2="10" y2="17.5" stroke={color} strokeWidth="1.8" />
          <line x1="2.5" y1="10" x2="17.5" y2="10" stroke={color} strokeWidth="1.8" />
          <circle cx="10" cy="10" r="4.5" fill="none" stroke={color} strokeWidth="1.2" />
        </svg>
      );
    case "info":
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <circle cx="10" cy="10" r="7.5" fill={color} stroke={stroke} strokeWidth="1.1" />
          <text x="10" y="13.5" textAnchor="middle" fontSize="10" fontWeight="bold" fill={stroke}>
            !
          </text>
        </svg>
      );
    case "circle":
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0">
          <circle cx="10" cy="10" r="6.5" fill={color} stroke={stroke} strokeWidth="1.2" />
          <circle cx="10" cy="10" r="2.2" fill={stroke} />
        </svg>
      );
  }
}

export function GoogleEarthSymbolThumb({
  symbol,
  size = 18,
}: {
  symbol: GoogleEarthSymbolOption;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return <GoogleEarthGlyphSvg shape={symbol.glyphShape} color={symbol.hexColor} size={size} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={symbol.iconUrl}
      alt={symbol.label}
      width={size}
      height={size}
      onError={() => setImgFailed(true)}
      className="shrink-0 object-contain"
      style={{ width: size, height: size }}
    />
  );
}

interface GoogleEarthSymbolPickerProps {
  value: string;
  onChange: (symbolId: string) => void;
  compact?: boolean;
}

const SYMBOL_CATEGORIES: Array<GoogleEarthSymbolOption["category"]> = [
  "Pushpin",
  "Lingkaran",
  "Bentuk & Geometri",
  "Utilitas & Tanda",
];

export function GoogleEarthSymbolPicker({
  value,
  onChange,
  compact = false,
}: GoogleEarthSymbolPickerProps) {
  const [open, setOpen] = useState(false);
  const current = getGoogleEarthSymbol(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        className={`flex w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-background text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
          compact ? "h-8 px-2 text-xs" : "h-9 px-3 text-sm"
        }`}
        title={current.label}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <GoogleEarthSymbolThumb symbol={current} size={compact ? 14 : 16} />
          <span className="truncate font-medium">{current.label}</span>
        </span>
        <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-2">
        <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Simbol Google Earth (KML)
        </div>
        <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
          {SYMBOL_CATEGORIES.map((cat) => {
            const items = GOOGLE_EARTH_SYMBOLS.filter((s) => s.category === cat);
            return (
              <div key={cat} className="space-y-1">
                <div className="px-1 text-[10px] font-semibold text-muted-foreground">
                  {cat}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {items.map((opt) => {
                    const isSelected = opt.id === current.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChange(opt.id);
                          setOpen(false);
                        }}
                        className={`flex items-center justify-between gap-1.5 rounded px-1.5 py-1 text-left text-[11px] transition-colors ${
                          isSelected
                            ? "bg-primary/10 font-medium text-primary ring-1 ring-primary/40"
                            : "hover:bg-muted"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <GoogleEarthSymbolThumb symbol={opt} size={15} />
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {isSelected && <Check className="h-3 w-3 shrink-0 text-primary" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
