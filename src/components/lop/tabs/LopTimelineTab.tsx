"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Diamond,
  Download,
  GanttChart,
  GitFork,
  Kanban,
  ListTodo,
  Loader2,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  User,
  ZoomIn,
} from "lucide-react";
import { toast } from "sonner";
import type {
  LopTimelinePriority,
  LopTimelineStatus,
  LopTimelineTask,
} from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

type TimelineViewMode = "gantt" | "board" | "list";

interface WbsFlatNode {
  task: LopTimelineTask;
  wbsCode: string;
  depth: number;
  hasChildren: boolean;
  effectiveStart: string;
  effectiveEnd: string;
  effectiveProgress: number;
  effectiveStatus: LopTimelineStatus;
}

const STATUS_COLUMNS: Array<{
  id: LopTimelineStatus;
  label: string;
  dotClass: string;
  barClass: string;
  barFillClass: string;
}> = [
  {
    id: "todo",
    label: "To Do",
    dotClass: "bg-slate-400",
    barClass:
      "bg-sky-100 text-sky-950 border border-sky-300 dark:bg-sky-950/60 dark:text-sky-100 dark:border-sky-800",
    barFillClass: "bg-sky-500/80",
  },
  {
    id: "in_progress",
    label: "In Progress",
    dotClass: "bg-blue-500",
    barClass:
      "bg-blue-100 text-blue-950 border border-blue-400 dark:bg-blue-950/60 dark:text-blue-100 dark:border-blue-700",
    barFillClass: "bg-blue-600/85",
  },
  {
    id: "review",
    label: "Review",
    dotClass: "bg-amber-500",
    barClass:
      "bg-amber-100 text-amber-950 border border-amber-400 dark:bg-amber-950/60 dark:text-amber-100 dark:border-amber-700",
    barFillClass: "bg-amber-500/85",
  },
  {
    id: "done",
    label: "Done",
    dotClass: "bg-emerald-500",
    barClass:
      "bg-emerald-100 text-emerald-950 border border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-100 dark:border-emerald-700",
    barFillClass: "bg-emerald-600/85",
  },
];

const PRIORITY_META: Record<
  LopTimelinePriority,
  { label: string; className: string }
> = {
  low: {
    label: "Low",
    className:
      "border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300",
  },
  medium: {
    label: "Medium",
    className:
      "border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300",
  },
  high: {
    label: "High",
    className:
      "border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  },
  critical: {
    label: "Critical",
    className:
      "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300",
  },
};

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T00:00:00`);
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function diffDays(startIso: string, endIso: string): number {
  const a = new Date(`${startIso}T00:00:00`).getTime();
  const b = new Date(`${endIso}T00:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

function formatShortDate(iso: string): string {
  if (!iso) return "-";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function buildWbsFlatNodes(
  tasks: LopTimelineTask[],
  collapsedIds: Set<string>,
  respectCollapse: boolean
): WbsFlatNode[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const childrenMap = new Map<string, LopTimelineTask[]>();

  for (const t of tasks) {
    const pid = t.parentId && byId.has(t.parentId) && t.parentId !== t.id ? t.parentId : "__root__";
    const list = childrenMap.get(pid) ?? [];
    list.push(t);
    childrenMap.set(pid, list);
  }

  // Hitung rollup start, end, dan progress untuk parent
  const rollupCache = new Map<
    string,
    { start: string; end: string; progress: number; status: LopTimelineStatus }
  >();

  function computeRollup(
    task: LopTimelineTask,
    visiting: Set<string>
  ): { start: string; end: string; progress: number; status: LopTimelineStatus } {
    const cached = rollupCache.get(task.id);
    if (cached) return cached;
    if (visiting.has(task.id)) {
      return {
        start: task.startDate,
        end: task.endDate,
        progress: task.progress,
        status: task.status,
      };
    }
    visiting.add(task.id);
    const kids = childrenMap.get(task.id) ?? [];
    if (kids.length === 0) {
      const res = {
        start: task.startDate,
        end: task.endDate,
        progress: task.progress,
        status: task.status,
      };
      rollupCache.set(task.id, res);
      return res;
    }

    const kidRollups = kids.map((k) => computeRollup(k, visiting));
    const starts = kidRollups.map((r) => r.start).filter(Boolean).sort();
    const ends = kidRollups.map((r) => r.end).filter(Boolean).sort();
    const avgProg = Math.round(
      kidRollups.reduce((s, r) => s + r.progress, 0) / kidRollups.length
    );
    const status: LopTimelineStatus =
      avgProg >= 100
        ? "done"
        : kidRollups.some((r) => r.status === "review")
          ? "review"
          : kidRollups.some((r) => r.status === "in_progress" || r.progress > 0)
            ? "in_progress"
            : "todo";

    const res = {
      start: starts[0] ?? task.startDate,
      end: ends[ends.length - 1] ?? task.endDate,
      progress: avgProg,
      status,
    };
    rollupCache.set(task.id, res);
    return res;
  }

  for (const t of tasks) {
    computeRollup(t, new Set());
  }

  const out: WbsFlatNode[] = [];
  const visited = new Set<string>();

  function walk(parentKey: string, prefix: string, depth: number) {
    const kids = childrenMap.get(parentKey) ?? [];
    kids.forEach((task, index) => {
      if (visited.has(task.id)) return;
      visited.add(task.id);

      const wbsCode = prefix ? `${prefix}.${index + 1}` : String(index + 1);
      const taskKids = childrenMap.get(task.id) ?? [];
      const hasChildren = taskKids.length > 0;
      const rollup = rollupCache.get(task.id) ?? {
        start: task.startDate,
        end: task.endDate,
        progress: task.progress,
        status: task.status,
      };

      out.push({
        task,
        wbsCode,
        depth,
        hasChildren,
        effectiveStart: rollup.start,
        effectiveEnd: rollup.end,
        effectiveProgress: rollup.progress,
        effectiveStatus: rollup.status,
      });

      if (hasChildren && (!respectCollapse || !collapsedIds.has(task.id))) {
        walk(task.id, wbsCode, depth + 1);
      }
    });
  }

  walk("__root__", "", 0);
  return out;
}

function collectDescendantIds(
  rootId: string,
  tasks: LopTimelineTask[]
): Set<string> {
  const result = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const t of tasks) {
      if (t.parentId === current && !result.has(t.id)) {
        result.add(t.id);
        queue.push(t.id);
      }
    }
  }
  return result;
}

function buildDefaultTemplateTasks(): LopTimelineTask[] {
  const today = new Date().toISOString().slice(0, 10);
  const p1 = `tl-${Date.now()}-p1`;
  const c11 = `tl-${Date.now()}-c11`;
  const s111 = `tl-${Date.now()}-s111`;
  const s112 = `tl-${Date.now()}-s112`;
  const c12 = `tl-${Date.now()}-c12`;

  const p2 = `tl-${Date.now()}-p2`;
  const c21 = `tl-${Date.now()}-c21`;
  const c22 = `tl-${Date.now()}-c22`;

  const p3 = `tl-${Date.now()}-p3`;
  const c31 = `tl-${Date.now()}-c31`;
  const s311 = `tl-${Date.now()}-s311`;
  const s312 = `tl-${Date.now()}-s312`;
  const c32 = `tl-${Date.now()}-c32`;

  const p4 = `tl-${Date.now()}-p4`;
  const c41 = `tl-${Date.now()}-c41`;
  const c42 = `tl-${Date.now()}-c42`;

  return [
    {
      id: p1,
      parentId: null,
      title: "Persiapan & Survei Lapangan",
      phase: "Fase 1",
      status: "in_progress",
      priority: "high",
      assignee: "Koordinator Survei",
      startDate: today,
      endDate: addDaysIso(today, 4),
      progress: 70,
    },
    {
      id: c11,
      parentId: p1,
      nextTaskIds: [c12],
      title: "Survei Rute & Pendataan Lapangan",
      phase: "Fase 1",
      status: "done",
      priority: "high",
      assignee: "Tim Survei",
      startDate: today,
      endDate: addDaysIso(today, 2),
      progress: 100,
    },
    {
      id: s111,
      parentId: c11,
      nextTaskIds: [s112],
      title: "Tracking KML Aktual & Foto Tiang",
      phase: "Fase 1",
      status: "done",
      priority: "high",
      assignee: "Surveyor",
      startDate: today,
      endDate: addDaysIso(today, 1),
      progress: 100,
    },
    {
      id: s112,
      parentId: c11,
      nextTaskIds: [c12],
      title: "Validasi ODP, ODC & Catuan",
      phase: "Fase 1",
      status: "done",
      priority: "medium",
      assignee: "Surveyor",
      startDate: addDaysIso(today, 1),
      endDate: addDaysIso(today, 2),
      progress: 100,
    },
    {
      id: c12,
      parentId: p1,
      nextTaskIds: [c21],
      title: "Aanwijzing & Finalisasi BOQ",
      phase: "Fase 1",
      status: "in_progress",
      priority: "high",
      assignee: "PMO / Waspang",
      startDate: addDaysIso(today, 2),
      endDate: addDaysIso(today, 4),
      progress: 50,
    },
    {
      id: p2,
      parentId: null,
      title: "Perizinan & Administrasi",
      phase: "Fase 2",
      status: "todo",
      priority: "critical",
      assignee: "Tim Perizinan",
      startDate: addDaysIso(today, 4),
      endDate: addDaysIso(today, 9),
      progress: 0,
    },
    {
      id: c21,
      parentId: p2,
      nextTaskIds: [c22],
      title: "Pengajuan Stripmap PU & Izin Desa",
      phase: "Fase 2",
      status: "todo",
      priority: "critical",
      assignee: "Tim Perizinan",
      startDate: addDaysIso(today, 4),
      endDate: addDaysIso(today, 9),
      progress: 0,
    },
    {
      id: c22,
      parentId: p2,
      nextTaskIds: [s311],
      title: "Milestone: Izin Pekerjaan Terbit",
      phase: "Fase 2",
      status: "todo",
      priority: "high",
      assignee: "PMO",
      startDate: addDaysIso(today, 9),
      endDate: addDaysIso(today, 9),
      progress: 0,
      isMilestone: true,
    },
    {
      id: p3,
      parentId: null,
      title: "Implementasi Fisik Lapangan",
      phase: "Fase 3",
      status: "todo",
      priority: "high",
      assignee: "Mandor Lapangan",
      startDate: addDaysIso(today, 9),
      endDate: addDaysIso(today, 18),
      progress: 0,
    },
    {
      id: c31,
      parentId: p3,
      title: "Pekerjaan Sipil & Tiang",
      phase: "Fase 3",
      status: "todo",
      priority: "high",
      assignee: "Mandor",
      startDate: addDaysIso(today, 9),
      endDate: addDaysIso(today, 15),
      progress: 0,
    },
    {
      id: s311,
      parentId: c31,
      nextTaskIds: [s312],
      title: "Pendirian Tiang & Aksesoris",
      phase: "Fase 3",
      status: "todo",
      priority: "high",
      assignee: "Tim Tiang",
      startDate: addDaysIso(today, 9),
      endDate: addDaysIso(today, 12),
      progress: 0,
    },
    {
      id: s312,
      parentId: c31,
      nextTaskIds: [c32],
      title: "Galian & Penanaman Pipa HDPE",
      phase: "Fase 3",
      status: "todo",
      priority: "medium",
      assignee: "Tim Galian",
      startDate: addDaysIso(today, 12),
      endDate: addDaysIso(today, 15),
      progress: 0,
    },
    {
      id: c32,
      parentId: p3,
      nextTaskIds: [c41],
      title: "Penarikan Kabel, ODP & Splicing",
      phase: "Fase 3",
      status: "todo",
      priority: "medium",
      assignee: "Tim Splicer",
      startDate: addDaysIso(today, 15),
      endDate: addDaysIso(today, 18),
      progress: 0,
    },
    {
      id: p4,
      parentId: null,
      title: "Uji Terima & Penagihan",
      phase: "Fase 4",
      status: "todo",
      priority: "high",
      assignee: "QA / Finance",
      startDate: addDaysIso(today, 18),
      endDate: addDaysIso(today, 22),
      progress: 0,
    },
    {
      id: c41,
      parentId: p4,
      nextTaskIds: [c42],
      title: "Uji Terima OPM, OTDR & ABD",
      phase: "Fase 4",
      status: "todo",
      priority: "high",
      assignee: "QA / Waspang",
      startDate: addDaysIso(today, 18),
      endDate: addDaysIso(today, 21),
      progress: 0,
    },
    {
      id: c42,
      parentId: p4,
      title: "Milestone: BAUT & Siap Penagihan",
      phase: "Fase 4",
      status: "todo",
      priority: "critical",
      assignee: "Finance / PMO",
      startDate: addDaysIso(today, 22),
      endDate: addDaysIso(today, 22),
      progress: 0,
      isMilestone: true,
    },
  ];
}

export function LopTimelineTab({
  lopId,
  lopName,
  tasks,
  onSaveTasks,
}: {
  lopId: string;
  lopName: string;
  tasks: LopTimelineTask[];
  onSaveTasks: (next: LopTimelineTask[]) => Promise<void> | void;
}) {
  const [viewMode, setViewMode] = useState<TimelineViewMode>("gantt");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | LopTimelineStatus>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<"ALL" | LopTimelinePriority>("ALL");
  const [dayWidthPx, setDayWidthPx] = useState(34);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [exportingPdf, setExportingPdf] = useState(false);

  const [dragTaskId, setDragTaskId] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<LopTimelineTask | null>(null);
  const [parentId, setParentId] = useState<string>("NONE");
  const [nextTaskIds, setNextTaskIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState("Fase 1");
  const [status, setStatus] = useState<LopTimelineStatus>("todo");
  const [priority, setPriority] = useState<LopTimelinePriority>("medium");
  const [assignee, setAssignee] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(
    addDaysIso(new Date().toISOString().slice(0, 10), 3)
  );
  const [progress, setProgress] = useState(0);
  const [isMilestone, setIsMilestone] = useState(false);
  const [notes, setNotes] = useState("");

  const todayIso = new Date().toISOString().slice(0, 10);

  const fullWbsNodes = useMemo(
    () => buildWbsFlatNodes(tasks, collapsedIds, false),
    [tasks, collapsedIds]
  );

  const wbsCodeMap = useMemo(
    () => new Map(fullWbsNodes.map((n) => [n.task.id, n.wbsCode])),
    [fullWbsNodes]
  );

  const visibleWbsNodes = useMemo(() => {
    const hasFilter =
      Boolean(search.trim()) || statusFilter !== "ALL" || priorityFilter !== "ALL";
    const base = buildWbsFlatNodes(tasks, collapsedIds, !hasFilter);
    if (!hasFilter) return base;

    const q = search.trim().toLowerCase();
    return base.filter((n) => {
      if (statusFilter !== "ALL" && n.effectiveStatus !== statusFilter) return false;
      if (priorityFilter !== "ALL" && n.task.priority !== priorityFilter) return false;
      if (!q) return true;
      return `${n.wbsCode} ${n.task.title} ${n.task.phase} ${n.task.assignee} ${n.task.notes ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [tasks, collapsedIds, search, statusFilter, priorityFilter]);

  const stats = useMemo(() => {
    const leafNodes = fullWbsNodes.filter((n) => !n.hasChildren);
    const total = leafNodes.length;
    const done = leafNodes.filter((n) => n.effectiveStatus === "done").length;
    const inProgress = leafNodes.filter(
      (n) => n.effectiveStatus === "in_progress"
    ).length;
    const overdue = leafNodes.filter(
      (n) =>
        n.effectiveStatus !== "done" &&
        n.effectiveEnd &&
        n.effectiveEnd < todayIso
    ).length;
    const avgProgress =
      total > 0
        ? Math.round(
            leafNodes.reduce((sum, n) => sum + Number(n.effectiveProgress || 0), 0) /
              total
          )
        : 0;
    return { total, done, inProgress, overdue, avgProgress };
  }, [fullWbsNodes, todayIso]);

  const ganttRange = useMemo(() => {
    const validDates = visibleWbsNodes
      .flatMap((n) => [n.effectiveStart, n.effectiveEnd])
      .filter(Boolean)
      .sort();
    const minDate = validDates[0]
      ? addDaysIso(validDates[0], -2)
      : addDaysIso(todayIso, -2);
    const maxRaw = validDates[validDates.length - 1]
      ? addDaysIso(validDates[validDates.length - 1], 4)
      : addDaysIso(todayIso, 21);
    const totalDays = Math.max(21, diffDays(minDate, maxRaw) + 1);
    const days = Array.from({ length: totalDays }, (_, idx) => {
      const iso = addDaysIso(minDate, idx);
      const dt = new Date(`${iso}T00:00:00`);
      return {
        iso,
        dayNum: dt.getDate(),
        monthShort: dt.toLocaleDateString("id-ID", { month: "short" }),
        isWeekend: dt.getDay() === 0 || dt.getDay() === 6,
        isToday: iso === todayIso,
      };
    });
    return { minDate, totalDays, days };
  }, [visibleWbsNodes, todayIso]);

  // Koordinat bar per baris untuk gambar panah SVG antar step
  const ganttRowGeometry = useMemo(() => {
    const rowHeight = 46;
    const map = new Map<
      string,
      { rowIdx: number; leftPx: number; rightPx: number; centerY: number }
    >();
    visibleWbsNodes.forEach((node, rowIdx) => {
      const offsetDays = Math.max(
        0,
        diffDays(ganttRange.minDate, node.effectiveStart)
      );
      const spanDays = Math.max(
        1,
        diffDays(node.effectiveStart, node.effectiveEnd) + 1
      );
      let leftPx: number;
      let rightPx: number;
      if (node.task.isMilestone && !node.hasChildren) {
        const centerX = offsetDays * dayWidthPx + dayWidthPx / 2;
        leftPx = centerX - 10;
        rightPx = centerX + 10;
      } else {
        leftPx = offsetDays * dayWidthPx + 3;
        const w = Math.max(dayWidthPx - 6, spanDays * dayWidthPx - 6);
        rightPx = leftPx + w;
      }
      map.set(node.task.id, {
        rowIdx,
        leftPx,
        rightPx,
        centerY: rowIdx * rowHeight + rowHeight / 2,
      });
    });
    return { rowHeight, map };
  }, [visibleWbsNodes, ganttRange.minDate, dayWidthPx]);

  function toggleCollapse(taskId: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }

  function openCreateDialog(initialParentId?: string | null) {
    const parentTask = initialParentId
      ? tasks.find((t) => t.id === initialParentId)
      : null;
    const baseStart = parentTask?.startDate || todayIso;
    setEditingTask(null);
    setParentId(initialParentId || "NONE");
    setNextTaskIds([]);
    setTitle("");
    setPhase(parentTask?.phase || "Fase 1");
    setStatus("todo");
    setPriority("medium");
    setAssignee("");
    setStartDate(baseStart);
    setEndDate(addDaysIso(baseStart, 3));
    setProgress(0);
    setIsMilestone(false);
    setNotes("");
    setDialogOpen(true);
  }

  function openEditDialog(task: LopTimelineTask) {
    setEditingTask(task);
    setParentId(task.parentId || "NONE");
    setNextTaskIds(Array.isArray(task.nextTaskIds) ? task.nextTaskIds : []);
    setTitle(task.title);
    setPhase(task.phase);
    setStatus(task.status);
    setPriority(task.priority);
    setAssignee(task.assignee);
    setStartDate(task.startDate);
    setEndDate(task.endDate);
    setProgress(task.progress);
    setIsMilestone(Boolean(task.isMilestone));
    setNotes(task.notes ?? "");
    setDialogOpen(true);
  }

  function toggleNextTask(targetId: string) {
    setNextTaskIds((prev) =>
      prev.includes(targetId)
        ? prev.filter((id) => id !== targetId)
        : [...prev, targetId]
    );
  }

  async function persistTasks(next: LopTimelineTask[]): Promise<boolean> {
    try {
      await onSaveTasks(next);
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal menyimpan timeline ke database."
      );
      return false;
    }
  }

  async function handleSaveDialog(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Judul task wajib diisi.");
      return;
    }
    const safeStart = startDate || todayIso;
    const safeEnd = isMilestone
      ? safeStart
      : endDate && endDate >= safeStart
        ? endDate
        : safeStart;

    const clampedProgress = Math.max(
      0,
      Math.min(100, status === "done" ? 100 : Number(progress || 0))
    );
    const resolvedStatus: LopTimelineStatus =
      clampedProgress >= 100 ? "done" : status;

    const item: LopTimelineTask = {
      id: editingTask ? editingTask.id : `tl-${Date.now()}`,
      parentId: parentId === "NONE" ? null : parentId,
      nextTaskIds,
      title: title.trim(),
      phase: phase.trim() || "Umum",
      status: resolvedStatus,
      priority,
      assignee: assignee.trim() || "-",
      startDate: safeStart,
      endDate: safeEnd,
      progress: clampedProgress,
      isMilestone,
      notes: notes.trim(),
    };

    const next = editingTask
      ? tasks.map((t) => (t.id === editingTask.id ? item : t))
      : [...tasks, item];

    const ok = await persistTasks(next);
    if (!ok) return;
    setDialogOpen(false);
    toast.success(
      editingTask ? "Task timeline diperbarui." : "Task timeline ditambahkan."
    );
  }

  async function handleDeleteTask(taskId: string) {
    const descendants = collectDescendantIds(taskId, tasks);
    const removeSet = new Set([taskId, ...descendants]);
    const next = tasks
      .filter((t) => !removeSet.has(t.id))
      .map((t) => ({
        ...t,
        nextTaskIds: (t.nextTaskIds ?? []).filter((nid) => !removeSet.has(nid)),
      }));
    const ok = await persistTasks(next);
    if (ok) {
      toast.success("Task (beserta sub-task jika ada) dihapus dari timeline.");
    }
  }

  async function handleToggleComplete(node: WbsFlatNode) {
    if (node.hasChildren) return;
    const isDone = node.task.status === "done";
    const nextStatus: LopTimelineStatus = isDone ? "todo" : "done";
    const nextProgress = isDone ? 0 : 100;
    const next = tasks.map((t) =>
      t.id === node.task.id
        ? { ...t, status: nextStatus, progress: nextProgress }
        : t
    );
    await persistTasks(next);
  }

  async function handleMoveStatus(taskId: string, nextStatus: LopTimelineStatus) {
    const next = tasks.map((t) => {
      if (t.id !== taskId) return t;
      return {
        ...t,
        status: nextStatus,
        progress:
          nextStatus === "done"
            ? 100
            : nextStatus === "todo" && t.progress === 100
              ? 0
              : t.progress,
      };
    });
    await persistTasks(next);
  }

  async function handleUpdateField(
    taskId: string,
    patch: Partial<LopTimelineTask>
  ) {
    const next = tasks.map((t) => {
      if (t.id !== taskId) return t;
      const merged = { ...t, ...patch };
      if (patch.status === "done") merged.progress = 100;
      if (typeof patch.progress === "number" && patch.progress >= 100) {
        merged.status = "done";
      }
      return merged;
    });
    await persistTasks(next);
  }

  async function handleLoadTemplate() {
    const seeded = buildDefaultTemplateTasks();
    setCollapsedIds(new Set());
    const ok = await persistTasks(seeded);
    if (ok) {
      toast.success(`Template WBS & Timeline untuk ${lopName} dimuat.`);
    }
  }

  async function handleExportPdf() {
    if (tasks.length === 0) {
      toast.error("Tambahkan minimal 1 task sebelum export PDF.");
      return;
    }
    setExportingPdf(true);
    try {
      const res = await fetch(
        `/api/lop-detail/${encodeURIComponent(lopId)}/timeline-export?format=pdf`
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "Gagal mengekspor timeline ke PDF.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName =
        lopName.replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "") ||
        lopId;
      a.download = `Timeline_${safeName}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("PDF Project Timeline berhasil diunduh.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Gagal mengekspor timeline ke PDF."
      );
    } finally {
      setExportingPdf(false);
    }
  }

  // Kandidat parent yang valid (hindari diri sendiri & keturunannya agar tidak siklus)
  const validParentCandidates = useMemo(() => {
    if (!editingTask) return fullWbsNodes;
    const blocked = collectDescendantIds(editingTask.id, tasks);
    blocked.add(editingTask.id);
    return fullWbsNodes.filter((n) => !blocked.has(n.task.id));
  }, [editingTask, fullWbsNodes, tasks]);

  return (
    <div className="space-y-4">
      {/* Header & KPI Ringkas */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <GanttChart className="h-5 w-5 text-primary" />
            Project Timeline &amp; WBS
          </h2>
          <p className="text-xs text-muted-foreground">
            Hierarki WBS bertingkat (Parent → Child → Sub-child), panah dependensi antar step, Kanban Board, dan Ekspor PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tasks.length === 0 && (
            <Button type="button" variant="outline" onClick={handleLoadTemplate}>
              <Sparkles />
              Muat Template WBS
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={tasks.length === 0 || exportingPdf}
            onClick={handleExportPdf}
          >
            {exportingPdf ? <Loader2 className="animate-spin" /> : <Download />}
            {exportingPdf ? "Mengekspor..." : "Export PDF"}
          </Button>
          <Button type="button" onClick={() => openCreateDialog(null)}>
            <Plus />
            Tambah Task
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-xl border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Progres Keseluruhan</div>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-lg font-semibold tabular-nums">
              {stats.avgProgress}%
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${stats.avgProgress}%` }}
              />
            </div>
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Total Item Kerja</div>
          <div className="mt-1 text-lg font-semibold tabular-nums">{stats.total}</div>
        </div>
        <div className="rounded-xl border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">In Progress</div>
          <div className="mt-1 text-lg font-semibold text-blue-600 tabular-nums dark:text-blue-400">
            {stats.inProgress}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Selesai (Done)</div>
          <div className="mt-1 flex items-center gap-1.5 text-lg font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" />
            {stats.done}
          </div>
        </div>
        <div className="rounded-xl border bg-card p-3">
          <div className="text-[11px] text-muted-foreground">Terlambat</div>
          <div className="mt-1 flex items-center gap-1.5 text-lg font-semibold text-rose-600 tabular-nums dark:text-rose-400">
            {stats.overdue > 0 && <AlertTriangle className="h-4 w-4" />}
            {stats.overdue}
          </div>
        </div>
      </div>

      {/* Toolbar View Mode, Filter & Zoom */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex w-fit shrink-0 flex-nowrap rounded-lg border bg-muted/40 p-1">
          <button
            type="button"
            onClick={() => setViewMode("gantt")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === "gantt"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <GanttChart className="h-3.5 w-3.5 shrink-0" />
            Timeline (MS Project)
          </button>
          <button
            type="button"
            onClick={() => setViewMode("board")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === "board"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Kanban className="h-3.5 w-3.5 shrink-0" />
            Board (Trello / Jira)
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              viewMode === "list"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ListTodo className="h-3.5 w-3.5 shrink-0" />
            Daftar WBS
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {viewMode === "gantt" && (
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-9 w-9"
                    title="Zoom Skala Hari Gantt"
                    aria-label="Zoom Skala Hari Gantt"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </Button>
                }
              />
              <PopoverContent align="end" className="w-56 gap-1.5 p-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">Zoom Skala Hari</span>
                  <span className="text-muted-foreground tabular-nums">
                    {dayWidthPx}px/hari
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={56}
                  step={2}
                  value={dayWidthPx}
                  onChange={(e) => setDayWidthPx(Number(e.target.value))}
                  className="w-full accent-primary"
                  aria-label="Zoom skala hari Gantt"
                />
              </PopoverContent>
            </Popover>
          )}

          <Popover>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="relative h-9 w-9"
                  title="Cari WBS, task, PIC"
                  aria-label="Cari WBS, task, PIC"
                >
                  <Search className="h-4 w-4" />
                  {search.trim() !== "" && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                  )}
                </Button>
              }
            />
            <PopoverContent align="end" className="w-60 gap-1.5 p-2.5">
              <div className="text-xs font-medium">Pencarian Task / WBS</div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari WBS, task, PIC..."
                  className="pl-8"
                />
              </div>
              {search.trim() !== "" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-full text-xs"
                  onClick={() => setSearch("")}
                >
                  Hapus Pencarian
                </Button>
              )}
            </PopoverContent>
          </Popover>

          <Popover>
            <PopoverTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="relative h-9 w-9"
                  title="Filter Status & Prioritas"
                  aria-label="Filter Status & Prioritas"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  {(statusFilter !== "ALL" || priorityFilter !== "ALL") && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                  )}
                </Button>
              }
            />
            <PopoverContent align="end" className="w-60 gap-2 p-2.5">
              <div className="text-xs font-medium">Filter Task</div>
              <div className="space-y-1">
                <div className="text-[11px] text-muted-foreground">Status</div>
                <Select
                  value={statusFilter}
                  onValueChange={(v) =>
                    setStatusFilter((v as "ALL" | LopTimelineStatus) || "ALL")
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {statusFilter === "ALL"
                        ? "Semua Status"
                        : STATUS_COLUMNS.find((s) => s.id === statusFilter)?.label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Status</SelectItem>
                    {STATUS_COLUMNS.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-muted-foreground">Prioritas</div>
                <Select
                  value={priorityFilter}
                  onValueChange={(v) =>
                    setPriorityFilter((v as "ALL" | LopTimelinePriority) || "ALL")
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {priorityFilter === "ALL"
                        ? "Semua Prioritas"
                        : PRIORITY_META[priorityFilter].label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Prioritas</SelectItem>
                    {(Object.keys(PRIORITY_META) as LopTimelinePriority[]).map((p) => (
                      <SelectItem key={p} value={p}>
                        {PRIORITY_META[p].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {(statusFilter !== "ALL" || priorityFilter !== "ALL") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-full text-xs"
                  onClick={() => {
                    setStatusFilter("ALL");
                    setPriorityFilter("ALL");
                  }}
                >
                  Reset Filter
                </Button>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {tasks.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-muted/20 p-10 text-center">
          <GanttChart className="mx-auto h-8 w-8 text-muted-foreground/60" />
          <h3 className="mt-2 text-sm font-semibold">Belum Ada Task Timeline</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Muat template WBS bertingkat (Parent → Child → Sub-child + Panah Step) atau buat task baru secara manual.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" onClick={handleLoadTemplate}>
              <Sparkles />
              Muat Template WBS
            </Button>
            <Button type="button" onClick={() => openCreateDialog(null)}>
              <Plus />
              Tambah Task Baru
            </Button>
          </div>
        </div>
      ) : viewMode === "gantt" ? (
        /* VIEW 1: MICROSOFT PROJECT STYLE GANTT CHART + WBS TREE + SVG ARROWS */
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex overflow-x-auto">
            {/* Left WBS Pane */}
            <div className="w-72 shrink-0 border-r bg-card sm:w-[360px]">
              <div className="flex h-12 items-center justify-between border-b bg-muted/30 px-3 text-xs font-semibold text-muted-foreground">
                <span>WBS &amp; Pekerjaan</span>
                <span>PIC · %</span>
              </div>
              <div className="divide-y">
                {visibleWbsNodes.map((node) => {
                  const { task, wbsCode, depth, hasChildren, effectiveProgress } =
                    node;
                  const isCollapsed = collapsedIds.has(task.id);
                  const isDone = node.effectiveStatus === "done";

                  return (
                    <div
                      key={task.id}
                      style={{ height: `${ganttRowGeometry.rowHeight}px` }}
                      className={`group flex items-center justify-between gap-1.5 px-2.5 transition-colors hover:bg-muted/40 ${
                        hasChildren ? "bg-muted/15 font-semibold" : ""
                      }`}
                    >
                      <div
                        className="flex min-w-0 flex-1 items-center gap-1.5"
                        style={{ paddingLeft: `${depth * 14}px` }}
                      >
                        {hasChildren ? (
                          <button
                            type="button"
                            onClick={() => toggleCollapse(task.id)}
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                            aria-label={isCollapsed ? "Expand" : "Collapse"}
                          >
                            {isCollapsed ? (
                              <ChevronRight className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleToggleComplete(node)}
                            title={isDone ? "Tandai belum selesai" : "Tandai selesai"}
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              isDone
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-muted-foreground/40 text-transparent hover:border-primary"
                            }`}
                          >
                            <Check className="h-2.5 w-2.5" />
                          </button>
                        )}

                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                          {wbsCode}
                        </span>

                        {task.isMilestone && !hasChildren && (
                          <Diamond className="h-3 w-3 shrink-0 text-amber-500" />
                        )}

                        <button
                          type="button"
                          onClick={() => openEditDialog(task)}
                          className="min-w-0 flex-1 truncate text-left text-xs hover:text-primary hover:underline"
                          title={task.title}
                        >
                          {task.title}
                        </button>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openCreateDialog(task.id)}
                          title={`Tambah sub-task di bawah ${wbsCode}`}
                          className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-primary group-hover:opacity-100"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <span className="max-w-14 truncate text-[10px] text-muted-foreground">
                          {task.assignee !== "-" ? task.assignee : ""}
                        </span>
                        <span className="w-8 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
                          {effectiveProgress}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Timeline Grid + SVG Arrows */}
            <div className="min-w-0 flex-1 overflow-x-auto">
              <div
                style={{ width: `${ganttRange.totalDays * dayWidthPx}px` }}
                className="relative"
              >
                {/* Date Header */}
                <div className="flex h-12 border-b bg-muted/30">
                  {ganttRange.days.map((d, idx) => (
                    <div
                      key={d.iso}
                      style={{ width: `${dayWidthPx}px` }}
                      className={`flex shrink-0 flex-col items-center justify-center border-r text-[10px] ${
                        d.isToday
                          ? "bg-rose-500/15 font-bold text-rose-600 dark:text-rose-400"
                          : d.isWeekend
                            ? "bg-muted/40 text-muted-foreground"
                            : "text-muted-foreground"
                      }`}
                    >
                      {(idx === 0 || d.dayNum === 1) && (
                        <span className="text-[9px] uppercase">{d.monthShort}</span>
                      )}
                      <span className="tabular-nums">{d.dayNum}</span>
                    </div>
                  ))}
                </div>

                {/* Rows + SVG Dependency Arrows */}
                <div
                  className="relative divide-y"
                  style={{
                    height: `${visibleWbsNodes.length * ganttRowGeometry.rowHeight}px`,
                  }}
                >
                  {/* Vertical Day Grid Background + Red Today Line */}
                  <div className="pointer-events-none absolute inset-0 flex">
                    {ganttRange.days.map((d) => (
                      <div
                        key={d.iso}
                        style={{ width: `${dayWidthPx}px` }}
                        className={`relative h-full shrink-0 border-r ${
                          d.isWeekend ? "bg-muted/20" : ""
                        }`}
                      >
                        {d.isToday && (
                          <div className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-rose-500">
                            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-rose-500" />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* SVG Dependency Arrows Layer */}
                  <svg
                    className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible"
                    width={ganttRange.totalDays * dayWidthPx}
                    height={visibleWbsNodes.length * ganttRowGeometry.rowHeight}
                  >
                    <defs>
                      <marker
                        id="gantt-arrow-head"
                        markerWidth="6"
                        markerHeight="6"
                        refX="5"
                        refY="3"
                        orient="auto"
                      >
                        <path d="M 0 0 L 6 3 L 0 6 z" fill="#64748b" />
                      </marker>
                    </defs>

                    {visibleWbsNodes.flatMap((node) => {
                      const src = ganttRowGeometry.map.get(node.task.id);
                      if (!src || !node.task.nextTaskIds?.length) return [];
                      return node.task.nextTaskIds.map((targetId) => {
                        const dst = ganttRowGeometry.map.get(targetId);
                        if (!dst) return null;

                        const x1 = src.rightPx;
                        const y1 = src.centerY;
                        const x2 = dst.leftPx - 2;
                        const y2 = dst.centerY;

                        let pathD: string;
                        if (x2 >= x1 + 10) {
                          const midX = x1 + 10;
                          pathD = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
                        } else {
                          const dropY =
                            y2 > y1
                              ? y1 + ganttRowGeometry.rowHeight / 2
                              : y1 - ganttRowGeometry.rowHeight / 2;
                          pathD = `M ${x1} ${y1} L ${x1 + 10} ${y1} L ${x1 + 10} ${dropY} L ${x2 - 10} ${dropY} L ${x2 - 10} ${y2} L ${x2} ${y2}`;
                        }

                        return (
                          <path
                            key={`${node.task.id}->${targetId}`}
                            d={pathD}
                            fill="none"
                            stroke="#64748b"
                            strokeWidth="1.3"
                            markerEnd="url(#gantt-arrow-head)"
                            opacity="0.8"
                          />
                        );
                      });
                    })}
                  </svg>

                  {/* Task Bars */}
                  {visibleWbsNodes.map((node) => {
                    const geom = ganttRowGeometry.map.get(node.task.id);
                    const leftPx = geom?.leftPx ?? 0;
                    const widthPx = Math.max(12, (geom?.rightPx ?? 24) - leftPx);
                    const st =
                      STATUS_COLUMNS.find((s) => s.id === node.effectiveStatus) ??
                      STATUS_COLUMNS[0];

                    return (
                      <div
                        key={node.task.id}
                        style={{ height: `${ganttRowGeometry.rowHeight}px` }}
                        className="relative flex items-center"
                      >
                        {node.hasChildren ? (
                          /* MS Project Parent Summary Bar */
                          <button
                            type="button"
                            onClick={() => openEditDialog(node.task)}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            title={`${node.wbsCode} ${node.task.title} (${formatShortDate(node.effectiveStart)} – ${formatShortDate(node.effectiveEnd)} · ${node.effectiveProgress}%)`}
                            className="relative z-20 flex h-3 items-center rounded-sm bg-blue-900/20 dark:bg-blue-400/25"
                          >
                            <div
                              className="h-full rounded-sm bg-blue-600 dark:bg-blue-400"
                              style={{ width: `${node.effectiveProgress}%` }}
                            />
                            <span className="absolute -bottom-1 left-0 h-1.5 w-1 bg-blue-700 dark:bg-blue-400" />
                            <span className="absolute -bottom-1 right-0 h-1.5 w-1 bg-blue-700 dark:bg-blue-400" />
                          </button>
                        ) : node.task.isMilestone ? (
                          <button
                            type="button"
                            onClick={() => openEditDialog(node.task)}
                            style={{ left: `${leftPx}px` }}
                            title={`${node.wbsCode} ${node.task.title} (${formatShortDate(node.effectiveStart)})`}
                            className="relative z-20 flex h-5 w-5 rotate-45 items-center justify-center rounded-xs border-2 border-amber-600 bg-amber-100 text-amber-700 shadow-2xs transition-transform hover:scale-110 dark:bg-amber-900 dark:text-amber-200"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditDialog(node.task)}
                            style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                            title={`${node.wbsCode} ${node.task.title} (${formatShortDate(node.effectiveStart)} – ${formatShortDate(node.effectiveEnd)} · ${node.effectiveProgress}%)`}
                            className={`relative z-20 flex h-6 items-center overflow-hidden rounded-md px-2 text-left text-[11px] font-medium shadow-2xs transition-opacity hover:opacity-90 ${st.barClass}`}
                          >
                            <div
                              className={`absolute inset-y-0 left-0 ${st.barFillClass}`}
                              style={{ width: `${node.effectiveProgress}%` }}
                            />
                            <span className="relative z-10 truncate">
                              {node.task.title} ({node.effectiveProgress}%)
                            </span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : viewMode === "board" ? (
        /* VIEW 2: TRELLO / JIRA KANBAN BOARD (menampilkan leaf tasks & milestone) */
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_COLUMNS.map((col, colIdx) => {
            const colNodes = visibleWbsNodes.filter(
              (n) => !n.hasChildren && n.effectiveStatus === col.id
            );
            return (
              <div
                key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragTaskId) {
                    void handleMoveStatus(dragTaskId, col.id);
                    setDragTaskId(null);
                  }
                }}
                className="flex min-h-[340px] flex-col rounded-xl border bg-muted/25 p-2.5"
              >
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.dotClass}`} />
                    <span className="text-xs font-semibold uppercase tracking-wide">
                      {col.label}
                    </span>
                  </div>
                  <Badge variant="secondary" className="text-[11px]">
                    {colNodes.length}
                  </Badge>
                </div>

                <div className="flex-1 space-y-2">
                  {colNodes.length === 0 ? (
                    <div className="rounded-lg border border-dashed py-8 text-center text-xs text-muted-foreground">
                      Tarik kartu ke sini
                    </div>
                  ) : (
                    colNodes.map(({ task, wbsCode }) => {
                      const prio = PRIORITY_META[task.priority];
                      const prevCol = colIdx > 0 ? STATUS_COLUMNS[colIdx - 1] : null;
                      const nextCol =
                        colIdx < STATUS_COLUMNS.length - 1
                          ? STATUS_COLUMNS[colIdx + 1]
                          : null;

                      return (
                        <div
                          key={task.id}
                          draggable
                          onDragStart={() => setDragTaskId(task.id)}
                          onDragEnd={() => setDragTaskId(null)}
                          className="group cursor-grab rounded-lg border bg-card p-3 shadow-2xs transition-shadow hover:shadow-sm active:cursor-grabbing"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {wbsCode}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${prio.className}`}
                              >
                                {prio.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-0.5 opacity-80 group-hover:opacity-100">
                              {prevCol && (
                                <button
                                  type="button"
                                  onClick={() => void handleMoveStatus(task.id, prevCol.id)}
                                  title={`Pindah ke ${prevCol.label}`}
                                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <ChevronLeft className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {nextCol && (
                                <button
                                  type="button"
                                  onClick={() => void handleMoveStatus(task.id, nextCol.id)}
                                  title={`Pindah ke ${nextCol.label}`}
                                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                  <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditDialog(task)}
                                title="Edit task"
                                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => openEditDialog(task)}
                            className="mt-2 block w-full text-left"
                          >
                            <div className="flex items-center gap-1.5 text-sm font-semibold leading-snug">
                              {task.isMilestone && (
                                <Diamond className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                              )}
                              <span>{task.title}</span>
                            </div>
                          </button>

                          <div className="mt-2.5 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {formatShortDate(task.startDate)}
                                {!task.isMilestone && ` – ${formatShortDate(task.endDate)}`}
                              </span>
                              <span className="font-mono tabular-nums">
                                {task.progress}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-primary transition-all"
                                style={{ width: `${task.progress}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                              <span className="inline-flex items-center gap-1 truncate">
                                <User className="h-3 w-3 shrink-0" />
                                <span className="truncate">{task.assignee || "-"}</span>
                              </span>
                              {task.nextTaskIds && task.nextTaskIds.length > 0 && (
                                <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px]">
                                  <ArrowRight className="h-2.5 w-2.5" />
                                  {task.nextTaskIds
                                    .map((id) => wbsCodeMap.get(id) ?? "?")
                                    .join(", ")}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* VIEW 3: DAFTAR WBS BERTINGKAT */
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">WBS</TableHead>
              <TableHead>Pekerjaan (Parent / Child / Sub-child)</TableHead>
              <TableHead>PIC</TableHead>
              <TableHead>Step Selanjutnya</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Jadwal</TableHead>
              <TableHead className="w-24 text-right">Progres</TableHead>
              <TableHead className="w-24 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleWbsNodes.map((node) => {
              const {
                task,
                wbsCode,
                depth,
                hasChildren,
                effectiveStart,
                effectiveEnd,
                effectiveProgress,
                effectiveStatus,
              } = node;
              const isCollapsed = collapsedIds.has(task.id);
              const nextCodes = (task.nextTaskIds ?? [])
                .map((id) => wbsCodeMap.get(id))
                .filter(Boolean);

              return (
                <TableRow key={task.id} className={hasChildren ? "bg-muted/20" : ""}>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {wbsCode}
                  </TableCell>
                  <TableCell>
                    <div
                      className="flex items-center gap-1.5"
                      style={{ paddingLeft: `${depth * 18}px` }}
                    >
                      {hasChildren && (
                        <button
                          type="button"
                          onClick={() => toggleCollapse(task.id)}
                          className="rounded p-0.5 text-muted-foreground hover:bg-muted"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      {task.isMilestone && !hasChildren && (
                        <Diamond className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      )}
                      <span className={hasChildren ? "font-semibold" : "font-medium"}>
                        {task.title}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">{task.assignee || "-"}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {nextCodes.length > 0 ? `→ ${nextCodes.join(", ")}` : "-"}
                  </TableCell>
                  <TableCell>
                    {hasChildren ? (
                      <Badge variant="secondary">
                        {STATUS_COLUMNS.find((s) => s.id === effectiveStatus)?.label}
                      </Badge>
                    ) : (
                      <Select
                        value={task.status}
                        onValueChange={(v) =>
                          void handleMoveStatus(task.id, v as LopTimelineStatus)
                        }
                      >
                        <SelectTrigger size="sm" className="w-[120px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_COLUMNS.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </TableCell>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                    {formatShortDate(effectiveStart)}
                    {(!task.isMilestone || hasChildren) &&
                      ` – ${formatShortDate(effectiveEnd)}`}
                  </TableCell>
                  <TableCell className="text-right">
                    {hasChildren ? (
                      <span className="font-mono text-xs font-semibold tabular-nums">
                        {effectiveProgress}%
                      </span>
                    ) : (
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={task.progress}
                        onChange={(e) =>
                          void handleUpdateField(task.id, {
                            progress: Math.max(
                              0,
                              Math.min(100, Number(e.target.value || 0))
                            ),
                          })
                        }
                        className="ml-auto h-8 w-16 text-right text-xs tabular-nums"
                      />
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-0.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openCreateDialog(task.id)}
                        title="Tambah sub-child"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEditDialog(task)}
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => void handleDeleteTask(task.id)}
                        className="text-destructive hover:text-destructive"
                        title="Hapus"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      {/* Dialog Tambah / Edit Task + Parent WBS + Step Selanjutnya */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <GanttChart className="h-4 w-4 text-primary" />
              {editingTask ? "Edit Task WBS & Timeline" : "Tambah Task WBS & Timeline"}
            </DialogTitle>
            <DialogDescription>
              Atur posisi parent/sub-child WBS, jadwal, progres, serta step selanjutnya untuk menampilkan panah alur di Gantt.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveDialog} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tl-title">
                  Judul Task <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="tl-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Mis. Galian & Penanaman Pipa HDPE"
                  required
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tl-parent">Induk WBS (Parent / Child)</Label>
                <Select
                  value={parentId}
                  onValueChange={(v) => setParentId(String(v || "NONE"))}
                >
                  <SelectTrigger id="tl-parent" className="w-full">
                    <SelectValue>
                      {parentId === "NONE"
                        ? "Root (Top-Level Parent)"
                        : (() => {
                            const found = validParentCandidates.find(
                              (n) => n.task.id === parentId
                            );
                            return found
                              ? `${found.wbsCode} — ${found.task.title}`
                              : "Root (Top-Level Parent)";
                          })()}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Root (Top-Level Parent)</SelectItem>
                    {validParentCandidates.map((n) => (
                      <SelectItem key={n.task.id} value={n.task.id}>
                        {"\u00A0\u00A0".repeat(n.depth)}
                        {n.wbsCode} — {n.task.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tl-phase">Label Fase / Grup</Label>
                <Input
                  id="tl-phase"
                  value={phase}
                  onChange={(e) => setPhase(e.target.value)}
                  placeholder="Mis. Fase 3"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tl-assignee">PIC / Penanggung Jawab</Label>
                <Input
                  id="tl-assignee"
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                  placeholder="Mis. Tim Lapangan / Mandor"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tl-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(v) => setStatus(v as LopTimelineStatus)}
                >
                  <SelectTrigger id="tl-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_COLUMNS.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tl-prio">Prioritas</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as LopTimelinePriority)}
                >
                  <SelectTrigger id="tl-prio" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PRIORITY_META) as LopTimelinePriority[]).map((p) => (
                      <SelectItem key={p} value={p}>
                        {PRIORITY_META[p].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tl-start">Tanggal Mulai</Label>
                <Input
                  id="tl-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tl-end">Tanggal Selesai</Label>
                <Input
                  id="tl-end"
                  type="date"
                  disabled={isMilestone}
                  value={isMilestone ? startDate : endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="tl-progress">Progres (%)</Label>
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    {progress}%
                  </span>
                </div>
                <Input
                  id="tl-progress"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="px-0"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="flex items-center gap-1.5">
                  <GitFork className="h-3.5 w-3.5 text-muted-foreground" />
                  Step Selanjutnya (Otomatis Tampil Panah di Gantt)
                </Label>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border p-2">
                  {fullWbsNodes.filter((n) => n.task.id !== editingTask?.id).length ===
                  0 ? (
                    <p className="py-2 text-center text-xs text-muted-foreground">
                      Belum ada task lain untuk ditautkan.
                    </p>
                  ) : (
                    fullWbsNodes
                      .filter((n) => n.task.id !== editingTask?.id)
                      .map((n) => (
                        <label
                          key={n.task.id}
                          className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-muted/50"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Checkbox
                              checked={nextTaskIds.includes(n.task.id)}
                              onCheckedChange={() => toggleNextTask(n.task.id)}
                            />
                            <span className="font-mono text-[10px] text-muted-foreground">
                              {n.wbsCode}
                            </span>
                            <span className="truncate">{n.task.title}</span>
                          </div>
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {formatShortDate(n.effectiveStart)}
                          </span>
                        </label>
                      ))
                  )}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox
                    checked={isMilestone}
                    onCheckedChange={(v) => setIsMilestone(Boolean(v))}
                  />
                  <span>Tandai sebagai Milestone (◆ penanda tanggal penting)</span>
                </label>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="tl-notes">Catatan</Label>
                <Textarea
                  id="tl-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Catatan kendala atau detail pekerjaan..."
                />
              </div>
            </div>

            <DialogFooter className="flex-row justify-between sm:justify-between">
              {editingTask ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    const id = editingTask.id;
                    setDialogOpen(false);
                    void handleDeleteTask(id);
                  }}
                >
                  <Trash2 />
                  Hapus
                </Button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit">Simpan Task</Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
