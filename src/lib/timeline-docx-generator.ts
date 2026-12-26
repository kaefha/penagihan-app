import JSZip from "jszip";
import type {
  LopProjectDetail,
  LopTimelinePriority,
  LopTimelineStatus,
  LopTimelineTask,
  MasterLop,
} from "@/types/opname";

function escapeXml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function diffDays(startIso: string, endIso: string): number {
  const a = new Date(`${startIso}T00:00:00`).getTime();
  const b = new Date(`${endIso}T00:00:00`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

function addDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T00:00:00`);
  dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatShortDate(iso: string): string {
  if (!iso) return "-";
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function formatBucketDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const STATUS_LABEL: Record<LopTimelineStatus, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  review: "Review",
  done: "Done",
};

const STATUS_FILL_HEX: Record<LopTimelineStatus, string> = {
  todo: "CBD5E1",
  in_progress: "3B82F6",
  review: "F59E0B",
  done: "10B981",
};

const PRIORITY_LABEL: Record<LopTimelinePriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

interface FlatWbsExportRow {
  task: LopTimelineTask;
  wbsCode: string;
  depth: number;
  hasChildren: boolean;
  effectiveStart: string;
  effectiveEnd: string;
  effectiveProgress: number;
  effectiveStatus: LopTimelineStatus;
}

function buildWbsExportRows(tasks: LopTimelineTask[]): FlatWbsExportRow[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const childrenMap = new Map<string, LopTimelineTask[]>();

  for (const t of tasks) {
    const pid =
      t.parentId && byId.has(t.parentId) && t.parentId !== t.id
        ? t.parentId
        : "__root__";
    const list = childrenMap.get(pid) ?? [];
    list.push(t);
    childrenMap.set(pid, list);
  }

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

  for (const t of tasks) computeRollup(t, new Set());

  const out: FlatWbsExportRow[] = [];
  const visited = new Set<string>();

  function walk(parentKey: string, prefix: string, depth: number) {
    const kids = childrenMap.get(parentKey) ?? [];
    kids.forEach((task, idx) => {
      if (visited.has(task.id)) return;
      visited.add(task.id);
      const wbsCode = prefix ? `${prefix}.${idx + 1}` : String(idx + 1);
      const hasChildren = (childrenMap.get(task.id)?.length ?? 0) > 0;
      const r = rollupCache.get(task.id) ?? {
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
        effectiveStart: r.start,
        effectiveEnd: r.end,
        effectiveProgress: r.progress,
        effectiveStatus: r.status,
      });
      if (hasChildren) walk(task.id, wbsCode, depth + 1);
    });
  }

  walk("__root__", "", 0);
  return out;
}

function makeCell(
  paragraphsXml: string,
  widthDxa: number,
  options?: { fill?: string; vAlign?: string; pad?: number }
): string {
  const shd = options?.fill
    ? `<w:shd w:val="clear" w:color="auto" w:fill="${options.fill}"/>`
    : "";
  const vAlign = options?.vAlign
    ? `<w:vAlign w:val="${options.vAlign}"/>`
    : `<w:vAlign w:val="center"/>`;
  const pad = options?.pad ?? 70;
  return `<w:tc>
    <w:tcPr>
      <w:tcW w:w="${widthDxa}" w:type="dxa"/>
      ${shd}
      <w:tcMar>
        <w:top w:w="55" w:type="dxa"/>
        <w:bottom w:w="55" w:type="dxa"/>
        <w:left w:w="${pad}" w:type="dxa"/>
        <w:right w:w="${pad}" w:type="dxa"/>
      </w:tcMar>
      ${vAlign}
    </w:tcPr>
    ${paragraphsXml}
  </w:tc>`;
}

function makeParagraph(
  text: string,
  opts?: {
    bold?: boolean;
    sizeHalfPt?: number;
    color?: string;
    align?: "left" | "center" | "right";
    spaceAfter?: number;
    indentLeft?: number;
  }
): string {
  const jc = opts?.align ? `<w:jc w:val="${opts.align}"/>` : "";
  const spaceAfter = opts?.spaceAfter ?? 0;
  const indXml = opts?.indentLeft
    ? `<w:ind w:left="${opts.indentLeft}"/>`
    : "";
  const boldXml = opts?.bold ? "<w:b/>" : "";
  const colorXml = opts?.color ? `<w:color w:val="${opts.color}"/>` : "";
  const sz = opts?.sizeHalfPt ?? 17;
  return `<w:p>
    <w:pPr>
      <w:spacing w:before="0" w:after="${spaceAfter}"/>
      ${indXml}
      ${jc}
    </w:pPr>
    <w:r>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>
        ${boldXml}
        ${colorXml}
        <w:sz w:val="${sz}"/>
        <w:szCs w:val="${sz}"/>
      </w:rPr>
      <w:t xml:space="preserve">${escapeXml(text)}</w:t>
    </w:r>
  </w:p>`;
}

export async function generateTimelineDocxBuffer({
  lop,
  detail,
}: {
  lop: MasterLop;
  detail: LopProjectDetail;
}): Promise<Buffer> {
  const rawTasks: LopTimelineTask[] = Array.isArray(detail.timelineTasks)
    ? detail.timelineTasks
    : [];
  const rows = buildWbsExportRows(rawTasks);
  const wbsMap = new Map(rows.map((r) => [r.task.id, r.wbsCode]));

  const todayIso = new Date().toISOString().slice(0, 10);
  const leafRows = rows.filter((r) => !r.hasChildren);
  const total = leafRows.length;
  const doneCount = leafRows.filter((r) => r.effectiveStatus === "done").length;
  const inProgressCount = leafRows.filter(
    (r) => r.effectiveStatus === "in_progress"
  ).length;
  const overdueCount = leafRows.filter(
    (r) =>
      r.effectiveStatus !== "done" && r.effectiveEnd && r.effectiveEnd < todayIso
  ).length;
  const avgProgress =
    total > 0
      ? Math.round(
          leafRows.reduce((s, r) => s + Number(r.effectiveProgress || 0), 0) /
            total
        )
      : 0;

  const BUCKET_COUNT = 10;
  const validDates = rows
    .flatMap((r) => [r.effectiveStart, r.effectiveEnd])
    .filter(Boolean)
    .sort();
  const minDate = validDates[0] ?? todayIso;
  const maxDate = validDates[validDates.length - 1] ?? addDaysIso(todayIso, 20);
  const spanDays = Math.max(10, diffDays(minDate, maxDate) + 1);
  const daysPerBucket = spanDays / BUCKET_COUNT;

  const buckets = Array.from({ length: BUCKET_COUNT }, (_, idx) => {
    const startIdx = Math.floor(idx * daysPerBucket);
    const endIdx = Math.max(startIdx, Math.floor((idx + 1) * daysPerBucket) - 1);
    const bStart = addDaysIso(minDate, startIdx);
    const bEnd = addDaysIso(minDate, endIdx);
    return { start: bStart, end: bEnd, label: formatBucketDate(bStart) };
  });

  // A4 Landscape usable = 15398 dxa
  const colWbs = 650;
  const colTask = 3450;
  const colPic = 1350;
  const colDate = 1550;
  const colStatus = 1050;
  const colProg = 648;
  const bucketColWidth = 670; // 10 * 670 = 6700 -> total = 15398 dxa

  const headerRow = `<w:tr>
    <w:trPr><w:tblHeader/></w:trPr>
    ${makeCell(makeParagraph("WBS", { bold: true, sizeHalfPt: 15, color: "FFFFFF", align: "center" }), colWbs, { fill: "1E293B" })}
    ${makeCell(makeParagraph("Pekerjaan (Parent / Child / Sub-child)", { bold: true, sizeHalfPt: 15, color: "FFFFFF" }), colTask, { fill: "1E293B" })}
    ${makeCell(makeParagraph("PIC", { bold: true, sizeHalfPt: 15, color: "FFFFFF" }), colPic, { fill: "1E293B" })}
    ${makeCell(makeParagraph("Jadwal", { bold: true, sizeHalfPt: 15, color: "FFFFFF", align: "center" }), colDate, { fill: "1E293B" })}
    ${makeCell(makeParagraph("Status", { bold: true, sizeHalfPt: 15, color: "FFFFFF", align: "center" }), colStatus, { fill: "1E293B" })}
    ${makeCell(makeParagraph("Prog.", { bold: true, sizeHalfPt: 15, color: "FFFFFF", align: "center" }), colProg, { fill: "1E293B" })}
    ${buckets
      .map((b) =>
        makeCell(
          makeParagraph(b.label, {
            bold: true,
            sizeHalfPt: 13,
            color: "FFFFFF",
            align: "center",
          }),
          bucketColWidth,
          { fill: "0F172A", pad: 20 }
        )
      )
      .join("")}
  </w:tr>`;

  const dataRows = rows
    .map((row, idx) => {
      const { task, wbsCode, depth, hasChildren } = row;
      const rowBg = hasChildren ? "EFF6FF" : idx % 2 === 1 ? "F8FAFC" : undefined;
      const dur = Math.max(1, diffDays(row.effectiveStart, row.effectiveEnd) + 1);
      const taskText = `${task.isMilestone && !hasChildren ? "◆ " : ""}${task.title}`;
      const nextCodes = (task.nextTaskIds ?? [])
        .map((id) => wbsMap.get(id))
        .filter(Boolean);
      const subParts = [task.phase, PRIORITY_LABEL[task.priority]];
      if (nextCodes.length > 0) subParts.push(`Next: ${nextCodes.join(", ")}`);

      const schedText =
        task.isMilestone && !hasChildren
          ? formatShortDate(row.effectiveStart)
          : `${formatShortDate(row.effectiveStart)} - ${formatShortDate(row.effectiveEnd)} (${dur}h)`;

      const ganttCells = buckets
        .map((b) => {
          const overlaps =
            row.effectiveStart <= b.end && row.effectiveEnd >= b.start;
          if (!overlaps) {
            return makeCell(makeParagraph("\u00A0", { sizeHalfPt: 12 }), bucketColWidth, {
              fill: rowBg,
              pad: 15,
            });
          }
          if (hasChildren) {
            return makeCell(
              makeParagraph("\u00A0", { sizeHalfPt: 12 }),
              bucketColWidth,
              { fill: "1D4ED8", pad: 15 }
            );
          }
          if (task.isMilestone) {
            return makeCell(
              makeParagraph("◆", {
                bold: true,
                sizeHalfPt: 16,
                color: "D97706",
                align: "center",
              }),
              bucketColWidth,
              { fill: "FEF3C7", pad: 15 }
            );
          }
          return makeCell(
            makeParagraph("\u00A0", { sizeHalfPt: 12 }),
            bucketColWidth,
            { fill: STATUS_FILL_HEX[row.effectiveStatus], pad: 15 }
          );
        })
        .join("");

      return `<w:tr>
        <w:trPr><w:cantSplit/><w:trHeight w:val="340" w:hRule="atLeast"/></w:trPr>
        ${makeCell(makeParagraph(wbsCode, { bold: hasChildren, sizeHalfPt: 15, align: "center" }), colWbs, { fill: rowBg })}
        ${makeCell(
          makeParagraph(taskText, {
            bold: hasChildren || depth === 0,
            sizeHalfPt: 15,
            spaceAfter: 20,
            indentLeft: depth * 180,
          }) +
            makeParagraph(subParts.join(" · "), {
              sizeHalfPt: 13,
              color: "64748B",
              indentLeft: depth * 180,
            }),
          colTask,
          { fill: rowBg }
        )}
        ${makeCell(makeParagraph(task.assignee || "-", { sizeHalfPt: 14 }), colPic, { fill: rowBg })}
        ${makeCell(makeParagraph(schedText, { sizeHalfPt: 14, align: "center" }), colDate, { fill: rowBg })}
        ${makeCell(makeParagraph(STATUS_LABEL[row.effectiveStatus], { bold: true, sizeHalfPt: 14, align: "center" }), colStatus, { fill: rowBg })}
        ${makeCell(makeParagraph(`${row.effectiveProgress}%`, { bold: true, sizeHalfPt: 15, align: "center" }), colProg, { fill: rowBg })}
        ${ganttCells}
      </w:tr>`;
    })
    .join("");

  const emptyRow =
    rows.length === 0
      ? `<w:tr>${makeCell(
          makeParagraph("Belum ada task timeline pada LOP ini.", {
            sizeHalfPt: 16,
            color: "64748B",
            align: "center",
          }),
          15398
        )}</w:tr>`
      : "";

  const notesItems = rows.filter((r) => Boolean(r.task.notes?.trim()));
  const notesXml =
    notesItems.length > 0
      ? makeParagraph("Catatan Pekerjaan:", { bold: true, sizeHalfPt: 18, spaceAfter: 60 }) +
        notesItems
          .map((r) =>
            makeParagraph(`• [${r.wbsCode}] ${r.task.title}: ${r.task.notes}`, {
              sizeHalfPt: 16,
              color: "334155",
              spaceAfter: 40,
            })
          )
          .join("")
      : "";

  const printDate = new Date().toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${makeParagraph("PROJECT TIMELINE & WORK BREAKDOWN STRUCTURE (WBS)", { bold: true, sizeHalfPt: 26, color: "0F172A", spaceAfter: 40 })}
    ${makeParagraph(
      `LOP: ${lop.name}  |  Area: ${lop.area || "-"}  |  Pelaksana: ${lop.pelaksana || "-"}  |  Dicetak: ${printDate}`,
      { sizeHalfPt: 18, color: "475569", spaceAfter: 80 }
    )}
    ${makeParagraph(
      `Progres Keseluruhan: ${avgProgress}%   ·   Item Kerja: ${total}   ·   Selesai: ${doneCount}   ·   In Progress: ${inProgressCount}   ·   Terlambat: ${overdueCount}`,
      { bold: true, sizeHalfPt: 18, color: "1E293B", spaceAfter: 140 }
    )}
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="15398" w:type="dxa"/>
        <w:tblLayout w:type="fixed"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
          <w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
          <w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
          <w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E2E8F0"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tblGrid>
        <w:gridCol w:w="${colWbs}"/>
        <w:gridCol w:w="${colTask}"/>
        <w:gridCol w:w="${colPic}"/>
        <w:gridCol w:w="${colDate}"/>
        <w:gridCol w:w="${colStatus}"/>
        <w:gridCol w:w="${colProg}"/>
        ${buckets.map(() => `<w:gridCol w:w="${bucketColWidth}"/>`).join("")}
      </w:tblGrid>
      ${headerRow}
      ${dataRows}
      ${emptyRow}
    </w:tbl>
    ${makeParagraph(
      "Keterangan Warna Gantt: Biru Tua = Ringkasan Parent WBS, Biru = In Progress, Amber = Review, Hijau = Done, Abu-abu = To Do, ◆ = Milestone.",
      { sizeHalfPt: 15, color: "64748B", spaceAfter: 100 }
    )}
    ${notesXml}
    <w:sectPr>
      <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
      <w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="400" w:footer="400" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml);
  zip.file("_rels/.rels", relsXml);
  zip.file("word/document.xml", documentXml);

  return zip.generateAsync({ type: "nodebuffer" });
}
