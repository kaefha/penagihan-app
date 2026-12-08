"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eye,
  Grid2x2,
  Italic,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Underline,
} from "lucide-react";
import { toast } from "sonner";
import { SYSTEM_TOKEN_GUIDE } from "@/lib/doc-tokens";
import type {
  CanvasDocumentModel,
  CanvasParagraphItem,
  CanvasParagraphPatch,
  CanvasTableBorders,
  CanvasTextAlign,
  CanvasTextRun,
  CustomDocToken,
  DocTemplateVersion,
  MasterLop,
  MasterPenandatangan,
} from "@/types/opname";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
}

const DOC_LABELS: Record<string, string> = {
  "ba-survei": "BA Survei",
  bact: "LACT / BACT",
  baut: "BAUT",
};

const FONT_OPTIONS = [
  "Arial Narrow",
  "Arial",
  "Calibri",
  "Times New Roman",
  "Tahoma",
  "Verdana",
];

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

function collectOriginalParagraphMap(
  model: CanvasDocumentModel | null
): Record<number, CanvasParagraphItem> {
  const map: Record<number, CanvasParagraphItem> = {};
  if (!model) return map;
  for (const blk of model.blocks) {
    if (blk.kind === "paragraph") {
      map[blk.paragraph.paraIndex] = blk.paragraph;
    } else {
      for (const row of blk.rows) {
        for (const cell of row.cells) {
          for (const p of cell.paragraphs) {
            map[p.paraIndex] = p;
          }
        }
      }
    }
  }
  return map;
}

/**
 * Dialog Canvas Visual Word-Faithful untuk mengedit teks, tipografi (font, ukuran, gaya, perataan),
 * dan menyisipkan {{token}} langsung di halaman A4 sesuai pratinjau Word/PDF.
 */
export function TemplateCanvasEditorDialog({
  template,
  lops,
  penandatangans,
  customTokens,
  onOpenChange,
  onSaved,
  onOpenWordPreview,
}: {
  template: DocTemplateVersion | null;
  lops: MasterLop[];
  penandatangans: MasterPenandatangan[];
  customTokens: CustomDocToken[];
  onOpenChange: (open: boolean) => void;
  onSaved: (savedTemplate: DocTemplateVersion) => Promise<void> | void;
  onOpenWordPreview?: (tpl: DocTemplateVersion, lopId: string) => void;
}) {
  const open = Boolean(template);
  const [loadedKey, setLoadedKey] = useState("");
  const [model, setModel] = useState<CanvasDocumentModel | null>(null);
  const [tokenValues, setTokenValues] = useState<Record<string, string> | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [edits, setEdits] = useState<Record<number, EditableParagraphState>>({});
  const [selectedParaIndex, setSelectedParaIndex] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<"tokens" | "simulate">("tokens");
  const [simLopId, setSimLopId] = useState<string>("NONE");
  const [tokenSearch, setTokenSearch] = useState("");
  const [highlightedToken, setHighlightedToken] = useState<string | null>(null);
  const [savingMode, setSavingMode] = useState<"overwrite" | "newVersion" | null>(null);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [showTableGuides, setShowTableGuides] = useState<boolean>(true);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const cursorSelectionRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });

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
    };
  }, [template, effectiveLopId]);

  const loading = Boolean(template) && loadedKey !== requestKey;
  const origMap = useMemo(() => collectOriginalParagraphMap(model), [model]);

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
      }
    );
  }

  function updateSelectedPatch(updater: (prev: EditableParagraphState) => EditableParagraphState) {
    if (selectedParaIndex === null) return;
    const orig = origMap[selectedParaIndex];
    if (!orig || !orig.editable) return;
    setEdits((prev) => {
      const current = prev[orig.paraIndex] ?? {
        paraIndex: orig.paraIndex,
        text: orig.text,
        align: orig.align,
        bold: orig.bold,
        italic: orig.italic,
        underline: orig.underline,
        fontSizePt: orig.fontSizePt,
        fontFamily: orig.fontFamily,
      };
      const updated = updater(current);
      const unchanged =
        updated.text === orig.text &&
        updated.align === orig.align &&
        updated.bold === orig.bold &&
        updated.italic === orig.italic &&
        updated.underline === orig.underline &&
        updated.fontSizePt === orig.fontSizePt &&
        updated.fontFamily === orig.fontFamily;
      if (unchanged) {
        const next = { ...prev };
        delete next[orig.paraIndex];
        return next;
      }
      return { ...prev, [orig.paraIndex]: updated };
    });
  }

  function insertTokenIntoPara(paraIndex: number, tokenKey: string, atCursor = true) {
    const orig = origMap[paraIndex];
    if (!orig || !orig.editable) return;

    const snippet = `{{${tokenKey}}}`;
    setEdits((prev) => {
      const current = prev[paraIndex] ?? {
        paraIndex,
        text: orig.text,
        align: orig.align,
        bold: orig.bold,
        italic: orig.italic,
        underline: orig.underline,
        fontSizePt: orig.fontSizePt,
        fontFamily: orig.fontFamily,
      };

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

    setSelectedParaIndex(paraIndex);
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
    setSelectedParaIndex(orig.paraIndex);
    const cur = getParaState(orig);
    cursorSelectionRef.current = { start: cur.text.length, end: cur.text.length };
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

  const dirtyCount = Object.keys(edits).length;
  const selectedOrig = selectedParaIndex !== null ? origMap[selectedParaIndex] ?? null : null;
  const selectedState = selectedOrig ? getParaState(selectedOrig) : null;

  const fontChoices = useMemo(() => {
    const set = new Set(FONT_OPTIONS);
    if (selectedState?.fontFamily) set.add(selectedState.fontFamily);
    if (model?.page.defaultFontFamily) set.add(model.page.defaultFontFamily);
    return Array.from(set);
  }, [selectedState, model]);

  async function handleSave(saveMode: "overwrite" | "newVersion") {
    if (!template) return;
    const patches: CanvasParagraphPatch[] = Object.values(edits).map((st) => ({
      paraIndex: st.paraIndex,
      text: st.text,
      align: st.align,
      bold: st.bold,
      italic: st.italic,
      underline: st.underline,
      fontSizePt: st.fontSizePt,
      fontFamily: st.fontFamily,
    }));

    setSavingMode(saveMode);
    try {
      const res = await fetch("/api/templates/canvas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: template.id, saveMode, patches }),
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
      setEdits({});
      toast.success(
        saveMode === "newVersion"
          ? `Disimpan sebagai versi baru v${json.template.version} (${json.template.tokens.length} token terdeteksi).`
          : `Template v${json.template.version} berhasil diperbarui (${json.template.tokens.length} token terdeteksi).`
      );
      await onSaved(json.template);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan template.");
    } finally {
      setSavingMode(null);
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
      marginTop: `${orig.spaceBeforePt}pt`,
      marginBottom: `${orig.spaceAfterPt}pt`,
      paddingLeft: orig.indentLeftPx > 0 ? `${orig.indentLeftPx}px` : undefined,
      textIndent: orig.indentFirstLinePx > 0 ? `${orig.indentFirstLinePx}px` : undefined,
      lineHeight: orig.lineHeightRatio || 1.15,
      textAlign: textAlignCss,
      fontFamily: resolveCssFontFamily(st.fontFamily),
      fontSize: `${st.fontSizePt}pt`,
    } as const;

    if (orig.hasImage && !orig.text.trim()) {
      return (
        <div key={orig.paraIndex} style={paraBoxStyle}>
          {orig.hasPageBreak && (
            <div className="my-4 flex items-center gap-2 text-[10px] font-medium tracking-wider text-zinc-400 uppercase">
              <span className="h-px flex-1 border-t border-dashed border-zinc-300" />
              <span>Halaman Baru</span>
              <span className="h-px flex-1 border-t border-dashed border-zinc-300" />
            </div>
          )}
          {orig.hasHorizontalRule && (
            <div className="my-1.5 border-b-[1.5px] border-zinc-900" />
          )}
          {orig.imageItems.length > 0 && (
            <div className="my-1 flex flex-wrap items-center justify-center gap-2">
              {orig.imageItems.map((img, idx) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={idx}
                  src={img.dataUrl}
                  alt="Elemen visual Word"
                  style={{ width: `${img.widthPx}px`, height: `${img.heightPx}px` }}
                  className="max-w-full object-contain"
                />
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <div key={orig.paraIndex} style={{ marginTop: paraBoxStyle.marginTop, marginBottom: paraBoxStyle.marginBottom }}>
        {orig.hasPageBreak && (
          <div className="my-4 flex items-center gap-2 text-[10px] font-medium tracking-wider text-zinc-400 uppercase">
            <span className="h-px flex-1 border-t border-dashed border-zinc-300" />
            <span>Halaman Baru</span>
            <span className="h-px flex-1 border-t border-dashed border-zinc-300" />
          </div>
        )}

        {isSelected && orig.editable ? (
          <div className="rounded border border-sky-500 bg-sky-50/40 px-1 py-0.5 ring-2 ring-sky-500/20">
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
                updateSelectedPatch((prev) => ({ ...prev, text: nextVal }));
              }}
              onSelect={(e) => {
                const target = e.currentTarget;
                cursorSelectionRef.current = {
                  start: target.selectionStart ?? 0,
                  end: target.selectionEnd ?? 0,
                };
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.getData("text/plain");
                const tkMatch = dropped.match(/^\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}$/);
                if (tkMatch?.[1]) {
                  insertTokenIntoPara(orig.paraIndex, tkMatch[1], true);
                }
              }}
              className={`w-full resize-none bg-transparent outline-none ${
                st.bold ? "font-bold" : "font-normal"
              } ${st.italic ? "italic" : ""} ${st.underline ? "underline" : ""}`}
              style={{
                fontFamily: paraBoxStyle.fontFamily,
                fontSize: paraBoxStyle.fontSize,
                lineHeight: paraBoxStyle.lineHeight,
                textAlign: textAlignCss,
                textIndent: paraBoxStyle.textIndent,
              }}
              placeholder="Ketik teks atau klik/drag {{token}} dari panel kanan..."
            />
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
                        {renderTokenizedText(r.text, viewMode, tokenValues, highlightedToken, r)}
                      </span>
                    ))
                  ) : st.text ? (
                    renderTokenizedText(st.text, viewMode, tokenValues, highlightedToken, {
                      bold: st.bold,
                      italic: st.italic,
                      underline: st.underline,
                      fontFamily: st.fontFamily,
                      fontSizePt: st.fontSizePt,
                    })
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
                  {renderTokenizedText(r.text, viewMode, tokenValues, highlightedToken, r)}
                </span>
              ))
            ) : st.text ? (
              renderTokenizedText(st.text, viewMode, tokenValues, highlightedToken, {
                bold: st.bold,
                italic: st.italic,
                underline: st.underline,
                fontFamily: st.fontFamily,
                fontSizePt: st.fontSizePt,
              })
            ) : (
              <span className="inline-block select-none">{"\u00A0"}</span>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[92vh] max-w-[97vw] flex-col gap-3 sm:max-w-7xl">
        <DialogHeader className="shrink-0 space-y-2 pb-1">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-8">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-base">
                  Editor Canvas Template —{" "}
                  {template ? DOC_LABELS[template.docType] ?? template.docType : ""}
                </DialogTitle>
                {template && (
                  <Badge variant="outline" className="font-mono text-xs">
                    v{template.version} · {template.originalName}
                  </Badge>
                )}
                {dirtyCount > 0 && (
                  <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100">
                    {dirtyCount} blok diubah
                  </Badge>
                )}
              </div>
              <DialogDescription className="text-xs">
                Skala kertas, margin, font, ukuran, border, dan penomoran disesuaikan langsung dengan dokumen Word agar sesuai hasil Preview PDF.
              </DialogDescription>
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
              </div>

              {viewMode === "simulate" && (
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

          {/* Formatting & Layout Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-1.5 text-xs">
            {selectedState ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 font-medium text-muted-foreground">
                  Blok #{selectedState.paraIndex + 1}:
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

                <span className="mx-1 h-4 w-px bg-border" />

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
                  <SelectTrigger className="ml-1 h-7 w-36 text-xs" aria-label="Jenis font">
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
                    className="ml-1 h-7 px-2 text-xs text-muted-foreground"
                  >
                    <RotateCcw className="mr-1 h-3 w-3" />
                    Reset
                  </Button>
                )}
              </div>
            ) : (
              <span className="text-muted-foreground">
                Klik paragraf atau sel di atas kertas A4 untuk mengedit teks, font, ukuran, gaya, atau menyisipkan token.
              </span>
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant={showTableGuides ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setShowTableGuides((v) => !v)}
                className="h-7 px-2 text-xs"
                title="Tampilkan/sembunyikan garis bantu pada sel tabel tanpa border"
              >
                <Grid2x2 className="mr-1 h-3.5 w-3.5" />
                Garis Bantu
              </Button>

              <Select
                value={String(zoomPct)}
                onValueChange={(v) => setZoomPct(Number(v || 100))}
              >
                <SelectTrigger className="h-7 w-20 text-xs" aria-label="Zoom canvas">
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
        </DialogHeader>

        {/* Area Split: Kertas Canvas Word-Faithful (Kiri) + Palet Token (Kanan) */}
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden lg:flex-row">
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border bg-zinc-200/70 p-4 sm:p-6 dark:bg-zinc-900">
            {loading && !model ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Memuat dokumen ke editor canvas...
              </div>
            ) : errorMsg ? (
              <div className="flex h-full items-center justify-center text-xs text-destructive">
                {errorMsg}
              </div>
            ) : model ? (
              <div
                className="mx-auto bg-white text-zinc-900 shadow-md"
                style={{
                  width: `${model.page.widthPx}px`,
                  minHeight: `${model.page.heightPx}px`,
                  paddingTop: `${model.page.marginTopPx}px`,
                  paddingRight: `${model.page.marginRightPx}px`,
                  paddingBottom: `${model.page.marginBottomPx}px`,
                  paddingLeft: `${model.page.marginLeftPx}px`,
                  fontFamily: resolveCssFontFamily(model.page.defaultFontFamily),
                  fontSize: `${model.page.defaultFontSizePt}pt`,
                  lineHeight: model.page.defaultLineHeight || 1.15,
                  zoom: zoomPct / 100,
                }}
              >
                {/* Header Dokumen Word (jika section memiliki headerReference) */}
                {model.headerItems.length > 0 && (
                  <div
                    className="relative flex w-full items-center justify-between"
                    style={{
                      marginTop: `${Math.max(-Math.round(model.page.marginTopPx * 0.65), model.page.headerOffsetPx - model.page.marginTopPx)}px`,
                      marginBottom: "14px",
                      minHeight: `${Math.max(...model.headerItems.map((h) => h.heightPx), 36)}px`,
                    }}
                  >
                    {(() => {
                      const leftLogos = model.headerItems.filter((h) => h.align !== "right");
                      const rightLogos = model.headerItems.filter((h) => h.align === "right");
                      return (
                        <>
                          <div className="flex items-center gap-3">
                            {leftLogos.map((h, idx) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={idx}
                                src={h.dataUrl}
                                alt="Logo header kiri"
                                style={{ width: `${h.widthPx}px`, height: `${h.heightPx}px` }}
                                className="object-contain"
                              />
                            ))}
                          </div>
                          <div className="flex items-center gap-3">
                            {rightLogos.map((h, idx) => (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                key={idx}
                                src={h.dataUrl}
                                alt="Logo header kanan"
                                style={{ width: `${h.widthPx}px`, height: `${h.heightPx}px` }}
                                className="object-contain"
                              />
                            ))}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {model.blocks.map((block, bIdx) => {
                  if (block.kind === "paragraph") {
                    return renderEditableParagraph(block.paragraph);
                  }

                  const totalW = block.colWidths.reduce((a, b) => a + b, 0) || 1;
                  return (
                    <table
                      key={`tbl-${bIdx}`}
                      className="border-collapse"
                      style={{
                        width: `${Math.min(
                          block.totalWidthPx,
                          model.page.widthPx - model.page.marginLeftPx - model.page.marginRightPx + 30
                        )}px`,
                        maxWidth: "100%",
                        tableLayout: "fixed",
                      }}
                    >
                      {block.colWidths.length > 0 && (
                        <colgroup>
                          {block.colWidths.map((w, ci) => (
                            <col
                              key={ci}
                              style={{ width: `${((w / totalW) * 100).toFixed(2)}%` }}
                            />
                          ))}
                        </colgroup>
                      )}
                      <tbody>
                        {block.rows.map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            style={
                              row.minHeightPx ? { height: `${row.minHeightPx}px` } : undefined
                            }
                          >
                            {row.cells.map((cell, cIdx) => {
                              const borderStyles = getCellBorderStyle(
                                block.borders,
                                rIdx,
                                block.rows.length,
                                cIdx,
                                row.cells.length
                              );
                              return (
                                <td
                                  key={cIdx}
                                  colSpan={cell.gridSpan > 1 ? cell.gridSpan : undefined}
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
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Sidebar Palet Token */}
          <aside className="flex h-64 w-full shrink-0 flex-col gap-3 overflow-hidden rounded-lg border bg-card p-3 lg:h-full lg:w-80">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">
                  Token di Dokumen ({liveUsedTokens.length})
                </p>
                {highlightedToken && (
                  <button
                    type="button"
                    onClick={() => setHighlightedToken(null)}
                    className="text-[11px] text-primary hover:underline"
                  >
                    Hapus sorotan
                  </button>
                )}
              </div>
              {liveUsedTokens.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">
                  Belum ada token {"{{...}}"} di dokumen ini.
                </p>
              ) : (
                <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                  {liveUsedTokens.map((tk) => (
                    <button
                      key={tk}
                      type="button"
                      onClick={() =>
                        setHighlightedToken((prev) => (prev === tk ? null : tk))
                      }
                      className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                        highlightedToken === tk
                          ? "border-amber-500 bg-amber-100 text-amber-950"
                          : "border-sky-200 bg-sky-50 text-sky-900 hover:bg-sky-100"
                      }`}
                      title="Klik untuk menyorot posisi token di canvas"
                    >
                      {`{{${tk}}}`}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t pt-2.5">
              <p className="mb-1.5 text-xs font-semibold">Sisipkan / Drag Token</p>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={tokenSearch}
                  onChange={(e) => setTokenSearch(e.target.value)}
                  placeholder="Cari token..."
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
                              `Klik salah satu teks di kertas canvas untuk langsung menyisipkan {{${item.token}}} (disalin ke clipboard).`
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
          </aside>
        </div>

        <DialogFooter className="shrink-0 flex-col gap-2 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-muted-foreground">
            {model
              ? `Halaman Word: ${Math.round(model.page.widthPx)}×${Math.round(model.page.heightPx)}px · Font dasar: ${model.page.defaultFontFamily} ${model.page.defaultFontSizePt}pt`
              : "Perubahan disimpan langsung ke file Word (.docx) dengan mempertahankan kop logo, margin, dan struktur tabel asli."}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={savingMode !== null}
              onClick={() => onOpenChange(false)}
            >
              Tutup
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
