"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  Bold,
  CheckCircle2,
  Circle,
  Eye,
  Grid2x2,
  Image as ImageIcon,
  Italic,
  Layers,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Ruler,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Type,
  Underline,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { SYSTEM_TOKEN_GUIDE } from "@/lib/doc-tokens";
import {
  normalizeBactBautEvidenceSettings,
  normalizeSurveyEvidenceSettings,
} from "@/lib/survey-evidence-settings";
import type {
  BactBautEvidenceSettings,
  CanvasDocumentModel,
  CanvasDocumentPatchPayload,
  CanvasImageItem,
  CanvasImagePatch,
  CanvasPageMarginPatch,
  CanvasParagraphItem,
  CanvasTableBorders,
  CanvasTextAlign,
  CanvasTextRun,
  CustomDocToken,
  DocTemplateVersion,
  MasterLop,
  MasterPenandatangan,
  SurveyEvidenceSettings,
  TemplateDocType,
} from "@/types/opname";
import { SurveyEvidenceSettingsPanel } from "@/components/templates/SurveyEvidenceSettingsPanel";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface EditableParagraphState {
  paraIndex: number;
  text: string;
  align: CanvasTextAlign;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  fontSizePt: number;
  fontFamily: string;
  spaceBeforePt: number;
  spaceAfterPt: number;
  lineHeightRatio: number;
  indentLeftPx: number;
  indentFirstLinePx: number;
}

interface EditableTableState {
  tableIndex: number;
  colWidths: number[];
  rowHeightsPx: Record<number, number>;
}

const DOC_LABELS: Record<string, string> = {
  "ba-survei": "BA Survei",
  bact: "LACT / BACT",
  baut: "BAUT",
  "perizinan-pu": "Perizinan PU",
  "perizinan-desa": "Perizinan Desa",
  "stripmap-pu": "Stripmap PU",
  "kontrak-mandor": "Kontrak Mandor",
  "pengajuan-upah": "Pengajuan Upah",
  "pengajuan-gudang": "Pengajuan Gudang",
};

const RECOMMENDED_TOKENS_BY_TYPE: Record<TemplateDocType, string[]> = {
  "ba-survei": [
    "proyek",
    "district",
    "regional",
    "pelaksana",
    "hari_bact_text",
    "tanggal_bact_text",
    "bulan_bact_text",
    "tahun_bact_text",
    "tanggal_ba_lap",
    "rute_survei",
    "panjang_alur",
    "kebutuhan_kabel",
    "nama_waspang_tif",
    "nik_waspang_tif",
    "nama_pm",
    "jabatan_pm",
  ],
  bact: [
    "proyek",
    "kontrak",
    "tgl_kontrak",
    "no_sp",
    "tgl_spmk",
    "district",
    "lokasi",
    "pelaksana",
    "hari_bact_text",
    "tanggal_bact_text",
    "bulan_bact_text",
    "tahun_bact_text",
    "nama_waspang_ta",
    "nik_waspang_ta",
    "jabatan_waspang_ta",
  ],
  baut: [
    "proyek",
    "kontrak",
    "tgl_kontrak",
    "no_sp",
    "tgl_spmk",
    "district",
    "lokasi",
    "pelaksana",
    "id_ihld",
    "sto",
    "tanggal_ba_lap",
    "hari_bact_text",
    "tanggal_bact_text",
    "bulan_bact_text",
    "tahun_bact_text",
  ],
  "perizinan-pu": [
    "nomor_surat",
    "kepada_instansi",
    "kepada_cq",
    "kepada_alamat",
    "perihal_surat",
    "nama_pemohon",
    "jabatan_pemohon",
    "perusahaan_pemohon",
    "alamat_pemohon",
    "status_jalan_perizinan",
    "ruas_jalan_perizinan",
    "diameter_hdpe",
    "luas_pembangunan",
    "nama_perusahaan_teknis",
    "npwp_perusahaan",
    "nib_perusahaan",
    "kabupaten_perizinan",
    "kecamatan_perizinan",
    "desa_perizinan",
    "panjang_pekerjaan",
    "koordinat_awal",
    "koordinat_akhir",
    "nama_penerima_tugas",
    "jabatan_penerima_tugas",
    "perusahaan_penerima_tugas",
    "alamat_penerima_tugas",
    "jabatan_ttd_penerima_tugas",
    "lokasi",
    "tanggal_hari_ini",
  ],
  "perizinan-desa": [
    "district",
    "regional",
    "lokasi",
    "pelaksana",
    "mandor",
    "tanggal_hari_ini",
    "hari_bact_text",
    "tanggal_bact_text",
    "bulan_bact_text",
    "tahun_bact_text",
  ],
  "stripmap-pu": [],
  "kontrak-mandor": [
    "nama_mandor",
    "no_ktp_mandor",
    "telp_email_mandor",
    "no_rek_mandor",
    "alamat_mandor",
    "daftar_lop",
    "tanggal_kontrak",
  ],
  "pengajuan-upah": [
    "nama_mandor",
    "no_ktp_mandor",
    "telp_email_mandor",
    "no_rek_mandor",
    "alamat_mandor",
    "daftar_lop",
    "tanggal_kontrak",
  ],
  "pengajuan-gudang": [
    "nama_mandor",
    "no_ktp_mandor",
    "telp_email_mandor",
    "no_rek_mandor",
    "alamat_mandor",
    "daftar_lop",
    "tanggal_kontrak",
  ],
};

const FONT_OPTIONS = [
  "Arial Narrow",
  "Arial",
  "Calibri",
  "Times New Roman",
  "Tahoma",
  "Verdana",
];

function pxToCm(px: number): number {
  return Math.round(((px * 2.54) / 96) * 100) / 100;
}

function cmToPx(cm: number): number {
  return Math.round(((cm * 96) / 2.54) * 10) / 10;
}

function pxToIn(px: number): number {
  return Math.round((px / 96) * 100) / 100;
}

function dxaToCm(dxa: number): number {
  return Math.round((dxa / 566.929) * 100) / 100;
}

function cmToDxa(cm: number): number {
  return Math.round(cm * 566.929);
}

function resolveCssFontFamily(docFont: string): string {
  const f = docFont.trim();
  if (/^arial narrow$/i.test(f)) {
    return '"Arial Narrow", "Liberation Sans Narrow", "Helvetica Condensed", Arial, sans-serif';
  }
  if (/^times new roman$/i.test(f)) {
    return '"Times New Roman", Times, serif';
  }
  if (/^calibri$/i.test(f)) {
    return 'Calibri, "Carlito", "Segoe UI", Arial, sans-serif';
  }
  return `"${f || "Arial Narrow"}", Arial, sans-serif`;
}

function renderTokenizedText(
  text: string,
  viewMode: "tokens" | "simulate",
  tokenValues: Record<string, string> | null,
  highlightedToken: string | null,
  runStyle?: Partial<CanvasTextRun>
) {
  const inlineStyle = runStyle
    ? {
        fontFamily: runStyle.fontFamily ? resolveCssFontFamily(runStyle.fontFamily) : undefined,
        fontSize: runStyle.fontSizePt ? `${runStyle.fontSizePt}pt` : undefined,
        color: runStyle.color,
        backgroundColor: runStyle.highlight === "yellow" ? "#fef08a" : undefined,
      }
    : undefined;

  const classNames = [
    runStyle?.bold ? "font-bold" : "",
    runStyle?.italic ? "italic" : "",
    runStyle?.underline ? "underline" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const lines = text.split("\n");
  return lines.map((line, lineIdx) => {
    const parts: Array<{ type: "text" | "token"; raw: string; keyName?: string }> = [];
    let last = 0;
    const re = /\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line)) !== null) {
      if (m.index > last) {
        parts.push({ type: "text", raw: line.slice(last, m.index) });
      }
      parts.push({ type: "token", raw: m[0], keyName: m[1].trim() });
      last = m.index + m[0].length;
    }
    if (last < line.length) {
      parts.push({ type: "text", raw: line.slice(last) });
    }

    return (
      <span key={lineIdx} style={inlineStyle} className={classNames}>
        {lineIdx > 0 && <br />}
        {parts.map((part, pIdx) => {
          if (part.type === "text") {
            return <span key={pIdx}>{part.raw}</span>;
          }

          const k = part.keyName ?? "";
          const isHighlighted = highlightedToken === k;

          if (viewMode === "simulate" && tokenValues) {
            const resolved = k in tokenValues ? tokenValues[k] : undefined;
            const hasVal = resolved !== undefined && resolved !== "";
            return (
              <span
                key={pIdx}
                title={`Token: ${part.raw}`}
                className={`rounded border px-0.5 ${
                  hasVal
                    ? "border-emerald-300 bg-emerald-50/90 text-emerald-950"
                    : "border-amber-300 bg-amber-50/90 text-amber-900"
                } ${isHighlighted ? "ring-2 ring-sky-500" : ""}`}
              >
                {resolved !== undefined ? (resolved || `[kosong: ${k}]`) : part.raw}
              </span>
            );
          }

          return (
            <span
              key={pIdx}
              title={`Token: ${part.raw}`}
              className={`rounded border border-sky-300 bg-sky-50/90 px-1 font-mono text-[0.86em] font-medium text-sky-900 ${
                isHighlighted ? "border-amber-400 bg-amber-100 ring-2 ring-amber-400" : ""
              }`}
            >
              {part.raw}
            </span>
          );
        })}
      </span>
    );
  });
}

function collectOriginalMaps(model: CanvasDocumentModel | null): {
  paraMap: Record<number, CanvasParagraphItem>;
  imgMap: Record<string, CanvasImageItem>;
  tableList: Array<Extract<CanvasDocumentModel["blocks"][number], { kind: "table" }>>;
  paraToTableCell: Record<
    number,
    { tableIndex: number; rowIndex: number; colIndex: number }
  >;
} {
  const paraMap: Record<number, CanvasParagraphItem> = {};
  const imgMap: Record<string, CanvasImageItem> = {};
  const tableList: Array<Extract<CanvasDocumentModel["blocks"][number], { kind: "table" }>> =
    [];
  const paraToTableCell: Record<
    number,
    { tableIndex: number; rowIndex: number; colIndex: number }
  > = {};

  if (!model) return { paraMap, imgMap, tableList, paraToTableCell };

  for (const h of model.headerItems) {
    imgMap[h.id] = h;
  }

  for (const blk of model.blocks) {
    if (blk.kind === "paragraph") {
      paraMap[blk.paragraph.paraIndex] = blk.paragraph;
      for (const img of blk.paragraph.imageItems) {
        imgMap[img.id] = img;
      }
    } else {
      const tableIdx = tableList.length;
      tableList.push(blk);
      blk.rows.forEach((row, rIdx) => {
        row.cells.forEach((cell, cIdx) => {
          for (const p of cell.paragraphs) {
            paraMap[p.paraIndex] = p;
            paraToTableCell[p.paraIndex] = {
              tableIndex: tableIdx,
              rowIndex: rIdx,
              colIndex: cIdx,
            };
            for (const img of p.imageItems) {
              imgMap[img.id] = img;
            }
          }
        });
      });
    }
  }

  return { paraMap, imgMap, tableList, paraToTableCell };
}

/**
 * Dialog Canvas Visual Word-Faithful dengan kontrol pemetaan token (klik/seleksi/drag & peta struktur),
 * pengatur ukuran gambar, lebar kolom tabel, tinggi baris, spasi paragraf, serta margin halaman.
 */
export function TemplateCanvasEditorDialog({
  template,
  lops,
  penandatangans,
  customTokens,
  mode = "dialog",
  onOpenChange,
  onSaved,
  onOpenWordPreview,
}: {
  template: DocTemplateVersion | null;
  lops: MasterLop[];
  penandatangans: MasterPenandatangan[];
  customTokens: CustomDocToken[];
  mode?: "dialog" | "page";
  onOpenChange: (open: boolean) => void;
  onSaved: (savedTemplate: DocTemplateVersion) => Promise<void> | void;
  onOpenWordPreview?: (tpl: DocTemplateVersion, lopId: string) => void;
}) {
  const isPage = mode === "page";
  const open = Boolean(template);
  const [loadedKey, setLoadedKey] = useState("");
  const [loadedTemplate, setLoadedTemplate] = useState<DocTemplateVersion | null>(null);
  const [model, setModel] = useState<CanvasDocumentModel | null>(null);
  const [tokenValues, setTokenValues] = useState<Record<string, string> | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // State edit paragraf, gambar, tabel, margin halaman, & setting evidence survei
  const [edits, setEdits] = useState<Record<number, EditableParagraphState>>({});
  const [imageEdits, setImageEdits] = useState<Record<string, CanvasImagePatch>>({});
  const [tableEdits, setTableEdits] = useState<Record<number, EditableTableState>>({});
  const [marginEdit, setMarginEdit] = useState<CanvasPageMarginPatch | null>(null);
  const [surveyEvidenceEdit, setSurveyEvidenceEdit] = useState<SurveyEvidenceSettings | null>(null);
  const [bactBautEvidenceEdit, setBactBautEvidenceEdit] =
    useState<BactBautEvidenceSettings | null>(null);
  const [applyingEvidence, setApplyingEvidence] = useState(false);

  // State seleksi aktif
  const [selectedParaIndex, setSelectedParaIndex] = useState<number | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedTableCtx, setSelectedTableCtx] = useState<{
    tableIndex: number;
    rowIndex: number;
    colIndex: number;
  } | null>(null);
  const [selectedSnippet, setSelectedSnippet] = useState("");
  const [lockAspect, setLockAspect] = useState(true);

  // Tampilan & Panel kanan
  const [viewMode, setViewMode] = useState<"tokens" | "simulate" | "wordPdf">("tokens");
  const [simLopId, setSimLopId] = useState<string>("NONE");
  const [sidebarTab, setSidebarTab] = useState<"tokens" | "structure" | "evidence">("tokens");
  const [tokenSearch, setTokenSearch] = useState("");
  const [highlightedToken, setHighlightedToken] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState<"overwrite" | "newVersion" | null>(null);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [showTableGuides, setShowTableGuides] = useState<boolean>(true);
  const [showMarginPanel, setShowMarginPanel] = useState<boolean>(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const cursorSelectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const dragCleanupRef = useRef<(() => void) | null>(null);

  const effectiveLopId = viewMode === "simulate" && simLopId !== "NONE" ? simLopId : "NONE";
  const requestKey = template ? `${template.id}::${effectiveLopId}` : "";

  useEffect(() => {
    if (!template) return;
    let cancelled = false;
    const ctrl = new AbortController();
    const currentReqKey = `${template.id}::${effectiveLopId}`;

    const qs = new URLSearchParams({ id: template.id });
    if (effectiveLopId !== "NONE") qs.set("lopId", effectiveLopId);

    fetch(`/api/templates/canvas?${qs.toString()}`, {
      cache: "no-store",
      signal: ctrl.signal,
    })
      .then(async (res) => {
        const json = (await res.json()) as {
          error?: string;
          template?: DocTemplateVersion;
          model?: CanvasDocumentModel;
          tokenValues?: Record<string, string> | null;
        };
        if (!res.ok || !json.model) {
          throw new Error(json.error || "Gagal memuat struktur template ke canvas.");
        }
        return json;
      })
      .then((json) => {
        if (cancelled) return;
        setModel(json.model ?? null);
        if (json.template) setLoadedTemplate(json.template);
        setTokenValues(json.tokenValues ?? null);
        setErrorMsg(null);
        setLoadedKey(currentReqKey);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErrorMsg(err instanceof Error ? err.message : "Gagal memuat canvas template.");
        setLoadedKey(currentReqKey);
      });

    return () => {
      cancelled = true;
      ctrl.abort();
      dragCleanupRef.current?.();
    };
  }, [template, effectiveLopId]);

  const loading = Boolean(template) && loadedKey !== requestKey;
  const { paraMap: origMap, imgMap: origImgMap, tableList, paraToTableCell } = useMemo(
    () => collectOriginalMaps(model),
    [model]
  );

  function getParaState(orig: CanvasParagraphItem): EditableParagraphState {
    return (
      edits[orig.paraIndex] ?? {
        paraIndex: orig.paraIndex,
        text: orig.text,
        align: orig.align,
        bold: orig.bold,
        italic: orig.italic,
        underline: orig.underline,
        fontSizePt: orig.fontSizePt,
        fontFamily: orig.fontFamily,
        spaceBeforePt: orig.spaceBeforePt,
        spaceAfterPt: orig.spaceAfterPt,
        lineHeightRatio: orig.lineHeightRatio,
        indentLeftPx: orig.indentLeftPx,
        indentFirstLinePx: orig.indentFirstLinePx,
      }
    );
  }

  function getImageState(orig: CanvasImageItem): CanvasImagePatch & { orig: CanvasImageItem } {
    const edited = imageEdits[orig.id];
    return {
      id: orig.id,
      widthPx: edited?.widthPx ?? orig.widthPx,
      heightPx: edited?.heightPx ?? orig.heightPx,
      align: edited?.align ?? orig.align,
      offsetXPx: edited?.offsetXPx !== undefined ? edited.offsetXPx : orig.offsetXPx,
      offsetYPx: edited?.offsetYPx !== undefined ? edited.offsetYPx : orig.offsetYPx,
      orig,
    };
  }

  function getTableState(tableIndex: number): EditableTableState {
    const blk = tableList[tableIndex];
    const edited = tableEdits[tableIndex];
    if (edited) return edited;
    return {
      tableIndex,
      colWidths: blk?.colWidths ?? [],
      rowHeightsPx: {},
    };
  }

  function getActiveMargins(): CanvasPageMarginPatch {
    if (marginEdit) return marginEdit;
    return {
      marginTopPx: model?.page.marginTopPx ?? 96,
      marginRightPx: model?.page.marginRightPx ?? 96,
      marginBottomPx: model?.page.marginBottomPx ?? 96,
      marginLeftPx: model?.page.marginLeftPx ?? 96,
    };
  }

  function updateSelectedPatch(updater: (prev: EditableParagraphState) => EditableParagraphState) {
    if (selectedParaIndex === null) return;
    const orig = origMap[selectedParaIndex];
    if (!orig || !orig.editable) return;
    setEdits((prev) => {
      const current = prev[orig.paraIndex] ?? getParaState(orig);
      const updated = updater(current);
      const unchanged =
        updated.text === orig.text &&
        updated.align === orig.align &&
        updated.bold === orig.bold &&
        updated.italic === orig.italic &&
        updated.underline === orig.underline &&
        updated.fontSizePt === orig.fontSizePt &&
        updated.fontFamily === orig.fontFamily &&
        updated.spaceBeforePt === orig.spaceBeforePt &&
        updated.spaceAfterPt === orig.spaceAfterPt &&
        updated.lineHeightRatio === orig.lineHeightRatio &&
        updated.indentLeftPx === orig.indentLeftPx &&
        updated.indentFirstLinePx === orig.indentFirstLinePx;
      if (unchanged) {
        const next = { ...prev };
        delete next[orig.paraIndex];
        return next;
      }
      return { ...prev, [orig.paraIndex]: updated };
    });
  }

  function updateImagePatch(
    imgId: string,
    patch: Partial<CanvasImagePatch>
  ) {
    const orig = origImgMap[imgId];
    if (!orig) return;
    setImageEdits((prev) => {
      const cur = prev[imgId] ?? {
        id: imgId,
        widthPx: orig.widthPx,
        heightPx: orig.heightPx,
        align: orig.align,
        offsetXPx: orig.offsetXPx,
        offsetYPx: orig.offsetYPx,
      };
      const hasX = Object.prototype.hasOwnProperty.call(patch, "offsetXPx");
      const hasY = Object.prototype.hasOwnProperty.call(patch, "offsetYPx");
      const nextX = hasX
        ? patch.offsetXPx === undefined
          ? undefined
          : Math.round(patch.offsetXPx)
        : cur.offsetXPx;
      const nextY = hasY
        ? patch.offsetYPx === undefined
          ? undefined
          : Math.round(patch.offsetYPx)
        : cur.offsetYPx;
      const nextPatch: CanvasImagePatch = {
        id: imgId,
        widthPx: Math.max(16, Math.round(patch.widthPx ?? cur.widthPx)),
        heightPx: Math.max(12, Math.round(patch.heightPx ?? cur.heightPx)),
        align: patch.align !== undefined ? patch.align : cur.align,
        offsetXPx: nextX,
        offsetYPx: nextY,
      };
      const unchanged =
        nextPatch.widthPx === Math.round(orig.widthPx) &&
        nextPatch.heightPx === Math.round(orig.heightPx) &&
        nextPatch.align === orig.align &&
        nextPatch.offsetXPx === orig.offsetXPx &&
        nextPatch.offsetYPx === orig.offsetYPx;
      if (unchanged) {
        const next = { ...prev };
        delete next[imgId];
        return next;
      }
      return { ...prev, [imgId]: nextPatch };
    });
  }

  function startImageMoveDrag(e: React.PointerEvent, img: CanvasImageItem) {
    if (e.button !== 0) return;
    e.stopPropagation();
    handleSelectImage(img.id);
    if (!img.isFloating) return;

    const cur = getImageState(img);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const baseX = cur.offsetXPx ?? 0;
    const baseY = cur.offsetYPx ?? 0;
    const zoomFactor = zoomPct / 100;
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClientX) / zoomFactor;
      const dy = (ev.clientY - startClientY) / zoomFactor;
      if (!moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      moved = true;
      updateImagePatch(img.id, {
        offsetXPx: Math.round(baseX + dx),
        offsetYPx: Math.round(baseY + dy),
      });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup);
  }

  function startImageCornerDrag(e: React.PointerEvent, img: CanvasImageItem) {
    e.preventDefault();
    e.stopPropagation();
    const cur = getImageState(img);
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = cur.widthPx;
    const startH = cur.heightPx;
    const aspect = startW / Math.max(1, startH);
    const zoomFactor = zoomPct / 100;

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / zoomFactor;
      const dy = (ev.clientY - startY) / zoomFactor;
      const nextW = Math.max(24, Math.min(720, Math.round(startW + dx)));
      const nextH = lockAspect
        ? Math.max(18, Math.round(nextW / aspect))
        : Math.max(18, Math.min(900, Math.round(startH + dy)));
      updateImagePatch(img.id, { widthPx: nextW, heightPx: nextH });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup);
  }

  function startTableColResizeDrag(
    e: React.PointerEvent,
    tableIndex: number,
    colIdx: number
  ) {
    e.preventDefault();
    e.stopPropagation();
    const tState = getTableState(tableIndex);
    if (colIdx < 0 || colIdx >= tState.colWidths.length - 1) return;

    const startX = e.clientX;
    const origCols = [...tState.colWidths];
    const pairTotal = origCols[colIdx] + origCols[colIdx + 1];
    const zoomFactor = zoomPct / 100;

    const onMove = (ev: PointerEvent) => {
      const dxPx = (ev.clientX - startX) / zoomFactor;
      const dxDxa = Math.round(dxPx * 15);
      const minDxa = 360;
      const nextLeft = Math.max(minDxa, Math.min(pairTotal - minDxa, origCols[colIdx] + dxDxa));
      const nextRight = pairTotal - nextLeft;
      const nextCols = [...origCols];
      nextCols[colIdx] = nextLeft;
      nextCols[colIdx + 1] = nextRight;

      setTableEdits((prev) => ({
        ...prev,
        [tableIndex]: {
          ...(prev[tableIndex] ?? { tableIndex, colWidths: origCols, rowHeightsPx: {} }),
          colWidths: nextCols,
        },
      }));
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", cleanup);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", cleanup);
  }

  function insertTokenIntoPara(paraIndex: number, tokenKey: string, atCursor = true) {
    const orig = origMap[paraIndex];
    if (!orig || !orig.editable) return;

    const snippet = `{{${tokenKey}}}`;
    setEdits((prev) => {
      const current = prev[paraIndex] ?? getParaState(orig);
      const raw = current.text;
      let start = raw.length;
      let end = raw.length;
      if (atCursor && paraIndex === selectedParaIndex) {
        start = Math.min(raw.length, Math.max(0, cursorSelectionRef.current.start));
        end = Math.min(raw.length, Math.max(start, cursorSelectionRef.current.end));
      }

      const nextText = raw.slice(0, start) + snippet + raw.slice(end);
      cursorSelectionRef.current = {
        start: start + snippet.length,
        end: start + snippet.length,
      };

      return {
        ...prev,
        [paraIndex]: {
          ...current,
          text: nextText,
        },
      };
    });

    setSelectedImageId(null);
    setSelectedParaIndex(paraIndex);
    setSelectedTableCtx(paraToTableCell[paraIndex] ?? null);
    setSelectedSnippet("");
    setHighlightedToken(tokenKey);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(cursorSelectionRef.current.start, cursorSelectionRef.current.end);
      }
    });
  }

  function handleSelectBlock(orig: CanvasParagraphItem) {
    if (!orig.editable) return;
    setSelectedImageId(null);
    setSelectedParaIndex(orig.paraIndex);
    setSelectedTableCtx(paraToTableCell[orig.paraIndex] ?? null);
    setSelectedSnippet("");
    const cur = getParaState(orig);
    cursorSelectionRef.current = { start: cur.text.length, end: cur.text.length };
  }

  function handleSelectImage(imgId: string) {
    setSelectedParaIndex(null);
    setSelectedTableCtx(null);
    setSelectedSnippet("");
    setSelectedImageId(imgId);
  }

  const liveUsedTokens = useMemo(() => {
    const set = new Set<string>();
    for (const key of Object.keys(origMap)) {
      const idx = Number(key);
      const stateText = edits[idx]?.text ?? origMap[idx].text;
      for (const m of stateText.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)) {
        const tk = m[1].trim();
        if (tk) set.add(tk);
      }
    }
    return Array.from(set);
  }, [origMap, edits]);

  const recommendedTokens = useMemo(() => {
    if (!template) return [];
    const list = RECOMMENDED_TOKENS_BY_TYPE[template.docType] ?? [];
    const usedSet = new Set(liveUsedTokens);
    return list.map((tk) => ({
      token: tk,
      mapped: usedSet.has(tk),
    }));
  }, [template, liveUsedTokens]);

  const paletteItems = useMemo(() => {
    const items: Array<{ token: string; description: string; group: string }> = [
      ...SYSTEM_TOKEN_GUIDE.map((t) => ({
        token: t.token,
        description: t.description,
        group: t.category,
      })),
    ];

    if (penandatangans.length > 0) {
      for (const slot of penandatangans) {
        for (const prefix of ["nama", "nik", "jabatan"] as const) {
          items.push({
            token: `${prefix}_${slot.tokenKey}`,
            description: `${prefix.toUpperCase()} — ${slot.slot}`,
            group: "Penandatangan",
          });
        }
      }
    } else {
      items.push(
        { token: "nama_waspang_tif", description: "Nama Waspang / TIF PT Telkom", group: "Penandatangan" },
        { token: "nik_waspang_tif", description: "NIK Waspang / TIF PT Telkom", group: "Penandatangan" },
        { token: "nama_waspang_ta", description: "Nama Waspang LACT", group: "Penandatangan" },
        { token: "nik_waspang_ta", description: "NIK Waspang LACT", group: "Penandatangan" }
      );
    }

    for (const ct of customTokens) {
      items.push({
        token: ct.tokenKey,
        description: ct.description || `Nilai statis: ${ct.value}`,
        group: "Token Kustom",
      });
    }

    const q = tokenSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.token.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q)
    );
  }, [penandatangans, customTokens, tokenSearch]);

  const groupedPalette = useMemo(() => {
    const map = new Map<string, Array<{ token: string; description: string }>>();
    for (const it of paletteItems) {
      const arr = map.get(it.group) ?? [];
      arr.push({ token: it.token, description: it.description });
      map.set(it.group, arr);
    }
    return Array.from(map.entries());
  }, [paletteItems]);

  const activeTemplateMeta =
    loadedTemplate?.id === template?.id ? loadedTemplate : template;
  const activeSurveyEvidence = useMemo(
    () =>
      surveyEvidenceEdit ??
      normalizeSurveyEvidenceSettings(activeTemplateMeta?.manifest?.surveyEvidence),
    [surveyEvidenceEdit, activeTemplateMeta]
  );
  const activeBactBautEvidence = useMemo(
    () =>
      bactBautEvidenceEdit ??
      normalizeBactBautEvidenceSettings(activeTemplateMeta?.manifest?.bactBautEvidence),
    [bactBautEvidenceEdit, activeTemplateMeta]
  );

  const dirtyCount =
    Object.keys(edits).length +
    Object.keys(imageEdits).length +
    Object.keys(tableEdits).length +
    (marginEdit ? 1 : 0) +
    (surveyEvidenceEdit ? 1 : 0) +
    (bactBautEvidenceEdit ? 1 : 0);

  const selectedOrig = selectedParaIndex !== null ? origMap[selectedParaIndex] ?? null : null;
  const selectedState = selectedOrig ? getParaState(selectedOrig) : null;
  const selectedImgOrig = selectedImageId ? origImgMap[selectedImageId] ?? null : null;
  const selectedImgState = selectedImgOrig ? getImageState(selectedImgOrig) : null;
  const activeTableState = selectedTableCtx ? getTableState(selectedTableCtx.tableIndex) : null;
  const activeMargins = getActiveMargins();

  const fontChoices = useMemo(() => {
    const set = new Set(FONT_OPTIONS);
    if (selectedState?.fontFamily) set.add(selectedState.fontFamily);
    if (model?.page.defaultFontFamily) set.add(model.page.defaultFontFamily);
    return Array.from(set);
  }, [selectedState, model]);

  const canvasPages = useMemo(() => {
    if (!model) return [];
    type IndexedBlock = {
      block: (typeof model.blocks)[number];
      globalTableIdx?: number;
      blockKey: number;
    };
    const pages: IndexedBlock[][] = [];
    let curPage: IndexedBlock[] = [];
    let tableCursor = 0;

    const flushPage = () => {
      if (curPage.length > 0) {
        pages.push(curPage);
        curPage = [];
      }
    };

    model.blocks.forEach((blk, bIdx) => {
      if (blk.kind === "table") {
        curPage.push({
          block: blk,
          globalTableIdx: tableCursor++,
          blockKey: bIdx,
        });
        return;
      }

      const p = blk.paragraph;
      const isPureSpacer = !p.text.trim() && !p.hasImage && !p.hasHorizontalRule;

      if (p.hasPageBreak) {
        flushPage();
        if (!isPureSpacer) {
          curPage.push({ block: blk, blockKey: bIdx });
        }
        return;
      }

      if (p.hasSectBreak) {
        if (!isPureSpacer) {
          curPage.push({ block: blk, blockKey: bIdx });
        }
        flushPage();
        return;
      }

      curPage.push({ block: blk, blockKey: bIdx });
    });
    flushPage();
    if (pages.length === 0) pages.push([]);
    return pages;
  }, [model]);

  function buildCanvasPatchPayload(): CanvasDocumentPatchPayload {
    return {
      paragraphs: Object.values(edits).map((st) => ({
        paraIndex: st.paraIndex,
        text: st.text,
        align: st.align,
        bold: st.bold,
        italic: st.italic,
        underline: st.underline,
        fontSizePt: st.fontSizePt,
        fontFamily: st.fontFamily,
        spaceBeforePt: st.spaceBeforePt,
        spaceAfterPt: st.spaceAfterPt,
        lineHeightRatio: st.lineHeightRatio,
        indentLeftPx: st.indentLeftPx,
        indentFirstLinePx: st.indentFirstLinePx,
      })),
      images: Object.values(imageEdits),
      tables: Object.values(tableEdits).map((t) => ({
        tableIndex: t.tableIndex,
        colWidths: t.colWidths,
        rowHeightsPx: Object.entries(t.rowHeightsPx).map(([rIdx, heightPx]) => ({
          rowIndex: Number(rIdx),
          heightPx,
        })),
      })),
      pageMargin: marginEdit ?? undefined,
    };
  }

  async function submitCanvasUpdate(opts: {
    saveMode: "overwrite" | "newVersion";
    surveyEvidence?: SurveyEvidenceSettings;
    rebuildSurveyPrototype?: boolean;
    bactBautEvidence?: BactBautEvidenceSettings;
    rebuildBactBautPrototype?: boolean;
    successMessage?: string;
  }) {
    if (!template) return;
    const payload = buildCanvasPatchPayload();
    const res = await fetch("/api/templates/canvas", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: template.id,
        saveMode: opts.saveMode,
        edits: payload,
        surveyEvidence: opts.surveyEvidence,
        rebuildSurveyPrototype: opts.rebuildSurveyPrototype,
        bactBautEvidence: opts.bactBautEvidence,
        rebuildBactBautPrototype: opts.rebuildBactBautPrototype,
      }),
    });
    const json = (await res.json()) as {
      ok?: boolean;
      error?: string;
      template?: DocTemplateVersion;
      model?: CanvasDocumentModel;
    };
    if (!res.ok || !json.ok || !json.template) {
      throw new Error(json.error || "Gagal menyimpan perubahan canvas.");
    }

    if (json.model) setModel(json.model);
    setLoadedTemplate(json.template);
    setEdits({});
    setImageEdits({});
    setTableEdits({});
    setMarginEdit(null);
    setSurveyEvidenceEdit(null);
    setBactBautEvidenceEdit(null);
    toast.success(
      opts.successMessage ??
        (opts.saveMode === "newVersion"
          ? `Disimpan sebagai versi baru v${json.template.version} (${json.template.tokens.length} token terdeteksi).`
          : `Template v${json.template.version} berhasil diperbarui (${json.template.tokens.length} token terdeteksi).`)
    );
    await onSaved(json.template);
  }

  async function handleSave(saveMode: "overwrite" | "newVersion") {
    if (!template) return;
    setSavingMode(saveMode);
    try {
      await submitCanvasUpdate({
        saveMode,
        surveyEvidence: surveyEvidenceEdit ?? undefined,
        rebuildSurveyPrototype:
          template.docType === "ba-survei" && Boolean(surveyEvidenceEdit),
        bactBautEvidence: bactBautEvidenceEdit ?? undefined,
        rebuildBactBautPrototype:
          (template.docType === "bact" || template.docType === "baut") &&
          Boolean(bactBautEvidenceEdit),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan template.");
    } finally {
      setSavingMode(null);
    }
  }

  async function handleApplyBactBautEvidence() {
    if (!template || (template.docType !== "bact" && template.docType !== "baut")) return;
    setApplyingEvidence(true);
    try {
      await submitCanvasUpdate({
        saveMode: "overwrite",
        bactBautEvidence: activeBactBautEvidence,
        rebuildBactBautPrototype: true,
        successMessage: `Komponen & grid Evidence ${DOC_LABELS[template.docType] ?? template.docType} diperbarui di Canvas.`,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menerapkan setting Evidence.");
    } finally {
      setApplyingEvidence(false);
    }
  }

  async function handleApplySurveyEvidence() {
    if (!template || template.docType !== "ba-survei") return;
    setApplyingEvidence(true);
    try {
      await submitCanvasUpdate({
        saveMode: "overwrite",
        surveyEvidence: activeSurveyEvidence,
        rebuildSurveyPrototype: true,
        successMessage: "Simulasi & pengaturan Evidence BA Survei diperbarui di Canvas.",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menerapkan setting Evidence.");
    } finally {
      setApplyingEvidence(false);
    }
  }

  function getCellBorderStyle(
    borders: CanvasTableBorders,
    rowIdx: number,
    rowCount: number,
    colIdx: number,
    colCount: number
  ) {
    const solid = "1px solid #18181b";
    const guide = showTableGuides ? "1px dashed rgba(161,161,170,0.4)" : "none";
    const top = rowIdx === 0 ? (borders.top ? solid : guide) : borders.insideH ? solid : guide;
    const bottom = rowIdx === rowCount - 1 ? (borders.bottom ? solid : guide) : "none";
    const left = colIdx === 0 ? (borders.left ? solid : guide) : borders.insideV ? solid : guide;
    const right = colIdx === colCount - 1 ? (borders.right ? solid : guide) : "none";
    return { borderTop: top, borderBottom: bottom, borderLeft: left, borderRight: right };
  }

  function renderSelectableImage(origImg: CanvasImageItem, keyPrefix = "") {
    const st = getImageState(origImg);
    const isSel = selectedImageId === origImg.id;
    const isEdited = Boolean(imageEdits[origImg.id]);
    const deltaX = (st.offsetXPx ?? 0) - (origImg.offsetXPx ?? 0);
    const deltaY = (st.offsetYPx ?? 0) - (origImg.offsetYPx ?? 0);

    return (
      <div
        key={`${keyPrefix}${origImg.id}`}
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          handleSelectImage(origImg.id);
        }}
        onPointerDown={(e) => startImageMoveDrag(e, origImg)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleSelectImage(origImg.id);
          }
        }}
        className={`group relative inline-block select-none transition-shadow ${
          origImg.isFloating ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
        } ${
          isSel
            ? "ring-2 ring-sky-500 ring-offset-1"
            : isEdited
              ? "ring-1 ring-amber-400"
              : "hover:ring-1 hover:ring-sky-400/70"
        }`}
        style={{
          width: `${st.widthPx}px`,
          height: `${st.heightPx}px`,
          transform: deltaX !== 0 || deltaY !== 0 ? `translate(${deltaX}px, ${deltaY}px)` : undefined,
          zIndex: isSel || deltaX !== 0 || deltaY !== 0 ? 10 : undefined,
        }}
        title={
          origImg.isFloating
            ? `Seret untuk geser posisi atau atur ukuran (${pxToCm(st.widthPx)} × ${pxToCm(st.heightPx)} cm)`
            : `Klik untuk atur ukuran gambar (${pxToCm(st.widthPx)} × ${pxToCm(st.heightPx)} cm)`
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {origImg.cropRect &&
        1 - origImg.cropRect.l - origImg.cropRect.r > 0.01 &&
        1 - origImg.cropRect.t - origImg.cropRect.b > 0.01 ? (
          (() => {
            const crop = origImg.cropRect!;
            const cw = 1 - crop.l - crop.r;
            const ch = 1 - crop.t - crop.b;
            return (
              <div className="relative h-full w-full overflow-hidden">
                <img
                  src={origImg.dataUrl}
                  alt="Elemen visual Word"
                  draggable={false}
                  style={{
                    position: "absolute",
                    maxWidth: "none",
                    width: `${(100 / cw).toFixed(3)}%`,
                    height: `${(100 / ch).toFixed(3)}%`,
                    left: `-${((crop.l / cw) * 100).toFixed(3)}%`,
                    top: `-${((crop.t / ch) * 100).toFixed(3)}%`,
                  }}
                />
              </div>
            );
          })()
        ) : (
          <img
            src={origImg.dataUrl}
            alt="Elemen visual Word"
            draggable={false}
            className="h-full w-full object-contain"
          />
        )}

        {isSel && (
          <>
            <span className="pointer-events-none absolute -top-5 left-0 rounded bg-sky-600 px-1.5 py-0.5 font-mono text-[9px] whitespace-nowrap text-white shadow">
              {pxToCm(st.widthPx)} × {pxToCm(st.heightPx)} cm ({pxToIn(st.widthPx)}&quot;)
            </span>
            <button
              type="button"
              onPointerDown={(e) => startImageCornerDrag(e, origImg)}
              className="absolute -right-1.5 -bottom-1.5 h-3.5 w-3.5 cursor-nwse-resize rounded-xs border border-white bg-sky-600 shadow"
              title="Seret untuk mengubah ukuran gambar"
              aria-label="Ubah ukuran gambar"
            />
          </>
        )}
      </div>
    );
  }

  function renderEditableParagraph(orig: CanvasParagraphItem) {
    const st = getParaState(orig);
    const isSelected = selectedParaIndex === orig.paraIndex;
    const isDirty = Boolean(edits[orig.paraIndex]);
    const hasHighlightedToken =
      Boolean(highlightedToken) &&
      new RegExp(`\\{\\{\\s*${highlightedToken}\\s*\\}\\}`).test(st.text);

    const textAlignCss: "left" | "center" | "right" | "justify" =
      st.align === "both" ? "justify" : st.align;

    const paraBoxStyle = {
      marginTop: `${st.spaceBeforePt}pt`,
      marginBottom: `${st.spaceAfterPt}pt`,
      paddingLeft: st.indentLeftPx > 0 ? `${st.indentLeftPx}px` : undefined,
      textIndent: st.indentFirstLinePx > 0 ? `${st.indentFirstLinePx}px` : undefined,
      lineHeight: st.lineHeightRatio || 1.15,
      textAlign: textAlignCss,
      fontFamily: resolveCssFontFamily(st.fontFamily),
      fontSize: `${st.fontSizePt}pt`,
      whiteSpace: "pre-wrap" as const,
      tabSize: 4,
    };

    if (orig.hasImage && !orig.text.trim()) {
      return (
        <div key={orig.paraIndex} style={paraBoxStyle}>
          {orig.hasHorizontalRule && (
            <div className="my-1.5 border-b-[1.5px] border-zinc-900" />
          )}
          {orig.imageItems.length > 0 && (() => {
            const imgAlign = getImageState(orig.imageItems[0]).align ?? "center";
            const justifyCls =
              imgAlign === "left"
                ? "justify-start"
                : imgAlign === "right"
                  ? "justify-end"
                  : "justify-center";
            return (
              <div className={`my-1 flex flex-wrap items-center gap-2 ${justifyCls}`}>
                {orig.imageItems.map((img) => renderSelectableImage(img))}
              </div>
            );
          })()}
        </div>
      );
    }

    const syncTextareaSelection = (el: HTMLTextAreaElement) => {
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      cursorSelectionRef.current = { start, end };
      setSelectedSnippet(el.value.slice(start, end));
    };

    return (
      <div
        key={orig.paraIndex}
        style={{ marginTop: paraBoxStyle.marginTop, marginBottom: paraBoxStyle.marginBottom }}
      >
        {isSelected && orig.editable ? (
          <div
            className="min-h-[1.15em] rounded-xs bg-sky-50/40 outline outline-1 outline-sky-500 ring-2 ring-sky-500/20"
            style={{
              fontFamily: paraBoxStyle.fontFamily,
              fontSize: paraBoxStyle.fontSize,
              lineHeight: paraBoxStyle.lineHeight,
              textAlign: textAlignCss,
              paddingLeft: paraBoxStyle.paddingLeft,
            }}
          >
            <div className={orig.listMarker ? "flex items-start gap-2" : undefined}>
              {orig.listMarker && (
                <span className="shrink-0 select-none" style={{ minWidth: "14px" }}>
                  {orig.listMarker}
                </span>
              )}
              <textarea
                ref={textareaRef}
                autoFocus
                rows={Math.max(1, st.text.split("\n").length)}
                value={st.text}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  cursorSelectionRef.current = {
                    start: e.target.selectionStart ?? nextVal.length,
                    end: e.target.selectionEnd ?? nextVal.length,
                  };
                  setSelectedSnippet("");
                  updateSelectedPatch((prev) => ({ ...prev, text: nextVal }));
                }}
                onSelect={(e) => syncTextareaSelection(e.currentTarget)}
                onClick={(e) => syncTextareaSelection(e.currentTarget)}
                onKeyUp={(e) => syncTextareaSelection(e.currentTarget)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.getData("text/plain");
                  const tkMatch = dropped.match(/^\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}$/);
                  if (tkMatch?.[1]) {
                    insertTokenIntoPara(orig.paraIndex, tkMatch[1], true);
                  }
                }}
                className={`m-0 block w-full resize-none border-0 bg-transparent p-0 align-top outline-none ${
                  orig.listMarker ? "min-w-0 flex-1" : ""
                } ${st.bold ? "font-bold" : "font-normal"} ${st.italic ? "italic" : ""} ${
                  st.underline ? "underline" : ""
                }`}
                style={{
                  fontFamily: paraBoxStyle.fontFamily,
                  fontSize: paraBoxStyle.fontSize,
                  lineHeight: paraBoxStyle.lineHeight,
                  textAlign: textAlignCss,
                  textIndent: paraBoxStyle.textIndent,
                  whiteSpace: "pre-wrap",
                  tabSize: 4,
                }}
                placeholder="Ketik teks atau klik/drag {{token}} dari panel kanan..."
              />
            </div>
          </div>
        ) : (
          <div
            role={orig.editable ? "button" : undefined}
            tabIndex={orig.editable ? 0 : undefined}
            onClick={() => handleSelectBlock(orig)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleSelectBlock(orig);
              }
            }}
            onDragOver={(e) => {
              if (orig.editable) e.preventDefault();
            }}
            onDrop={(e) => {
              if (!orig.editable) return;
              e.preventDefault();
              const dropped = e.dataTransfer.getData("text/plain");
              const tkMatch = dropped.match(/^\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}$/);
              if (tkMatch?.[1]) {
                insertTokenIntoPara(orig.paraIndex, tkMatch[1], false);
              }
            }}
            className={`min-h-[1.15em] rounded-xs transition-colors ${
              orig.editable
                ? "cursor-text hover:bg-sky-50/50 hover:outline hover:outline-1 hover:outline-dashed hover:outline-sky-400"
                : "opacity-85"
            } ${isDirty ? "bg-amber-50/70 outline outline-1 outline-amber-400" : ""} ${
              hasHighlightedToken ? "bg-amber-50/90 ring-2 ring-amber-400" : ""
            }`}
            style={{
              fontFamily: paraBoxStyle.fontFamily,
              fontSize: paraBoxStyle.fontSize,
              lineHeight: paraBoxStyle.lineHeight,
              textAlign: textAlignCss,
              paddingLeft: paraBoxStyle.paddingLeft,
              textIndent: paraBoxStyle.textIndent,
              whiteSpace: "pre-wrap",
              tabSize: 4,
            }}
          >
            {orig.listMarker ? (
              <div className="flex items-start gap-2">
                <span className="shrink-0 select-none" style={{ minWidth: "14px" }}>
                  {orig.listMarker}
                </span>
                <div className="min-w-0 flex-1">
                  {!isDirty && orig.runs.length > 0 ? (
                    orig.runs.map((r, rIdx) => (
                      <span key={rIdx}>
                        {renderTokenizedText(
                          r.text,
                          viewMode === "simulate" ? "simulate" : "tokens",
                          tokenValues,
                          highlightedToken,
                          r
                        )}
                      </span>
                    ))
                  ) : st.text ? (
                    renderTokenizedText(
                      st.text,
                      viewMode === "simulate" ? "simulate" : "tokens",
                      tokenValues,
                      highlightedToken,
                      {
                        bold: st.bold,
                        italic: st.italic,
                        underline: st.underline,
                        fontFamily: st.fontFamily,
                        fontSizePt: st.fontSizePt,
                      }
                    )
                  ) : (
                    <span className="text-[10px] text-transparent hover:text-zinc-300">
                      {"\u00A0"}
                    </span>
                  )}
                </div>
              </div>
            ) : !isDirty && orig.runs.length > 0 ? (
              orig.runs.map((r, rIdx) => (
                <span key={rIdx}>
                  {renderTokenizedText(
                    r.text,
                    viewMode === "simulate" ? "simulate" : "tokens",
                    tokenValues,
                    highlightedToken,
                    r
                  )}
                </span>
              ))
            ) : st.text ? (
              renderTokenizedText(
                st.text,
                viewMode === "simulate" ? "simulate" : "tokens",
                tokenValues,
                highlightedToken,
                {
                  bold: st.bold,
                  italic: st.italic,
                  underline: st.underline,
                  fontFamily: st.fontFamily,
                  fontSizePt: st.fontSizePt,
                }
              )
            ) : (
              <span className="inline-block select-none">{"\u00A0"}</span>
            )}
          </div>
        )}
      </div>
    );
  }

  const editorInner = (
    <>
      <div className="shrink-0 space-y-2 pb-1">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                {isPage && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenChange(false)}
                    className="h-8 text-xs"
                  >
                    <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                    Kembali
                  </Button>
                )}
                {isPage ? (
                  <h1 className="text-lg font-semibold tracking-tight">
                    Editor Canvas Template —{" "}
                    {template ? DOC_LABELS[template.docType] ?? template.docType : ""}
                  </h1>
                ) : (
                  <DialogTitle className="text-base">
                    Editor Canvas Template —{" "}
                    {template ? DOC_LABELS[template.docType] ?? template.docType : ""}
                  </DialogTitle>
                )}
                {template && (
                  <Badge variant="outline" className="font-mono text-xs">
                    v{template.version} · {template.originalName}
                  </Badge>
                )}
                {dirtyCount > 0 && (
                  <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100">
                    {dirtyCount} perubahan
                  </Badge>
                )}
              </div>
              {isPage ? (
                <p className="text-xs text-muted-foreground">
                  Klik teks/sel, gambar/logo, atau garis kolom tabel di kertas untuk memetakan {"{{token}}"} dan mengatur ukurannya langsung sesuai pratinjau Word.
                </p>
              ) : (
                <DialogDescription className="text-xs">
                  Klik teks/sel, gambar/logo, atau garis kolom tabel di kertas untuk memetakan {"{{token}}"} dan mengatur ukurannya langsung sesuai pratinjau Word.
                </DialogDescription>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("tokens")}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    viewMode === "tokens"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Tampilkan {"{{token}}"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setViewMode("simulate");
                    if (simLopId === "NONE" && lops.length > 0) {
                      setSimLopId(lops[0].id);
                    }
                  }}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    viewMode === "simulate"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  Simulasi Data LOP
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("wordPdf")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                    viewMode === "wordPdf"
                      ? "bg-background text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  Hasil Word (PDF)
                </button>
              </div>

              {(viewMode === "simulate" || viewMode === "wordPdf") && (
                <Select
                  value={simLopId}
                  onValueChange={(v) => setSimLopId(String(v || "NONE"))}
                >
                  <SelectTrigger className="h-8 w-44 text-xs" aria-label="Pilih LOP simulasi">
                    <SelectValue>
                      {simLopId === "NONE"
                        ? "Pilih LOP..."
                        : lops.find((l) => l.id === simLopId)?.name ?? simLopId}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {lops.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name} ({l.area})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {template && onOpenWordPreview && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={dirtyCount > 0}
                  onClick={() => onOpenWordPreview(template, effectiveLopId)}
                  title={
                    dirtyCount > 0
                      ? "Simpan perubahan terlebih dahulu untuk melihat render PDF Word terbaru"
                      : "Buka pratinjau PDF Word"
                  }
                  className="h-8 text-xs"
                >
                  <Eye className="mr-1.5 h-3.5 w-3.5" />
                  Preview Word
                </Button>
              )}
            </div>
          </div>

          {/* Toolbar Kontekstual: Gambar / Paragraf + Tabel / Global */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-1.5 text-xs">
              {selectedImgState ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-400">
                    <ImageIcon className="h-3.5 w-3.5" />
                    {selectedImgState.orig.targetPart === "header" ? "Logo Header" : "Gambar Body"}
                  </span>
                  <label className="flex items-center gap-1 text-[11px]">
                    <span className="text-muted-foreground">Lebar (cm):</span>
                    <Input
                      type="number"
                      step={0.1}
                      min={0.6}
                      max={20}
                      value={pxToCm(selectedImgState.widthPx)}
                      onChange={(e) => {
                        const cm = Number(e.target.value);
                        if (!Number.isFinite(cm) || cm <= 0) return;
                        const nextW = Math.max(24, Math.min(720, Math.round(cmToPx(cm))));
                        const aspect =
                          selectedImgState.orig.widthPx /
                          Math.max(1, selectedImgState.orig.heightPx);
                        updateImagePatch(selectedImgState.id, {
                          widthPx: nextW,
                          heightPx: lockAspect ? Math.round(nextW / aspect) : selectedImgState.heightPx,
                        });
                      }}
                      className="h-7 w-16 px-1.5 text-xs tabular-nums"
                    />
                  </label>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    ({pxToIn(selectedImgState.widthPx)}&quot;)
                  </span>
                  <label className="flex items-center gap-1 text-[11px]">
                    <span className="text-muted-foreground">Tinggi (cm):</span>
                    <Input
                      type="number"
                      step={0.1}
                      min={0.5}
                      max={26}
                      value={pxToCm(selectedImgState.heightPx)}
                      onChange={(e) => {
                        const cm = Number(e.target.value);
                        if (!Number.isFinite(cm) || cm <= 0) return;
                        const nextH = Math.max(16, Math.min(950, Math.round(cmToPx(cm))));
                        const aspect =
                          selectedImgState.orig.widthPx /
                          Math.max(1, selectedImgState.orig.heightPx);
                        updateImagePatch(selectedImgState.id, {
                          widthPx: lockAspect ? Math.round(nextH * aspect) : selectedImgState.widthPx,
                          heightPx: nextH,
                        });
                      }}
                      className="h-7 w-16 px-1.5 text-xs tabular-nums"
                    />
                  </label>
                  <Button
                    type="button"
                    variant={lockAspect ? "secondary" : "ghost"}
                    size="sm"
                    onClick={() => setLockAspect((v) => !v)}
                    className="h-7 px-2 text-xs"
                    title="Kunci proporsi lebar/tinggi"
                  >
                    {lockAspect ? (
                      <Lock className="mr-1 h-3 w-3" />
                    ) : (
                      <Unlock className="mr-1 h-3 w-3" />
                    )}
                    Proporsi
                  </Button>
                  <div className="flex items-center gap-0.5 border-l pl-2">
                    {(
                      [
                        ["left", AlignLeft, "Posisi Kiri"],
                        ["center", AlignCenter, "Posisi Tengah"],
                        ["right", AlignRight, "Posisi Kanan"],
                      ] as const
                    ).map(([al, Icon, title]) => (
                      <Button
                        key={al}
                        type="button"
                        size="icon"
                        variant={selectedImgState.align === al ? "default" : "ghost"}
                        onClick={() =>
                          updateImagePatch(selectedImgState.id, {
                            align: al,
                            offsetXPx: undefined,
                          })
                        }
                        className="h-7 w-7"
                        title={title}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </Button>
                    ))}
                  </div>
                  {selectedImgState.orig.isFloating && (
                    <div className="flex items-center gap-1.5 border-l pl-2">
                      <label className="flex items-center gap-1 text-[11px]">
                        <span className="text-muted-foreground">X (cm):</span>
                        <Input
                          type="number"
                          step={0.1}
                          min={-15}
                          max={35}
                          value={pxToCm(selectedImgState.offsetXPx ?? 0)}
                          onChange={(e) => {
                            const cm = Number(e.target.value);
                            if (!Number.isFinite(cm)) return;
                            updateImagePatch(selectedImgState.id, {
                              offsetXPx: Math.round(cmToPx(cm)),
                            });
                          }}
                          className="h-7 w-16 px-1.5 text-xs tabular-nums"
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px]">
                        <span className="text-muted-foreground">Y (cm):</span>
                        <Input
                          type="number"
                          step={0.1}
                          min={-15}
                          max={35}
                          value={pxToCm(selectedImgState.offsetYPx ?? 0)}
                          onChange={(e) => {
                            const cm = Number(e.target.value);
                            if (!Number.isFinite(cm)) return;
                            updateImagePatch(selectedImgState.id, {
                              offsetYPx: Math.round(cmToPx(cm)),
                            });
                          }}
                          className="h-7 w-16 px-1.5 text-xs tabular-nums"
                        />
                      </label>
                    </div>
                  )}
                  {template?.docType === "ba-survei" &&
                    selectedImgState.orig.targetPart === "body" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const wIn = Math.max(
                            1.0,
                            Math.min(7.2, Math.round((selectedImgState.widthPx / 96) * 100) / 100)
                          );
                          setSurveyEvidenceEdit({
                            ...activeSurveyEvidence,
                            photoWidthIn: wIn,
                            photoAlign: selectedImgState.align ?? activeSurveyEvidence.photoAlign,
                          });
                          setSidebarTab("evidence");
                          toast.info(
                            `Ukuran gambar (${wIn.toFixed(2)}") disalin ke Setting Evidence. Klik Terapkan untuk menyamakan seluruh foto.`
                          );
                        }}
                        className="h-7 px-2 text-xs"
                      >
                        <SlidersHorizontal className="mr-1 h-3 w-3" />
                        Set Default Evidence
                      </Button>
                    )}
                  {imageEdits[selectedImgState.id] && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setImageEdits((prev) => {
                          const next = { ...prev };
                          delete next[selectedImgState.id];
                          return next;
                        })
                      }
                      className="h-7 px-2 text-xs text-muted-foreground"
                    >
                      <RotateCcw className="mr-1 h-3 w-3" />
                      Reset Gambar
                    </Button>
                  )}
                </div>
              ) : selectedState ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-0.5 font-medium text-muted-foreground">
                    Blok #{selectedState.paraIndex + 1}
                  </span>
                  {(
                    [
                      ["left", AlignLeft, "Rata kiri"],
                      ["center", AlignCenter, "Rata tengah"],
                      ["right", AlignRight, "Rata kanan"],
                      ["both", AlignJustify, "Rata kiri-kanan"],
                    ] as const
                  ).map(([al, Icon, title]) => (
                    <Button
                      key={al}
                      type="button"
                      size="icon"
                      variant={selectedState.align === al ? "default" : "ghost"}
                      onClick={() => updateSelectedPatch((prev) => ({ ...prev, align: al }))}
                      className="h-7 w-7"
                      title={title}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </Button>
                  ))}

                  <span className="mx-0.5 h-4 w-px bg-border" />

                  <Button
                    type="button"
                    size="icon"
                    variant={selectedState.bold ? "default" : "ghost"}
                    onClick={() =>
                      updateSelectedPatch((prev) => ({ ...prev, bold: !prev.bold }))
                    }
                    className="h-7 w-7"
                    title="Tebal (Bold)"
                  >
                    <Bold className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant={selectedState.italic ? "default" : "ghost"}
                    onClick={() =>
                      updateSelectedPatch((prev) => ({ ...prev, italic: !prev.italic }))
                    }
                    className="h-7 w-7"
                    title="Miring (Italic)"
                  >
                    <Italic className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant={selectedState.underline ? "default" : "ghost"}
                    onClick={() =>
                      updateSelectedPatch((prev) => ({ ...prev, underline: !prev.underline }))
                    }
                    className="h-7 w-7"
                    title="Garis bawah (Underline)"
                  >
                    <Underline className="h-3.5 w-3.5" />
                  </Button>

                  <Select
                    value={selectedState.fontFamily}
                    onValueChange={(v) => {
                      if (v) updateSelectedPatch((prev) => ({ ...prev, fontFamily: String(v) }));
                    }}
                  >
                    <SelectTrigger className="h-7 w-32 text-xs" aria-label="Jenis font">
                      <SelectValue>{selectedState.fontFamily}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {fontChoices.map((f) => (
                        <SelectItem key={f} value={f}>
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select
                    value={String(selectedState.fontSizePt)}
                    onValueChange={(v) => {
                      const num = Number(v || 11);
                      if (Number.isFinite(num)) {
                        updateSelectedPatch((prev) => ({ ...prev, fontSizePt: num }));
                      }
                    }}
                  >
                    <SelectTrigger className="h-7 w-20 text-xs" aria-label="Ukuran huruf">
                      <SelectValue>{selectedState.fontSizePt} pt</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {Array.from(
                        new Set([8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, selectedState.fontSizePt])
                      )
                        .sort((a, b) => a - b)
                        .map((pt) => (
                          <SelectItem key={pt} value={String(pt)}>
                            {pt} pt
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>

                  {/* Spasi baris & paragraf */}
                  <div className="flex items-center gap-1 border-l pl-1.5 text-[11px]">
                    <span className="text-muted-foreground">Spasi:</span>
                    <Input
                      type="number"
                      step={2}
                      min={0}
                      max={48}
                      value={selectedState.spaceBeforePt}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value || 0));
                        updateSelectedPatch((prev) => ({ ...prev, spaceBeforePt: v }));
                      }}
                      className="h-7 w-13 px-1 text-xs tabular-nums"
                      title="Spasi sebelum paragraf (pt)"
                    />
                    <span className="text-muted-foreground">/</span>
                    <Input
                      type="number"
                      step={2}
                      min={0}
                      max={48}
                      value={selectedState.spaceAfterPt}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value || 0));
                        updateSelectedPatch((prev) => ({ ...prev, spaceAfterPt: v }));
                      }}
                      className="h-7 w-13 px-1 text-xs tabular-nums"
                      title="Spasi sesudah paragraf (pt)"
                    />
                    <span className="text-muted-foreground">pt</span>
                  </div>

                  {/* Lebar kolom & tinggi baris jika di dalam tabel */}
                  {selectedTableCtx && activeTableState && (
                    <div className="flex items-center gap-1.5 border-l pl-1.5 text-[11px]">
                      <span className="font-medium text-sky-700 dark:text-sky-400">
                        Kol {selectedTableCtx.colIndex + 1}:
                      </span>
                      <Input
                        type="number"
                        step={0.2}
                        min={0.5}
                        max={20}
                        value={dxaToCm(activeTableState.colWidths[selectedTableCtx.colIndex] ?? 2000)}
                        onChange={(e) => {
                          const cm = Number(e.target.value);
                          if (!Number.isFinite(cm) || cm < 0.5) return;
                          const nextDxa = Math.max(280, cmToDxa(cm));
                          const curCols = [...activeTableState.colWidths];
                          curCols[selectedTableCtx.colIndex] = nextDxa;
                          setTableEdits((prev) => ({
                            ...prev,
                            [selectedTableCtx.tableIndex]: {
                              ...activeTableState,
                              colWidths: curCols,
                            },
                          }));
                        }}
                        className="h-7 w-15 px-1 text-xs tabular-nums"
                        title="Lebar kolom aktif (cm)"
                      />
                      <span className="text-muted-foreground">cm</span>

                      <span className="ml-1 font-medium text-muted-foreground">Tinggi:</span>
                      <Input
                        type="number"
                        step={2}
                        min={12}
                        max={400}
                        value={Math.round(
                          activeTableState.rowHeightsPx[selectedTableCtx.rowIndex] ??
                            tableList[selectedTableCtx.tableIndex]?.rows[selectedTableCtx.rowIndex]
                              ?.minHeightPx ??
                            20
                        )}
                        onChange={(e) => {
                          const px = Math.max(12, Math.min(400, Number(e.target.value || 20)));
                          setTableEdits((prev) => ({
                            ...prev,
                            [selectedTableCtx.tableIndex]: {
                              ...activeTableState,
                              rowHeightsPx: {
                                ...activeTableState.rowHeightsPx,
                                [selectedTableCtx.rowIndex]: px,
                              },
                            },
                          }));
                        }}
                        className="h-7 w-14 px-1 text-xs tabular-nums"
                        title="Tinggi baris aktif (px)"
                      />
                      <span className="text-muted-foreground">px</span>
                    </div>
                  )}

                  {edits[selectedState.paraIndex] && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setEdits((prev) => {
                          const next = { ...prev };
                          delete next[selectedState.paraIndex];
                          return next;
                        })
                      }
                      className="h-7 px-2 text-xs text-muted-foreground"
                    >
                      <RotateCcw className="mr-1 h-3 w-3" />
                      Reset
                    </Button>
                  )}
                </div>
              ) : (
                <span className="text-muted-foreground">
                  Klik teks/sel tabel, logo header, atau gambar di kertas untuk mengedit &amp; mengatur ukurannya.
                </span>
              )}

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant={showMarginPanel ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setShowMarginPanel((v) => !v)}
                  className="h-7 px-2 text-xs"
                  title="Atur margin halaman (Atas, Kanan, Bawah, Kiri)"
                >
                  <Ruler className="mr-1 h-3.5 w-3.5" />
                  Margin
                </Button>

                <Button
                  type="button"
                  variant={showTableGuides ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setShowTableGuides((v) => !v)}
                  className="h-7 px-2 text-xs"
                  title="Tampilkan/sembunyikan garis bantu sel tanpa border"
                >
                  <Grid2x2 className="mr-1 h-3.5 w-3.5" />
                  Garis Bantu
                </Button>

                <Select
                  value={String(zoomPct)}
                  onValueChange={(v) => setZoomPct(Number(v || 100))}
                >
                  <SelectTrigger className="h-7 w-19 text-xs" aria-label="Zoom canvas">
                    <SelectValue>{zoomPct}%</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {[75, 85, 100].map((z) => (
                      <SelectItem key={z} value={String(z)}>
                        {z}%
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {showMarginPanel && model && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-semibold">Margin Halaman (cm):</span>
                  {(
                    [
                      ["marginTopPx", "Atas"],
                      ["marginRightPx", "Kanan"],
                      ["marginBottomPx", "Bawah"],
                      ["marginLeftPx", "Kiri"],
                    ] as const
                  ).map(([key, lbl]) => (
                    <label key={key} className="flex items-center gap-1">
                      <span className="text-muted-foreground">{lbl}:</span>
                      <Input
                        type="number"
                        step={0.1}
                        min={0.4}
                        max={6}
                        value={pxToCm(activeMargins[key])}
                        onChange={(e) => {
                          const cm = Number(e.target.value);
                          if (!Number.isFinite(cm) || cm < 0.4) return;
                          setMarginEdit({
                            ...activeMargins,
                            [key]: cmToPx(cm),
                          });
                        }}
                        className="h-7 w-16 px-1.5 text-xs tabular-nums"
                      />
                    </label>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const p = cmToPx(2.54);
                      setMarginEdit({
                        marginTopPx: p,
                        marginRightPx: p,
                        marginBottomPx: p,
                        marginLeftPx: p,
                      });
                    }}
                    className="h-7 px-2 text-xs"
                  >
                    Normal (2,54 cm)
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const p = cmToPx(1.27);
                      setMarginEdit({
                        marginTopPx: p,
                        marginRightPx: p,
                        marginBottomPx: p,
                        marginLeftPx: p,
                      });
                    }}
                    className="h-7 px-2 text-xs"
                  >
                    Sempit (1,27 cm)
                  </Button>
                  {marginEdit && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setMarginEdit(null)}
                      className="h-7 px-2 text-xs text-muted-foreground"
                    >
                      Reset
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
      </div>

        {/* Area Split: Kertas Canvas Word-Faithful + Panel Pemetaan & Struktur */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden lg:flex-row">
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-zinc-200/70 p-4 sm:p-6 dark:bg-zinc-900">
            {viewMode === "wordPdf" && template ? (
              <div className="flex h-full min-h-[540px] flex-col gap-2">
                {dirtyCount > 0 && (
                  <div className="rounded-md border border-amber-500/40 bg-amber-50 px-3 py-1.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    Ada {dirtyCount} perubahan belum disimpan — klik &quot;Simpan ke Versi Ini&quot; agar hasil PDF Word di bawah ikut diperbarui.
                  </div>
                )}
                <iframe
                  key={`word-pdf-${template.id}-${simLopId}-${template.uploadedAt}`}
                  src={`/api/templates/file?id=${encodeURIComponent(template.id)}${
                    simLopId !== "NONE" ? `&lopId=${encodeURIComponent(simLopId)}` : ""
                  }&format=pdf#view=FitH`}
                  title="Hasil Render Word (PDF)"
                  className="h-full min-h-[500px] w-full flex-1 rounded-md border bg-white"
                />
              </div>
            ) : loading && !model ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Memuat dokumen ke editor canvas...
              </div>
            ) : errorMsg ? (
              <div className="flex h-full items-center justify-center text-xs text-destructive">
                {errorMsg}
              </div>
            ) : model ? (
              <div className="flex flex-col items-center gap-6 py-1">
                {canvasPages.map((pageBlocks, pageIdx) => (
                  <div key={`sheet-${pageIdx}`} className="flex flex-col items-center gap-1.5">
                    <div
                      className="flex w-full items-center justify-between px-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                      style={{ width: `${model.page.widthPx}px`, zoom: zoomPct / 100 }}
                    >
                      <span>
                        Halaman {pageIdx + 1} dari {canvasPages.length}
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {pxToCm(model.page.widthPx)} × {pxToCm(model.page.heightPx)} cm
                      </span>
                    </div>

                    <div
                      className="mx-auto bg-white text-zinc-900 shadow-md ring-1 ring-black/10"
                      style={{
                        width: `${model.page.widthPx}px`,
                        minHeight: `${model.page.heightPx}px`,
                        paddingTop: `${activeMargins.marginTopPx}px`,
                        paddingRight: `${activeMargins.marginRightPx}px`,
                        paddingBottom: `${activeMargins.marginBottomPx}px`,
                        paddingLeft: `${activeMargins.marginLeftPx}px`,
                        fontFamily: resolveCssFontFamily(model.page.defaultFontFamily),
                        fontSize: `${model.page.defaultFontSizePt}pt`,
                        lineHeight: model.page.defaultLineHeight || 1.15,
                        zoom: zoomPct / 100,
                      }}
                    >
                      {/* Header Dokumen Word pada setiap halaman */}
                      {model.headerItems.length > 0 && (
                        <div
                          className="relative flex w-full items-center justify-between"
                          style={{
                            marginTop: `${Math.max(-Math.round(activeMargins.marginTopPx * 0.65), model.page.headerOffsetPx - activeMargins.marginTopPx)}px`,
                            marginBottom: "14px",
                            minHeight: `${Math.max(
                              ...model.headerItems.map((h) => getImageState(h).heightPx),
                              36
                            )}px`,
                          }}
                        >
                          {model.headerItems.some((h) => getImageState(h).align === "left") ||
                          model.headerItems.some((h) => getImageState(h).align === "center") ||
                          model.headerItems.some((h) => getImageState(h).align === "right") ? (
                            <>
                              <div className="flex items-center gap-3">
                                {model.headerItems
                                  .filter((h) => getImageState(h).align === "left")
                                  .map((h) => renderSelectableImage(h, `p${pageIdx}-`))}
                              </div>
                              {model.headerItems.some((h) => getImageState(h).align === "center") && (
                                <div className="flex items-center gap-3">
                                  {model.headerItems
                                    .filter((h) => getImageState(h).align === "center")
                                    .map((h) => renderSelectableImage(h, `p${pageIdx}-`))}
                                </div>
                              )}
                              <div className="flex items-center gap-3">
                                {model.headerItems
                                  .filter((h) => getImageState(h).align === "right")
                                  .map((h) => renderSelectableImage(h, `p${pageIdx}-`))}
                              </div>
                            </>
                          ) : null}
                        </div>
                      )}

                      {pageBlocks.map(({ block, globalTableIdx, blockKey }) => {
                        if (block.kind === "paragraph") {
                          return renderEditableParagraph(block.paragraph);
                        }

                        const tIdx = globalTableIdx ?? 0;
                        const tState = getTableState(tIdx);
                        const activeCols =
                          tState.colWidths.length > 0 ? tState.colWidths : block.colWidths;
                        const totalDxa = activeCols.reduce((a, b) => a + b, 0) || 1;
                        const computedTotalWidthPx = Math.round((totalDxa / 15) * 10) / 10;
                        const isTableActive = selectedTableCtx?.tableIndex === tIdx;
                        const tableMarginCls =
                          block.tableAlign === "center"
                            ? "mx-auto"
                            : block.tableAlign === "right"
                              ? "ml-auto"
                              : "";

                        // Hitung rowSpan untuk sel vertical-merge (vMerge="restart" .. "continue")
                        const rowSpanByPos = new Map<string, number>();
                        block.rows.forEach((row, rIdx) => {
                          row.cells.forEach((cell, cIdx) => {
                            if (cell.vMerge === "restart") {
                              let span = 1;
                              for (let rr = rIdx + 1; rr < block.rows.length; rr += 1) {
                                const below = block.rows[rr]?.cells[cIdx];
                                if (below && below.vMerge === "continue") {
                                  span += 1;
                                } else {
                                  break;
                                }
                              }
                              rowSpanByPos.set(`${rIdx}:${cIdx}`, span);
                            }
                          });
                        });

                        return (
                          <div
                            key={`tbl-${blockKey}`}
                            className={`relative ${
                              isTableActive ? "outline outline-1 outline-sky-400/70" : ""
                            }`}
                          >
                            <table
                              className={`border-collapse ${tableMarginCls}`}
                              style={{
                                width: `${Math.min(
                                  computedTotalWidthPx,
                                  model.page.widthPx -
                                    activeMargins.marginLeftPx -
                                    activeMargins.marginRightPx +
                                    40
                                )}px`,
                                maxWidth: "100%",
                                tableLayout: "fixed",
                              }}
                            >
                              {activeCols.length > 0 && (
                                <colgroup>
                                  {activeCols.map((w, ci) => (
                                    <col
                                      key={ci}
                                      style={{ width: `${((w / totalDxa) * 100).toFixed(2)}%` }}
                                    />
                                  ))}
                                </colgroup>
                              )}
                              <tbody>
                                {block.rows.map((row, rIdx) => {
                                  const rowH = tState.rowHeightsPx[rIdx] ?? row.minHeightPx;
                                  return (
                                    <tr
                                      key={rIdx}
                                      style={rowH ? { height: `${rowH}px` } : undefined}
                                    >
                                      {row.cells.map((cell, cIdx) => {
                                        if (cell.vMerge === "continue") {
                                          return null;
                                        }
                                        const cellRowSpan = rowSpanByPos.get(`${rIdx}:${cIdx}`) ?? 1;
                                        const borderStyles = getCellBorderStyle(
                                          block.borders,
                                          rIdx,
                                          block.rows.length,
                                          cIdx,
                                          row.cells.length
                                        );
                                        const showColHandle =
                                          isTableActive &&
                                          rIdx === 0 &&
                                          cIdx < row.cells.length - 1 &&
                                          cell.gridSpan === 1 &&
                                          cIdx < activeCols.length - 1;
                                        return (
                                          <td
                                            key={cIdx}
                                            colSpan={cell.gridSpan > 1 ? cell.gridSpan : undefined}
                                            rowSpan={cellRowSpan > 1 ? cellRowSpan : undefined}
                                            className="relative box-border"
                                            style={{
                                              ...borderStyles,
                                              verticalAlign: cell.vAlign ?? "top",
                                              backgroundColor: cell.shadingFill
                                                ? `#${cell.shadingFill}`
                                                : undefined,
                                              paddingTop: `${cell.paddingTopPx}px`,
                                              paddingRight: `${cell.paddingRightPx}px`,
                                              paddingBottom: `${cell.paddingBottomPx}px`,
                                              paddingLeft: `${cell.paddingLeftPx}px`,
                                            }}
                                          >
                                            {cell.paragraphs.map((p) => renderEditableParagraph(p))}
                                            {showColHandle && (
                                              <div
                                                role="separator"
                                                aria-orientation="vertical"
                                                onPointerDown={(e) =>
                                                  startTableColResizeDrag(e, tIdx, cIdx)
                                                }
                                                className="absolute top-0 -right-1 z-10 h-full w-2 cursor-col-resize bg-sky-500/20 opacity-0 transition-opacity hover:bg-sky-500/60 hover:opacity-100"
                                                title="Seret untuk mengatur lebar kolom"
                                              />
                                            )}
                                          </td>
                                        );
                                      })}
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          {/* Sidebar Kanan: Pemetaan Token, Peta Struktur, & Setting Evidence */}
          <aside className="flex h-72 w-full shrink-0 flex-col gap-2.5 overflow-hidden rounded-lg border bg-card p-3 lg:h-full lg:w-[356px]">
            {(() => {
              const hasEvidenceTab =
                template?.docType === "ba-survei" ||
                template?.docType === "bact" ||
                template?.docType === "baut";
              return (
                <div
                  className={`grid rounded-md border bg-muted/40 p-0.5 text-xs ${
                    hasEvidenceTab ? "grid-cols-3" : "grid-cols-2"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSidebarTab("tokens")}
                    className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1 font-medium transition-colors ${
                      sidebarTab === "tokens"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Type className="h-3.5 w-3.5" />
                    {hasEvidenceTab ? "Token" : "Pemetaan Token"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSidebarTab("structure")}
                    className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1 font-medium transition-colors ${
                      sidebarTab === "structure"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    {hasEvidenceTab ? "Struktur" : "Peta Struktur"}
                  </button>
                  {hasEvidenceTab && (
                    <button
                      type="button"
                      onClick={() => setSidebarTab("evidence")}
                      className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1 font-medium transition-colors ${
                        sidebarTab === "evidence"
                          ? "bg-background text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      Evidence
                    </button>
                  )}
                </div>
              );
            })()}

            {sidebarTab === "evidence" && template?.docType === "ba-survei" ? (
              <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                <SurveyEvidenceSettingsPanel
                  value={activeSurveyEvidence}
                  onChange={(next) => setSurveyEvidenceEdit(next)}
                  selectedImageWidthIn={
                    selectedImgState && selectedImgState.orig.targetPart === "body"
                      ? selectedImgState.widthPx / 96
                      : null
                  }
                  onApplyRebuild={() => void handleApplySurveyEvidence()}
                  applying={applyingEvidence || savingMode !== null}
                />
              </div>
            ) : sidebarTab === "evidence" &&
              (template?.docType === "bact" || template?.docType === "baut") ? (
              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 text-xs">
                <div className="space-y-2 rounded-md border bg-muted/30 p-2.5">
                  <p className="font-semibold text-foreground">
                    Komponen Lampiran {DOC_LABELS[template.docType]}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Setiap halaman menampilkan header logo + tabel info proyek dan otomatis berlanjut ke halaman baru bila jumlah foto melebihi batas per halaman.
                  </p>
                </div>

                <div className="space-y-2 rounded-md border p-2.5">
                  <p className="font-semibold">Layout Grid Evidence per Halaman</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={activeBactBautEvidence.gridPreset === "4x3" ? "default" : "outline"}
                      onClick={() =>
                        setBactBautEvidenceEdit({
                          ...activeBactBautEvidence,
                          gridPreset: "4x3",
                        })
                      }
                      className="h-8 text-[11px]"
                    >
                      4×3 (Maks 12/hal)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={activeBactBautEvidence.gridPreset === "3x3" ? "default" : "outline"}
                      onClick={() =>
                        setBactBautEvidenceEdit({
                          ...activeBactBautEvidence,
                          gridPreset: "3x3",
                        })
                      }
                      className="h-8 text-[11px]"
                    >
                      3×3 (Maks 9/hal)
                    </Button>
                  </div>
                </div>

                {template.docType === "baut" && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border p-2.5 font-medium">
                    <Checkbox
                      checked={activeBactBautEvidence.includeBoqInBaut}
                      onCheckedChange={(v) =>
                        setBactBautEvidenceEdit({
                          ...activeBactBautEvidence,
                          includeBoqInBaut: v === true,
                        })
                      }
                    />
                    <span>Sertakan Bill of Quantity sebelum Evidence Uji Terima</span>
                  </label>
                )}

                <div className="space-y-1.5 rounded-md border p-2.5">
                  <p className="font-semibold">Urutan Halaman Lampiran:</p>
                  <ol className="list-decimal space-y-0.5 pl-4 text-[11px] text-muted-foreground">
                    {template.docType === "bact" ? (
                      <>
                        <li>Bill of Quantity</li>
                        <li>Delivery Material</li>
                        <li>Instalasi Tiang</li>
                        <li>Galian</li>
                        <li>Instalasi Kabel</li>
                        <li>Instalasi ODC/ODP/FTM</li>
                        <li>Evidence Pasca Pekerjaan</li>
                        <li>Evidence Hasil Ukur OPM</li>
                        <li>Form Hasil Ukur OPM + TTD</li>
                        <li>Lampiran Management Core + TTD</li>
                        <li>Evidence OTDR</li>
                        <li>Evidence KML</li>
                      </>
                    ) : (
                      <>
                        {activeBactBautEvidence.includeBoqInBaut && <li>Bill of Quantity</li>}
                        <li>Evidence Uji Terima</li>
                        <li>Evidence Pasca Pekerjaan</li>
                        <li>Evidence Hasil Ukur OPM</li>
                        <li>Form Hasil Ukur OPM + TTD</li>
                        <li>Lampiran Management Core + TTD</li>
                        <li>Evidence OTDR</li>
                        <li>Evidence KML</li>
                      </>
                    )}
                  </ol>
                </div>

                <Button
                  type="button"
                  size="sm"
                  disabled={applyingEvidence || savingMode !== null}
                  onClick={() => void handleApplyBactBautEvidence()}
                  className="w-full"
                >
                  {applyingEvidence ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Perbarui Komponen Prototype di Canvas
                </Button>
              </div>
            ) : sidebarTab === "tokens" ? (
              <>
                {selectedSnippet.trim().length > 0 && selectedParaIndex !== null && (
                  <div className="rounded-md border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-[11px] text-sky-950 dark:bg-sky-950/40 dark:text-sky-100">
                    <span className="font-semibold">Petakan teks terpilih:</span>{" "}
                    <span className="font-mono">&ldquo;{selectedSnippet}&rdquo;</span> — klik token di bawah untuk mengganti langsung.
                  </div>
                )}

                {/* Kelengkapan Pemetaan Token Dokumen */}
                {recommendedTokens.length > 0 && (
                  <div className="space-y-1.5 border-b pb-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold">
                        Pemetaan {template ? DOC_LABELS[template.docType] : ""} (
                        {recommendedTokens.filter((r) => r.mapped).length}/
                        {recommendedTokens.length})
                      </p>
                      {highlightedToken && (
                        <button
                          type="button"
                          onClick={() => setHighlightedToken(null)}
                          className="text-[11px] text-primary hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                      {recommendedTokens.map((rt) => (
                        <button
                          key={rt.token}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", `{{${rt.token}}}`);
                          }}
                          onClick={() => {
                            if (rt.mapped && !selectedSnippet.trim()) {
                              setHighlightedToken((prev) =>
                                prev === rt.token ? null : rt.token
                              );
                            } else if (selectedParaIndex !== null) {
                              insertTokenIntoPara(selectedParaIndex, rt.token, true);
                            } else {
                              setHighlightedToken((prev) =>
                                prev === rt.token ? null : rt.token
                              );
                            }
                          }}
                          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                            highlightedToken === rt.token
                              ? "border-amber-500 bg-amber-100 text-amber-950"
                              : rt.mapped
                                ? "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                                : "border-dashed border-zinc-300 bg-background text-muted-foreground hover:border-sky-400 hover:text-foreground"
                          }`}
                          title={
                            rt.mapped
                              ? `Sudah terpetakan (${rt.token}). Klik untuk sorot posisi.`
                              : `Belum terpetakan. Klik atau drag ke kertas canvas.`
                          }
                        >
                          {rt.mapped ? (
                            <CheckCircle2 className="h-2.5 w-2.5 text-emerald-600" />
                          ) : (
                            <Circle className="h-2.5 w-2.5 text-zinc-400" />
                          )}
                          {rt.token}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={tokenSearch}
                      onChange={(e) => setTokenSearch(e.target.value)}
                      placeholder="Cari semua token..."
                      className="h-8 pl-8 text-xs"
                    />
                  </div>
                </div>

                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 text-xs">
                  {groupedPalette.map(([group, entries]) => (
                    <div key={group} className="space-y-1">
                      <p className="text-[11px] font-semibold text-muted-foreground uppercase">
                        {group}
                      </p>
                      <div className="space-y-1">
                        {entries.map((item) => (
                          <button
                            key={`${group}-${item.token}`}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData("text/plain", `{{${item.token}}}`);
                            }}
                            onClick={() => {
                              if (selectedParaIndex !== null) {
                                insertTokenIntoPara(selectedParaIndex, item.token, true);
                              } else {
                                void navigator.clipboard
                                  ?.writeText(`{{${item.token}}}`)
                                  .catch(() => {});
                                toast.info(
                                  `Klik teks di canvas untuk menyisipkan {{${item.token}}} (disalin ke clipboard).`
                                );
                              }
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-md border bg-background px-2 py-1.5 text-left transition-colors hover:border-sky-300 hover:bg-sky-50/60 dark:hover:bg-sky-950/30"
                            title={item.description}
                          >
                            <div className="min-w-0 flex-1">
                              <code className="block truncate font-mono text-[11px] font-semibold text-foreground">
                                {`{{${item.token}}}`}
                              </code>
                              <span className="block truncate text-[10px] text-muted-foreground">
                                {item.description}
                              </span>
                            </div>
                            <Plus className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {model?.headerItems.map((h, i) => {
                  const st = getImageState(h);
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => handleSelectImage(h.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                        selectedImageId === h.id
                          ? "border-sky-500 bg-sky-50 dark:bg-sky-950/40"
                          : "hover:bg-muted/40"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-medium">
                        <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
                        Logo Header #{i + 1} ({st.align})
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                        {pxToCm(st.widthPx)}×{pxToCm(st.heightPx)}cm
                      </span>
                    </button>
                  );
                })}

                {(() => {
                  let tblCounter = 0;
                  return model?.blocks.map((blk, bIdx) => {
                    if (blk.kind === "table") {
                      const tIdx = tblCounter++;
                      const tState = getTableState(tIdx);
                      const firstEditable = blk.rows
                        .flatMap((r) => r.cells.flatMap((c) => c.paragraphs))
                        .find((p) => p.editable);
                      const totalCm = dxaToCm(
                        (tState.colWidths.length > 0 ? tState.colWidths : blk.colWidths).reduce(
                          (a, b) => a + b,
                          0
                        )
                      );
                      const cellImages = blk.rows.flatMap((r) =>
                        r.cells.flatMap((c) => c.paragraphs.flatMap((cp) => cp.imageItems))
                      );
                      return (
                        <div key={`st-tbl-wrap-${bIdx}`} className="space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (firstEditable) handleSelectBlock(firstEditable);
                            }}
                            className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                              selectedTableCtx?.tableIndex === tIdx
                                ? "border-sky-500 bg-sky-50 dark:bg-sky-950/40"
                                : "hover:bg-muted/40"
                            }`}
                          >
                            <span className="flex items-center gap-1.5 font-medium">
                              <Table2 className="h-3.5 w-3.5 text-muted-foreground" />
                              Tabel #{tIdx + 1} ({blk.rows.length}×{blk.colWidths.length})
                            </span>
                            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                              {totalCm}cm
                            </span>
                          </button>
                          {cellImages.map((img, ci) => {
                            const ist = getImageState(img);
                            return (
                              <button
                                key={`st-tbl-img-${img.id}`}
                                type="button"
                                onClick={() => handleSelectImage(img.id)}
                                className={`ml-3 flex w-[calc(100%-0.75rem)] items-center justify-between gap-2 rounded-md border px-2.5 py-1 text-left transition-colors ${
                                  selectedImageId === img.id
                                    ? "border-sky-500 bg-sky-50 dark:bg-sky-950/40"
                                    : "hover:bg-muted/40"
                                }`}
                              >
                                <span className="flex items-center gap-1.5 font-medium">
                                  <ImageIcon className="h-3 w-3 text-sky-600" />
                                  Foto Tabel #{tIdx + 1}.{ci + 1} ({pxToIn(ist.widthPx)}&quot;)
                                </span>
                                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                                  {pxToCm(ist.widthPx)}×{pxToCm(ist.heightPx)}cm
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    }

                    const p = blk.paragraph;
                    if (!p.text.trim() && p.imageItems.length === 0) return null;
                    if (p.imageItems.length > 0) {
                      const img = p.imageItems[0];
                      const st = getImageState(img);
                      return (
                        <button
                          key={`st-img-${img.id}`}
                          type="button"
                          onClick={() => handleSelectImage(img.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                            selectedImageId === img.id
                              ? "border-sky-500 bg-sky-50 dark:bg-sky-950/40"
                              : "hover:bg-muted/40"
                          }`}
                        >
                          <span className="flex items-center gap-1.5 font-medium">
                            <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" />
                            Gambar #{p.paraIndex + 1}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                            {pxToCm(st.widthPx)}×{pxToCm(st.heightPx)}cm
                          </span>
                        </button>
                      );
                    }

                    const st = getParaState(p);
                    return (
                      <button
                        key={`st-p-${p.paraIndex}`}
                        type="button"
                        onClick={() => handleSelectBlock(p)}
                        className={`flex w-full items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left transition-colors ${
                          selectedParaIndex === p.paraIndex
                            ? "border-sky-500 bg-sky-50 dark:bg-sky-950/40"
                            : "hover:bg-muted/40"
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          #{p.paraIndex + 1} {st.text.trim().slice(0, 32)}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                          {st.fontSizePt}pt
                        </span>
                      </button>
                    );
                  });
                })()}
              </div>
            )}
          </aside>
        </div>

        <div className="shrink-0 flex flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-muted-foreground">
            {model
              ? `Kertas: ${pxToCm(model.page.widthPx)}×${pxToCm(model.page.heightPx)} cm · Margin: ${pxToCm(activeMargins.marginTopPx)}/${pxToCm(activeMargins.marginRightPx)}/${pxToCm(activeMargins.marginBottomPx)}/${pxToCm(activeMargins.marginLeftPx)} cm · ${model.page.defaultFontFamily} ${model.page.defaultFontSizePt}pt`
              : "Perubahan disimpan langsung ke file Word (.docx)."}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={savingMode !== null}
              onClick={() => onOpenChange(false)}
            >
              {isPage ? "Kembali" : "Tutup"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={dirtyCount === 0 || savingMode !== null}
              onClick={() => void handleSave("newVersion")}
            >
              {savingMode === "newVersion" && (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              )}
              Simpan sbg Versi Baru
            </Button>
            <Button
              type="button"
              disabled={dirtyCount === 0 || savingMode !== null}
              onClick={() => void handleSave("overwrite")}
            >
              {savingMode === "overwrite" ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              Simpan ke Versi Ini
            </Button>
          </div>
        </div>
    </>
  );

  if (isPage) {
    return (
      <div className="flex h-[calc(100vh-5rem)] min-h-[680px] flex-col gap-3">
        {editorInner}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[93vh] max-w-[97vw] flex-col gap-3 sm:max-w-7xl">
        {editorInner}
      </DialogContent>
    </Dialog>
  );
}
