"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardActivityEvent } from "@/app/api/dashboard/summary/route";

interface SlotConfig {
  id: number;
  label: string;
  minHour: number;
  maxHour: number;
}

const TIME_SLOTS: readonly SlotConfig[] = [
  { id: 3, label: "18-24h", minHour: 18, maxHour: 24 },
  { id: 2, label: "12-18h", minHour: 12, maxHour: 18 },
  { id: 1, label: "06-12h", minHour: 6, maxHour: 12 },
  { id: 0, label: "00-06h", minHour: 0, maxHour: 6 },
];

const LEVEL_CLASSES = [
  "bg-muted/55 hover:ring-1 hover:ring-border",
  "bg-[#dcfce7] dark:bg-emerald-950/90 hover:ring-1 hover:ring-emerald-400",
  "bg-[#86efac] dark:bg-emerald-800 hover:ring-1 hover:ring-emerald-500",
  "bg-[#22c55e] dark:bg-emerald-600 hover:ring-1 hover:ring-emerald-400",
  "bg-[#00a800] dark:bg-emerald-400 hover:ring-1 hover:ring-emerald-300",
] as const;

function getIntensityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

function getSlotId(hour: number): number {
  if (hour >= 18) return 3;
  if (hour >= 12) return 2;
  if (hour >= 6) return 1;
  return 0;
}

interface CellBreakdown {
  total: number;
  evidence: number;
  dokumen: number;
  opname: number;
  aktivitas: number;
}

export function ActivityHeatmapCard({
  events,
}: {
  events: DashboardActivityEvent[];
}) {
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedCell, setSelectedCell] = useState<{
    day: number;
    slotId: number;
  } | null>(null);

  const targetDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const year = targetDate.getFullYear();
  const month = targetDate.getMonth();
  const daysInMonth = useMemo(
    () => new Date(year, month + 1, 0).getDate(),
    [year, month]
  );

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("id-ID", {
        month: "short",
        year: "numeric",
      }).format(targetDate),
    [targetDate]
  );

  const { gridMap, monthTotal } = useMemo(() => {
    const map = new Map<string, CellBreakdown>();
    let total = 0;

    for (const ev of events) {
      const dt = new Date(ev.timestamp);
      if (Number.isNaN(dt.getTime())) continue;
      if (dt.getFullYear() !== year || dt.getMonth() !== month) continue;

      const day = dt.getDate();
      const slotId = getSlotId(dt.getHours());
      const key = `${day}-${slotId}`;
      const existing = map.get(key) ?? {
        total: 0,
        evidence: 0,
        dokumen: 0,
        opname: 0,
        aktivitas: 0,
      };
      existing.total += 1;
      existing[ev.category] += 1;
      map.set(key, existing);
      total += 1;
    }

    return { gridMap: map, monthTotal: total };
  }, [events, year, month]);

  const days = useMemo(
    () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
    [daysInMonth]
  );

  const selectedBreakdown = useMemo(() => {
    if (!selectedCell) return null;
    const slot = TIME_SLOTS.find((s) => s.id === selectedCell.slotId);
    const data = gridMap.get(`${selectedCell.day}-${selectedCell.slotId}`) ?? {
      total: 0,
      evidence: 0,
      dokumen: 0,
      opname: 0,
      aktivitas: 0,
    };
    return {
      day: selectedCell.day,
      slotLabel: slot?.label ?? "",
      ...data,
    };
  }, [selectedCell, gridMap]);

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div>
          <CardTitle className="text-base">
            Aktivitas Harian Proyek ({monthTotal} aktivitas)
          </CardTitle>
          <CardDescription>
            Intensitas upload evidence lapangan, generate dokumen, pengajuan opname, dan aktivitas workspace per tanggal &amp; rentang jam.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span>Sedikit</span>
            {LEVEL_CLASSES.map((cls, idx) => (
              <span
                key={idx}
                className={`inline-block h-3 w-3 rounded-[3px] ${cls.split(" ")[0]} dark:${cls.split(" ")[1] ?? ""}`}
              />
            ))}
            <span>Banyak</span>
          </div>

          <div className="inline-flex items-center gap-1 rounded-lg border bg-background p-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => {
                setSelectedCell(null);
                setMonthOffset((prev) => prev - 1);
              }}
              title="Bulan sebelumnya"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <span className="min-w-20 px-1.5 text-center text-xs font-medium">
              {monthLabel}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              disabled={monthOffset >= 0}
              onClick={() => {
                setSelectedCell(null);
                setMonthOffset((prev) => Math.min(0, prev + 1));
              }}
              title="Bulan berikutnya"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[660px] space-y-1.5">
            {TIME_SLOTS.map((slot) => (
              <div key={slot.id} className="flex items-center gap-2.5">
                <span className="w-12 shrink-0 text-right text-[11px] text-muted-foreground tabular-nums">
                  {slot.label}
                </span>
                <div
                  className="grid flex-1 gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${daysInMonth}, minmax(0, 1fr))`,
                  }}
                >
                  {days.map((day) => {
                    const cell = gridMap.get(`${day}-${slot.id}`);
                    const count = cell?.total ?? 0;
                    const level = getIntensityLevel(count);
                    const isSelected =
                      selectedCell?.day === day && selectedCell?.slotId === slot.id;

                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setSelectedCell((prev) =>
                            prev?.day === day && prev?.slotId === slot.id
                              ? null
                              : { day, slotId: slot.id }
                          )
                        }
                        title={`${day} ${monthLabel} (${slot.label}): ${count} aktivitas`}
                        className={`aspect-square w-full rounded-[4px] transition-all ${LEVEL_CLASSES[level]} ${
                          isSelected ? "ring-2 ring-foreground ring-offset-1" : ""
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            ))}

            {/* X-Axis Day Numbers */}
            <div className="flex items-center gap-2.5 pt-1">
              <span className="w-12 shrink-0" />
              <div
                className="grid flex-1 gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${daysInMonth}, minmax(0, 1fr))`,
                }}
              >
                {days.map((day) => (
                  <span
                    key={day}
                    className="text-center text-[10px] text-muted-foreground tabular-nums"
                  >
                    {day}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {selectedBreakdown && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/35 px-3 py-2 text-xs">
            <span className="font-medium text-foreground">
              {selectedBreakdown.day} {monthLabel} ({selectedBreakdown.slotLabel}):{" "}
              <span className="font-semibold">{selectedBreakdown.total} aktivitas</span>
            </span>
            <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
              <span>Evidence: {selectedBreakdown.evidence}</span>
              <span>Dokumen: {selectedBreakdown.dokumen}</span>
              <span>Opname: {selectedBreakdown.opname}</span>
              <span>Aktivitas: {selectedBreakdown.aktivitas}</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
