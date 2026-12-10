import zlib from "zlib";
import JSZip from "jszip";
import {
  buildEqualGridColWidths,
  computeSurveyPhotoTargetDimensionsEmu,
  normalizeSurveyEvidenceSettings,
} from "@/lib/survey-evidence-settings";
import type { SurveyEvidenceSectionKey, SurveyEvidenceSettings } from "@/types/opname";

export const SURVEY_PROTO_BOOKMARK_NAME = "EFHA_SURVEY_EVIDENCE_PROTO";
const SURVEY_PROTO_BOOKMARK_ID = "98001";
export const SURVEY_BOQ_P1_BOOKMARK_NAME = "EFHA_SURVEY_BOQ_P1_PROTO";
const SURVEY_BOQ_P1_BOOKMARK_ID = "98002";
export const SURVEY_KML_WIDTH_EMU = 6480000; // 18 cm exact

function escapeXml(raw: string): string {
  return String(raw ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// ============================================================================
// Pure-JS PNG Prototype Generator (zero native dependencies, crisp 4:3 mockup)
// ============================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 6 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// 5x7 bitmap glyphs for crisp prototype labels without system fonts
const FONT_5X7: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "00000", "00110", "01100"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  '"': ["01010", "01010", "01010", "00000", "00000", "00000", "00000"],
  "#": ["01010", "11111", "01010", "01010", "11111", "01010", "00000"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

type Rgb = [number, number, number];

export function createProtoCanvas(w: number, h: number, bg: Rgb) {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    data[i * 4] = bg[0];
    data[i * 4 + 1] = bg[1];
    data[i * 4 + 2] = bg[2];
    data[i * 4 + 3] = 255;
  }

  const setPx = (x: number, y: number, c: Rgb) => {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (xi < 0 || xi >= w || yi < 0 || yi >= h) return;
    const idx = (yi * w + xi) * 4;
    data[idx] = c[0];
    data[idx + 1] = c[1];
    data[idx + 2] = c[2];
    data[idx + 3] = 255;
  };

  const fillRect = (x: number, y: number, rw: number, rh: number, c: Rgb) => {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(w, Math.round(x + rw));
    const y1 = Math.min(h, Math.round(y + rh));
    for (let yy = y0; yy < y1; yy += 1) {
      for (let xx = x0; xx < x1; xx += 1) {
        const idx = (yy * w + xx) * 4;
        data[idx] = c[0];
        data[idx + 1] = c[1];
        data[idx + 2] = c[2];
        data[idx + 3] = 255;
      }
    }
  };

  const strokeRect = (x: number, y: number, rw: number, rh: number, thick: number, c: Rgb) => {
    fillRect(x, y, rw, thick, c);
    fillRect(x, y + rh - thick, rw, thick, c);
    fillRect(x, y, thick, rh, c);
    fillRect(x + rw - thick, y, thick, rh, c);
  };

  const drawDashedRect = (x: number, y: number, rw: number, rh: number, c: Rgb) => {
    for (let xx = x; xx < x + rw; xx += 1) {
      if (Math.floor((xx - x) / 10) % 2 === 0) {
        fillRect(xx, y, 1, 2, c);
        fillRect(xx, y + rh - 2, 1, 2, c);
      }
    }
    for (let yy = y; yy < y + rh; yy += 1) {
      if (Math.floor((yy - y) / 10) % 2 === 0) {
        fillRect(x, yy, 2, 1, c);
        fillRect(x + rw - 2, yy, 2, 1, c);
      }
    }
  };

  const drawLine = (x0: number, y0: number, x1: number, y1: number, thick: number, c: Rgb) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const cx = x0 + (x1 - x0) * t;
      const cy = y0 + (y1 - y0) * t;
      fillRect(cx - thick / 2, cy - thick / 2, thick, thick, c);
    }
  };

  const drawCircle = (cx: number, cy: number, r: number, c: Rgb) => {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (dx * dx + dy * dy <= r * r) {
          setPx(cx + dx, cy + dy, c);
        }
      }
    }
  };

  const measureText = (text: string, scale: number) =>
    text.length * 6 * scale - (text.length > 0 ? scale : 0);

  const drawTextCentered = (text: string, centerY: number, scale: number, c: Rgb) => {
    const clean = text.toUpperCase();
    const totalW = measureText(clean, scale);
    let cursorX = Math.round((w - totalW) / 2);
    for (const ch of clean) {
      const glyph = FONT_5X7[ch] ?? FONT_5X7[" "];
      for (let gy = 0; gy < 7; gy += 1) {
        for (let gx = 0; gx < 5; gx += 1) {
          if (glyph[gy][gx] === "1") {
            fillRect(cursorX + gx * scale, centerY + gy * scale, scale, scale, c);
          }
        }
      }
      cursorX += 6 * scale;
    }
  };

  return {
    data,
    fillRect,
    strokeRect,
    drawDashedRect,
    drawLine,
    drawCircle,
    drawTextCentered,
  };
}

export function generatePrototypePhotoPng(opts: {
  sectionKey: SurveyEvidenceSectionKey;
  index: number;
  widthIn: number;
}): Buffer {
  const W = 640;
  const H = 480;

  const palettes: Record<
    SurveyEvidenceSectionKey,
    { accent: Rgb; soft: Rgb; title: string; subtitle: string }
  > = {
    lingkungan: {
      accent: [5, 150, 105],
      soft: [236, 253, 245],
      title: `FOTO EVIDENCE LINGKUNGAN #${opts.index}`,
      subtitle: "SIMULASI DOKUMENTASI KONDISI LAPANGAN",
    },
    boq: {
      accent: [37, 99, 235],
      soft: [239, 246, 255],
      title: `LAMPIRAN GAMBAR BOQ #${opts.index}`,
      subtitle: "SIMULASI SKETSA / EVIDENCE BOQ SURVEI",
    },
    otdr: {
      accent: [124, 58, 237],
      soft: [245, 243, 255],
      title: `FOTO EVIDENCE OTDR #${opts.index}`,
      subtitle: "SIMULASI TRACE / HASIL UKUR OTDR",
    },
    kml: {
      accent: [13, 148, 136],
      soft: [240, 253, 250],
      title: `PETA KML / JALUR FO #${opts.index}`,
      subtitle: "SIMULASI RUTE KABEL FIBER OPTIC",
    },
  };

  const p = palettes[opts.sectionKey];
  const cv = createProtoCanvas(W, H, [248, 250, 252]);

  // Latar lembut & bingkai teknis dashed
  cv.fillRect(16, 16, W - 32, H - 32, p.soft);
  cv.drawDashedRect(16, 16, W - 32, H - 32, [148, 163, 184]);

  // Sudut crop marks
  const cLen = 24;
  const t = 4;
  cv.fillRect(16, 16, cLen, t, p.accent);
  cv.fillRect(16, 16, t, cLen, p.accent);
  cv.fillRect(W - 16 - cLen, 16, cLen, t, p.accent);
  cv.fillRect(W - 16 - t, 16, t, cLen, p.accent);
  cv.fillRect(16, H - 16 - t, cLen, t, p.accent);
  cv.fillRect(16, H - 16 - cLen, t, cLen, p.accent);
  cv.fillRect(W - 16 - cLen, H - 16 - t, cLen, t, p.accent);
  cv.fillRect(W - 16 - t, H - 16 - cLen, t, cLen, p.accent);

  // Header badge "PROTOTYPE SIMULASI FOTO"
  cv.fillRect(175, 42, 290, 32, p.accent);
  cv.drawTextCentered("PROTOTYPE SIMULASI FOTO", 51, 2, [255, 255, 255]);

  // Ilustrasi visual per jenis section di kotak tengah
  cv.fillRect(180, 102, 280, 178, [255, 255, 255]);
  cv.strokeRect(180, 102, 280, 178, 2, [203, 213, 225]);

  if (opts.sectionKey === "lingkungan") {
    // Frame foto landscape + matahari + bukit/tiang
    cv.fillRect(206, 124, 228, 134, [241, 245, 249]);
    cv.drawCircle(246, 158, 14, [245, 158, 11]);
    cv.drawLine(212, 244, 286, 176, 6, [16, 185, 129]);
    cv.drawLine(286, 176, 354, 226, 6, [16, 185, 129]);
    cv.drawLine(332, 228, 398, 166, 6, [5, 150, 105]);
    cv.drawLine(398, 166, 430, 244, 6, [5, 150, 105]);
  } else if (opts.sectionKey === "boq") {
    // Ikon tabel/dokumen teknis
    cv.fillRect(216, 122, 208, 138, [241, 245, 249]);
    cv.fillRect(228, 134, 184, 22, p.accent);
    for (let r = 0; r < 4; r += 1) {
      cv.fillRect(228, 166 + r * 22, 42, 12, [148, 163, 184]);
      cv.fillRect(280, 166 + r * 22, 82, 12, [203, 213, 225]);
      cv.fillRect(372, 166 + r * 22, 40, 12, [148, 163, 184]);
    }
  } else if (opts.sectionKey === "otdr") {
    // Trace OTDR di layar gelap mini
    cv.fillRect(202, 122, 236, 138, [15, 23, 42]);
    for (let gx = 230; gx < 430; gx += 40) {
      cv.fillRect(gx, 126, 1, 130, [30, 41, 59]);
    }
    for (let gy = 150; gy < 255; gy += 35) {
      cv.fillRect(206, gy, 228, 1, [30, 41, 59]);
    }
    cv.drawLine(210, 152, 275, 176, 3, [56, 189, 248]);
    cv.drawLine(275, 176, 282, 146, 3, [250, 204, 21]);
    cv.drawLine(282, 146, 290, 192, 3, [56, 189, 248]);
    cv.drawLine(290, 192, 365, 212, 3, [56, 189, 248]);
    cv.drawLine(365, 212, 372, 184, 3, [250, 204, 21]);
    cv.drawLine(372, 184, 382, 242, 3, [56, 189, 248]);
    cv.drawLine(382, 242, 430, 246, 3, [56, 189, 248]);
  } else {
    // Peta grid KML & jalur rute FO
    cv.fillRect(206, 124, 228, 134, [241, 245, 249]);
    for (let gx = 235; gx < 430; gx += 45) {
      cv.fillRect(gx, 124, 1, 134, [203, 213, 225]);
    }
    for (let gy = 152; gy < 255; gy += 36) {
      cv.fillRect(206, gy, 228, 1, [203, 213, 225]);
    }
    cv.drawLine(230, 226, 290, 186, 5, p.accent);
    cv.drawLine(290, 186, 355, 202, 5, p.accent);
    cv.drawLine(355, 202, 410, 150, 5, p.accent);
    cv.drawCircle(230, 226, 9, [22, 163, 74]);
    cv.drawCircle(410, 150, 9, [220, 38, 38]);
  }

  // Teks judul & ukuran target
  cv.drawTextCentered(p.title, 306, 2, [15, 23, 42]);
  cv.drawTextCentered(p.subtitle, 336, 2, [71, 85, 105]);

  const cmVal = (opts.widthIn * 2.54).toFixed(2);
  const specText = `TARGET: ${opts.widthIn.toFixed(2)} INCI (${cmVal} CM) PROPORSIONAL`;
  cv.fillRect(96, 382, 448, 38, [255, 255, 255]);
  cv.strokeRect(96, 382, 448, 38, 1, [203, 213, 225]);
  cv.drawTextCentered(specText, 394, 2, p.accent);

  return encodeRgbaToPng(W, H, cv.data);
}

export function generateKmlPrototypeBannerPng(label: "KML PLAN" | "KML SURVEI"): Buffer {
  const W = 900;
  const H = 420;
  const isPlan = label === "KML PLAN";
  const accent: Rgb = isPlan ? [14, 116, 144] : [21, 128, 61];
  const bg: Rgb = isPlan ? [240, 249, 255] : [240, 253, 244];
  const cv = createProtoCanvas(W, H, bg);

  cv.strokeRect(2, 2, W - 4, H - 4, 3, accent);
  for (let gx = 90; gx < W; gx += 90) {
    cv.fillRect(gx, 2, 1, H - 4, [219, 234, 254]);
  }
  for (let gy = 70; gy < H; gy += 70) {
    cv.fillRect(2, gy, W - 4, 1, [219, 234, 254]);
  }

  cv.fillRect(0, 0, W, 48, accent);
  cv.drawTextCentered(`${label} (SIMULASI PROTOTYPE)`, 14, 3, [255, 255, 255]);
  cv.drawTextCentered("PETA JALUR / RUTE KABEL FIBER OPTIK", 185, 3, [30, 41, 59]);
  cv.fillRect(190, 260, 520, 44, [255, 255, 255]);
  cv.strokeRect(190, 260, 520, 44, 1, accent);
  cv.drawTextCentered("LEBAR 18 CM (TINGGI PROPORSIONAL)", 275, 2, accent);

  return encodeRgbaToPng(W, H, cv.data);
}

function pageBreakParagraphXml(): string {
  return '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr><w:br w:type="page"/></w:r></w:p>';
}

// ============================================================================
// OOXML Prototype Inject & Strip Helpers
// ============================================================================

function paragraphXml(
  text: string,
  opts?: {
    bold?: boolean;
    sizeHalfPt?: number;
    align?: "left" | "center" | "right";
    spaceAfter?: number;
    spaceBefore?: number;
    fontFamily?: string;
    pageBreakBefore?: boolean;
  }
): string {
  const pageBreak = opts?.pageBreakBefore ? "<w:pageBreakBefore/>" : "";
  const jc = opts?.align ? `<w:jc w:val="${opts.align}"/>` : "";
  const spacing = `<w:spacing w:before="${opts?.spaceBefore ?? 0}" w:after="${opts?.spaceAfter ?? 80}"/>`;
  const sz = opts?.sizeHalfPt ?? 20;
  const font = escapeXml(opts?.fontFamily ?? "Arial Narrow");
  const rPr = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${opts?.bold ? "<w:b/>" : ""}</w:rPr>`;
  return `<w:p><w:pPr>${pageBreak}${spacing}${jc}</w:pPr><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function makeTableCell(
  contentXml: string,
  widthDxa: number,
  opts?: {
    shadingFill?: string;
    vAlign?: "top" | "center";
    borderNone?: boolean;
    gridSpan?: number;
    marginSideDxa?: number;
    marginVertDxa?: number;
  }
): string {
  const span = opts?.gridSpan && opts.gridSpan > 1 ? `<w:gridSpan w:val="${opts.gridSpan}"/>` : "";
  const borders = opts?.borderNone
    ? `<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>`
    : "";
  const shd = opts?.shadingFill
    ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shadingFill}"/>`
    : "";
  const vAlign = opts?.vAlign ? `<w:vAlign w:val="${opts.vAlign}"/>` : "";
  const side = opts?.marginSideDxa ?? 100;
  const vert = opts?.marginVertDxa ?? 60;
  const margins = `<w:tcMar><w:top w:w="${vert}" w:type="dxa"/><w:left w:w="${side}" w:type="dxa"/><w:bottom w:w="${vert}" w:type="dxa"/><w:right w:w="${side}" w:type="dxa"/></w:tcMar>`;
  return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/>${span}${borders}${shd}${margins}${vAlign}</w:tcPr>${contentXml}</w:tc>`;
}

function makeTableRow(cellsXml: string, opts?: { cantSplit?: boolean; tblHeader?: boolean }): string {
  const trPrParts: string[] = [];
  if (opts?.cantSplit) trPrParts.push("<w:cantSplit/>");
  if (opts?.tblHeader) trPrParts.push("<w:tblHeader/>");
  const trPr = trPrParts.length > 0 ? `<w:trPr>${trPrParts.join("")}</w:trPr>` : "";
  return `<w:tr>${trPr}${cellsXml}</w:tr>`;
}

function makeTable(colWidths: number[], rowsXml: string[], borderless = false): string {
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);
  const gridCols = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const tblBorders = borderless
    ? `<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>`
    : `<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="E5E5E5"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="E5E5E5"/></w:tblBorders>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalWidth}" w:type="dxa"/>${tblBorders}</w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml.join("")}</w:tbl>`;
}

export interface VolumeBoqRowInput {
  code: string;
  uraian: string;
  satuan: string;
  drm: number;
  aktual: number;
}

const PROTOTYPE_SAMPLE_BOQ_ROWS: VolumeBoqRowInput[] = [
  {
    code: "OS-SM-1",
    uraian: "Penyambungan kabel optik single mode kap 1 core dengan cara fusion",
    satuan: "core",
    drm: 32,
    aktual: 20,
  },
  {
    code: "PU-S7.0-400NM",
    uraian: "Pengadaan dan Pemasangan Tiang Besi Telekomunikasi 7 Meter",
    satuan: "Unit",
    drm: 20,
    aktual: 12,
  },
  {
    code: "AC-OF-SM-ADSS-12D",
    uraian: "Pengadaan dan Pemasangan Kabel Udara Fiber Optik ADSS",
    satuan: "meter",
    drm: 2182,
    aktual: 2316,
  },
  {
    code: "ODP Solid-PB-8 AS",
    uraian: "Pengadaan dan pemasangan ODP type SOLID Kap 8 core adaptor SC/UP",
    satuan: "Bh",
    drm: 8,
    aktual: 8,
  },
];

function formatBoqQty(val: number): string {
  if (!Number.isFinite(val)) return "0";
  return val.toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

export function buildVolumeBoqTableXml(
  rows: VolumeBoqRowInput[],
  opts: { fontFamily: string; totalWidthDxa?: number; compact?: boolean }
): string {
  const totalWidthDxa = opts.totalWidthDxa ?? 9026;
  const fontFamily = opts.fontFamily;
  const compact = Boolean(opts.compact);
  const sz = compact ? 15 : 18;
  const spaceAfter = compact ? 0 : 20;
  const vertMar = compact ? 24 : 60;
  const sideMar = compact ? 55 : 75;
  const scale = totalWidthDxa / 9026;
  const widths = [450, 1480, 3296, 760, 750, 770, 760, 760].map((w) =>
    Math.round(w * scale)
  );
  widths[2] += totalWidthDxa - widths.reduce((a, b) => a + b, 0);

  const header = makeTableRow(
    [
      ["NO", widths[0], "center"],
      ["DESIGNATOR", widths[1], "center"],
      ["URAIAN PEKERJAAN", widths[2], "center"],
      ["SATUAN", widths[3], "center"],
      ["DRM", widths[4], "center"],
      ["AKTUAL", widths[5], "center"],
      ["TAMBAH", widths[6], "center"],
      ["KURANG", widths[7], "center"],
    ]
      .map(([label, w, align]) =>
        makeTableCell(
          paragraphXml(String(label), {
            bold: true,
            sizeHalfPt: sz,
            align: align as "left" | "center" | "right",
            spaceAfter,
            fontFamily,
          }),
          Number(w),
          { shadingFill: "E5E7EB", vAlign: "center", marginSideDxa: sideMar, marginVertDxa: vertMar }
        )
      )
      .join(""),
    { cantSplit: true, tblHeader: true }
  );

  const safeRows: VolumeBoqRowInput[] =
    rows.length > 0
      ? rows
      : [
          {
            code: "-",
            uraian: "Belum ada item BOQ pada LOP ini.",
            satuan: "-",
            drm: 0,
            aktual: 0,
          },
        ];

  const body = safeRows.map((row, idx) => {
    const drm = Number(row.drm || 0);
    const aktual = Number(row.aktual || 0);
    const tambah = aktual > drm ? aktual - drm : 0;
    const kurang = drm > aktual ? drm - aktual : 0;

    return makeTableRow(
      [
        [rows.length > 0 ? String(idx + 1) : "-", widths[0], "center", true],
        [row.code || "-", widths[1], "center", false],
        [row.uraian || "-", widths[2], "left", false],
        [row.satuan || "-", widths[3], "center", false],
        [rows.length > 0 ? formatBoqQty(drm) : "-", widths[4], "right", false],
        [rows.length > 0 ? formatBoqQty(aktual) : "-", widths[5], "right", false],
        [tambah > 0 ? formatBoqQty(tambah) : "-", widths[6], "right", false],
        [kurang > 0 ? formatBoqQty(kurang) : "-", widths[7], "right", false],
      ]
        .map(([val, w, align, isBold]) =>
          makeTableCell(
            paragraphXml(String(val), {
              bold: Boolean(isBold),
              sizeHalfPt: sz,
              align: align as "left" | "center" | "right",
              spaceAfter,
              fontFamily,
            }),
            Number(w),
            { vAlign: "center", marginSideDxa: sideMar, marginVertDxa: vertMar }
          )
        )
        .join(""),
      { cantSplit: true }
    );
  });

  return makeTable(widths, [header, ...body]);
}

/**
 * Sisipkan tabel BOQ pada halaman pertama BA Survei tepat di bawah baris/paragraf
 * `c. Detil BOQ: Terlampir` dan sebelum blok tanda tangan.
 */
export function insertSurveyPage1BoqTableXml(
  docXml: string,
  boqBlockXml: string
): { docXml: string; inserted: boolean } {
  const bodyStart = docXml.indexOf("<w:body>");
  const bodyEnd = docXml.lastIndexOf("</w:body>");
  if (bodyStart < 0 || bodyEnd <= bodyStart) return { docXml, inserted: false };
  const bodyXml = docXml.slice(bodyStart + 8, bodyEnd);

  // Cari tabel atau paragraf teratas yang memuat teks "Detil BOQ" atau "Kebutuhan Kabel"
  const tblRe = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g;
  let insertBodyOffset = -1;
  let m: RegExpExecArray | null;
  while ((m = tblRe.exec(bodyXml)) !== null) {
    const plain = m[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    if (/Detil\s*BOQ/i.test(plain) || /Kebutuhan\s*Kabel/i.test(plain)) {
      insertBodyOffset = m.index + m[0].length;
      break;
    }
  }

  if (insertBodyOffset < 0) {
    const pRe = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
    while ((m = pRe.exec(bodyXml)) !== null) {
      const plain = m[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      if (/Detil\s*BOQ/i.test(plain)) {
        insertBodyOffset = m.index + m[0].length;
        break;
      }
    }
  }

  if (insertBodyOffset < 0) return { docXml, inserted: false };

  // Lewati & ringkas paragraf kosong tepat setelah tabel/paragraf Detil BOQ sebelum tanda tangan
  const tailAfterAnchor = bodyXml.slice(insertBodyOffset);
  let consumedEmptyLen = 0;
  while (true) {
    const emptyPM = tailAfterAnchor
      .slice(consumedEmptyLen)
      .match(/^\s*(<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*?<\/w:p>)/);
    if (!emptyPM) break;
    const pXml = emptyPM[1];
    const hasContent = /<w:t\b|<w:drawing\b|<w:pict\b|<w:sectPr\b|<w:br\b/i.test(pXml);
    if (hasContent) break;
    consumedEmptyLen += emptyPM[0].length;
  }

  const spacerTop = '<w:p><w:pPr><w:spacing w:before="40" w:after="20"/></w:pPr></w:p>';
  const spacerBottom = '<w:p><w:pPr><w:spacing w:before="20" w:after="40"/></w:pPr></w:p>';
  const nextBodyXml =
    bodyXml.slice(0, insertBodyOffset) +
    spacerTop +
    boqBlockXml +
    spacerBottom +
    bodyXml.slice(insertBodyOffset + consumedEmptyLen);

  return {
    docXml: docXml.slice(0, bodyStart + 8) + nextBodyXml + docXml.slice(bodyEnd),
    inserted: true,
  };
}

export function buildSampleBoqTableXml(
  totalWidthDxa: number,
  fontFamily: string,
  compact = false
): string {
  return buildVolumeBoqTableXml(PROTOTYPE_SAMPLE_BOQ_ROWS, {
    fontFamily,
    totalWidthDxa,
    compact,
  });
}

function buildProtoPhotoCellXml(opts: {
  rId: string;
  fileName: string;
  emuW: number;
  emuH: number;
  align: "left" | "center" | "right";
  docPrId: number;
  caption: string;
  fontFamily: string;
  indLeftDxa?: number;
  indRightDxa?: number;
}): string {
  const hasCaption = Boolean(opts.caption.trim());
  const indXml =
    opts.indLeftDxa || opts.indRightDxa
      ? `<w:ind w:left="${opts.indLeftDxa ?? 0}" w:right="${opts.indRightDxa ?? 0}"/>`
      : "";
  const drawingPara =
    `<w:p><w:pPr><w:spacing w:before="60" w:after="${hasCaption ? 60 : 120}"/>${indXml}<w:jc w:val="${opts.align}"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">` +
    `<wp:extent cx="${opts.emuW}" cy="${opts.emuH}"/>` +
    `<wp:docPr id="${opts.docPrId}" name="Prototype Photo ${opts.docPrId}"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${opts.docPrId}" name="${escapeXml(opts.fileName)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${opts.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${opts.emuW}" cy="${opts.emuH}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;

  if (!hasCaption) return drawingPara;
  return (
    drawingPara +
    paragraphXml(opts.caption, {
      sizeHalfPt: 18,
      align: opts.align,
      spaceAfter: 80,
      fontFamily: opts.fontFamily,
    })
  );
}

export function removeBookmarkBlockFromXml(docXml: string, bookmarkName: string): string {
  const startMatch = docXml.match(
    new RegExp(`<w:bookmarkStart\\b[^>]*\\bw:name="${bookmarkName}"[^>]*\\/>`)
  );
  if (!startMatch || startMatch.index === undefined) return docXml;

  const bmIdMatch = startMatch[0].match(/\bw:id="(\d+)"/);
  const bmId = bmIdMatch?.[1];
  if (!bmId) return docXml;

  const endRe = new RegExp(`<w:bookmarkEnd\\b[^>]*\\bw:id="${bmId}"[^>]*\\/>`);
  const afterStart = docXml.slice(startMatch.index);
  const endMatch = afterStart.match(endRe);
  if (!endMatch || endMatch.index === undefined) return docXml;

  let cutStart = startMatch.index;
  let cutEnd = startMatch.index + endMatch.index + endMatch[0].length;

  const precedingCloseP = docXml.lastIndexOf("</w:p>", cutStart);
  const precedingOpenP = docXml.lastIndexOf("<w:p", cutStart);
  const precedingCloseTbl = docXml.lastIndexOf("</w:tbl>", cutStart);
  if (
    precedingOpenP > precedingCloseP &&
    precedingOpenP > precedingCloseTbl &&
    !/<w:t[\s>]|<w:drawing/.test(docXml.slice(precedingOpenP, cutStart))
  ) {
    cutStart = precedingOpenP;
  }
  const nextCloseP = docXml.indexOf("</w:p>", cutEnd);
  const nextOpenP = docXml.indexOf("<w:p", cutEnd);
  const nextSectPr = docXml.indexOf("<w:sectPr", cutEnd);
  if (
    nextCloseP >= 0 &&
    (nextOpenP < 0 || nextCloseP < nextOpenP) &&
    (nextSectPr < 0 || nextCloseP < nextSectPr) &&
    !/<w:t[\s>]|<w:drawing/.test(docXml.slice(cutEnd, nextCloseP))
  ) {
    cutEnd = nextCloseP + "</w:p>".length;
  }

  return docXml.slice(0, cutStart) + docXml.slice(cutEnd);
}

/**
 * Hapus blok prototype simulasi Evidence & BOQ Survei dari `word/document.xml` (mis. sebelum diganti evidence LOP nyata).
 */
export async function stripSurveyPrototypeFromDocxBuffer(docxBuf: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(docxBuf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return docxBuf;

  const origXml = await docFile.async("string");
  let docXml = removeBookmarkBlockFromXml(origXml, SURVEY_PROTO_BOOKMARK_NAME);
  docXml = removeBookmarkBlockFromXml(docXml, SURVEY_BOQ_P1_BOOKMARK_NAME);
  if (docXml === origXml) {
    return docxBuf;
  }

  zip.file("word/document.xml", docXml);

  // Bersihkan rels & file media prototype lama yang tidak lagi direferensikan
  const relsFile = zip.file("word/_rels/document.xml.rels");
  if (relsFile) {
    const relsXml = await relsFile.async("string");
    const protoRels = [
      ...relsXml.matchAll(
        /<Relationship\b[^>]*\bId="(rIdProtoSurvey\d+)"[^>]*\bTarget="(media\/proto_survei_[^"]+)"[^>]*\/>/g
      ),
    ];
    let updatedRels = relsXml;
    for (const m of protoRels) {
      const fullTag = m[0];
      const rId = m[1];
      const target = m[2];
      if (!docXml.includes(rId)) {
        updatedRels = updatedRels.replace(fullTag, "");
        zip.remove(`word/${target}`);
      }
    }
    zip.file("word/_rels/document.xml.rels", updatedRels);
  }

  const cleanZip = new JSZip();
  for (const name of Object.keys(zip.files)) {
    const entry = zip.files[name];
    if (entry.dir || name.endsWith("/")) continue;
    cleanZip.file(name, await entry.async("nodebuffer"));
  }
  return cleanZip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/**
 * Sisipkan atau perbarui halaman Prototype Simulasi Evidence & BOQ Survei langsung di template BA Survei `.docx`.
 */
export async function injectOrUpdateSurveyPrototypeInDocxBuffer(
  docxBuf: Buffer,
  rawSettings?: Partial<SurveyEvidenceSettings> | null
): Promise<Buffer> {
  const settings = normalizeSurveyEvidenceSettings(rawSettings);
  const baseBuf = await stripSurveyPrototypeFromDocxBuffer(docxBuf);
  if (!settings.enabled) {
    return baseBuf;
  }

  const zip = await JSZip.loadAsync(baseBuf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return baseBuf;

  let docXml = await docFile.async("string");

  // Hitung lebar area cetak dokumen agar foto & tabel proporsional terhadap margin template
  const pgSzW = Number(docXml.match(/<w:pgSz\b[^>]*\bw:w="(\d+)"/)?.[1] || 11906);
  const marL = Number(docXml.match(/<w:pgMar\b[^>]*\bw:left="(\d+)"/)?.[1] || 1440);
  const marR = Number(docXml.match(/<w:pgMar\b[^>]*\bw:right="(\d+)"/)?.[1] || 1440);
  const printableDxa = Math.max(4500, pgSzW - marL - marR);

  const existingDocPrIds = [...docXml.matchAll(/<wp:docPr\b[^>]*\bid="(\d+)"/g)].map((m) =>
    Number(m[1])
  );
  let nextDocPrId = Math.max(85000, ...existingDocPrIds) + 1;

  const {
    targetWidthEmu: targetEmuW,
    maxHeightEmu: maxEmuH,
    cellMarginSideDxa,
  } = computeSurveyPhotoTargetDimensionsEmu({
    photoWidthIn: settings.photoWidthIn,
    photoMaxHeightIn: settings.photoMaxHeightIn,
    photoCols: settings.photoCols,
    printableDxa,
  });
  const scaledH = Math.min(maxEmuH, Math.round(targetEmuW * 0.75)); // Rasio 4:3 mockup PNG
  const scaledW = scaledH < Math.round(targetEmuW * 0.75) ? Math.round(scaledH / 0.75) : targetEmuW;
  const effectiveWidthIn = Math.round((scaledW / 914400) * 100) / 100;

  const titleHalfPt = Math.max(18, Math.round(settings.titleFontSizePt * 2));
  const subtitleHalfPt = Math.max(14, Math.round(settings.subtitleFontSizePt * 2));

  const mediaItems: Array<{ rId: string; fileName: string; data: Buffer }> = [];
  let seq = 1;
  const chunks: string[] = [];

  const buildProtoPhotoGridTable = (opts: {
    key: SurveyEvidenceSectionKey;
    photoCount: number;
    captionLabel: string;
  }) => {
    const effectiveCount = Math.max(1, Math.min(9, Math.round(opts.photoCount)));
    const colWidths = buildEqualGridColWidths(printableDxa, settings.photoCols);
    const rows: string[] = [];

    for (let i = 0; i < effectiveCount; i += settings.photoCols) {
      const cells: string[] = [];
      for (let c = 0; c < settings.photoCols; c += 1) {
        const idx = i + c;
        const curColWidth = colWidths[c];
        if (idx >= effectiveCount) {
          cells.push(
            makeTableCell(
              paragraphXml("", { spaceAfter: 20, fontFamily: settings.fontFamily }),
              curColWidth,
              { borderNone: true, marginSideDxa: cellMarginSideDxa }
            )
          );
          continue;
        }
        const curSeq = seq++;
        const rId = `rIdProtoSurvey${curSeq}`;
        const fileName = `media/proto_survei_${opts.key}_${curSeq}.png`;
        mediaItems.push({
          rId,
          fileName,
          data: generatePrototypePhotoPng({
            sectionKey: opts.key,
            index: idx + 1,
            widthIn: effectiveWidthIn,
          }),
        });

        const caption = settings.includeCaption
          ? `${opts.captionLabel} #${idx + 1} (Simulasi Prototype)`
          : "";
        cells.push(
          makeTableCell(
            buildProtoPhotoCellXml({
              rId,
              fileName,
              emuW: scaledW,
              emuH: scaledH,
              align: settings.photoAlign,
              docPrId: nextDocPrId++,
              caption,
              fontFamily: settings.fontFamily,
            }),
            curColWidth,
            { vAlign: "center", borderNone: true, marginSideDxa: cellMarginSideDxa }
          )
        );
      }
      rows.push(makeTableRow(cells.join(""), { cantSplit: true }));
    }

    return makeTable(colWidths, rows, true);
  };

  const appendPhotoGridSection = (opts: {
    key: SurveyEvidenceSectionKey;
    title: string;
    subtitle: string;
    photoCount: number;
    captionLabel: string;
  }) => {
    chunks.push(pageBreakParagraphXml());
    chunks.push(
      paragraphXml(opts.title, {
        bold: true,
        sizeHalfPt: titleHalfPt,
        align: "center",
        spaceAfter: 40,
        fontFamily: settings.fontFamily,
      })
    );
    chunks.push(
      paragraphXml(opts.subtitle, {
        sizeHalfPt: subtitleHalfPt,
        align: "center",
        spaceAfter: 160,
        fontFamily: settings.fontFamily,
      })
    );
    chunks.push(buildProtoPhotoGridTable(opts));
  };

  // BOQ Halaman 1 (di bawah "c. Detil BOQ: Terlampir", di atas tanda tangan)
  let boqPlacedOnPage1 = false;
  if (settings.sections.boq.enabled && settings.includeBoqTable) {
    const boqP1Xml =
      `<w:bookmarkStart w:id="${SURVEY_BOQ_P1_BOOKMARK_ID}" w:name="${SURVEY_BOQ_P1_BOOKMARK_NAME}"/>` +
      buildSampleBoqTableXml(printableDxa, settings.fontFamily, true) +
      `<w:bookmarkEnd w:id="${SURVEY_BOQ_P1_BOOKMARK_ID}"/>`;
    const res = insertSurveyPage1BoqTableXml(docXml, boqP1Xml);
    docXml = res.docXml;
    boqPlacedOnPage1 = res.inserted;
  }

  if (settings.sections.lingkungan.enabled) {
    appendPhotoGridSection({
      key: "lingkungan",
      title: settings.sections.lingkungan.title,
      subtitle: settings.sections.lingkungan.subtitle,
      photoCount: settings.sections.lingkungan.prototypePhotoCount,
      captionLabel: "Evidence Lingkungan",
    });
  }

  if (
    settings.sections.boq.enabled &&
    (settings.includeBoqPhotos || (!boqPlacedOnPage1 && settings.includeBoqTable))
  ) {
    chunks.push(pageBreakParagraphXml());
    chunks.push(
      paragraphXml(settings.sections.boq.title, {
        bold: true,
        sizeHalfPt: titleHalfPt,
        align: "center",
        spaceAfter: 40,
        fontFamily: settings.fontFamily,
      })
    );
    chunks.push(
      paragraphXml(settings.sections.boq.subtitle, {
        sizeHalfPt: subtitleHalfPt,
        align: "center",
        spaceAfter: 160,
        fontFamily: settings.fontFamily,
      })
    );

    if (!boqPlacedOnPage1 && settings.includeBoqTable) {
      chunks.push(buildSampleBoqTableXml(printableDxa, settings.fontFamily));
    }

    if (settings.includeBoqPhotos) {
      chunks.push(
        paragraphXml("Lampiran Gambar BOQ Survei (Simulasi):", {
          bold: true,
          sizeHalfPt: subtitleHalfPt,
          spaceBefore: !boqPlacedOnPage1 && settings.includeBoqTable ? 160 : 0,
          spaceAfter: 80,
          fontFamily: settings.fontFamily,
        })
      );
      chunks.push(
        buildProtoPhotoGridTable({
          key: "boq",
          photoCount: settings.sections.boq.prototypePhotoCount,
          captionLabel: "Lampiran BOQ Survei",
        })
      );
    }
  }

  if (settings.sections.otdr.enabled) {
    appendPhotoGridSection({
      key: "otdr",
      title: settings.sections.otdr.title,
      subtitle: settings.sections.otdr.subtitle,
      photoCount: settings.sections.otdr.prototypePhotoCount,
      captionLabel: "Evidence OTDR",
    });
  }

  if (settings.sections.kml.enabled) {
    chunks.push(pageBreakParagraphXml());
    chunks.push(
      paragraphXml(settings.sections.kml.title, {
        bold: true,
        sizeHalfPt: titleHalfPt,
        align: "center",
        spaceAfter: 40,
        fontFamily: settings.fontFamily,
      })
    );
    chunks.push(
      paragraphXml(settings.sections.kml.subtitle, {
        sizeHalfPt: subtitleHalfPt,
        align: "center",
        spaceAfter: 120,
        fontFamily: settings.fontFamily,
      })
    );
    const kmlEmuW = SURVEY_KML_WIDTH_EMU;
    const kmlEmuH = Math.round((kmlEmuW * 420) / 900);
    const kmlDxa = Math.round(kmlEmuW / 635);
    const kmlOverflowDxa = Math.max(0, kmlDxa - printableDxa);
    const kmlIndLeft = kmlOverflowDxa > 0 ? -Math.min(marL, Math.round(kmlOverflowDxa / 2)) : 0;
    const kmlIndRight = kmlOverflowDxa > 0 ? -Math.min(marR, Math.round(kmlOverflowDxa / 2)) : 0;
    for (const partLabel of ["KML PLAN", "KML SURVEI"] as const) {
      const curSeq = seq++;
      const rId = `rIdProtoSurvey${curSeq}`;
      const fileName = `media/proto_survei_kml_${curSeq}.png`;
      mediaItems.push({
        rId,
        fileName,
        data: generateKmlPrototypeBannerPng(partLabel),
      });
      chunks.push(
        paragraphXml(partLabel === "KML PLAN" ? "KML Plan" : "KML Survei", {
          bold: true,
          sizeHalfPt: subtitleHalfPt,
          align: "center",
          spaceBefore: partLabel === "KML SURVEI" ? 120 : 20,
          spaceAfter: 40,
          fontFamily: settings.fontFamily,
        })
      );
      chunks.push(
        buildProtoPhotoCellXml({
          rId,
          fileName,
          emuW: kmlEmuW,
          emuH: kmlEmuH,
          align: "center",
          docPrId: nextDocPrId++,
          caption: "",
          fontFamily: settings.fontFamily,
          indLeftDxa: kmlIndLeft,
          indRightDxa: kmlIndRight,
        })
      );
    }
  }

  if (chunks.length === 0 && !boqPlacedOnPage1) {
    return baseBuf;
  }

  // Pastikan namespace XML yang dibutuhkan <w:drawing> ada di <w:document>
  docXml = docXml.replace(/<w:document\b([^>]*)>/, (_full, attrs: string) => {
    let next = attrs;
    const ensureNs = (prefix: string, uri: string) => {
      if (!new RegExp(`\\bxmlns:${prefix}=`).test(next)) {
        next += ` xmlns:${prefix}="${uri}"`;
      }
    };
    ensureNs("r", "http://schemas.openxmlformats.org/officeDocument/2006/relationships");
    ensureNs("wp", "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing");
    ensureNs("a", "http://schemas.openxmlformats.org/drawingml/2006/main");
    ensureNs("pic", "http://schemas.openxmlformats.org/drawingml/2006/picture");
    return `<w:document${next}>`;
  });

  if (chunks.length > 0) {
    const wrappedXml =
      `<w:bookmarkStart w:id="${SURVEY_PROTO_BOOKMARK_ID}" w:name="${SURVEY_PROTO_BOOKMARK_NAME}"/>` +
      chunks.join("\n") +
      `<w:bookmarkEnd w:id="${SURVEY_PROTO_BOOKMARK_ID}"/>`;

    const sectPrIdx = docXml.lastIndexOf("<w:sectPr");
    if (sectPrIdx >= 0) {
      docXml = docXml.slice(0, sectPrIdx) + wrappedXml + docXml.slice(sectPrIdx);
    } else {
      docXml = docXml.replace("</w:body>", `${wrappedXml}</w:body>`);
    }
  }
  zip.file("word/document.xml", docXml);

  if (mediaItems.length > 0) {
    const relsFile = zip.file("word/_rels/document.xml.rels");
    if (relsFile) {
      const relsXml = await relsFile.async("string");
      const newRels = mediaItems
        .map(
          (m) =>
            `<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${m.fileName}"/>`
        )
        .join("");
      zip.file(
        "word/_rels/document.xml.rels",
        relsXml.replace("</Relationships>", `${newRels}</Relationships>`)
      );
    }

    const ctFile = zip.file("[Content_Types].xml");
    if (ctFile) {
      let ctXml = await ctFile.async("string");
      if (!/<Default[^>]*Extension="png"/i.test(ctXml)) {
        ctXml = ctXml.replace(
          "</Types>",
          '<Default Extension="png" ContentType="image/png"/></Types>'
        );
        zip.file("[Content_Types].xml", ctXml);
      }
    }

    for (const m of mediaItems) {
      zip.file(`word/${m.fileName}`, m.data);
    }
  }

  const cleanZip = new JSZip();
  for (const name of Object.keys(zip.files)) {
    const entry = zip.files[name];
    if (entry.dir || name.endsWith("/")) continue;
    cleanZip.file(name, await entry.async("nodebuffer"));
  }
  return cleanZip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
