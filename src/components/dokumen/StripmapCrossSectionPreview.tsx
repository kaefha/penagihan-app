"use client";

import type { StripmapStation } from "@/types/opname";

function parseMeters(raw?: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(",", ".").replace(/[^0-9.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Ilustrasi visual penampang/strip jalan (kiri ke kanan: Drainase L, Bahu L, Aspal, Bahu R, Drainase R)
 * beserta simulasi posisi garis utilitas merah berdasarkan Jarak Penempatan Instalasi (L/R).
 */
export function StripmapCrossSectionPreview({
  station,
}: {
  station: StripmapStation;
}) {
  const drainL = parseMeters(station.drainaseL);
  const bahuL = parseMeters(station.bahuJalanL);
  const aspal = parseMeters(station.aspal);
  const bahuR = parseMeters(station.bahuJalanR);
  const drainR = parseMeters(station.drainaseR);
  const jarakL = parseMeters(station.jarakInstalasiL);
  const jarakR = parseMeters(station.jarakInstalasiR);

  const totalWidthM = Math.max(
    1,
    drainL + bahuL + aspal + bahuR + drainR
  );

  // Horizontal SVG canvas (Top-down strip view rotated vertically or horizontal cross-section)
  // Let's render Top-to-Bottom matching the Stripmap table rows:
  // Top = Jarak (L) -> Drainase (L) -> Bahu (L) -> Aspal -> Bahu (R) -> Drainase (R) -> Jarak (R)
  const W = 520;
  const padX = 18;
  const stripW = W - padX * 2;
  const padY = 14;
  const stripH = 166;
  const H = stripH + padY * 2;

  const scale = stripH / totalWidthM;
  const hDrainL = drainL * scale;
  const hBahuL = bahuL * scale;
  const hAspal = aspal * scale;
  const hBahuR = bahuR * scale;
  const hDrainR = drainR * scale;

  const yDrainL = padY;
  const yBahuL = yDrainL + hDrainL;
  const yAspal = yBahuL + hBahuL;
  const yBahuR = yAspal + hAspal;
  const yDrainR = yBahuR + hBahuR;

  // Jarak penempatan diukur dari tepi aspal/jalan ke arah luar (L ke atas, R ke bawah)
  const yUtilL =
    jarakL > 0 ? Math.max(6, yAspal - jarakL * scale) : null;
  const yUtilR =
    jarakR > 0 ? Math.min(H - 6, yBahuR + jarakR * scale) : null;

  return (
    <div className="space-y-1.5 rounded-md border bg-background p-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="font-medium text-foreground">
          Simulasi Ilustrasi Penampang &amp; Posisi Utilitas (KM {station.km || "-"})
        </span>
        <span className="text-muted-foreground tabular-nums">
          Total Lebar: {totalWidthM.toFixed(1)} m
        </span>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded border bg-slate-50 dark:bg-slate-950"
      >
        {/* Drainase L */}
        {hDrainL > 0 && (
          <g>
            <rect
              x={padX}
              y={yDrainL}
              width={stripW}
              height={hDrainL}
              fill="#d6dce5"
              stroke="#64748b"
              strokeWidth={0.8}
            />
            {hDrainL >= 13 && (
              <text
                x={padX + 6}
                y={yDrainL + hDrainL / 2 + 3.5}
                fontSize="9.5"
                fill="#1e293b"
                fontWeight="600"
              >
                Drainase (L): {drainL.toFixed(1)} m
              </text>
            )}
          </g>
        )}

        {/* Bahu Jalan L */}
        {hBahuL > 0 && (
          <g>
            <rect
              x={padX}
              y={yBahuL}
              width={stripW}
              height={hBahuL}
              fill="#c9c9c9"
              stroke="#64748b"
              strokeWidth={0.8}
            />
            {hBahuL >= 12 && (
              <text
                x={padX + 6}
                y={yBahuL + hBahuL / 2 + 3.5}
                fontSize="9.5"
                fill="#1e293b"
                fontWeight="600"
              >
                Bahu (L): {bahuL.toFixed(1)} m
              </text>
            )}
          </g>
        )}

        {/* Aspal / Pavement */}
        {hAspal > 0 && (
          <g>
            <rect
              x={padX}
              y={yAspal}
              width={stripW}
              height={hAspal}
              fill="#fbe5d6"
              stroke="#64748b"
              strokeWidth={0.9}
            />
            {/* Garis tengah jalan */}
            <line
              x1={padX + 8}
              y1={yAspal + hAspal / 2}
              x2={padX + stripW - 8}
              y2={yAspal + hAspal / 2}
              stroke="#9a3412"
              strokeWidth={1.2}
              strokeDasharray="10 6"
              opacity={0.45}
            />
            {hAspal >= 14 && (
              <text
                x={W / 2}
                y={yAspal + hAspal / 2 + 3.5}
                textAnchor="middle"
                fontSize="10"
                fill="#7c2d12"
                fontWeight="700"
              >
                Aspal / Pavement: {aspal.toFixed(1)} m
              </text>
            )}
          </g>
        )}

        {/* Bahu Jalan R */}
        {hBahuR > 0 && (
          <g>
            <rect
              x={padX}
              y={yBahuR}
              width={stripW}
              height={hBahuR}
              fill="#c9c9c9"
              stroke="#64748b"
              strokeWidth={0.8}
            />
            {hBahuR >= 12 && (
              <text
                x={padX + 6}
                y={yBahuR + hBahuR / 2 + 3.5}
                fontSize="9.5"
                fill="#1e293b"
                fontWeight="600"
              >
                Bahu (R): {bahuR.toFixed(1)} m
              </text>
            )}
          </g>
        )}

        {/* Drainase R */}
        {hDrainR > 0 && (
          <g>
            <rect
              x={padX}
              y={yDrainR}
              width={stripW}
              height={hDrainR}
              fill="#d6dce5"
              stroke="#64748b"
              strokeWidth={0.8}
            />
            {hDrainR >= 13 && (
              <text
                x={padX + 6}
                y={yDrainR + hDrainR / 2 + 3.5}
                fontSize="9.5"
                fill="#1e293b"
                fontWeight="600"
              >
                Drainase (R): {drainR.toFixed(1)} m
              </text>
            )}
          </g>
        )}

        {/* Simulasi Kabel Utilitas Sisi L */}
        {yUtilL !== null && (
          <g>
            <line
              x1={padX - 4}
              y1={yUtilL}
              x2={padX + stripW + 4}
              y2={yUtilL}
              stroke="#ef4444"
              strokeWidth={2.5}
            />
            {/* Panah jarak dari tepi aspal (L) */}
            <line
              x1={W - 95}
              y1={yUtilL}
              x2={W - 95}
              y2={yAspal}
              stroke="#0f172a"
              strokeWidth={1.2}
            />
            <polygon
              points={`${W - 95},${yUtilL} ${W - 98},${yUtilL + 5} ${W - 92},${yUtilL + 5}`}
              fill="#0f172a"
            />
            <polygon
              points={`${W - 95},${yAspal} ${W - 98},${yAspal - 5} ${W - 92},${yAspal - 5}`}
              fill="#0f172a"
            />
            <rect
              x={W - 88}
              y={(yUtilL + yAspal) / 2 - 8}
              width={66}
              height={16}
              rx={3}
              fill="#fef08a"
              stroke="#ca8a04"
              strokeWidth={0.7}
            />
            <text
              x={W - 55}
              y={(yUtilL + yAspal) / 2 + 3.5}
              textAnchor="middle"
              fontSize="9"
              fill="#713f12"
              fontWeight="700"
            >
              L: {jarakL.toFixed(1)} m
            </text>
          </g>
        )}

        {/* Simulasi Kabel Utilitas Sisi R */}
        {yUtilR !== null && (
          <g>
            <line
              x1={padX - 4}
              y1={yUtilR}
              x2={padX + stripW + 4}
              y2={yUtilR}
              stroke="#ef4444"
              strokeWidth={2.5}
            />
            {/* Panah jarak dari tepi aspal (R) */}
            <line
              x1={W - 95}
              y1={yBahuR}
              x2={W - 95}
              y2={yUtilR}
              stroke="#0f172a"
              strokeWidth={1.2}
            />
            <polygon
              points={`${W - 95},${yBahuR} ${W - 98},${yBahuR + 5} ${W - 92},${yBahuR + 5}`}
              fill="#0f172a"
            />
            <polygon
              points={`${W - 95},${yUtilR} ${W - 98},${yUtilR - 5} ${W - 92},${yUtilR - 5}`}
              fill="#0f172a"
            />
            <rect
              x={W - 88}
              y={(yBahuR + yUtilR) / 2 - 8}
              width={66}
              height={16}
              rx={3}
              fill="#fef08a"
              stroke="#ca8a04"
              strokeWidth={0.7}
            />
            <text
              x={W - 55}
              y={(yBahuR + yUtilR) / 2 + 3.5}
              textAnchor="middle"
              fontSize="9"
              fill="#713f12"
              fontWeight="700"
            >
              R: {jarakR.toFixed(1)} m
            </text>
          </g>
        )}
      </svg>

      <div className="flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2.5 w-4 rounded-xs border border-slate-500 bg-[#d6dce5]" />
          Drainase
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2.5 w-4 rounded-xs border border-slate-500 bg-[#c9c9c9]" />
          Bahu Jalan
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2.5 w-4 rounded-xs border border-slate-500 bg-[#fbe5d6]" />
          Aspal
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-0.5 w-4 bg-red-500" />
          Posisi Kabel Utilitas
        </span>
      </div>
    </div>
  );
}
