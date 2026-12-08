import JSZip from "jszip";
import type {
  CanvasBlock,
  CanvasDocumentModel,
  CanvasImageItem,
  CanvasPageLayout,
  CanvasParagraphItem,
  CanvasParagraphPatch,
  CanvasTableBorders,
  CanvasTableCell,
  CanvasTableRow,
  CanvasTextAlign,
  CanvasTextRun,
} from "@/types/opname";

interface ElementSpan {
  start: number;
  end: number;
  xml: string;
}

interface ParsedStyleDefaults {
  defaultFontFamily: string;
  defaultFontSizePt: number;
  defaultLineHeight: number;
  defaultSpaceAfterPt: number;
  styles: Map<
    string,
    {
      fontFamily?: string;
      fontSizePt?: number;
      bold?: boolean;
      italic?: boolean;
      align?: CanvasTextAlign;
      spaceBeforePt?: number;
      spaceAfterPt?: number;
      lineHeight?: number;
      indentLeftPx?: number;
      indentFirstLinePx?: number;
      indentHangingPx?: number;
    }
  >;
  tableGridHasBorders: boolean;
}

interface NumberingLevelRule {
  numFmt: string;
  lvlText: string;
  start: number;
  indentLeftPx?: number;
  indentHangingPx?: number;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function escapeXmlText(raw: string): string {
  return String(raw ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function dxaToPx(dxa: number): number {
  return Math.round((dxa / 15) * 10) / 10;
}

function dxaToPt(dxa: number): number {
  return Math.round((dxa / 20) * 10) / 10;
}

function halfPtToPt(halfPt: number): number {
  return Math.round((halfPt / 2) * 10) / 10;
}

function emuToPx(emu: number): number {
  return Math.round(emu / 9525);
}

function guessMimeFromTarget(target: string): string {
  const lower = target.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".gif")) return "image/gif";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function normalizeColorHex(raw?: string): string | undefined {
  if (!raw || raw === "auto") return undefined;
  const clean = raw.replace(/[^0-9a-fA-F]/g, "");
  return clean.length === 6 || clean.length === 3 ? `#${clean}` : undefined;
}

function findMatchingTagEnd(xml: string, startIdx: number, tagName: string): number {
  const openRe = new RegExp(`<${tagName}(?:\\s|>)`, "g");
  const closeTag = `</${tagName}>`;
  let depth = 0;
  let cursor = startIdx;

  while (cursor < xml.length) {
    openRe.lastIndex = cursor;
    const nextOpen = openRe.exec(xml);
    const nextCloseIdx = xml.indexOf(closeTag, cursor);
    if (nextCloseIdx === -1) return xml.length;

    if (nextOpen && nextOpen.index < nextCloseIdx) {
      const gtIdx = xml.indexOf(">", nextOpen.index);
      if (gtIdx !== -1 && xml[gtIdx - 1] === "/") {
        cursor = gtIdx + 1;
        continue;
      }
      depth += 1;
      cursor = nextOpen.index + tagName.length + 2;
    } else {
      depth -= 1;
      cursor = nextCloseIdx + closeTag.length;
      if (depth <= 0) return cursor;
    }
  }

  return xml.length;
}

function findTopLevelElements(containerXml: string, tagName: string): ElementSpan[] {
  const spans: ElementSpan[] = [];
  const openRe = new RegExp(`<${tagName}(?:\\s|>)`, "g");
  let pos = 0;

  while (pos < containerXml.length) {
    openRe.lastIndex = pos;
    const m = openRe.exec(containerXml);
    if (!m) break;
    const start = m.index;
    const gtIdx = containerXml.indexOf(">", start);
    if (gtIdx === -1) break;
    if (containerXml[gtIdx - 1] === "/") {
      pos = gtIdx + 1;
      continue;
    }
    const end = findMatchingTagEnd(containerXml, start, tagName);
    spans.push({ start, end, xml: containerXml.slice(start, end) });
    pos = end;
  }

  return spans;
}

async function readRelsTargetMap(
  zip: JSZip,
  relsPath: string,
  baseDir: string
): Promise<Map<string, { type: string; resolvedPath: string }>> {
  const map = new Map<string, { type: string; resolvedPath: string }>();
  const relsFile = zip.file(relsPath);
  if (!relsFile) return map;

  const relsXml = await relsFile.async("string");
  const relRegex = /<Relationship\b([^>]*?)\/?>(?:<\/Relationship>)?/g;
  let m: RegExpExecArray | null;

  while ((m = relRegex.exec(relsXml)) !== null) {
    const attrs = m[1];
    const idMatch = attrs.match(/\bId="([^"]+)"/);
    const typeMatch = attrs.match(/\bType="([^"]+)"/);
    const targetMatch = attrs.match(/\bTarget="([^"]+)"/);
    if (!idMatch || !typeMatch || !targetMatch) continue;

    const rawTarget = targetMatch[1].replace(/^\/+/, "");
    let resolvedPath = rawTarget;
    if (!rawTarget.startsWith("word/")) {
      const parts = `${baseDir}${rawTarget}`.split("/");
      const norm: string[] = [];
      for (const seg of parts) {
        if (!seg || seg === ".") continue;
        if (seg === "..") norm.pop();
        else norm.push(seg);
      }
      resolvedPath = norm.join("/");
    }
    map.set(idMatch[1], { type: typeMatch[1], resolvedPath });
  }

  return map;
}

async function readRelsImageDataMap(
  zip: JSZip,
  relsPath: string,
  baseDir: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const relMap = await readRelsTargetMap(zip, relsPath, baseDir);

  for (const [id, entry] of relMap.entries()) {
    if (!entry.type.includes("/image")) continue;
    const mediaFile = zip.file(entry.resolvedPath);
    if (!mediaFile) continue;
    try {
      const b64 = await mediaFile.async("base64");
      const mime = guessMimeFromTarget(entry.resolvedPath);
      map.set(id, `data:${mime};base64,${b64}`);
    } catch {
      // Abaikan media yang gagal dibaca
    }
  }

  return map;
}

function parseSpacingAndLine(pPrXml: string): {
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  lineHeight?: number;
} {
  const spMatch = pPrXml.match(/<w:spacing\b([^>]*)\/>/);
  if (!spMatch) return {};
  const attrs = spMatch[1];
  const beforeMatch = attrs.match(/\bw:before="(\d+)"/);
  const afterMatch = attrs.match(/\bw:after="(\d+)"/);
  const lineMatch = attrs.match(/\bw:line="(\d+)"/);
  const ruleMatch = attrs.match(/\bw:lineRule="([^"]+)"/);

  let lineHeight: number | undefined;
  if (lineMatch) {
    const val = Number(lineMatch[1]);
    if (!ruleMatch || ruleMatch[1] === "auto") {
      lineHeight = Math.max(1.0, Math.min(2.2, Math.round((val / 240) * 100) / 100));
    }
  }

  return {
    spaceBeforePt: beforeMatch ? dxaToPt(Number(beforeMatch[1])) : undefined,
    spaceAfterPt: afterMatch ? dxaToPt(Number(afterMatch[1])) : undefined,
    lineHeight,
  };
}

function parseStylesXml(stylesXml: string): ParsedStyleDefaults {
  const docDefXml = (stylesXml.match(/<w:docDefaults>[\s\S]*?<\/w:docDefaults>/) || [""])[0];
  const defFontMatch = docDefXml.match(/<w:rFonts[^>]*\bw:(?:ascii|hAnsi)="([^"]+)"/);
  const defSzMatch = docDefXml.match(/<w:sz\s+w:val="(\d+)"/);
  const defSpacing = parseSpacingAndLine(docDefXml);

  const defaultFontFamily = defFontMatch?.[1] || "Arial";
  const defaultFontSizePt = defSzMatch ? halfPtToPt(Number(defSzMatch[1])) : 11;
  const defaultLineHeight = defSpacing.lineHeight ?? 1.15;
  const defaultSpaceAfterPt = defSpacing.spaceAfterPt ?? 0;

  const styles = new Map<
    string,
    {
      fontFamily?: string;
      fontSizePt?: number;
      bold?: boolean;
      italic?: boolean;
      align?: CanvasTextAlign;
      spaceBeforePt?: number;
      spaceAfterPt?: number;
      lineHeight?: number;
      indentLeftPx?: number;
      indentFirstLinePx?: number;
      indentHangingPx?: number;
    }
  >();

  let tableGridHasBorders = false;

  for (const m of stylesXml.matchAll(/<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g)) {
    const attrs = m[1];
    const body = m[2];
    const idMatch = attrs.match(/\bw:styleId="([^"]+)"/);
    if (!idMatch) continue;
    const styleId = idMatch[1];

    if (styleId === "TableGrid") {
      tableGridHasBorders =
        /<w:(?:top|bottom|left|right|insideH|insideV)\s+w:val="(?!none|nil)[^"]+"/.test(body);
    }

    const pPrXml = (body.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0];
    const rPrXml = (body.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [""])[0];
    const fontMatch = rPrXml.match(/<w:rFonts[^>]*\bw:(?:ascii|hAnsi)="([^"]+)"/);
    const szMatch = rPrXml.match(/<w:sz\s+w:val="(\d+)"/);
    const jcMatch = pPrXml.match(/<w:jc\s+w:val="([^"]+)"/);
    const rawJc = jcMatch?.[1];
    const align: CanvasTextAlign | undefined =
      rawJc === "left" || rawJc === "center" || rawJc === "right" || rawJc === "both"
        ? rawJc
        : undefined;
    const sp = parseSpacingAndLine(pPrXml);

    const indMatch = pPrXml.match(/<w:ind\b([^>]*)\/>/);
    const indAttrs = indMatch?.[1] ?? "";
    const leftM = indAttrs.match(/\bw:left="(\d+)"/);
    const firstM = indAttrs.match(/\bw:firstLine="(\d+)"/);
    const hangM = indAttrs.match(/\bw:hanging="(\d+)"/);

    styles.set(styleId, {
      fontFamily: fontMatch?.[1],
      fontSizePt: szMatch ? halfPtToPt(Number(szMatch[1])) : undefined,
      bold: /<w:b(?:\/|\s[^>]*\/>)/.test(rPrXml) ? true : undefined,
      italic: /<w:i(?:\/|\s[^>]*\/>)/.test(rPrXml) ? true : undefined,
      align,
      spaceBeforePt: sp.spaceBeforePt,
      spaceAfterPt: sp.spaceAfterPt,
      lineHeight: sp.lineHeight,
      indentLeftPx: leftM ? dxaToPx(Number(leftM[1])) : undefined,
      indentFirstLinePx: firstM ? dxaToPx(Number(firstM[1])) : undefined,
      indentHangingPx: hangM ? dxaToPx(Number(hangM[1])) : undefined,
    });
  }

  // Warisi Normal ke default jika ada
  const normal = styles.get("Normal");
  return {
    defaultFontFamily: normal?.fontFamily || defaultFontFamily,
    defaultFontSizePt: normal?.fontSizePt ?? defaultFontSizePt,
    defaultLineHeight: normal?.lineHeight ?? defaultLineHeight,
    defaultSpaceAfterPt: normal?.spaceAfterPt ?? defaultSpaceAfterPt,
    styles,
    tableGridHasBorders,
  };
}

function parseNumberingXml(numXml: string): Map<string, Map<number, NumberingLevelRule>> {
  const abstractMap = new Map<string, Map<number, NumberingLevelRule>>();
  for (const m of numXml.matchAll(
    /<w:abstractNum\b[^>]*\bw:abstractNumId="(\d+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g
  )) {
    const absId = m[1];
    const body = m[2];
    const lvlMap = new Map<number, NumberingLevelRule>();
    for (const lm of body.matchAll(/<w:lvl\b[^>]*\bw:ilvl="(\d+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) {
      const ilvl = Number(lm[1]);
      const lvlBody = lm[2];
      const numFmt = lvlBody.match(/<w:numFmt\s+w:val="([^"]+)"/)?.[1] || "bullet";
      const lvlText = decodeXmlEntities(
        lvlBody.match(/<w:lvlText\s+w:val="([^"]*)"/)?.[1] || "%1."
      );
      const startVal = Number(lvlBody.match(/<w:start\s+w:val="(\d+)"/)?.[1] || 1);
      const indAttrs = lvlBody.match(/<w:ind\b([^>]*)\/>/)?.[1] ?? "";
      const leftM = indAttrs.match(/\bw:left="(\d+)"/);
      const hangM = indAttrs.match(/\bw:hanging="(\d+)"/);
      lvlMap.set(ilvl, {
        numFmt,
        lvlText,
        start: Number.isFinite(startVal) ? startVal : 1,
        indentLeftPx: leftM ? dxaToPx(Number(leftM[1])) : undefined,
        indentHangingPx: hangM ? dxaToPx(Number(hangM[1])) : undefined,
      });
    }
    abstractMap.set(absId, lvlMap);
  }

  const numMap = new Map<string, Map<number, NumberingLevelRule>>();
  for (const nm of numXml.matchAll(
    /<w:num\b[^>]*\bw:numId="(\d+)"[^>]*>([\s\S]*?)<\/w:num>/g
  )) {
    const numId = nm[1];
    const absId = nm[2].match(/<w:abstractNumId\s+w:val="(\d+)"/)?.[1];
    if (absId && abstractMap.has(absId)) {
      numMap.set(numId, abstractMap.get(absId)!);
    }
  }
  return numMap;
}

function formatNumberingCounter(counter: number, rule: NumberingLevelRule): string {
  const fmt = rule.numFmt;
  if (fmt === "bullet") return "•";
  if (fmt === "none") return "";

  let token = String(counter);
  if (fmt === "lowerLetter") {
    token = String.fromCharCode(96 + (((counter - 1) % 26) + 1));
  } else if (fmt === "upperLetter") {
    token = String.fromCharCode(64 + (((counter - 1) % 26) + 1));
  } else if (fmt === "lowerRoman" || fmt === "upperRoman") {
    const romans: Array<[number, string]> = [
      [10, "x"],
      [9, "ix"],
      [5, "v"],
      [4, "iv"],
      [1, "i"],
    ];
    let n = Math.max(1, counter);
    let out = "";
    for (const [v, sym] of romans) {
      while (n >= v) {
        out += sym;
        n -= v;
      }
    }
    token = fmt === "upperRoman" ? out.toUpperCase() : out;
  }

  return rule.lvlText.replace(/%\d+/g, token) || `${token}.`;
}

function extractParagraphRunsAndDrawings(
  pXml: string,
  defaults: {
    fontFamily: string;
    fontSizePt: number;
    bold: boolean;
    italic: boolean;
    underline: boolean;
  },
  docMediaMap: Map<string, string>
): {
  runs: CanvasTextRun[];
  plainText: string;
  imageItems: CanvasImageItem[];
  hasHorizontalRule: boolean;
} {
  const runs: CanvasTextRun[] = [];
  const imageItems: CanvasImageItem[] = [];
  let hasHorizontalRule = false;
  let plainText = "";

  const rSpans = findTopLevelElements(pXml, "w:r");
  for (const rSpan of rSpans) {
    const rXml = rSpan.xml;
    const rPrXml = (rXml.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [""])[0];

    const rFontMatch = rPrXml.match(/<w:rFonts[^>]*\bw:(?:ascii|hAnsi)="([^"]+)"/);
    const rSzMatch = rPrXml.match(/<w:sz\s+w:val="(\d+)"/);
    const colorMatch = rPrXml.match(/<w:color\s+w:val="([^"]+)"/);
    const hlMatch = rPrXml.match(/<w:highlight\s+w:val="([^"]+)"/);

    const bold = /<w:b(?:\/|\s[^>]*\/>)/.test(rPrXml)
      ? !/<w:b\s+w:val="0"/.test(rPrXml)
      : defaults.bold;
    const italic = /<w:i(?:\/|\s[^>]*\/>)/.test(rPrXml)
      ? !/<w:i\s+w:val="0"/.test(rPrXml)
      : defaults.italic;
    const underline = /<w:u\s+w:val="(?!none)[^"]+"/.test(rPrXml)
      ? true
      : defaults.underline;
    const fontFamily = rFontMatch?.[1] || defaults.fontFamily;
    const fontSizePt = rSzMatch ? halfPtToPt(Number(rSzMatch[1])) : defaults.fontSizePt;
    const color = normalizeColorHex(colorMatch?.[1]);
    const highlight = hlMatch?.[1];

    // Gambar DrawingML di dalam run
    for (const dm of rXml.matchAll(/<w:drawing>[\s\S]*?<\/w:drawing>/g)) {
      const dXml = dm[0];
      const extMatch = dXml.match(/<wp:extent\s+cx="(\d+)"\s+cy="(\d+)"/);
      const cx = extMatch ? Number(extMatch[1]) : 0;
      const cy = extMatch ? Number(extMatch[2]) : 0;
      const widthPx = emuToPx(cx);
      const heightPx = emuToPx(cy);
      const embedId = dXml.match(/\br:embed="([^"]+)"/)?.[1];

      if (widthPx > 120 && heightPx <= 8) {
        hasHorizontalRule = true;
      } else if (embedId && docMediaMap.has(embedId)) {
        imageItems.push({
          dataUrl: docMediaMap.get(embedId)!,
          widthPx: Math.max(16, widthPx || 120),
          heightPx: Math.max(8, heightPx || 80),
        });
      }
    }

    // Garis/bentuk VML di dalam run (<w:pict>)
    if (/<w:pict>/.test(rXml)) {
      if (/<v:line\b|<v:group\b|<v:rect\b/.test(rXml)) {
        hasHorizontalRule = true;
      }
      for (const im of rXml.matchAll(/\br:id="([^"]+)"/g)) {
        const dataUrl = docMediaMap.get(im[1]);
        if (dataUrl) {
          imageItems.push({
            dataUrl,
            widthPx: 140,
            heightPx: 60,
          });
        }
      }
    }

    // Teks, line-break, dan tab di dalam run
    const pieceRe = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:br(?:\s[^>]*)?\/>|<w:tab\/>/g;
    let runText = "";
    let pm: RegExpExecArray | null;
    while ((pm = pieceRe.exec(rXml)) !== null) {
      if (pm[0].startsWith("<w:t")) {
        runText += decodeXmlEntities(pm[1] ?? "");
      } else if (pm[0].startsWith("<w:br") && !/w:type="page"/.test(pm[0])) {
        runText += "\n";
      } else if (pm[0].startsWith("<w:tab")) {
        runText += "    ";
      }
    }

    if (runText.length > 0) {
      plainText += runText;
      const prev = runs[runs.length - 1];
      if (
        prev &&
        prev.bold === bold &&
        prev.italic === italic &&
        prev.underline === underline &&
        prev.fontFamily === fontFamily &&
        prev.fontSizePt === fontSizePt &&
        prev.color === color &&
        prev.highlight === highlight
      ) {
        prev.text += runText;
      } else {
        runs.push({
          text: runText,
          bold,
          italic,
          underline,
          fontFamily,
          fontSizePt,
          color,
          highlight,
        });
      }
    }
  }

  return { runs, plainText, imageItems, hasHorizontalRule };
}

function parseParagraphItem(
  pXml: string,
  paraIndex: number,
  docMediaMap: Map<string, string>,
  styleDefaults: ParsedStyleDefaults,
  numberingMap: Map<string, Map<number, NumberingLevelRule>>,
  numberingCounters: Map<string, number>
): CanvasParagraphItem {
  const pPrXml = (pXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0];
  const pStyleId = pPrXml.match(/<w:pStyle\s+w:val="([^"]+)"/)?.[1];
  const namedStyle = pStyleId ? styleDefaults.styles.get(pStyleId) : undefined;

  const jcMatch = pPrXml.match(/<w:jc\s+w:val="([^"]+)"/);
  const rawJc = jcMatch?.[1];
  const align: CanvasTextAlign =
    rawJc === "center" || rawJc === "right" || rawJc === "both" || rawJc === "left"
      ? rawJc
      : namedStyle?.align ?? "left";

  const pPrRPr = (pPrXml.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [""])[0];
  const pFontMatch = pPrRPr.match(/<w:rFonts[^>]*\bw:(?:ascii|hAnsi)="([^"]+)"/);
  const pSzMatch = pPrRPr.match(/<w:sz\s+w:val="(\d+)"/);

  const baseFontFamily =
    pFontMatch?.[1] || namedStyle?.fontFamily || styleDefaults.defaultFontFamily;
  const baseFontSizePt = pSzMatch
    ? halfPtToPt(Number(pSzMatch[1]))
    : namedStyle?.fontSizePt ?? styleDefaults.defaultFontSizePt;
  const baseBold = /<w:b(?:\/|\s[^>]*\/>)/.test(pPrRPr)
    ? !/<w:b\s+w:val="0"/.test(pPrRPr)
    : Boolean(namedStyle?.bold);
  const baseItalic = /<w:i(?:\/|\s[^>]*\/>)/.test(pPrRPr)
    ? !/<w:i\s+w:val="0"/.test(pPrRPr)
    : Boolean(namedStyle?.italic);
  const baseUnderline = /<w:u\s+w:val="(?!none)[^"]+"/.test(pPrRPr);

  const sp = parseSpacingAndLine(pPrXml);
  const spaceBeforePt = sp.spaceBeforePt ?? namedStyle?.spaceBeforePt ?? 0;
  const spaceAfterPt =
    sp.spaceAfterPt ?? namedStyle?.spaceAfterPt ?? styleDefaults.defaultSpaceAfterPt;
  const lineHeightRatio =
    sp.lineHeight ?? namedStyle?.lineHeight ?? styleDefaults.defaultLineHeight;

  const indAttrs = pPrXml.match(/<w:ind\b([^>]*)\/>/)?.[1] ?? "";
  const leftM = indAttrs.match(/\bw:left="(\d+)"/);
  const firstM = indAttrs.match(/\bw:firstLine="(\d+)"/);
  const hangM = indAttrs.match(/\bw:hanging="(\d+)"/);

  let listMarker: string | undefined;
  let numIndentLeftPx = 0;
  const numId = pPrXml.match(/<w:numId\s+w:val="(\d+)"/)?.[1];
  const ilvl = Number(pPrXml.match(/<w:ilvl\s+w:val="(\d+)"/)?.[1] || 0);
  if (numId && numId !== "0") {
    const numLevels = numberingMap.get(numId);
    const rule = numLevels?.get(ilvl);
    if (rule) {
      const counterKey = `${numId}:${ilvl}`;
      const nextCount = (numberingCounters.get(counterKey) ?? rule.start - 1) + 1;
      numberingCounters.set(counterKey, nextCount);
      listMarker = formatNumberingCounter(nextCount, rule) || undefined;
      if (rule.indentLeftPx) {
        numIndentLeftPx = Math.max(0, rule.indentLeftPx - (rule.indentHangingPx ?? 0));
      }
    } else {
      listMarker = "•";
    }
  }

  const indentLeftPx = leftM
    ? Math.max(0, dxaToPx(Number(leftM[1])) - (hangM ? dxaToPx(Number(hangM[1])) : 0))
    : namedStyle?.indentLeftPx
      ? Math.max(0, namedStyle.indentLeftPx - (namedStyle.indentHangingPx ?? 0))
      : numIndentLeftPx;
  const indentFirstLinePx = firstM
    ? dxaToPx(Number(firstM[1]))
    : namedStyle?.indentFirstLinePx ?? 0;

  const { runs, plainText, imageItems, hasHorizontalRule } = extractParagraphRunsAndDrawings(
    pXml,
    {
      fontFamily: baseFontFamily,
      fontSizePt: baseFontSizePt,
      bold: baseBold,
      italic: baseItalic,
      underline: baseUnderline,
    },
    docMediaMap
  );

  const nonEmptyRuns = runs.filter((r) => r.text.trim().length > 0);
  const dominantRun = nonEmptyRuns[0] ?? runs[0];
  const allBold =
    nonEmptyRuns.length > 0 ? nonEmptyRuns.every((r) => r.bold) : baseBold;
  const allItalic =
    nonEmptyRuns.length > 0 ? nonEmptyRuns.every((r) => r.italic) : baseItalic;
  const allUnderline =
    nonEmptyRuns.length > 0 ? nonEmptyRuns.every((r) => r.underline) : baseUnderline;

  const hasPageBreak = /<w:pageBreakBefore\/>|<w:br\s+w:type="page"/.test(pXml);
  const hasDrawingOrPict = /<w:drawing|<w:pict/.test(pXml);

  return {
    paraIndex,
    text: plainText,
    runs,
    align,
    bold: allBold,
    italic: allItalic,
    underline: allUnderline,
    fontSizePt: dominantRun?.fontSizePt ?? baseFontSizePt,
    fontFamily: dominantRun?.fontFamily ?? baseFontFamily,
    spaceBeforePt,
    spaceAfterPt,
    lineHeightRatio,
    indentLeftPx,
    indentFirstLinePx,
    listMarker,
    hasImage: hasDrawingOrPict,
    imageItems,
    hasHorizontalRule,
    hasPageBreak,
    editable: !hasDrawingOrPict,
  };
}

function resolveTableBorders(
  tblXml: string,
  tableGridHasBorders: boolean
): CanvasTableBorders {
  const tblPr = (tblXml.match(/<w:tblPr>[\s\S]*?<\/w:tblPr>/) || [""])[0];
  const bordersXml = (tblPr.match(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/) || [""])[0];
  const usesTableGrid = /<w:tblStyle\s+w:val="TableGrid"/.test(tblPr) && tableGridHasBorders;

  const sideVisible = (side: keyof CanvasTableBorders): boolean => {
    const m = bordersXml.match(new RegExp(`<w:${side}\\s+w:val="([^"]+)"`));
    if (m) {
      return m[1] !== "none" && m[1] !== "nil";
    }
    return usesTableGrid;
  };

  return {
    top: sideVisible("top"),
    bottom: sideVisible("bottom"),
    left: sideVisible("left"),
    right: sideVisible("right"),
    insideH: sideVisible("insideH"),
    insideV: sideVisible("insideV"),
  };
}

function parseCellMargins(tblXml: string, tcXml: string): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  const tblCellMar = (tblXml.match(/<w:tblCellMar>[\s\S]*?<\/w:tblCellMar>/) || [""])[0];
  const tcMar = (tcXml.match(/<w:tcMar>[\s\S]*?<\/w:tcMar>/) || [""])[0];
  const readSide = (side: "top" | "right" | "bottom" | "left", fallbackDxa: number): number => {
    const tcM = tcMar.match(new RegExp(`<w:${side}\\s+w:w="(\\d+)"`));
    if (tcM) return dxaToPx(Number(tcM[1]));
    const tblM = tblCellMar.match(new RegExp(`<w:${side}\\s+w:w="(\\d+)"`));
    if (tblM) return dxaToPx(Number(tblM[1]));
    return dxaToPx(fallbackDxa);
  };
  return {
    top: readSide("top", 0),
    right: readSide("right", 108),
    bottom: readSide("bottom", 0),
    left: readSide("left", 108),
  };
}

/**
 * Ekstrak struktur layout dokumen `.docx` menjadi model canvas Word-faithful (halaman, margin, tipografi, border, header, dan token).
 */
export async function parseDocxToCanvasModel(docxBuf: Buffer): Promise<CanvasDocumentModel> {
  const zip = await JSZip.loadAsync(docxBuf);
  const docFile = zip.file("word/document.xml");

  const stylesXml = zip.file("word/styles.xml")
    ? await zip.file("word/styles.xml")!.async("string")
    : "";
  const styleDefaults = parseStylesXml(stylesXml);

  const numXml = zip.file("word/numbering.xml")
    ? await zip.file("word/numbering.xml")!.async("string")
    : "";
  const numberingMap = parseNumberingXml(numXml);
  const numberingCounters = new Map<string, number>();

  const defaultPage: CanvasPageLayout = {
    widthPx: 794,
    heightPx: 1123,
    marginTopPx: 96,
    marginRightPx: 96,
    marginBottomPx: 96,
    marginLeftPx: 96,
    headerOffsetPx: 47,
    defaultFontFamily: styleDefaults.defaultFontFamily,
    defaultFontSizePt: styleDefaults.defaultFontSizePt,
    defaultLineHeight: styleDefaults.defaultLineHeight,
  };

  if (!docFile) {
    return {
      page: defaultPage,
      headerItems: [],
      headerImages: [],
      blocks: [],
      usedTokens: [],
    };
  }

  const docXml = await docFile.async("string");
  const docRelsMap = await readRelsTargetMap(zip, "word/_rels/document.xml.rels", "word/");
  const docMediaMap = await readRelsImageDataMap(zip, "word/_rels/document.xml.rels", "word/");

  // Baca ukuran halaman & margin dari sectPr utama
  const sectPrMatches = [...docXml.matchAll(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g)];
  const mainSectPr = sectPrMatches[sectPrMatches.length - 1]?.[0] ?? "";
  const pgSzMatch = mainSectPr.match(/<w:pgSz\b([^>]*)\/>/);
  const pgMarMatch = mainSectPr.match(/<w:pgMar\b([^>]*)\/>/);

  const pgSzAttrs = pgSzMatch?.[1] ?? "";
  const pgMarAttrs = pgMarMatch?.[1] ?? "";
  const widthDxa = Number(pgSzAttrs.match(/\bw:w="(\d+)"/)?.[1] || 11906);
  const heightDxa = Number(pgSzAttrs.match(/\bw:h="(\d+)"/)?.[1] || 16838);
  const marTopDxa = Number(pgMarAttrs.match(/\bw:top="(\d+)"/)?.[1] || 1440);
  const marRightDxa = Number(pgMarAttrs.match(/\bw:right="(\d+)"/)?.[1] || 1440);
  const marBottomDxa = Number(pgMarAttrs.match(/\bw:bottom="(\d+)"/)?.[1] || 1440);
  const marLeftDxa = Number(pgMarAttrs.match(/\bw:left="(\d+)"/)?.[1] || 1440);
  const headerOffDxa = Number(pgMarAttrs.match(/\bw:header="(\d+)"/)?.[1] || 708);

  const page: CanvasPageLayout = {
    widthPx: dxaToPx(widthDxa),
    heightPx: dxaToPx(heightDxa),
    marginTopPx: dxaToPx(marTopDxa),
    marginRightPx: dxaToPx(marRightDxa),
    marginBottomPx: dxaToPx(marBottomDxa),
    marginLeftPx: dxaToPx(marLeftDxa),
    headerOffsetPx: dxaToPx(headerOffDxa),
    defaultFontFamily: styleDefaults.defaultFontFamily,
    defaultFontSizePt: styleDefaults.defaultFontSizePt,
    defaultLineHeight: styleDefaults.defaultLineHeight,
  };

  // Muat hanya header yang benar-benar direferensikan di <w:headerReference> (pertama / default)
  const headerItems: CanvasImageItem[] = [];
  const headerImages: string[] = [];
  const referencedHeaderRIds = new Set<string>();
  for (const hm of docXml.matchAll(/<w:headerReference\b[^>]*\br:id="([^"]+)"/g)) {
    referencedHeaderRIds.add(hm[1]);
  }

  for (const rId of referencedHeaderRIds) {
    const target = docRelsMap.get(rId);
    if (!target || !target.type.includes("/header")) continue;
    const hdrFile = zip.file(target.resolvedPath);
    if (!hdrFile) continue;

    const hdrXml = await hdrFile.async("string");
    const hdrName = target.resolvedPath.split("/").pop() ?? "header1.xml";
    const hdrMedia = await readRelsImageDataMap(zip, `word/_rels/${hdrName}.rels`, "word/");

    for (const dm of hdrXml.matchAll(/<w:drawing>[\s\S]*?<\/w:drawing>/g)) {
      const dXml = dm[0];
      const embedId = dXml.match(/\br:embed="([^"]+)"/)?.[1];
      if (!embedId) continue;
      const dataUrl = hdrMedia.get(embedId);
      if (!dataUrl || headerImages.includes(dataUrl)) continue;

      const extM = dXml.match(/<wp:extent\s+cx="(\d+)"\s+cy="(\d+)"/);
      const widthPx = Math.max(24, emuToPx(Number(extM?.[1] || 914400)));
      const heightPx = Math.max(16, emuToPx(Number(extM?.[2] || 457200)));
      const alignM = dXml.match(/<wp:positionH[^>]*>[\s\S]*?<wp:align>([^<]+)<\/wp:align>/);
      const posOffsetEmu = Number(
        dXml.match(/<wp:positionH[^>]*>[\s\S]*?<wp:posOffset>(-?\d+)<\/wp:posOffset>/)?.[1] || 0
      );
      const rawAlign = alignM?.[1];
      const align: "left" | "center" | "right" =
        rawAlign === "right" || posOffsetEmu >= 2743200
          ? "right"
          : rawAlign === "center"
            ? "center"
            : "left";

      headerImages.push(dataUrl);
      headerItems.push({ dataUrl, widthPx, heightPx, align });
    }
    // Render header pertama yang memiliki gambar agar kop tidak ganda untuk dokumen multi-section
    if (headerItems.length > 0) break;
  }

  const bodyStart = docXml.indexOf("<w:body>");
  const bodyEnd = docXml.lastIndexOf("</w:body>");
  const bodyXml =
    bodyStart >= 0 && bodyEnd > bodyStart ? docXml.slice(bodyStart + 8, bodyEnd) : docXml;

  const blocks: CanvasBlock[] = [];
  const usedTokenSet = new Set<string>();
  let nextParaIndex = 0;

  const topTables = findTopLevelElements(bodyXml, "w:tbl");
  const topParas = findTopLevelElements(bodyXml, "w:p").filter(
    (p) => !topTables.some((t) => p.start >= t.start && p.end <= t.end)
  );

  type TaggedSpan =
    | { type: "table"; span: ElementSpan }
    | { type: "para"; span: ElementSpan };

  const ordered: TaggedSpan[] = [
    ...topTables.map((span) => ({ type: "table" as const, span })),
    ...topParas.map((span) => ({ type: "para" as const, span })),
  ].sort((a, b) => a.span.start - b.span.start);

  const registerTokens = (text: string) => {
    for (const tm of text.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)) {
      const k = tm[1].trim();
      if (k) usedTokenSet.add(k);
    }
  };

  for (const item of ordered) {
    if (item.type === "para") {
      const parsed = parseParagraphItem(
        item.span.xml,
        nextParaIndex++,
        docMediaMap,
        styleDefaults,
        numberingMap,
        numberingCounters
      );
      registerTokens(parsed.text);
      blocks.push({ kind: "paragraph", paragraph: parsed });
      continue;
    }

    const tblXml = item.span.xml;
    const colWidths = [...tblXml.matchAll(/<w:gridCol\s+w:w="(\d+)"/g)].map((m) =>
      Number(m[1])
    );
    const tblWMatch = tblXml.match(/<w:tblPr>[\s\S]*?<w:tblW\s+w:w="(\d+)"\s+w:type="dxa"/);
    const totalColDxa = colWidths.reduce((a, b) => a + b, 0);
    const totalWidthPx = tblWMatch
      ? dxaToPx(Number(tblWMatch[1]))
      : totalColDxa > 0
        ? dxaToPx(totalColDxa)
        : Math.max(300, page.widthPx - page.marginLeftPx - page.marginRightPx);

    const borders = resolveTableBorders(tblXml, styleDefaults.tableGridHasBorders);
    const hasBorders =
      borders.top || borders.bottom || borders.left || borders.right || borders.insideH || borders.insideV;

    const trSpans = findTopLevelElements(tblXml, "w:tr");
    const rows: CanvasTableRow[] = [];

    for (const trSpan of trSpans) {
      const trHeightM = trSpan.xml.match(/<w:trPr>[\s\S]*?<w:trHeight\s+w:val="(\d+)"/);
      const minHeightPx = trHeightM ? dxaToPx(Number(trHeightM[1])) : undefined;

      const tcSpans = findTopLevelElements(trSpan.xml, "w:tc");
      const cells: CanvasTableCell[] = [];

      for (const tcSpan of tcSpans) {
        const tcWMatch = tcSpan.xml.match(/<w:tcW\s+w:w="(\d+)"/);
        const widthDxa = tcWMatch ? Number(tcWMatch[1]) : 2000;
        const gridSpanMatch = tcSpan.xml.match(/<w:gridSpan\s+w:val="(\d+)"/);
        const gridSpan = gridSpanMatch ? Number(gridSpanMatch[1]) : 1;
        const vMergeMatch = tcSpan.xml.match(/<w:vMerge(?:\s+w:val="([^"]+)")?\s*\/>/);
        const vMerge = vMergeMatch
          ? vMergeMatch[1] === "restart"
            ? "restart"
            : "continue"
          : undefined;
        const vAlignMatch = tcSpan.xml.match(/<w:vAlign\s+w:val="([^"]+)"/);
        const vAlign: "top" | "middle" | "bottom" | undefined =
          vAlignMatch?.[1] === "center"
            ? "middle"
            : vAlignMatch?.[1] === "bottom"
              ? "bottom"
              : vAlignMatch?.[1] === "top"
                ? "top"
                : undefined;
        const shdMatch = tcSpan.xml.match(/<w:shd[^>]*\bw:fill="([^"]+)"/);
        const shadingFill = shdMatch && shdMatch[1] !== "auto" ? shdMatch[1] : undefined;
        const pad = parseCellMargins(tblXml, tcSpan.xml);

        const cellParas = findTopLevelElements(tcSpan.xml, "w:p").map((pSpan) => {
          const parsed = parseParagraphItem(
            pSpan.xml,
            nextParaIndex++,
            docMediaMap,
            styleDefaults,
            numberingMap,
            numberingCounters
          );
          registerTokens(parsed.text);
          return parsed;
        });

        cells.push({
          widthDxa,
          gridSpan,
          vMerge,
          vAlign,
          shadingFill,
          paddingTopPx: pad.top,
          paddingRightPx: pad.right,
          paddingBottomPx: pad.bottom,
          paddingLeftPx: pad.left,
          paragraphs: cellParas,
        });
      }

      rows.push({ minHeightPx, cells });
    }

    blocks.push({
      kind: "table",
      colWidths,
      totalWidthPx,
      borders,
      hasBorders,
      rows,
    });
  }

  return {
    page,
    headerItems,
    headerImages,
    blocks,
    usedTokens: Array.from(usedTokenSet),
  };
}

function buildUpdatedParagraphXml(
  originalPXml: string,
  patch: CanvasParagraphPatch
): string {
  if (/<w:drawing|<w:pict|<w:sectPr/.test(originalPXml)) {
    return originalPXml;
  }

  const openTagMatch = originalPXml.match(/^<w:p\b[^>]*>/);
  const openP = openTagMatch?.[0] ?? "<w:p>";

  const existingPPr = (originalPXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [""])[0];
  let nextPPr = existingPPr;

  const fontMatch = originalPXml.match(/<w:rFonts[^>]*\bw:(?:ascii|hAnsi)="([^"]+)"/);
  const fontFamily = patch.fontFamily?.trim() || fontMatch?.[1] || "Arial Narrow";
  const szMatch = originalPXml.match(/<w:sz\s+w:val="(\d+)"/);
  const defaultSzHalf = szMatch ? Number(szMatch[1]) : 22;

  const targetSzHalf =
    patch.fontSizePt && Number.isFinite(patch.fontSizePt)
      ? Math.max(14, Math.min(48, Math.round(patch.fontSizePt * 2)))
      : defaultSzHalf;

  if (patch.align) {
    if (nextPPr) {
      if (/<w:jc\s+w:val="[^"]+"\s*\/>/.test(nextPPr)) {
        nextPPr = nextPPr.replace(
          /<w:jc\s+w:val="[^"]+"\s*\/>/,
          `<w:jc w:val="${patch.align}"/>`
        );
      } else if (/<w:rPr>/.test(nextPPr)) {
        nextPPr = nextPPr.replace("<w:rPr>", `<w:jc w:val="${patch.align}"/><w:rPr>`);
      } else {
        nextPPr = nextPPr.replace("</w:pPr>", `<w:jc w:val="${patch.align}"/></w:pPr>`);
      }
    } else {
      nextPPr = `<w:pPr><w:jc w:val="${patch.align}"/></w:pPr>`;
    }
  }

  const rPrInner =
    `<w:rFonts w:ascii="${escapeXmlText(fontFamily)}" w:hAnsi="${escapeXmlText(fontFamily)}"/>` +
    (patch.bold ? "<w:b/><w:bCs/>" : "") +
    (patch.italic ? "<w:i/><w:iCs/>" : "") +
    `<w:sz w:val="${targetSzHalf}"/><w:szCs w:val="${targetSzHalf}"/>` +
    (patch.underline ? '<w:u w:val="single"/>' : "");
  const runPrXml = `<w:rPr>${rPrInner}</w:rPr>`;

  if (nextPPr) {
    if (/<w:pPr>[\s\S]*?<w:rPr>[\s\S]*?<\/w:rPr>/.test(nextPPr)) {
      nextPPr = nextPPr.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/, runPrXml);
    } else {
      nextPPr = nextPPr.replace("</w:pPr>", `${runPrXml}</w:pPr>`);
    }
  }

  const normalizedText = String(patch.text ?? "").replace(/\r\n/g, "\n");
  if (!normalizedText) {
    return `${openP}${nextPPr}</w:p>`;
  }

  const lines = normalizedText.split("\n");
  const runsXml = lines
    .map((line, idx) => {
      const escaped = escapeXmlText(line);
      const preserve =
        escaped !== escaped.trim() || escaped === "" ? ' xml:space="preserve"' : "";
      const textRun = `<w:r>${runPrXml}<w:t${preserve}>${escaped}</w:t></w:r>`;
      if (idx === lines.length - 1) return textRun;
      return `${textRun}<w:r>${runPrXml}<w:br/></w:r>`;
    })
    .join("");

  return `${openP}${nextPPr}${runsXml}</w:p>`;
}

/**
 * Terapkan perubahan teks & pemformatan dari editor canvas ke `word/document.xml` tanpa merusak struktur Word.
 */
export async function applyCanvasPatchesToDocxBuffer(
  docxBuf: Buffer,
  patches: CanvasParagraphPatch[]
): Promise<Buffer> {
  if (patches.length === 0) return docxBuf;

  const patchMap = new Map<number, CanvasParagraphPatch>();
  for (const p of patches) {
    if (Number.isInteger(p.paraIndex) && p.paraIndex >= 0) {
      patchMap.set(p.paraIndex, p);
    }
  }
  if (patchMap.size === 0) return docxBuf;

  const zip = await JSZip.loadAsync(docxBuf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return docxBuf;

  const docXml = await docFile.async("string");
  const bodyStart = docXml.indexOf("<w:body>");
  const bodyEnd = docXml.lastIndexOf("</w:body>");
  if (bodyStart < 0 || bodyEnd <= bodyStart) return docxBuf;

  const bodyXml = docXml.slice(bodyStart + 8, bodyEnd);

  const orderedParaSpans: ElementSpan[] = [];
  const topTables = findTopLevelElements(bodyXml, "w:tbl");
  const topParas = findTopLevelElements(bodyXml, "w:p").filter(
    (p) => !topTables.some((t) => p.start >= t.start && p.end <= t.end)
  );

  const ordered = [
    ...topTables.map((span) => ({ type: "table" as const, span })),
    ...topParas.map((span) => ({ type: "para" as const, span })),
  ].sort((a, b) => a.span.start - b.span.start);

  for (const item of ordered) {
    if (item.type === "para") {
      orderedParaSpans.push(item.span);
      continue;
    }
    const tblStart = item.span.start;
    const tblXml = item.span.xml;
    for (const trSpan of findTopLevelElements(tblXml, "w:tr")) {
      const trAbsStart = tblStart + trSpan.start;
      for (const tcSpan of findTopLevelElements(trSpan.xml, "w:tc")) {
        const tcAbsStart = trAbsStart + tcSpan.start;
        for (const pSpan of findTopLevelElements(tcSpan.xml, "w:p")) {
          orderedParaSpans.push({
            start: tcAbsStart + pSpan.start,
            end: tcAbsStart + pSpan.end,
            xml: pSpan.xml,
          });
        }
      }
    }
  }

  let updatedBody = "";
  let cursor = 0;

  for (let idx = 0; idx < orderedParaSpans.length; idx += 1) {
    const span = orderedParaSpans[idx];
    const patch = patchMap.get(idx);
    if (!patch) continue;

    updatedBody += bodyXml.slice(cursor, span.start);
    updatedBody += buildUpdatedParagraphXml(span.xml, patch);
    cursor = span.end;
  }
  updatedBody += bodyXml.slice(cursor);

  const nextDocXml =
    docXml.slice(0, bodyStart + 8) + updatedBody + docXml.slice(bodyEnd);
  zip.file("word/document.xml", nextDocXml);

  const cleanZip = new JSZip();
  for (const name of Object.keys(zip.files)) {
    const entry = zip.files[name];
    if (entry.dir || name.endsWith("/")) continue;
    cleanZip.file(name, await entry.async("nodebuffer"));
  }

  return cleanZip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
