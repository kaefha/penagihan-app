"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, ExternalLink, FilterX, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { buildXlsxWorkbookBuffer, triggerBlobDownload } from "@/lib/spreadsheet-io";
import { ActivityHeatmapCard } from "@/components/dashboard/ActivityHeatmapCard";
import type {
  DashboardActivityEvent,
  DashboardLopSummaryItem,
} from "@/app/api/dashboard/summary/route";

type StatusGroupFilter = "ALL" | "RFS" | "OGP" | "DROP";

interface MilestoneCategoryConfig {
  key: string;
  label: string;
  color: string;
}

const MILESTONE_CATEGORIES: readonly MilestoneCategoryConfig[] = [
  { key: "6. RFS", label: "RFS", color: "#b91c1c" },
  { key: "0. Drop", label: "Drop", color: "#dc2626" },
  { key: "3. Perizinan", label: "Perizinan", color: "#18181b" },
  { key: "4. Matdel", label: "Matdel", color: "#15803d" },
  { key: "2. Aanwijzing", label: "Aanwijzing", color: "#9ca3af" },
  { key: "5. Instalasi", label: "Instalasi", color: "#52525b" },
  { key: "1. Penunjukan Subkon", label: "Penunjukan Subkon", color: "#2563eb" },
];

const OGP_MILESTONES = new Set([
  "1. Penunjukan Subkon",
  "2. Aanwijzing",
  "3. Perizinan",
  "4. Matdel",
  "5. Instalasi",
]);

function formatInteger(value: number): string {
  return new Intl.NumberFormat("id-ID").format(Math.round(value));
}

function formatRupiahFull(value: number): string {
  return `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(value))}`;
}

function formatRupiahCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `Rp ${(value / 1_000_000_000).toFixed(1).replace(".", ",")} M`;
  }
  if (abs >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toFixed(1).replace(".", ",")} Jt`;
  }
  if (abs >= 1_000) {
    return `Rp ${(value / 1_000).toFixed(0)} Rb`;
  }
  return `Rp ${Math.round(value)}`;
}

function formatPercent(part: number, total: number): string {
  if (total <= 0) return "0,0%";
  return `${((part / total) * 100).toFixed(1).replace(".", ",")}%`;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeDonutArc(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
): string {
  const sweep = Math.min(endAngle - startAngle, 359.999);
  const effectiveEnd = startAngle + sweep;
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, effectiveEnd);
  const p3 = polarToCartesian(cx, cy, innerR, effectiveEnd);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = sweep > 180 ? 1 : 0;

  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    "Z",
  ].join(" ");
}

function RegionBarChart({
  title,
  subtitle,
  totalValue,
  buckets,
}: {
  title: string;
  subtitle: string;
  totalValue: number;
  buckets: Array<{ region: string; value: number }>;
}) {
  const maxVal = Math.max(1, ...buckets.map((b) => b.value));

  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="space-y-0.5">
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs text-muted-foreground">{subtitle}</div>
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
        {formatRupiahFull(totalValue)}
      </div>

      <div className="relative mt-4 pt-2">
        <div className="pointer-events-none absolute inset-x-0 top-2 bottom-6 flex flex-col justify-between">
          <div className="border-t border-border/50" />
          <div className="border-t border-border/50" />
          <div className="border-t border-border/50" />
        </div>

        <div
          className="relative grid items-end gap-2"
          style={{
            gridTemplateColumns: `repeat(${Math.max(buckets.length, 1)}, minmax(0, 1fr))`,
          }}
        >
          {buckets.map((bucket) => {
            const pct = Math.round((bucket.value / maxVal) * 100);
            const barHeightPct = bucket.value > 0 ? Math.max(10, pct) : 4;
            return (
              <div
                key={bucket.region}
                className="flex flex-col items-center gap-1.5"
                title={`${bucket.region}: ${formatRupiahFull(bucket.value)}`}
              >
                <div className="flex h-24 w-full items-end justify-center px-1">
                  <div
                    className="w-full max-w-[84px] rounded-t-md bg-muted-foreground/65 transition-all hover:bg-primary/80"
                    style={{ height: `${barHeightPct}%` }}
                  />
                </div>
                <span className="max-w-full truncate text-xs text-muted-foreground">
                  {bucket.region}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function DashboardAnalyticsView() {
  const [lops, setLops] = useState<DashboardLopSummaryItem[]>([]);
  const [activityEvents, setActivityEvents] = useState<DashboardActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [statusGroupFilter, setStatusGroupFilter] = useState<StatusGroupFilter>("ALL");
  const [milestoneFilter, setMilestoneFilter] = useState<string | null>(null);
  const [subMilestoneFilter, setSubMilestoneFilter] = useState<string | null>(null);
  const [kendalaFilter, setKendalaFilter] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard/summary")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Fetch error"))))
      .then((data) => {
        if (!active) return;
        setLops(Array.isArray(data?.lops) ? data.lops : []);
        setActivityEvents(Array.isArray(data?.activityEvents) ? data.activityEvents : []);
      })
      .catch(() => {
        if (!active) return;
        setLops([]);
        setActivityEvents([]);
      })
      .finally(() => {
        if (!active) return;
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const hasActiveFilter = Boolean(
    statusGroupFilter !== "ALL" ||
      milestoneFilter ||
      subMilestoneFilter ||
      kendalaFilter
  );

  const filteredLops = useMemo(() => {
    return lops.filter((lop) => {
      if (statusGroupFilter === "RFS" && lop.milestoneMain !== "6. RFS") return false;
      if (statusGroupFilter === "DROP" && lop.milestoneMain !== "0. Drop") return false;
      if (statusGroupFilter === "OGP" && !OGP_MILESTONES.has(lop.milestoneMain)) {
        return false;
      }
      if (milestoneFilter) {
        if (milestoneFilter === "__EMPTY__") {
          if (lop.milestoneMain) return false;
        } else if (lop.milestoneMain !== milestoneFilter) {
          return false;
        }
      }
      if (subMilestoneFilter) {
        const sub = lop.milestoneSub || "(Belum diisi)";
        if (sub !== subMilestoneFilter) return false;
      }
      if (kendalaFilter && !lop.kendalaList.includes(kendalaFilter)) {
        return false;
      }
      return true;
    });
  }, [lops, statusGroupFilter, milestoneFilter, subMilestoneFilter, kendalaFilter]);

  const milestoneStats = useMemo(() => {
    const total = filteredLops.length;
    const counts = new Map<string, number>();
    let emptyCount = 0;

    for (const lop of filteredLops) {
      if (!lop.milestoneMain) {
        emptyCount += 1;
      } else {
        counts.set(lop.milestoneMain, (counts.get(lop.milestoneMain) ?? 0) + 1);
      }
    }

    const slices = MILESTONE_CATEGORIES.map((cat) => ({
      ...cat,
      count: counts.get(cat.key) ?? 0,
    }));

    if (emptyCount > 0) {
      slices.push({
        key: "__EMPTY__",
        label: "Belum Diisi",
        color: "#cbd5e1",
        count: emptyCount,
      });
    }

    const rfsCount = counts.get("6. RFS") ?? 0;
    const dropCount = counts.get("0. Drop") ?? 0;
    const ogpCount = Array.from(OGP_MILESTONES).reduce(
      (sum, key) => sum + (counts.get(key) ?? 0),
      0
    );
    const nonDropLops = filteredLops.filter((l) => l.milestoneMain !== "0. Drop");
    const nonDropCount = nonDropLops.length;
    const nonDropNilaiAwal = nonDropLops.reduce((sum, l) => sum + l.nilaiAwal, 0);
    const nonDropNilaiSurvei = nonDropLops.reduce((sum, l) => sum + l.nilaiSurvei, 0);

    return {
      total,
      slices,
      rfsCount,
      dropCount,
      ogpCount,
      nonDropCount,
      nonDropNilaiAwal,
      nonDropNilaiSurvei,
    };
  }, [filteredLops]);

  const boqRegionData = useMemo(() => {
    const regionMap = new Map<
      string,
      { region: string; plan: number; survey: number; prelim: number }
    >();

    for (const lop of filteredLops) {
      const key = lop.region || "Umum";
      const existing = regionMap.get(key) ?? {
        region: key,
        plan: 0,
        survey: 0,
        prelim: 0,
      };
      existing.plan += lop.nilaiAwal;
      existing.survey += lop.nilaiSurvei;
      existing.prelim += lop.nilaiPrelim;
      regionMap.set(key, existing);
    }

    const preferredOrder = ["SBU", "SBT", "SBS"];
    const entries = Array.from(regionMap.values()).sort((a, b) => {
      const ia = preferredOrder.indexOf(a.region.toUpperCase());
      const ib = preferredOrder.indexOf(b.region.toUpperCase());
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.region.localeCompare(b.region);
    });

    if (entries.length === 0) {
      entries.push({ region: "Umum", plan: 0, survey: 0, prelim: 0 });
    }

    const totalPlan = entries.reduce((sum, e) => sum + e.plan, 0);
    const totalSurvey = entries.reduce((sum, e) => sum + e.survey, 0);
    const totalPrelim = entries.reduce((sum, e) => sum + e.prelim, 0);

    return {
      totalPlan,
      totalSurvey,
      totalPrelim,
      planBuckets: entries.map((e) => ({ region: e.region, value: e.plan })),
      surveyBuckets: entries.map((e) => ({ region: e.region, value: e.survey })),
      prelimBuckets: entries.map((e) => ({ region: e.region, value: e.prelim })),
    };
  }, [filteredLops]);

  const highlightStats = useMemo(() => {
    const runningLops = filteredLops.filter(
      (l) => l.milestoneMain !== "6. RFS" && l.milestoneMain !== "0. Drop"
    );

    const statusCounts = new Map<string, number>();
    const kendalaCounts = new Map<string, number>();

    for (const lop of runningLops) {
      const subLabel = lop.milestoneSub || "(Belum diisi)";
      statusCounts.set(subLabel, (statusCounts.get(subLabel) ?? 0) + 1);

      for (const kendala of lop.kendalaList) {
        if (!kendala.trim()) continue;
        kendalaCounts.set(kendala, (kendalaCounts.get(kendala) ?? 0) + 1);
      }
    }

    const topStatus = Array.from(statusCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const topKendala = Array.from(kendalaCounts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      runningCount: runningLops.length,
      topStatus,
      topKendala,
    };
  }, [filteredLops]);

  const donutArcs = useMemo(() => {
    const total = milestoneStats.total;
    if (total <= 0) return [];
    let currentAngle = 0;
    const gap = milestoneStats.slices.filter((s) => s.count > 0).length > 1 ? 1.5 : 0;

    return milestoneStats.slices
      .filter((slice) => slice.count > 0)
      .map((slice) => {
        const span = (slice.count / total) * 360;
        const start = currentAngle + gap / 2;
        const end = currentAngle + span - gap / 2;
        currentAngle += span;
        const safeEnd = end > start ? end : start + 0.5;
        return {
          ...slice,
          path: describeDonutArc(90, 90, 78, 44, start, safeEnd),
        };
      });
  }, [milestoneStats]);

  function resetFilters() {
    setStatusGroupFilter("ALL");
    setMilestoneFilter(null);
    setSubMilestoneFilter(null);
    setKendalaFilter(null);
  }

  async function handleDownloadExcel() {
    setExporting(true);
    try {
      const targetLops = hasActiveFilter
        ? filteredLops
        : lops.filter((l) => l.milestoneMain !== "6. RFS" && l.milestoneMain !== "0. Drop");

      const headers = [
        "No",
        "Site",
        "Nama Site",
        "LOP",
        "Region",
        "Area",
        "District",
        "STO",
        "Milestone",
        "Sub-Milestone",
        "Kendala",
        "Nilai Awal",
        "Nilai Survei",
        "Nilai Prelim",
      ];

      const rows = targetLops.map((lop, idx) => [
        idx + 1,
        lop.site || "-",
        lop.namaSite || "-",
        lop.name,
        lop.region || "-",
        lop.area || "-",
        lop.districtName || "-",
        lop.sto || "-",
        lop.milestoneMain || "-",
        lop.milestoneSub || "-",
        lop.kendalaList.length > 0 ? lop.kendalaList.join(", ") : "-",
        Math.round(lop.nilaiAwal),
        Math.round(lop.nilaiSurvei),
        Math.round(lop.nilaiPrelim),
      ]);

      const buffer = await buildXlsxWorkbookBuffer({
        sheetName: "Highlight Progres FO",
        headers,
        rows,
        colWidths: [6, 16, 26, 28, 12, 16, 18, 12, 22, 32, 34, 18, 18, 18],
        numericColIndices: [0, 11, 12, 13],
      });

      const blob = new Blob([buffer as BlobPart], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      triggerBlobDownload(
        blob,
        `highlight-progres-fo-${new Date().toISOString().slice(0, 10)}.xlsx`
      );
    } finally {
      setExporting(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Memuat ringkasan status milestone &amp; nilai BOQ...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {hasActiveFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-foreground">Filter aktif:</span>
            {statusGroupFilter !== "ALL" && (
              <Badge variant="secondary">Grup: {statusGroupFilter}</Badge>
            )}
            {milestoneFilter && (
              <Badge variant="secondary">
                Milestone: {milestoneFilter === "__EMPTY__" ? "Belum Diisi" : milestoneFilter}
              </Badge>
            )}
            {subMilestoneFilter && (
              <Badge variant="secondary">Progres: {subMilestoneFilter}</Badge>
            )}
            {kendalaFilter && <Badge variant="secondary">Kendala: {kendalaFilter}</Badge>}
            <span className="text-muted-foreground">
              ({formatInteger(filteredLops.length)} site cocok)
            </span>
          </div>
          <Button type="button" variant="outline" size="sm" className="h-8 text-xs" onClick={resetFilters}>
            <FilterX className="mr-1.5 h-3.5 w-3.5" />
            Reset Filter
          </Button>
        </div>
      )}

      {/* 1. Persentase Status Milestone FO */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Persentase Status Milestone FO</CardTitle>
          <CardDescription>
            Persentase dihitung dari data yang sedang tampil ({formatInteger(milestoneStats.total)} site). Klik untuk memfilter.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 xl:grid-cols-12 xl:items-center">
            {/* Donut + Legend */}
            <div className="flex flex-col items-center gap-3.5 sm:flex-row xl:col-span-5">
              <div className="relative h-44 w-44 shrink-0">
                <svg viewBox="0 0 180 180" className="h-full w-full">
                  {milestoneStats.total === 0 ? (
                    <circle
                      cx="90"
                      cy="90"
                      r="61"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="34"
                      className="text-muted/40"
                    />
                  ) : (
                    donutArcs.map((arc) => (
                      <path
                        key={arc.key}
                        d={arc.path}
                        fill={arc.color}
                        className="cursor-pointer transition-opacity hover:opacity-85"
                        onClick={() =>
                          setMilestoneFilter((prev) => (prev === arc.key ? null : arc.key))
                        }
                      >
                        <title>
                          {arc.label}: {formatInteger(arc.count)} ({formatPercent(arc.count, milestoneStats.total)})
                        </title>
                      </path>
                    ))
                  )}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-2xl font-bold tracking-tight tabular-nums">
                    {formatInteger(milestoneStats.total)}
                  </span>
                  <span className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                    TOTAL SITE
                  </span>
                </div>
              </div>

              <div className="w-full min-w-0 space-y-1.5">
                {milestoneStats.slices.map((slice) => {
                  const isActive = milestoneFilter === slice.key;
                  return (
                    <button
                      key={slice.key}
                      type="button"
                      onClick={() =>
                        setMilestoneFilter((prev) => (prev === slice.key ? null : slice.key))
                      }
                      className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-xs transition-colors hover:bg-muted/60 ${
                        isActive ? "bg-muted font-semibold" : ""
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate">{slice.label}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3 tabular-nums">
                        <span className="font-semibold">{formatInteger(slice.count)}</span>
                        <span className="w-11 text-right text-muted-foreground">
                          {formatPercent(slice.count, milestoneStats.total)}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6 KPI Summary Cards */}
            <div className="grid gap-2.5 sm:grid-cols-3 xl:col-span-7">
              <button
                type="button"
                onClick={() => setStatusGroupFilter("ALL")}
                className={`rounded-xl border bg-card p-3.5 text-left transition-colors hover:bg-muted/40 ${
                  statusGroupFilter === "ALL" ? "border-foreground/25" : ""
                }`}
              >
                <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  ALL SITE
                </div>
                <div className="mt-1 text-2xl font-bold tabular-nums">
                  {formatInteger(milestoneStats.total)}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">Semua milestone</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setStatusGroupFilter((prev) => (prev === "RFS" ? "ALL" : "RFS"))
                }
                className={`rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3.5 text-left transition-colors hover:bg-emerald-500/15 ${
                  statusGroupFilter === "RFS" ? "border-emerald-600/50" : ""
                }`}
              >
                <div className="text-[11px] font-medium tracking-wide text-emerald-700 uppercase dark:text-emerald-300">
                  RFS
                </div>
                <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                  {formatInteger(milestoneStats.rfsCount)}
                </div>
                <div className="mt-0.5 text-xs text-emerald-700/80 dark:text-emerald-300/80">
                  {formatPercent(milestoneStats.rfsCount, milestoneStats.nonDropCount)} dari non-drop
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setStatusGroupFilter((prev) => (prev === "OGP" ? "ALL" : "OGP"))
                }
                className={`rounded-xl border border-amber-500/20 bg-amber-500/10 p-3.5 text-left transition-colors hover:bg-amber-500/15 ${
                  statusGroupFilter === "OGP" ? "border-amber-600/50" : ""
                }`}
              >
                <div className="text-[11px] font-medium tracking-wide text-amber-700 uppercase dark:text-amber-300">
                  OGP
                </div>
                <div className="mt-1 text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-300">
                  {formatInteger(milestoneStats.ogpCount)}
                </div>
                <div className="mt-0.5 text-xs text-amber-700/80 dark:text-amber-300/80">
                  Subkon s/d Instalasi
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setStatusGroupFilter((prev) => (prev === "DROP" ? "ALL" : "DROP"))
                }
                className={`rounded-xl border border-rose-500/20 bg-rose-500/10 p-3.5 text-left transition-colors hover:bg-rose-500/15 ${
                  statusGroupFilter === "DROP" ? "border-rose-600/50" : ""
                }`}
              >
                <div className="text-[11px] font-medium tracking-wide text-rose-700 uppercase dark:text-rose-300">
                  DROP
                </div>
                <div className="mt-1 text-2xl font-bold text-rose-700 tabular-nums dark:text-rose-300">
                  {formatInteger(milestoneStats.dropCount)}
                </div>
                <div className="mt-0.5 text-xs text-rose-700/80 dark:text-rose-300/80">
                  {formatPercent(milestoneStats.dropCount, milestoneStats.total)} dari total
                </div>
              </button>

              <div className="rounded-xl border bg-card p-3.5">
                <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  NILAI AWAL
                </div>
                <div
                  className="mt-1 truncate text-2xl font-bold tabular-nums"
                  title={formatRupiahFull(milestoneStats.nonDropNilaiAwal)}
                >
                  {formatRupiahCompact(milestoneStats.nonDropNilaiAwal)}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">Site non-drop</div>
              </div>

              <div className="rounded-xl border bg-card p-3.5">
                <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  NILAI SURVEI
                </div>
                <div
                  className="mt-1 truncate text-2xl font-bold tabular-nums"
                  title={formatRupiahFull(milestoneStats.nonDropNilaiSurvei)}
                >
                  {formatRupiahCompact(milestoneStats.nonDropNilaiSurvei)}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">Site non-drop</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Nilai BOQ — Order FO */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Nilai BOQ — Order FO</CardTitle>
          <CardDescription>
            Nilai per region. Plan BOQ memakai kolom NILAI AWAL, Survey BOQ memakai kolom NILAI SURVEY, dan Prelim memakai kolom NILAI PRELIM.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-3">
            <RegionBarChart
              title="Nilai Plan BOQ"
              subtitle="Order FO • NILAI AWAL"
              totalValue={boqRegionData.totalPlan}
              buckets={boqRegionData.planBuckets}
            />
            <RegionBarChart
              title="Nilai Survey BOQ"
              subtitle="Order FO • NILAI SURVEY"
              totalValue={boqRegionData.totalSurvey}
              buckets={boqRegionData.surveyBuckets}
            />
            <RegionBarChart
              title="Nilai Prelim"
              subtitle="Order FO • NILAI PRELIM"
              totalValue={boqRegionData.totalPrelim}
              buckets={boqRegionData.prelimBuckets}
            />
          </div>
        </CardContent>
      </Card>

      {/* 3. Highlight — Top 10 Status Progres & Kendala */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
          <div>
            <CardTitle className="text-base">Highlight — Top 10 Status Progres &amp; Kendala</CardTitle>
            <CardDescription>
              Dari site yang masih berjalan (bukan RFS dan bukan Drop). Klik item untuk memfilter.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            disabled={exporting || lops.length === 0}
            onClick={handleDownloadExcel}
          >
            <Download className="mr-1.5 h-3.5 w-3.5" />
            {exporting ? "Menyiapkan..." : "Download Excel"}
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Top 10 Status Progres */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-foreground">Top 10 Status Progres</div>
              {highlightStats.topStatus.length === 0 ? (
                <div className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
                  Belum ada site berjalan (non-RFS &amp; non-Drop) dengan data status progres.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {highlightStats.topStatus.map((item, idx) => {
                    const maxCount = Math.max(1, highlightStats.topStatus[0]?.count ?? 1);
                    const widthPct = Math.max(8, Math.round((item.count / maxCount) * 100));
                    const active = subMilestoneFilter === item.label;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() =>
                          setSubMilestoneFilter((prev) =>
                            prev === item.label ? null : item.label
                          )
                        }
                        className={`relative flex w-full items-center justify-between overflow-hidden rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-muted/60 ${
                          active ? "ring-1 ring-primary" : ""
                        }`}
                      >
                        <div
                          className="pointer-events-none absolute inset-y-0 left-0 rounded-md bg-muted/80"
                          style={{ width: `${widthPct}%` }}
                        />
                        <div className="relative z-10 flex min-w-0 items-center gap-2.5 pr-3">
                          <span className="w-5 shrink-0 font-mono text-[11px] text-muted-foreground">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span className="truncate font-medium text-foreground">
                            {item.label}
                          </span>
                        </div>
                        <span className="relative z-10 shrink-0 font-semibold tabular-nums">
                          {formatInteger(item.count)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top 10 Kendala */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-foreground">Top 10 Kendala</div>
              {highlightStats.topKendala.length === 0 ? (
                <div className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
                  Belum ada kendala yang tercatat pada site berjalan.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {highlightStats.topKendala.map((item, idx) => {
                    const maxCount = Math.max(1, highlightStats.topKendala[0]?.count ?? 1);
                    const widthPct = Math.max(8, Math.round((item.count / maxCount) * 100));
                    const active = kendalaFilter === item.label;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() =>
                          setKendalaFilter((prev) =>
                            prev === item.label ? null : item.label
                          )
                        }
                        className={`relative flex w-full items-center justify-between overflow-hidden rounded-md px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-muted/60 ${
                          active ? "ring-1 ring-primary" : ""
                        }`}
                      >
                        <div
                          className="pointer-events-none absolute inset-y-0 left-0 rounded-md bg-muted/80"
                          style={{ width: `${widthPct}%` }}
                        />
                        <div className="relative z-10 flex min-w-0 items-center gap-2.5 pr-3">
                          <span className="w-5 shrink-0 font-mono text-[11px] text-muted-foreground">
                            {String(idx + 1).padStart(2, "0")}
                          </span>
                          <span className="truncate font-medium text-foreground">
                            {item.label}
                          </span>
                        </div>
                        <span className="relative z-10 shrink-0 font-semibold tabular-nums">
                          {formatInteger(item.count)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {hasActiveFilter && filteredLops.length > 0 && (
            <div className="mt-5 border-t pt-4">
              <div className="mb-2 text-xs font-semibold text-muted-foreground uppercase">
                Daftar LOP Sesuai Filter ({formatInteger(filteredLops.length)})
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {filteredLops.slice(0, 12).map((lop) => (
                  <Link
                    key={lop.id}
                    href={`/lop/${lop.id}`}
                    className="flex items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-xs transition-colors hover:border-primary/40 hover:bg-muted/40"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-foreground">{lop.name}</div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {lop.milestoneSub || lop.milestoneMain || "Belum set milestone"}
                      </div>
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4. Aktivitas Harian Proyek (Heatmap) */}
      <ActivityHeatmapCard events={activityEvents} />
    </div>
  );
}
