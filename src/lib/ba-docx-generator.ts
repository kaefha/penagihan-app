import fs from "fs/promises";
import path from "path";
import JSZip from "jszip";
import {
  buildEvidenceHeaderTableXml,
  buildTimUtSignatureXml,
  getBactBautGridMetrics,
  normalizeBactBautEvidenceSettings,
  normalizeBaseDocxForAppending,
  pageBreakParagraphXml,
  stripBactBautPrototypeFromDocxBuffer,
} from "@/lib/bact-baut-evidence-template";
import { resolveSafeUploadFile } from "@/lib/lop-detail-db";
import { parseSorBuffer, renderSorCardPng } from "@/lib/sor-parser";
import {
  buildEqualGridColWidths,
  computeCaptionIndentDxa,
  computeSurveyPhotoTargetDimensionsEmu,
  normalizeSurveyEvidenceSettings,
} from "@/lib/survey-evidence-settings";
import {
  buildVolumeBoqTableXml,
  insertSurveyPage1BoqTableXml,
  stripSurveyPrototypeFromDocxBuffer,
  SURVEY_KML_WIDTH_EMU,
} from "@/lib/survey-evidence-template";
import {
  readTemplatesDb,
  renderDocxFromTemplateBuffer,
  resolveTemplateFilePath,
} from "@/lib/template-db";
import type {
  AppDatabase,
  BactBautEvidenceSettings,
  CustomDocToken,
  LopBoqRow,
  LopProjectDetail,
  LopUploadedAsset,
  MasterKontrak,
  MasterLop,
  MasterPersonel,
  MasterSuratPesanan,
  SurveyEvidenceSettings,
  TemplateDocType,
} from "@/types/opname";

export type BaDocType =
  | "ba-survei"
  | "bact"
  | "baut"
  | "perizinan-pu"
  | "perizinan-desa";

interface EmbeddedPhoto {
  rId: string;
  fileName: string;
  caption: string;
  ext: "png" | "jpeg";
  mime: string;
  data: Buffer;
  emuWidth: number;
  emuHeight: number;
  groupTitle?: string;
}

const DOC_TITLES: Record<BaDocType, { title: string; subtitle: string; moduleLabel: string }> = {
  "ba-survei": {
    title: "BERITA ACARA SURVEI",
    subtitle: "Hasil Survei Lapangan, Kesiapan Jalur & Kebutuhan Material (BOQ/DRM)",
    moduleLabel: "BA Survei",
  },
  bact: {
    title: "BERITA ACARA COMMISSIONING TEST (BACT)",
    subtitle: "Hasil Pengujian Commissioning Test, OPM, OTDR & Kelayakan Jaringan",
    moduleLabel: "BA Commissioning Test",
  },
  baut: {
    title: "BERITA ACARA UJI TERIMA (BAUT)",
    subtitle: "Hasil Uji Terima Pekerjaan, Volume Aktual BOQ, ABD & Evidence Lapangan",
    moduleLabel: "BA Uji Terima",
  },
  "perizinan-pu": {
    title: "PERIZINAN PU",
    subtitle: "Surat Permohonan Izin & Kelengkapan Administrasi Pekerjaan Umum (PU)",
    moduleLabel: "Perizinan PU",
  },
  "perizinan-desa": {
    title: "PERIZINAN DESA",
    subtitle: "Surat Permohonan Izin, Berita Acara Warga & Lembar Persetujuan Desa",
    moduleLabel: "Perizinan Desa",
  },
};

function escapeXml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

const INDO_DAYS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jum'at",
  "Sabtu",
];

const INDO_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const UNITS_WORDS = [
  "",
  "Satu",
  "Dua",
  "Tiga",
  "Empat",
  "Lima",
  "Enam",
  "Tujuh",
  "Delapan",
  "Sembilan",
  "Sepuluh",
  "Sebelas",
];

function numberToIndoWords(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num === 0) return "Nol";
  if (num < 12) return UNITS_WORDS[num];
  if (num < 20) return `${UNITS_WORDS[num - 10]} Belas`;
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const rem = num % 10;
    return `${UNITS_WORDS[tens]} Puluh${rem > 0 ? ` ${UNITS_WORDS[rem]}` : ""}`;
  }
  if (num < 200) {
    const rem = num % 100;
    return `Seratus${rem > 0 ? ` ${numberToIndoWords(rem)}` : ""}`;
  }
  if (num < 1000) {
    const h = Math.floor(num / 100);
    const rem = num % 100;
    return `${UNITS_WORDS[h]} Ratus${rem > 0 ? ` ${numberToIndoWords(rem)}` : ""}`;
  }
  if (num < 2000) {
    const rem = num % 1000;
    return `Seribu${rem > 0 ? ` ${numberToIndoWords(rem)}` : ""}`;
  }
  if (num < 1_000_000) {
    const th = Math.floor(num / 1000);
    const rem = num % 1000;
    return `${numberToIndoWords(th)} Ribu${rem > 0 ? ` ${numberToIndoWords(rem)}` : ""}`;
  }
  return String(num);
}

const BUILTIN_REF_TEMPLATE_PATHS: Partial<Record<BaDocType, string>> = {
  "ba-survei": path.join(process.cwd(), "01 Referensi-Dokumen", "BA Survei.docx"),
  bact: path.join(process.cwd(), "01 Referensi-Dokumen", "LACT.docx"),
  baut: path.join(process.cwd(), "01 Referensi-Dokumen", "BAUT.docx"),
  "perizinan-pu": path.join(process.cwd(), "01 Referensi-Dokumen", "Perizinan PU.docx"),
  "perizinan-desa": path.join(process.cwd(), "01 Referensi-Dokumen", "Perizinan Desa.docx"),
};

function formatDateIndo(raw?: string): string {
  if (!raw) {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  }
  const parsed = new Date(`${raw.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function readImageDimensions(buf: Buffer, mimeType: string, name: string): {
  ext: "png" | "jpeg";
  mime: string;
  width: number;
  height: number;
} | null {
  const lower = name.toLowerCase();
  const isPng =
    mimeType === "image/png" ||
    lower.endsWith(".png") ||
    (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47);
  if (isPng && buf.length >= 24) {
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    if (w > 0 && h > 0) {
      return { ext: "png", mime: "image/png", width: w, height: h };
    }
  }

  const isJpeg =
    mimeType === "image/jpeg" ||
    mimeType === "image/jpg" ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8);
  if (isJpeg) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        const h = buf.readUInt16BE(offset + 5);
        const w = buf.readUInt16BE(offset + 7);
        if (w > 0 && h > 0) {
          return { ext: "jpeg", mime: "image/jpeg", width: w, height: h };
        }
        break;
      }
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
        offset += 2;
      } else {
        const len = buf.readUInt16BE(offset + 2);
        if (len < 2) break;
        offset += 2 + len;
      }
    }
    return { ext: "jpeg", mime: "image/jpeg", width: 1200, height: 900 };
  }

  return null;
}

const SURVEY_PHOTO_TARGET_WIDTH_EMU = 4114800; // 4.5 inci (11.43 cm)
const SURVEY_PHOTO_MAX_HEIGHT_EMU = 7600000; // batas tinggi halaman A4 agar proporsi ekstrem tetap muat

function scaleImageToEmu(
  width: number,
  height: number,
  maxW = 2650000,
  maxH = 2150000
): { emuWidth: number; emuHeight: number } {
  const ratio = Math.min(maxW / width, maxH / height, 100);
  return {
    emuWidth: Math.max(400000, Math.round(width * ratio)),
    emuHeight: Math.max(300000, Math.round(height * ratio)),
  };
}

function scaleImageToTargetWidth(
  width: number,
  height: number,
  targetW = SURVEY_PHOTO_TARGET_WIDTH_EMU,
  maxH = SURVEY_PHOTO_MAX_HEIGHT_EMU
): { emuWidth: number; emuHeight: number } {
  let ratio = targetW / width;
  let emuW = Math.round(width * ratio);
  let emuH = Math.round(height * ratio);
  if (emuH > maxH) {
    ratio = maxH / height;
    emuW = Math.round(width * ratio);
    emuH = Math.round(height * ratio);
  }
  return {
    emuWidth: Math.max(400000, emuW),
    emuHeight: Math.max(300000, emuH),
  };
}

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
    colorHex?: string;
    indLeftDxa?: number;
    indRightDxa?: number;
  }
): string {
  const pageBreak = opts?.pageBreakBefore ? "<w:pageBreakBefore/>" : "";
  const jc = opts?.align ? `<w:jc w:val="${opts.align}"/>` : "";
  const spacing = `<w:spacing w:before="${opts?.spaceBefore ?? 0}" w:after="${opts?.spaceAfter ?? 80}"/>`;
  const ind =
    opts?.indLeftDxa || opts?.indRightDxa
      ? `<w:ind w:left="${opts.indLeftDxa ?? 0}" w:right="${opts.indRightDxa ?? 0}"/>`
      : "";
  const sz = opts?.sizeHalfPt ?? 20;
  const font = opts?.fontFamily ?? "Arial";
  const color = opts?.colorHex ? `<w:color w:val="${opts.colorHex}"/>` : "";
  const rPr = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${color}${opts?.bold ? "<w:b/>" : ""}</w:rPr>`;
  return `<w:p><w:pPr>${pageBreak}${spacing}${ind}${jc}</w:pPr><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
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
  const margins = `<w:tcMar><w:top w:w="65" w:type="dxa"/><w:left w:w="${side}" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:right w:w="${side}" w:type="dxa"/></w:tcMar>`;
  return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/>${span}${borders}${shd}${margins}${vAlign}</w:tcPr>${contentXml}</w:tc>`;
}

function makeTableRow(
  cellsXml: string,
  opts?: { cantSplit?: boolean; tblHeader?: boolean }
): string {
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
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalWidth}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${tblBorders}</w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml.join("")}</w:tbl>`;
}

async function loadSectionMedia(opts: {
  lopId: string;
  assets: LopUploadedAsset[];
  fallbackBucket: string;
  captionPrefix: string;
  rIdState: { nextSeq: number };
  maxW: number;
  maxH: number;
  scaleMode?: "contain" | "targetWidth";
  includeCaption?: boolean;
  maxImages?: number;
}): Promise<{ photos: EmbeddedPhoto[]; nonImageNames: string[] }> {
  const photos: EmbeddedPhoto[] = [];
  const nonImageNames: string[] = [];
  const limit = opts.maxImages ?? 24;

  for (let i = 0; i < opts.assets.length; i += 1) {
    const asset = opts.assets[i];
    const bucket = extractBucketFromAssetUrl(asset.url, opts.fallbackBucket);
    const resolvedPath = resolveSafeUploadFile(opts.lopId, bucket, asset.fileName);
    if (!resolvedPath) continue;

    try {
      const buf = await fs.readFile(resolvedPath);
      const dim = readImageDimensions(buf, asset.mimeType, asset.originalName);
      if (!dim) {
        nonImageNames.push(asset.originalName || asset.fileName);
        continue;
      }
      if (photos.length >= limit) continue;
      const scaled =
        opts.scaleMode === "targetWidth"
          ? scaleImageToTargetWidth(dim.width, dim.height, opts.maxW, opts.maxH)
          : scaleImageToEmu(dim.width, dim.height, opts.maxW, opts.maxH);
      const seq = opts.rIdState.nextSeq++;
      const caption = opts.includeCaption
        ? asset.caption && asset.caption.trim() && asset.caption.trim() !== asset.originalName
          ? `${opts.captionPrefix} #${i + 1}: ${asset.caption.trim()}`
          : `${opts.captionPrefix} #${i + 1}: ${asset.originalName}`
        : "";

      photos.push({
        rId: `rIdSurveyImg${seq}`,
        fileName: `media/survey_img_${seq}.${dim.ext === "png" ? "png" : "jpeg"}`,
        caption,
        ext: dim.ext,
        mime: dim.mime,
        data: buf,
        emuWidth: scaled.emuWidth,
        emuHeight: scaled.emuHeight,
      });
    } catch {
      // Lewati berkas yang tidak ditemukan atau tidak terbaca
    }
  }

  return { photos, nonImageNames };
}

function buildPhotoCellContentXml(
  photo: EmbeddedPhoto,
  docPrId: number,
  fontFamily: string,
  align: "left" | "center" | "right" = "center",
  indent?: { leftDxa?: number; rightDxa?: number },
  containerWidthDxa?: number
): string {
  const hasCaption = Boolean(photo.caption && photo.caption.trim());
  const indXml =
    indent?.leftDxa || indent?.rightDxa
      ? `<w:ind w:left="${indent.leftDxa ?? 0}" w:right="${indent.rightDxa ?? 0}"/>`
      : "";
  const drawingPara =
    `<w:p><w:pPr><w:spacing w:before="60" w:after="${hasCaption ? 60 : 140}"/>${indXml}<w:jc w:val="${align}"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">` +
    `<wp:extent cx="${photo.emuWidth}" cy="${photo.emuHeight}"/>` +
    `<wp:docPr id="${docPrId}" name="Survey Photo ${docPrId}"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(photo.fileName)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${photo.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${photo.emuWidth}" cy="${photo.emuHeight}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;

  if (!hasCaption) return drawingPara;

  const captionIndent =
    containerWidthDxa && containerWidthDxa > 0
      ? computeCaptionIndentDxa(containerWidthDxa, photo.emuWidth, align)
      : { leftDxa: 0, rightDxa: 0 };

  return (
    drawingPara +
    paragraphXml(photo.caption, {
      sizeHalfPt: 18,
      align,
      spaceAfter: 80,
      fontFamily,
      indLeftDxa: captionIndent.leftDxa,
      indRightDxa: captionIndent.rightDxa,
    })
  );
}

function buildPhotoGridTableXml(opts: {
  photos: EmbeddedPhoto[];
  cols: 1 | 2 | 3;
  totalWidthDxa: number;
  fontFamily: string;
  docPrState: { nextId: number };
  borderless?: boolean;
  align?: "left" | "center" | "right";
  marginSideDxa?: number;
}): string {
  const colWidths = buildEqualGridColWidths(opts.totalWidthDxa, opts.cols);
  const sideMargin = opts.marginSideDxa ?? (opts.cols >= 3 ? 45 : opts.cols === 2 ? 70 : 100);
  const rows: string[] = [];

  for (let i = 0; i < opts.photos.length; i += opts.cols) {
    const cells: string[] = [];
    for (let c = 0; c < opts.cols; c += 1) {
      const photo = opts.photos[i + c];
      const curColWidth = colWidths[c];
      if (!photo) {
        cells.push(
          makeTableCell(
            paragraphXml("", { spaceAfter: 20, fontFamily: opts.fontFamily }),
            curColWidth,
            {
              borderNone: opts.borderless,
              marginSideDxa: sideMargin,
            }
          )
        );
      } else {
        const curDocPrId = opts.docPrState.nextId++;
        cells.push(
          makeTableCell(
            buildPhotoCellContentXml(
              photo,
              curDocPrId,
              opts.fontFamily,
              opts.align ?? "center",
              undefined,
              Math.max(400, curColWidth - sideMargin * 2)
            ),
            curColWidth,
            {
              vAlign: "center",
              borderNone: opts.borderless,
              marginSideDxa: sideMargin,
            }
          )
        );
      }
    }
    rows.push(makeTableRow(cells.join(""), { cantSplit: true }));
  }

  return makeTable(colWidths, rows, opts.borderless);
}

function buildFileListTableXml(
  fileNames: string[],
  fontFamily: string,
  totalWidthDxa = 9026
): string {
  const noWidth = 700;
  const nameWidth = totalWidthDxa - noWidth;
  const header = makeTableRow(
    makeTableCell(
      paragraphXml("No", { bold: true, sizeHalfPt: 18, align: "center", spaceAfter: 20, fontFamily }),
      noWidth,
      { shadingFill: "F3F4F6" }
    ) +
      makeTableCell(
        paragraphXml("Nama Berkas Lampiran", { bold: true, sizeHalfPt: 18, spaceAfter: 20, fontFamily }),
        nameWidth,
        { shadingFill: "F3F4F6" }
      ),
    { cantSplit: true, tblHeader: true }
  );

  const bodyRows = fileNames.map((name, idx) =>
    makeTableRow(
      makeTableCell(
        paragraphXml(String(idx + 1), { sizeHalfPt: 18, align: "center", spaceAfter: 20, fontFamily }),
        noWidth
      ) +
        makeTableCell(paragraphXml(name, { sizeHalfPt: 18, spaceAfter: 20, fontFamily }), nameWidth),
      { cantSplit: true }
    )
  );

  return makeTable([noWidth, nameWidth], [header, ...bodyRows]);
}

function buildSurveyBoqTableXml(
  rows: LopBoqRow[],
  fontFamily: string,
  totalWidthDxa = 9026,
  compact = false
): string {
  return buildVolumeBoqTableXml(rows, { fontFamily, totalWidthDxa, compact });
}

function buildEmptyEvidencePlaceholderXml(
  sectionTitle: string,
  fontFamily: string,
  totalWidthDxa: number
): string {
  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${totalWidthDxa}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="dashed" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:left w:val="dashed" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:bottom w:val="dashed" w:sz="6" w:space="0" w:color="CBD5E1"/>
        <w:right w:val="dashed" w:sz="6" w:space="0" w:color="CBD5E1"/>
      </w:tblBorders>
      <w:tblCellMar>
        <w:top w:w="900" w:type="dxa"/>
        <w:left w:w="240" w:type="dxa"/>
        <w:bottom w:w="900" w:type="dxa"/>
        <w:right w:w="240" w:type="dxa"/>
      </w:tblCellMar>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="${totalWidthDxa}"/></w:tblGrid>
    <w:tr>
      <w:tc>
        <w:tcPr>
          <w:tcW w:w="${totalWidthDxa}" w:type="dxa"/>
          <w:shd w:val="clear" w:color="auto" w:fill="F8FAFC"/>
        </w:tcPr>
        ${paragraphXml(`Belum ada evidence pada bagian ${sectionTitle}.`, {
          bold: true,
          sizeHalfPt: 20,
          align: "center",
          spaceAfter: 60,
          fontFamily,
          colorHex: "64748B",
        })}
        ${paragraphXml("Upload foto atau berkas pada detail LOP untuk mengisi halaman ini secara otomatis.", {
          sizeHalfPt: 18,
          align: "center",
          spaceAfter: 0,
          fontFamily,
          colorHex: "94A3B8",
        })}
      </w:tc>
    </w:tr>
  </w:tbl>`;
}

export async function appendSurveyAppendicesToDocxBuffer({
  baseDocxBuf,
  lopId,
  detail,
  includeBoq,
  includeEvidence,
  surveyEvidence,
}: {
  baseDocxBuf: Buffer;
  lopId: string;
  detail: LopProjectDetail;
  includeBoq: boolean;
  includeEvidence: boolean;
  surveyEvidence?: Partial<SurveyEvidenceSettings> | null;
}): Promise<Buffer> {
  const cleanBaseBuf = await stripSurveyPrototypeFromDocxBuffer(baseDocxBuf);
  const cfg = normalizeSurveyEvidenceSettings(surveyEvidence);
  if (!cfg.enabled) {
    return cleanBaseBuf;
  }

  const zip = await JSZip.loadAsync(cleanBaseBuf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return cleanBaseBuf;

  let docXml = normalizeBaseDocxForAppending(await docFile.async("string"), "bact");
  const pgSzW = Number(docXml.match(/<w:pgSz\b[^>]*\bw:w="(\d+)"/)?.[1] || 11906);
  const marL = Number(docXml.match(/<w:pgMar\b[^>]*\bw:left="(\d+)"/)?.[1] || 1440);
  const marR = Number(docXml.match(/<w:pgMar\b[^>]*\bw:right="(\d+)"/)?.[1] || 1440);
  const printableDxa = Math.max(4500, pgSzW - marL - marR);

  const {
    targetWidthEmu: targetPhotoW,
    maxHeightEmu: targetPhotoMaxH,
    cellMarginSideDxa,
  } = computeSurveyPhotoTargetDimensionsEmu({
    photoWidthIn: cfg.photoWidthIn,
    photoMaxHeightIn: cfg.photoMaxHeightIn,
    photoCols: cfg.photoCols,
    printableDxa,
  });

  const fontFamily = cfg.fontFamily;
  const titleHalfPt = Math.max(18, Math.round(cfg.titleFontSizePt * 2));
  const subtitleHalfPt = Math.max(14, Math.round(cfg.subtitleFontSizePt * 2));
  const existingDocPrIds = [...docXml.matchAll(/<wp:docPr\b[^>]*\bid="(\d+)"/g)].map((m) =>
    Number(m[1])
  );
  const docPrState = { nextId: Math.max(100001, ...existingDocPrIds) + 1 };
  const rIdState = { nextSeq: 1 };
  const allPhotos: EmbeddedPhoto[] = [];
  const sectionChunks: string[] = [];

  const appendEvidenceSectionPage = async (opts: {
    title: string;
    subtitle: string;
    assets: LopUploadedAsset[];
    fallbackBucket: string;
    captionPrefix: string;
    cols: 1 | 2 | 3;
    maxW: number;
    maxH: number;
  }) => {
    const loaded =
      opts.assets.length > 0
        ? await loadSectionMedia({
            lopId,
            assets: opts.assets,
            fallbackBucket: opts.fallbackBucket,
            captionPrefix: opts.captionPrefix,
            rIdState,
            maxW: opts.maxW,
            maxH: opts.maxH,
            scaleMode: "targetWidth",
            includeCaption: cfg.includeCaption,
            maxImages: 36,
          })
        : { photos: [], nonImageNames: [] };

    sectionChunks.push(pageBreakParagraphXml());
    sectionChunks.push(
      paragraphXml(opts.title, {
        bold: true,
        sizeHalfPt: titleHalfPt,
        align: "center",
        spaceAfter: 40,
        fontFamily,
      })
    );
    sectionChunks.push(
      paragraphXml(opts.subtitle, {
        sizeHalfPt: subtitleHalfPt,
        align: "center",
        spaceAfter: 160,
        fontFamily,
      })
    );

    if (loaded.photos.length === 0 && loaded.nonImageNames.length === 0) {
      sectionChunks.push(buildEmptyEvidencePlaceholderXml(opts.title, fontFamily, printableDxa));
      return;
    }

    if (loaded.photos.length > 0) {
      allPhotos.push(...loaded.photos);
      sectionChunks.push(
        buildPhotoGridTableXml({
          photos: loaded.photos,
          cols: opts.cols,
          totalWidthDxa: printableDxa,
          fontFamily,
          docPrState,
          borderless: true,
          align: cfg.photoAlign,
          marginSideDxa: cellMarginSideDxa,
        })
      );
    }

    if (loaded.nonImageNames.length > 0) {
      sectionChunks.push(
        paragraphXml("Daftar Berkas Pendukung:", {
          bold: true,
          sizeHalfPt: subtitleHalfPt,
          spaceBefore: loaded.photos.length > 0 ? 140 : 0,
          spaceAfter: 60,
          fontFamily,
        })
      );
      sectionChunks.push(buildFileListTableXml(loaded.nonImageNames, fontFamily, printableDxa));
    }
  };

  // Sisipkan tabel BOQ pada halaman 1 BA Survei (di bawah "c. Detil BOQ: Terlampir", di atas TTD)
  let boqPlacedOnPage1 = false;
  if (includeBoq && cfg.sections.boq.enabled && cfg.includeBoqTable) {
    const boqP1Table = buildSurveyBoqTableXml(
      detail.boqRows,
      fontFamily,
      printableDxa,
      true
    );
    const p1Res = insertSurveyPage1BoqTableXml(docXml, boqP1Table);
    docXml = p1Res.docXml;
    boqPlacedOnPage1 = p1Res.inserted;
  }

  // Halaman tersendiri 1: Evidence Lingkungan
  if (includeEvidence && cfg.sections.lingkungan.enabled) {
    await appendEvidenceSectionPage({
      title: cfg.sections.lingkungan.title,
      subtitle: cfg.sections.lingkungan.subtitle,
      assets: detail.surveiLingkunganFiles,
      fallbackBucket: "survei-lingkungan",
      captionPrefix: "Evidence Lingkungan",
      cols: cfg.photoCols,
      maxW: targetPhotoW,
      maxH: targetPhotoMaxH,
    });
  }

  // Halaman tersendiri 2: Lampiran BOQ Survei (hanya bila belum muat di halaman 1 atau ada lampiran foto BOQ)
  if (
    includeBoq &&
    cfg.sections.boq.enabled &&
    (cfg.includeBoqPhotos || (!boqPlacedOnPage1 && cfg.includeBoqTable))
  ) {
    const boqMedia =
      cfg.includeBoqPhotos && detail.boqAttachments.length > 0
        ? await loadSectionMedia({
            lopId,
            assets: detail.boqAttachments,
            fallbackBucket: "boq",
            captionPrefix: "Lampiran BOQ",
            rIdState,
            maxW: targetPhotoW,
            maxH: targetPhotoMaxH,
            scaleMode: "targetWidth",
            includeCaption: cfg.includeCaption,
          })
        : { photos: [], nonImageNames: [] };

    const needSeparateBoqPage =
      !boqPlacedOnPage1 || boqMedia.photos.length > 0 || boqMedia.nonImageNames.length > 0;

    if (needSeparateBoqPage) {
      const hasBoqTableRows = !boqPlacedOnPage1 && cfg.includeBoqTable && detail.boqRows.length > 0;
      sectionChunks.push(pageBreakParagraphXml());
      sectionChunks.push(
        paragraphXml(cfg.sections.boq.title, {
          bold: true,
          sizeHalfPt: titleHalfPt,
          align: "center",
          spaceAfter: 40,
          fontFamily,
        })
      );
      sectionChunks.push(
        paragraphXml(cfg.sections.boq.subtitle, {
          sizeHalfPt: subtitleHalfPt,
          align: "center",
          spaceAfter: 160,
          fontFamily,
        })
      );

      if (!boqPlacedOnPage1 && cfg.includeBoqTable) {
        sectionChunks.push(buildSurveyBoqTableXml(detail.boqRows, fontFamily, printableDxa));
      }

      if (boqMedia.photos.length > 0) {
        allPhotos.push(...boqMedia.photos);
        sectionChunks.push(
          paragraphXml("Lampiran Gambar BOQ Survei:", {
            bold: true,
            sizeHalfPt: subtitleHalfPt,
            spaceBefore: hasBoqTableRows ? 160 : 0,
            spaceAfter: 80,
            fontFamily,
          })
        );
        sectionChunks.push(
          buildPhotoGridTableXml({
            photos: boqMedia.photos,
            cols: cfg.photoCols,
            totalWidthDxa: printableDxa,
            fontFamily,
            docPrState,
            borderless: true,
            align: cfg.photoAlign,
            marginSideDxa: cellMarginSideDxa,
          })
        );
      }

      if (boqMedia.nonImageNames.length > 0) {
        sectionChunks.push(
          paragraphXml("Berkas Lampiran BOQ:", {
            bold: true,
            sizeHalfPt: subtitleHalfPt,
            spaceBefore: 140,
            spaceAfter: 60,
            fontFamily,
          })
        );
        sectionChunks.push(buildFileListTableXml(boqMedia.nonImageNames, fontFamily, printableDxa));
      }
    }
  }

  // Halaman tersendiri 3: Evidence OTDR
  if (includeEvidence && cfg.sections.otdr.enabled) {
    await appendEvidenceSectionPage({
      title: cfg.sections.otdr.title,
      subtitle: cfg.sections.otdr.subtitle,
      assets: detail.otdrFiles,
      fallbackBucket: "otdr",
      captionPrefix: "OTDR",
      cols: cfg.photoCols,
      maxW: targetPhotoW,
      maxH: targetPhotoMaxH,
    });
  }

  // Halaman tersendiri 4: Evidence KML / Jalur FO (Plan atas & Survei bawah, lebar 18 cm proporsional)
  if (includeEvidence && cfg.sections.kml.enabled) {
    const kmlMaxH = 13500000; // Tinggi menyesuaikan proporsional untuk lebar 18 cm
    const kmlPlanLoaded =
      (detail.kmlPlanFiles?.length ?? 0) > 0
        ? await loadSectionMedia({
            lopId,
            assets: detail.kmlPlanFiles ?? [],
            fallbackBucket: "kml-plan",
            captionPrefix: "KML Plan",
            rIdState,
            maxW: SURVEY_KML_WIDTH_EMU,
            maxH: kmlMaxH,
            scaleMode: "targetWidth",
            includeCaption: false,
            maxImages: 10,
          })
        : { photos: [], nonImageNames: [] };

    const kmlSurveiLoaded =
      detail.kmlFiles.length > 0
        ? await loadSectionMedia({
            lopId,
            assets: detail.kmlFiles,
            fallbackBucket: "kml",
            captionPrefix: "KML Survei",
            rIdState,
            maxW: SURVEY_KML_WIDTH_EMU,
            maxH: kmlMaxH,
            scaleMode: "targetWidth",
            includeCaption: false,
            maxImages: 10,
          })
        : { photos: [], nonImageNames: [] };

    sectionChunks.push(pageBreakParagraphXml());
    sectionChunks.push(
      paragraphXml(cfg.sections.kml.title, {
        bold: true,
        sizeHalfPt: titleHalfPt,
        align: "center",
        spaceAfter: 40,
        fontFamily,
      })
    );
    sectionChunks.push(
      paragraphXml(cfg.sections.kml.subtitle, {
        sizeHalfPt: subtitleHalfPt,
        align: "center",
        spaceAfter: 100,
        fontFamily,
      })
    );

    const renderKmlPart = (
      partTitle: string,
      loaded: { photos: EmbeddedPhoto[]; nonImageNames: string[] },
      spaceBeforeTitle: number
    ) => {
      sectionChunks.push(
        paragraphXml(partTitle, {
          bold: true,
          sizeHalfPt: subtitleHalfPt,
          align: "center",
          spaceBefore: spaceBeforeTitle,
          spaceAfter: 40,
          fontFamily,
        })
      );
      if (loaded.photos.length === 0 && loaded.nonImageNames.length === 0) {
        sectionChunks.push(buildEmptyEvidencePlaceholderXml(partTitle, fontFamily, printableDxa));
        return;
      }
      if (loaded.photos.length > 0) {
        allPhotos.push(...loaded.photos);
        for (const photo of loaded.photos) {
          const photoDxa = Math.round(photo.emuWidth / 635);
          const overflowDxa = Math.max(0, photoDxa - printableDxa);
          const indLeft = overflowDxa > 0 ? -Math.min(marL, Math.round(overflowDxa / 2)) : 0;
          const indRight = overflowDxa > 0 ? -Math.min(marR, Math.round(overflowDxa / 2)) : 0;
          sectionChunks.push(
            buildPhotoCellContentXml(photo, docPrState.nextId++, fontFamily, "center", {
              leftDxa: indLeft,
              rightDxa: indRight,
            })
          );
        }
      }
      if (loaded.nonImageNames.length > 0) {
        sectionChunks.push(
          buildFileListTableXml(loaded.nonImageNames, fontFamily, printableDxa)
        );
      }
    };

    renderKmlPart("KML Plan", kmlPlanLoaded, 20);
    renderKmlPart("KML Survei", kmlSurveiLoaded, 120);
  }

  if (sectionChunks.length === 0 && !boqPlacedOnPage1) {
    return cleanBaseBuf;
  }

  docXml = docXml.replace(/<w:document\b([^>]*)>/, (_full, attrs: string) => {
    let updatedAttrs = attrs;
    const ensureNs = (prefix: string, uri: string) => {
      if (!new RegExp(`\\bxmlns:${prefix}=`).test(updatedAttrs)) {
        updatedAttrs += ` xmlns:${prefix}="${uri}"`;
      }
    };
    ensureNs("r", "http://schemas.openxmlformats.org/officeDocument/2006/relationships");
    ensureNs("wp", "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing");
    ensureNs("a", "http://schemas.openxmlformats.org/drawingml/2006/main");
    ensureNs("pic", "http://schemas.openxmlformats.org/drawingml/2006/picture");
    return `<w:document${updatedAttrs}>`;
  });

  const sectPrIdx = docXml.lastIndexOf("<w:sectPr");
  const injectedXml = sectionChunks.join("\n");
  if (sectPrIdx >= 0) {
    docXml = docXml.slice(0, sectPrIdx) + injectedXml + docXml.slice(sectPrIdx);
  } else {
    docXml = docXml.replace("</w:body>", `${injectedXml}</w:body>`);
  }
  zip.file("word/document.xml", docXml);

  if (allPhotos.length > 0) {
    const relsFile = zip.file("word/_rels/document.xml.rels");
    if (relsFile) {
      const relsXml = await relsFile.async("string");
      const newRels = allPhotos
        .map(
          (img) =>
            `<Relationship Id="${img.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${img.fileName}"/>`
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
      const neededDefaults: Array<[string, string]> = [
        ["png", "image/png"],
        ["jpeg", "image/jpeg"],
        ["jpg", "image/jpeg"],
      ];
      for (const [ext, contentType] of neededDefaults) {
        if (!new RegExp(`<Default[^>]*Extension="${ext}"`, "i").test(ctXml)) {
          ctXml = ctXml.replace(
            "</Types>",
            `<Default Extension="${ext}" ContentType="${contentType}"/></Types>`
          );
        }
      }
      zip.file("[Content_Types].xml", ctXml);
    }

    for (const img of allPhotos) {
      zip.file(`word/${img.fileName}`, img.data);
    }
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

function resolveEvidenceHeaderRows(opts: {
  sectionKey: string;
  detail: LopProjectDetail;
  lop?: MasterLop;
  sp?: MasterSuratPesanan | null;
  kontrak?: MasterKontrak | null;
}): Array<{ label: string; value: string }> {
  const { sectionKey, detail, lop, sp, kontrak } = opts;
  const tifDefaults: Array<{ label: string; value: string }> = [
    { label: "Proyek", value: sp?.pekerjaan || "-" },
    {
      label: "Kontrak",
      value: kontrak
        ? `${kontrak.noKhs}${kontrak.tanggal ? `, Tanggal ${kontrak.tanggal}` : ""}`
        : "-",
    },
    {
      label: "No. Surat Pesanan",
      value: sp ? `${sp.noSp}${sp.tanggalSp ? `, Tanggal ${sp.tanggalSp}` : ""}` : "-",
    },
    { label: "Branch", value: lop?.area || "-" },
    { label: "Lokasi", value: lop?.name || "-" },
    { label: "Pelaksana", value: lop?.pelaksana || "PT Mitra Akses Insani" },
  ];

  const sectionCfg = detail.evidenceSectionHeaders?.[sectionKey];
  const infoCfg = detail.infoEvidenceHeader;
  const activeCfg =
    sectionCfg && sectionCfg.useInfoEvidence === false ? sectionCfg : infoCfg;

  if (!activeCfg) return tifDefaults;

  const baseRows =
    activeCfg.mode === "custom" && activeCfg.customRows.length > 0
      ? activeCfg.customRows.map((r) => ({ label: r.label, value: r.value || "-" }))
      : tifDefaults;

  const extraRows = (activeCfg.extraFields ?? [])
    .filter((f) => f.label.trim() || f.value.trim())
    .map((f) => ({ label: f.label.trim() || "-", value: f.value.trim() || "-" }));

  return [...baseRows, ...extraRows];
}

/**
 * Tempelkan halaman-halaman evidence terpisah ke buffer `.docx` template BACT / BAUT.
 * Setiap kelompok evidence berada di halaman tersendiri dengan header & grid 4x3 (maks 12) atau 3x3 (maks 9).
 */
export async function appendBactBautAppendicesToDocxBuffer({
  baseDocxBuf,
  docType,
  lopId,
  detail,
  includeEvidence,
  lop,
  sp,
  kontrak,
  tokenMap,
  bactBautEvidence,
}: {
  baseDocxBuf: Buffer;
  docType: "bact" | "baut";
  lopId: string;
  detail: LopProjectDetail;
  includeEvidence: boolean;
  lop?: MasterLop;
  sp?: MasterSuratPesanan | null;
  kontrak?: MasterKontrak | null;
  tokenMap?: Record<string, string>;
  bactBautEvidence?: Partial<BactBautEvidenceSettings> | null;
}): Promise<Buffer> {
  const cleanProtoBuf = await stripBactBautPrototypeFromDocxBuffer(baseDocxBuf);
  const zip = await JSZip.loadAsync(cleanProtoBuf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return cleanProtoBuf;

  let docXml = normalizeBaseDocxForAppending(await docFile.async("string"), docType);
  if (!includeEvidence) {
    zip.file("word/document.xml", docXml);
    return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  }

  const bbSettings = normalizeBactBautEvidenceSettings(bactBautEvidence);
  const pgSzW = Number(docXml.match(/<w:pgSz\b[^>]*\bw:w="(\d+)"/)?.[1] || 11906);
  const marL = Number(docXml.match(/<w:pgMar\b[^>]*\bw:left="(\d+)"/)?.[1] || 992);
  const marR = Number(docXml.match(/<w:pgMar\b[^>]*\bw:right="(\d+)"/)?.[1] || 992);
  const printableDxa = Math.max(4500, pgSzW - marL - marR);

  const metrics = getBactBautGridMetrics(bbSettings.gridPreset);
  const {
    targetWidthEmu: targetPhotoW,
    maxHeightEmu: targetPhotoMaxH,
    cellMarginSideDxa,
  } = computeSurveyPhotoTargetDimensionsEmu({
    photoWidthIn: metrics.photoWidthIn,
    photoMaxHeightIn: metrics.photoMaxHeightIn,
    photoCols: 3,
    printableDxa,
  });

  const existingDocPrIds = [...docXml.matchAll(/<wp:docPr\b[^>]*\bid="(\d+)"/g)].map((m) =>
    Number(m[1])
  );
  const docPrState = { nextId: Math.max(100001, ...existingDocPrIds) + 1 };
  const rIdState = { nextSeq: 100 };
  const allPhotos: EmbeddedPhoto[] = [];
  const sectionChunks: string[] = [];
  const fontFamily = bbSettings.fontFamily;
  const PHOTOS_PER_PAGE = metrics.perPage; // 12 (4x3) atau 9 (3x3) per halaman

  const pushPageHeader = (title: string, sectionKey: string, subLabel?: string) => {
    sectionChunks.push(pageBreakParagraphXml());
    sectionChunks.push(
      paragraphXml(title, {
        bold: true,
        sizeHalfPt: 22,
        align: "center",
        spaceAfter: 50,
        fontFamily,
      })
    );
    const headerRows = resolveEvidenceHeaderRows({
      sectionKey,
      detail,
      lop,
      sp,
      kontrak,
    });
    sectionChunks.push(buildEvidenceHeaderTableXml(headerRows, fontFamily, printableDxa));
    if (subLabel) {
      sectionChunks.push(
        paragraphXml(subLabel, {
          bold: true,
          sizeHalfPt: 18,
          align: "left",
          spaceBefore: 70,
          spaceAfter: 50,
          fontFamily,
        })
      );
    } else {
      sectionChunks.push(
        paragraphXml("", {
          sizeHalfPt: 6,
          spaceAfter: 40,
          fontFamily,
        })
      );
    }
  };

  const appendMediaSection = async (opts: {
    title: string;
    sectionKey: string;
    subLabel?: string;
    assets: LopUploadedAsset[];
    fallbackBucket: string;
    captionPrefix: string;
    includeCaption: boolean;
    fullWidth?: boolean;
    withSignature?: boolean;
    customPerPage?: number;
  }) => {
    const useFullWidth = Boolean(opts.fullWidth);
    const cols: 1 | 3 = useFullWidth ? 1 : 3;
    const perPage = opts.customPerPage ?? (useFullWidth ? 1 : PHOTOS_PER_PAGE);
    const maxW = useFullWidth
      ? Math.round(((printableDxa * 914400) / 1440) * 0.94)
      : targetPhotoW;
    const maxH = useFullWidth
      ? Math.round((opts.withSignature ? 5.2 : 6.5) * 914400)
      : targetPhotoMaxH;

    const loaded =
      opts.assets.length > 0
        ? await loadSectionMedia({
            lopId,
            assets: opts.assets,
            fallbackBucket: opts.fallbackBucket,
            captionPrefix: opts.captionPrefix,
            rIdState,
            maxW,
            maxH,
            scaleMode: useFullWidth ? "contain" : "targetWidth",
            includeCaption: opts.includeCaption,
            maxImages: 96,
          })
        : { photos: [], nonImageNames: [] };

    const sigXml = opts.withSignature
      ? buildTimUtSignatureXml({
          printableDxa,
          fontFamily,
          districtLabel: tokenMap?.district || lop?.area || "-",
          tanggalLabel: tokenMap?.tanggal_ba_lap || formatDateIndo(),
          pelaksanaLabel: tokenMap?.pelaksana || lop?.pelaksana || "PT Mitra Akses Insani",
          namaTif: tokenMap?.nama_tim_ut_tif || "",
          nikTif: tokenMap?.nik_tim_ut_tif || "",
          namaTa: tokenMap?.nama_tim_ut_ta || "",
          nikTa: tokenMap?.nik_tim_ut_ta || "",
        })
      : "";

    if (loaded.photos.length === 0 && loaded.nonImageNames.length === 0) {
      pushPageHeader(opts.title, opts.sectionKey, opts.subLabel);
      sectionChunks.push(buildEmptyEvidencePlaceholderXml(opts.title, fontFamily, printableDxa));
      if (sigXml) {
        sectionChunks.push(paragraphXml("", { sizeHalfPt: 8, spaceAfter: 100, fontFamily }));
        sectionChunks.push(sigXml);
      }
      return;
    }

    if (loaded.photos.length > 0) {
      allPhotos.push(...loaded.photos);
      for (let i = 0; i < loaded.photos.length; i += perPage) {
        const chunk = loaded.photos.slice(i, i + perPage);
        const isLastPhotoChunk = i + perPage >= loaded.photos.length;
        pushPageHeader(opts.title, opts.sectionKey, opts.subLabel);
        sectionChunks.push(
          buildPhotoGridTableXml({
            photos: chunk,
            cols,
            totalWidthDxa: printableDxa,
            fontFamily,
            docPrState,
            borderless: true,
            align: "center",
            marginSideDxa: useFullWidth ? 20 : cellMarginSideDxa,
          })
        );
        if (sigXml && isLastPhotoChunk && loaded.nonImageNames.length === 0) {
          sectionChunks.push(paragraphXml("", { sizeHalfPt: 8, spaceAfter: 80, fontFamily }));
          sectionChunks.push(sigXml);
        }
      }
    }

    if (loaded.nonImageNames.length > 0) {
      if (loaded.photos.length === 0) {
        pushPageHeader(opts.title, opts.sectionKey, opts.subLabel);
      } else {
        sectionChunks.push(
          paragraphXml("Daftar Berkas Pendukung:", {
            bold: true,
            sizeHalfPt: 18,
            spaceBefore: 120,
            spaceAfter: 60,
            fontFamily,
          })
        );
      }
      sectionChunks.push(buildFileListTableXml(loaded.nonImageNames, fontFamily, printableDxa));
      if (sigXml) {
        sectionChunks.push(paragraphXml("", { sizeHalfPt: 8, spaceAfter: 100, fontFamily }));
        sectionChunks.push(sigXml);
      }
    }
  };

  const buildOdpBannerXml = (odpName: string) =>
    `<w:tbl><w:tblPr><w:tblW w:w="${printableDxa}" w:type="dxa"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${printableDxa}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${printableDxa}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/></w:tcPr>${paragraphXml(
      odpName,
      { bold: true, sizeHalfPt: 20, align: "center", spaceAfter: 0, fontFamily }
    )}</w:tc></w:tr></w:tbl>`;

  const opmPhotoDims = computeSurveyPhotoTargetDimensionsEmu({
    photoWidthIn: 1.55,
    photoMaxHeightIn: 1.38,
    photoCols: 3,
    printableDxa,
  });

  const appendOpmSection = async () => {
    if (detail.opmGroups.length === 0) {
      pushPageHeader("EVIDENT HASIL UKUR OPM", "opm");
      sectionChunks.push(
        buildEmptyEvidencePlaceholderXml("EVIDENT HASIL UKUR OPM", fontFamily, printableDxa)
      );
      return;
    }

    const totalOdps = detail.opmGroups.length;
    for (let odpIdx = 0; odpIdx < totalOdps; odpIdx += 1) {
      const grp = detail.opmGroups[odpIdx];
      const utamaLoaded = grp.utamaPhoto
        ? await loadSectionMedia({
            lopId,
            assets: [
              {
                ...grp.utamaPhoto,
                caption: grp.utamaPhoto.caption?.trim() || "Label ODP",
              },
            ],
            fallbackBucket: "opm",
            captionPrefix: "Label ODP",
            rIdState,
            maxW: opmPhotoDims.targetWidthEmu,
            maxH: opmPhotoDims.maxHeightEmu,
            scaleMode: "targetWidth",
            includeCaption: true,
            maxImages: 1,
          })
        : { photos: [], nonImageNames: [] };

      const portAssets = grp.portPhotos.map((p, idx) => ({
        ...p,
        caption: p.caption?.trim() || `Port ${idx + 1}`,
      }));
      const portsLoaded =
        portAssets.length > 0
          ? await loadSectionMedia({
              lopId,
              assets: portAssets,
              fallbackBucket: "opm",
              captionPrefix: grp.name,
              rIdState,
              maxW: opmPhotoDims.targetWidthEmu,
              maxH: opmPhotoDims.maxHeightEmu,
              scaleMode: "targetWidth",
              includeCaption: true,
              maxImages: 36,
            })
          : { photos: [], nonImageNames: [] };

      const utamaPhoto = utamaLoaded.photos[0];
      if (!utamaPhoto && portsLoaded.photos.length === 0) {
        pushPageHeader("EVIDENT HASIL UKUR OPM", "opm");
        sectionChunks.push(buildOdpBannerXml(grp.name));
        sectionChunks.push(
          paragraphXml("", { sizeHalfPt: 6, spaceAfter: 40, fontFamily })
        );
        sectionChunks.push(
          buildEmptyEvidencePlaceholderXml(
            `EVIDENT HASIL UKUR OPM (${grp.name})`,
            fontFamily,
            printableDxa
          )
        );
        continue;
      }

      if (utamaPhoto) allPhotos.push(utamaPhoto);
      if (portsLoaded.photos.length > 0) allPhotos.push(...portsLoaded.photos);

      const firstChunk = portsLoaded.photos.slice(0, 9);
      pushPageHeader("EVIDENT HASIL UKUR OPM", "opm");
      sectionChunks.push(buildOdpBannerXml(grp.name));
      sectionChunks.push(
        paragraphXml("", { sizeHalfPt: 6, spaceAfter: 40, fontFamily })
      );
      if (utamaPhoto) {
        sectionChunks.push(
          buildPhotoGridTableXml({
            photos: [utamaPhoto],
            cols: 1,
            totalWidthDxa: printableDxa,
            fontFamily,
            docPrState,
            borderless: true,
            align: "center",
            marginSideDxa: 40,
          })
        );
      }
      if (firstChunk.length > 0) {
        sectionChunks.push(
          buildPhotoGridTableXml({
            photos: firstChunk,
            cols: 3,
            totalWidthDxa: printableDxa,
            fontFamily,
            docPrState,
            borderless: true,
            align: "center",
            marginSideDxa: opmPhotoDims.cellMarginSideDxa,
          })
        );
      }
      sectionChunks.push(
        paragraphXml(`${odpIdx + 1} / ${totalOdps}`, {
          sizeHalfPt: 17,
          align: "center",
          spaceBefore: 40,
          spaceAfter: 0,
          fontFamily,
          colorHex: "475569",
        })
      );

      for (let i = 9; i < portsLoaded.photos.length; i += 9) {
        const chunk = portsLoaded.photos.slice(i, i + 9);
        pushPageHeader("EVIDENT HASIL UKUR OPM", "opm");
        sectionChunks.push(buildOdpBannerXml(grp.name));
        sectionChunks.push(
          paragraphXml("", { sizeHalfPt: 6, spaceAfter: 40, fontFamily })
        );
        sectionChunks.push(
          buildPhotoGridTableXml({
            photos: chunk,
            cols: 3,
            totalWidthDxa: printableDxa,
            fontFamily,
            docPrState,
            borderless: true,
            align: "center",
            marginSideDxa: opmPhotoDims.cellMarginSideDxa,
          })
        );
        sectionChunks.push(
          paragraphXml(`${odpIdx + 1} / ${totalOdps}`, {
            sizeHalfPt: 17,
            align: "center",
            spaceBefore: 40,
            spaceAfter: 0,
            fontFamily,
            colorHex: "475569",
          })
        );
      }
    }
  };

  const appendFormOpmSection = async () => {
    await appendMediaSection({
      title: "FORM HASIL UKUR OPM",
      sectionKey: "form-opm",
      assets: detail.formOpmFiles,
      fallbackBucket: "form-opm",
      captionPrefix: "Form OPM",
      includeCaption: false,
      fullWidth: true,
      withSignature: true,
    });
  };

  const appendOtdrSection = async () => {
    const sorAssets: LopUploadedAsset[] = [];
    const otherAssets: LopUploadedAsset[] = [];
    for (const asset of detail.otdrFiles) {
      if ((asset.originalName || asset.fileName).toLowerCase().endsWith(".sor")) {
        sorAssets.push(asset);
      } else {
        otherAssets.push(asset);
      }
    }

    const sorPhotos: EmbeddedPhoto[] = [];
    const sorFallbackNames: string[] = [];
    const cardMaxW = Math.round(((printableDxa * 914400) / 1440) * 0.96);
    const cardMaxH = Math.round(1.9 * 914400);

    for (const asset of sorAssets) {
      const bucket = extractBucketFromAssetUrl(asset.url, "otdr");
      const fullPath = resolveSafeUploadFile(lopId, bucket, asset.fileName);
      if (!fullPath) {
        sorFallbackNames.push(asset.originalName || asset.fileName);
        continue;
      }
      try {
        const rawBuf = await fs.readFile(fullPath);
        const parsed = parseSorBuffer(rawBuf, asset.originalName || asset.fileName);
        if (!parsed) {
          sorFallbackNames.push(asset.originalName || asset.fileName);
          continue;
        }
        const pngBuf = renderSorCardPng(parsed);
        const dims = scaleImageToEmu(900, 260, cardMaxW, cardMaxH);
        const seq = rIdState.nextSeq++;
        sorPhotos.push({
          rId: `rIdApp${seq}`,
          fileName: `media/app_sor_${seq}.png`,
          ext: "png",
          mime: "image/png",
          data: pngBuf,
          emuWidth: dims.emuWidth,
          emuHeight: dims.emuHeight,
          caption: "",
        });
      } catch {
        sorFallbackNames.push(asset.originalName || asset.fileName);
      }
    }

    const otherLoaded =
      otherAssets.length > 0
        ? await loadSectionMedia({
            lopId,
            assets: otherAssets,
            fallbackBucket: "otdr",
            captionPrefix: "OTDR",
            rIdState,
            maxW: cardMaxW,
            maxH: Math.round(6.6 * 914400),
            scaleMode: "contain",
            includeCaption: false,
            maxImages: 60,
          })
        : { photos: [], nonImageNames: [] };

    const combinedNonImages = [...sorFallbackNames, ...otherLoaded.nonImageNames];
    if (sorPhotos.length === 0 && otherLoaded.photos.length === 0 && combinedNonImages.length === 0) {
      pushPageHeader("EVIDENT OTDR", "otdr");
      sectionChunks.push(buildEmptyEvidencePlaceholderXml("EVIDENT OTDR", fontFamily, printableDxa));
      return;
    }

    if (sorPhotos.length > 0) {
      allPhotos.push(...sorPhotos);
      for (let i = 0; i < sorPhotos.length; i += 4) {
        const chunk = sorPhotos.slice(i, i + 4);
        pushPageHeader("EVIDENT OTDR", "otdr");
        sectionChunks.push(
          buildPhotoGridTableXml({
            photos: chunk,
            cols: 1,
            totalWidthDxa: printableDxa,
            fontFamily,
            docPrState,
            borderless: true,
            align: "center",
            marginSideDxa: 20,
          })
        );
      }
    }

    if (otherLoaded.photos.length > 0) {
      allPhotos.push(...otherLoaded.photos);
      for (const photo of otherLoaded.photos) {
        pushPageHeader("EVIDENT OTDR", "otdr");
        sectionChunks.push(
          buildPhotoGridTableXml({
            photos: [photo],
            cols: 1,
            totalWidthDxa: printableDxa,
            fontFamily,
            docPrState,
            borderless: true,
            align: "center",
            marginSideDxa: 20,
          })
        );
      }
    }

    if (combinedNonImages.length > 0) {
      if (sorPhotos.length === 0 && otherLoaded.photos.length === 0) {
        pushPageHeader("EVIDENT OTDR", "otdr");
      } else {
        sectionChunks.push(
          paragraphXml("Daftar Berkas Pendukung:", {
            bold: true,
            sizeHalfPt: 18,
            spaceBefore: 120,
            spaceAfter: 60,
            fontFamily,
          })
        );
      }
      sectionChunks.push(buildFileListTableXml(combinedNonImages, fontFamily, printableDxa));
    }
  };

  const appendBoqSection = () => {
    pushPageHeader("BILL OF QUANTITY", "boq");
    if (detail.boqRows.length > 0) {
      sectionChunks.push(
        buildVolumeBoqTableXml(detail.boqRows, {
          fontFamily,
          totalWidthDxa: printableDxa,
        })
      );
    } else {
      sectionChunks.push(
        buildVolumeBoqTableXml([], { fontFamily, totalWidthDxa: printableDxa })
      );
    }
  };

  const appendPascaSection = async () => {
    const pascaAssets: LopUploadedAsset[] = [];
    let counter = 1;
    for (const grp of detail.evidentPascaGroups) {
      for (const photo of grp.photos) {
        pascaAssets.push({
          ...photo,
          caption: photo.caption?.trim() || `${grp.label} ke-${counter}`,
        });
        counter += 1;
      }
    }
    await appendMediaSection({
      title: "EVIDENCE PASCA PEKERJAAN",
      sectionKey: "evident-pasca",
      assets: pascaAssets,
      fallbackBucket: "evident-pasca",
      captionPrefix: "Evidence Pasca Pekerjaan",
      includeCaption: true,
    });
  };

  const appendKmlSection = async () => {
    const kmlImages = detail.kmlFiles.filter((f) => f.mimeType?.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(f.originalName || f.fileName));
    await appendMediaSection({
      title: "EVIDENT KML",
      sectionKey: "kml",
      assets: detail.kmlFiles,
      fallbackBucket: "kml",
      captionPrefix: "KML",
      includeCaption: kmlImages.length > 1,
      fullWidth: kmlImages.length === 1 && detail.kmlFiles.length === 1,
    });
  };

  if (docType === "bact") {
    // 1. Bill of quantity
    appendBoqSection();

    // 2..6. Delivery Material, Instalasi Tiang, Galian, Instalasi Kabel, Instalasi ODC/ODP/FTM (+ task tambahan)
    const defaultBactTaskTitles = [
      { key: "delivery", title: "EVIDENT DELIVERY MATERIAL", label: "Delivery Material" },
      { key: "tiang", title: "EVIDENT INSTALASI TIANG", label: "Instalasi Tiang" },
      { key: "galian", title: "EVIDENT GALIAN", label: "Galian" },
      { key: "kabel", title: "EVIDENT INSTALASI KABEL", label: "Instalasi Kabel" },
      { key: "odc", title: "EVIDENT INSTALASI ODC/ODP/FTM", label: "Instalasi ODC/ODP/FTM" },
    ];
    const usedTaskIds = new Set<string>();
    for (const spec of defaultBactTaskTitles) {
      const matched = detail.evidentPekerjaanTasks.find(
        (t) =>
          !usedTaskIds.has(t.id) &&
          (t.label.toLowerCase().includes(spec.key) ||
            (spec.key === "odc" && /odc|odp|ftm|terminasi/i.test(t.label)))
      );
      if (matched) usedTaskIds.add(matched.id);
      const photos = (matched?.photos ?? []).map((p, idx) => ({
        ...p,
        caption: p.caption?.trim() || `${spec.label} ke-${idx + 1}`,
      }));
      await appendMediaSection({
        title: spec.title,
        sectionKey: "evident-pekerjaan",
        assets: photos,
        fallbackBucket: "evident-pekerjaan",
        captionPrefix: spec.label,
        includeCaption: true,
      });
    }
    for (const extraTask of detail.evidentPekerjaanTasks) {
      if (usedTaskIds.has(extraTask.id) || extraTask.photos.length === 0) continue;
      const photos = extraTask.photos.map((p, idx) => ({
        ...p,
        caption: p.caption?.trim() || `${extraTask.label} ke-${idx + 1}`,
      }));
      await appendMediaSection({
        title: `EVIDENT ${extraTask.label.toUpperCase()}`,
        sectionKey: "evident-pekerjaan",
        assets: photos,
        fallbackBucket: "evident-pekerjaan",
        captionPrefix: extraTask.label,
        includeCaption: true,
      });
    }

    // 7. Evidence Pasca Pekerjaan
    await appendPascaSection();

    // 8. Evidence Hasil Ukur OPM
    await appendOpmSection();

    // 9. Form Hasil Ukur OPM + ttd
    await appendFormOpmSection();

    // 10. Lampiran Management Core + ttd
    await appendMediaSection({
      title: "LAMPIRAN MANAGEMENT CORE",
      sectionKey: "mancore",
      assets: detail.mancoreFiles,
      fallbackBucket: "mancore",
      captionPrefix: "Mancore",
      includeCaption: false,
      fullWidth: true,
      withSignature: true,
    });

    // 11. Evidence OTDR
    await appendOtdrSection();

    // 12. Evidence KML
    await appendKmlSection();
  } else {
    // Urutan BAUT sesuai template & checklist:
    // (Opsional) Bill of Quantity
    if (bbSettings.includeBoqInBaut) {
      appendBoqSection();
    }

    // 1. Evidence Uji Terima (terpisah dari Pasca Pekerjaan)
    const utAssets: LopUploadedAsset[] = [];
    let utCounter = 1;
    for (const grp of detail.evidentUtGroups) {
      for (const photo of grp.photos) {
        utAssets.push({
          ...photo,
          caption: photo.caption?.trim() || `EVIDENT UJI TERIMA ke-${utCounter}`,
        });
        utCounter += 1;
      }
    }
    await appendMediaSection({
      title: "EVIDENT UJI TERIMA",
      sectionKey: "evident-ut",
      assets: utAssets,
      fallbackBucket: "evident-ut",
      captionPrefix: "EVIDENT UJI TERIMA",
      includeCaption: true,
    });

    // 2. Evidence Pasca Pekerjaan
    await appendPascaSection();

    // 3. Evidence Hasil Ukur OPM (1 foto utama centered + grid 3x3 port di bawahnya per ODP)
    await appendOpmSection();

    // 4. Form Hasil Ukur OPM + ttd
    await appendFormOpmSection();

    // 5. Lampiran Management Core + ttd
    await appendMediaSection({
      title: "LAMPIRAN MANAGEMENT CORE",
      sectionKey: "mancore",
      assets: detail.mancoreFiles,
      fallbackBucket: "mancore",
      captionPrefix: "Mancore",
      includeCaption: false,
      fullWidth: true,
      withSignature: true,
    });

    // 6. Evidence OTDR (1 kolom full-width untuk gambar, atau hingga 4 kartu .sor per halaman)
    await appendOtdrSection();

    // 7. Evidence KML
    await appendKmlSection();
  }

  if (sectionChunks.length === 0) {
    return baseDocxBuf;
  }

  docXml = docXml.replace(/<w:document\b([^>]*)>/, (_full, attrs: string) => {
    let updatedAttrs = attrs;
    const ensureNs = (prefix: string, uri: string) => {
      if (!new RegExp(`\\bxmlns:${prefix}=`).test(updatedAttrs)) {
        updatedAttrs += ` xmlns:${prefix}="${uri}"`;
      }
    };
    ensureNs("r", "http://schemas.openxmlformats.org/officeDocument/2006/relationships");
    ensureNs("wp", "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing");
    ensureNs("a", "http://schemas.openxmlformats.org/drawingml/2006/main");
    ensureNs("pic", "http://schemas.openxmlformats.org/drawingml/2006/picture");
    return `<w:document${updatedAttrs}>`;
  });

  const sectPrIdx = docXml.lastIndexOf("<w:sectPr");
  const injectedXml = sectionChunks.join("\n");
  if (sectPrIdx >= 0) {
    docXml = docXml.slice(0, sectPrIdx) + injectedXml + docXml.slice(sectPrIdx);
  } else {
    docXml = docXml.replace("</w:body>", `${injectedXml}</w:body>`);
  }
  zip.file("word/document.xml", docXml);

  if (allPhotos.length > 0) {
    const relsFile = zip.file("word/_rels/document.xml.rels");
    if (relsFile) {
      const relsXml = await relsFile.async("string");
      const newRels = allPhotos
        .map(
          (img) =>
            `<Relationship Id="${img.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${img.fileName}"/>`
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
      const neededDefaults: Array<[string, string]> = [
        ["png", "image/png"],
        ["jpeg", "image/jpeg"],
        ["jpg", "image/jpeg"],
      ];
      for (const [ext, contentType] of neededDefaults) {
        if (!new RegExp(`<Default[^>]*Extension="${ext}"`, "i").test(ctXml)) {
          ctXml = ctXml.replace(
            "</Types>",
            `<Default Extension="${ext}" ContentType="${contentType}"/></Types>`
          );
        }
      }
      zip.file("[Content_Types].xml", ctXml);
    }

    for (const img of allPhotos) {
      zip.file(`word/${img.fileName}`, img.data);
    }
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

function extractBucketFromAssetUrl(url: string, fallbackBucket: string): string {
  const match = url.match(/\/api\/lop-files\/[^/]+\/([^/]+)\//);
  return match?.[1] ? decodeURIComponent(match[1]) : fallbackBucket;
}

function summarizeBoq(rows: LopBoqRow[]): { material: number; jasa: number; total: number } {
  let material = 0;
  let jasa = 0;
  for (const r of rows) {
    const qty = Number(r.aktual || 0);
    material += qty * Number(r.hargaMaterial || 0);
    jasa += qty * Number(r.hargaJasa || 0);
  }
  return {
    material: Math.round(material),
    jasa: Math.round(jasa),
    total: Math.round(material + jasa),
  };
}

function formatVolumeNumber(num: number): string {
  return Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
}

function summarizeSurveyRouteAndCable(rows: LopBoqRow[]): {
  panjangAlur: string;
  kebutuhanKabel: string;
} {
  const withVol = rows
    .map((r) => ({
      row: r,
      qty: Number(r.drm || 0) > 0 ? Number(r.drm) : Number(r.aktual || 0),
    }))
    .filter((item) => item.qty > 0);

  const isMeterUnit = (satuan: string) => /^(m|meter|mtr)$/i.test((satuan || "").trim());
  const shortUnit = (satuan: string) =>
    isMeterUnit(satuan) ? "m" : (satuan || "").trim() ? ` ${satuan.trim()}` : "";

  const cableItems = withVol.filter(({ row }) =>
    /ac-of|sc-of|dc-of|adss|kabel|cable|fiber|dropcore|scpt|ku-\d/i.test(
      `${row.code} ${row.uraian}`
    )
  );
  const meterRouteItems = withVol.filter(
    ({ row }) =>
      isMeterUnit(row.satuan) &&
      /ac-of|sc-of|dc-of|adss|kabel|cable|fiber|hdpe|duct|subduct|galian|boring|alur|ku-\d|kt-/i.test(
        `${row.code} ${row.uraian}`
      )
  );

  const kebutuhanKabel =
    cableItems.length > 0
      ? cableItems
          .map(({ row, qty }) => `${row.code} = ${formatVolumeNumber(qty)}${shortUnit(row.satuan)}`)
          .join(", ")
      : "-";

  const alurSource = cableItems.filter(({ row }) => isMeterUnit(row.satuan)).length > 0
    ? cableItems.filter(({ row }) => isMeterUnit(row.satuan))
    : meterRouteItems;

  const totalAlur = alurSource.reduce((acc, item) => acc + item.qty, 0);
  const panjangAlur = totalAlur > 0 ? `${formatVolumeNumber(totalAlur)}m` : "-";

  return { panjangAlur, kebutuhanKabel };
}

function tokenAppliesToDoc(token: CustomDocToken, docType: BaDocType): boolean {
  if (token.appliesTo === "ALL") return true;
  if (token.appliesTo === "bact-baut") {
    return docType === "bact" || docType === "baut";
  }
  return token.appliesTo === docType;
}

/**
 * Selesaikan relasi Kontrak untuk LOP dari SP terkait terlebih dahulu, lalu fallback ke kontrakId langsung pada LOP.
 */
function resolveLopKontrak(
  db: AppDatabase,
  lop: MasterLop,
  sp: MasterSuratPesanan | null
): MasterKontrak | null {
  const kontrakId = sp?.kontrakId || lop.kontrakId || "";
  return kontrakId ? (db.kontraks.find((k) => k.id === kontrakId) ?? null) : null;
}

function buildTokenMap({
  docType,
  db,
  lop,
  sp,
  kontrak,
  pm,
  personelMap,
  detail,
  customTokens,
}: {
  docType: BaDocType;
  db: AppDatabase;
  lop: MasterLop;
  sp: MasterSuratPesanan | null;
  kontrak: MasterKontrak | null;
  pm: MasterPersonel | null;
  personelMap: Map<string, MasterPersonel>;
  detail: LopProjectDetail;
  customTokens: CustomDocToken[];
}): Record<string, string> {
  const nowDate = new Date();
  const boqTotals = summarizeBoq(detail.boqRows);
  const surveyMetrics = summarizeSurveyRouteAndCable(detail.boqRows);
  const districtObj =
    db.districts.find((d) => d.id === lop.districtId) ??
    db.districts.find(
      (d) => d.name.trim().toLowerCase() === (lop.area || "").trim().toLowerCase()
    ) ??
    null;
  const stoObj =
    db.stos.find((s) => s.id === lop.stoId) ??
    db.stos.find(
      (s) => s.code.trim().toLowerCase() === (lop.sto || "").trim().toLowerCase()
    ) ??
    null;
  const pelaksanaObj =
    db.pelaksanas.find((p) => p.id === lop.pelaksanaId) ??
    db.pelaksanas.find(
      (p) => p.name.trim().toLowerCase() === (lop.pelaksana || "").trim().toLowerCase()
    ) ??
    null;
  const mandorObj =
    db.mandors.find((m) => m.id === lop.mandorId) ??
    db.mandors.find(
      (m) => m.name.trim().toLowerCase() === (lop.subcon || "").trim().toLowerCase()
    ) ??
    null;

  const resolvedSto = stoObj?.code || lop.sto || "-";
  const resolvedDistrict = districtObj?.name || lop.area || "-";
  const resolvedRegional = districtObj?.region || lop.region || "-";
  const resolvedPelaksana = pelaksanaObj?.name || lop.pelaksana || "PT Mitra Akses Insani";
  const resolvedMandor = mandorObj?.name || lop.subcon || "-";

  const rawOdpAwal = detail.opmConfig?.odpAwal?.trim() || "";
  const catuanOrigin =
    (stoObj?.code || lop.sto || "").trim() ||
    (rawOdpAwal && rawOdpAwal !== "ODP-001" ? rawOdpAwal : "");
  const ruteSurvei = catuanOrigin
    ? `${catuanOrigin} to ${lop.name || "-"}`
    : lop.name || "-";

  const values: Record<string, string> = {
    proyek: sp?.pekerjaan || "-",
    kontrak: kontrak?.noKhs || "-",
    judul_kontrak: kontrak?.judul || "-",
    tgl_kontrak: kontrak ? formatDateIndo(kontrak.tanggal) : "-",
    no_sp: sp?.noSp || "-",
    tgl_sp: sp ? formatDateIndo(sp.tanggalSp) : "-",
    tgl_spmk: sp ? formatDateIndo(sp.tanggalSp) : "-",
    district: resolvedDistrict,
    lokasi: lop.name || "-",
    regional: resolvedRegional,
    region: resolvedRegional,
    sto: resolvedSto,
    titik_catuan: catuanOrigin || "-",
    rute_survei: ruteSurvei,
    pelaksana: resolvedPelaksana,
    mandor: resolvedMandor,
    subcon: resolvedMandor,
    id_ihld: lop.idIhld || "-",
    zrmm: lop.zrmm || lop.name || "-",
    pid: lop.pid || "-",
    wbs: lop.wbs || "-",
    nilai_material: formatRupiah(boqTotals.material),
    nilai_jasa: formatRupiah(boqTotals.jasa),
    nilai_total: formatRupiah(boqTotals.total),
    nilai_sp: lop.nilaiSp && lop.nilaiSp > 0 ? formatRupiah(lop.nilaiSp) : "-",
    jumlah_baris_boq: String(detail.boqRows.length),
    panjang_alur: surveyMetrics.panjangAlur,
    kebutuhan_kabel: surveyMetrics.kebutuhanKabel,
    tanggal_hari_ini: formatDateIndo(),
    tanggal_ba_lap: formatDateIndo(),
    hari_bact_text: INDO_DAYS[nowDate.getDay()],
    tanggal_bact_text: numberToIndoWords(nowDate.getDate()),
    bulan_bact_text: INDO_MONTHS[nowDate.getMonth()],
    tahun_bact_text: numberToIndoWords(nowDate.getFullYear()),
    nama_pm: pm?.nama || "-",
    nik_pm: pm?.nik || "-",
    jabatan_pm: pm?.jabatan || "-",
    // Token Perizinan PU (Surat Permohonan, Surat Pernyataan, Data Teknis, Surat Tugas)
    nomor_surat: "-",
    kepada_instansi: "Dinas Pekerjaan Umum dan Penataan Ruang",
    kepada_cq: "Dinas Pekerjaan Umum dan Penataan Ruang",
    kepada_alamat: "-",
    perihal_surat: "Permohonan Izin Penempatan Jaringan Kabel Fiber Optik PT. Telkom Infrastruktur Indonesia.",
    nama_pemohon: "ERICK SONJAYA",
    jabatan_pemohon: "PGS GM REGIONAL SUMBAGUT",
    perusahaan_pemohon: resolvedPelaksana || "PT.TELKOM INFRASTRUKTUR INDONESIA",
    alamat_pemohon: "Jl. Prof. H. M. Yamin No.2, Kesawan, Kec. Medan Bar., Kota Medan, Sumatera Utara 20236",
    alamat_pemohon_pusat: "Graha Merah Putih Jl.Jend Gatot Subroto Kav. 52 Kuningan, Jakarta 12710",
    status_jalan_perizinan: "Kabupaten",
    ruas_jalan_perizinan: lop.name ? `${lop.name} sepanjang ${surveyMetrics.panjangAlur}` : "-",
    lokasi_singkat_perizinan: lop.name || resolvedDistrict,
    diameter_hdpe: "0,04 m",
    luas_pembangunan: "-",
    nama_perusahaan_teknis: "PT. TELEKOMUNIKASI INDONESIA, Tbk.",
    npwp_perusahaan: "-",
    nib_perusahaan: "-",
    penanggung_jawab_teknis: resolvedPelaksana || "PT.TELKOM INFRASTRUKTUR INDONESIA",
    provinsi_perizinan: "Sumatera Utara",
    kabupaten_perizinan: resolvedDistrict,
    kecamatan_perizinan: "-",
    desa_perizinan: "-",
    panjang_pekerjaan: surveyMetrics.panjangAlur,
    koordinat_awal: "-",
    koordinat_akhir: "-",
    jenis_pekerjaan_teknis: "Pembangunan Penempatan Bangunan dan Jaringan Utilitas Kabel Optik di Jalan Kabupaten",
    label_kabel_teknis: "PT. TELEKOMUNIKASI INDONESIA",
    nama_penerima_tugas: pm?.nama || "HARUN PARINDURI",
    jabatan_penerima_tugas: pm?.jabatan || "PM SUMBAGUT",
    perusahaan_penerima_tugas: resolvedPelaksana || "PT Mitra Akses Insani",
    alamat_penerima_tugas: "Jl. Tebet Timur Dalam III G No.5, RT.3/RW.3, Tebet Tim., Kec. Tebet, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12820",
    jabatan_ttd_penerima_tugas: "PM PT. MAI SUMBAGUT",
  };

  for (const slot of db.penandatangans) {
    const ov = lop.signers?.[slot.id];
    const eid = ov === "__NONE__" ? "" : ov || slot.defaultPersonelId || "";
    const p = eid ? (personelMap.get(eid) ?? null) : null;
    values[`nama_${slot.tokenKey}`] = p?.nama || "";
    values[`nik_${slot.tokenKey}`] = p?.nik || "";
    values[`jabatan_${slot.tokenKey}`] = p?.jabatan || "";
  }

  // Fallback otomatis slot penandatangan BA Survei (Waspang TIF & Site Manager) jika slot spesifik belum dibuat terpisah
  if (values.nama_waspang_tif === undefined) {
    const fallbackSlot =
      db.penandatangans.find((s) => s.tokenKey === "waspang_ta") ??
      db.penandatangans.find((s) => s.tokenKey === "tim_ut_tif") ??
      db.penandatangans.find(
        (s) => s.dipakaiDi.includes("BA Survei") && s.tokenKey !== "site_manager"
      );
    const ov = fallbackSlot ? lop.signers?.[fallbackSlot.id] : undefined;
    const eid = fallbackSlot
      ? ov === "__NONE__"
        ? ""
        : ov || fallbackSlot.defaultPersonelId || ""
      : "";
    const p = eid ? (personelMap.get(eid) ?? null) : null;
    values.nama_waspang_tif = p?.nama || "";
    values.nik_waspang_tif = p?.nik || "";
    values.jabatan_waspang_tif = p?.jabatan || "";
  }

  if (!pm && values.nama_site_manager) {
    values.nama_pm = values.nama_site_manager;
    values.nik_pm = values.nik_site_manager || "";
    values.jabatan_pm = values.jabatan_site_manager || "-";
  }

  for (const ct of customTokens) {
    if (tokenAppliesToDoc(ct, docType)) {
      values[ct.tokenKey] = ct.value;
    }
  }

  if (detail.tokenOverrides && typeof detail.tokenOverrides === "object") {
    for (const [key, rawVal] of Object.entries(detail.tokenOverrides)) {
      if (typeof rawVal === "string" && rawVal.trim() !== "") {
        values[key] = rawVal;
      }
    }
  }

  return values;
}

/**
 * Susun peta nilai token lengkap untuk satu LOP (data SP, Kontrak, LOP, BOQ, Penandatangan, & Token Kustom).
 */
export function buildBaTokenMapForLop({
  docType,
  db,
  lop,
  detail,
  customTokens,
}: {
  docType: TemplateDocType;
  db: AppDatabase;
  lop: MasterLop;
  detail: LopProjectDetail;
  customTokens: CustomDocToken[];
}): Record<string, string> {
  const sp = db.suratPesanans.find((s) => s.id === lop.suratPesananId) ?? null;
  const kontrak = resolveLopKontrak(db, lop, sp);
  const pm = db.personels.find((p) => p.id === lop.pmPersonelId) ?? null;
  const personelMap = new Map(db.personels.map((p) => [p.id, p]));
  const safeDocType: BaDocType =
    docType === "kontrak-mandor" ||
    docType === "pengajuan-upah" ||
    docType === "pengajuan-gudang" ||
    docType === "stripmap-pu"
      ? "ba-survei"
      : docType;

  const baseMap = buildTokenMap({
    docType: safeDocType,
    db,
    lop,
    sp,
    kontrak,
    pm,
    personelMap,
    detail,
    customTokens,
  });

  const mandor = db.mandors.find((m) => m.id === lop.mandorId) ?? null;
  if (mandor) {
    baseMap.nama_mandor = mandor.name || lop.subcon || "";
    baseMap.no_ktp_mandor = mandor.noKtp || "";
    baseMap.telp_email_mandor = mandor.noTelp || "";
    baseMap.no_rek_mandor = mandor.noRek || "";
  }
  return baseMap;
}

/**
 * Bangun buffer file `.docx` untuk Berita Acara Survei, BACT, atau BAUT satu LOP.
 * Bila ada template aktif di Manajemen Template, gunakan template `.docx` tersebut.
 */
export async function generateBaDocxBuffer({
  docType,
  db,
  lop,
  detail,
}: {
  docType: BaDocType;
  db: AppDatabase;
  lop: MasterLop;
  detail: LopProjectDetail;
}): Promise<Buffer> {
  const meta = DOC_TITLES[docType];
  const sp = db.suratPesanans.find((s) => s.id === lop.suratPesananId) ?? null;
  const kontrak = resolveLopKontrak(db, lop, sp);
  const pm = db.personels.find((p) => p.id === lop.pmPersonelId) ?? null;
  const personelMap = new Map(db.personels.map((p) => [p.id, p]));

  const tplDb = await readTemplatesDb();
  const activeTpl = tplDb.templates.find(
    (t) => t.docType === docType && t.active
  );
  const tokenMap = buildTokenMap({
    docType,
    db,
    lop,
    sp,
    kontrak,
    pm,
    personelMap,
    detail,
    customTokens: tplDb.customTokens,
  });

  if (activeTpl) {
    const tplPath = resolveTemplateFilePath(activeTpl.docType, activeTpl.fileName);
    if (tplPath) {
      try {
        const tplBuf = await fs.readFile(tplPath);
        const rendered = await renderDocxFromTemplateBuffer(tplBuf, tokenMap);
        if (docType === "ba-survei") {
          return await appendSurveyAppendicesToDocxBuffer({
            baseDocxBuf: rendered,
            lopId: lop.id,
            detail,
            includeBoq: activeTpl.manifest?.includeBoq ?? true,
            includeEvidence: activeTpl.manifest?.includeEvidence ?? true,
            surveyEvidence: activeTpl.manifest?.surveyEvidence,
          });
        }
        if (docType === "bact" || docType === "baut") {
          return await appendBactBautAppendicesToDocxBuffer({
            baseDocxBuf: rendered,
            docType,
            lopId: lop.id,
            detail,
            includeEvidence: activeTpl.manifest?.includeEvidence ?? true,
            lop,
            sp,
            kontrak,
            tokenMap,
            bactBautEvidence: activeTpl.manifest?.bactBautEvidence,
          });
        }
        return rendered;
      } catch {
        // Fallback ke template referensi bawaan
      }
    }
  }

  const refTplPath = BUILTIN_REF_TEMPLATE_PATHS[docType];
  if (refTplPath) {
    try {
      const refBuf = await fs.readFile(refTplPath);
      const rendered = await renderDocxFromTemplateBuffer(refBuf, tokenMap);
      if (docType === "ba-survei") {
        return await appendSurveyAppendicesToDocxBuffer({
          baseDocxBuf: rendered,
          lopId: lop.id,
          detail,
          includeBoq: true,
          includeEvidence: true,
        });
      }
      if (docType === "bact" || docType === "baut") {
        return await appendBactBautAppendicesToDocxBuffer({
          baseDocxBuf: rendered,
          docType,
          lopId: lop.id,
          detail,
          includeEvidence: true,
          lop,
          sp,
          kontrak,
          tokenMap,
        });
      }
      return rendered;
    } catch {
      // Fallback ke generator programatik
    }
  }

  // Kumpulkan kandidat gambar lampiran sesuai jenis BA (maks 16 gambar agar ukuran dokumen cepat)
  const candidateImages: Array<{
    asset: LopUploadedAsset;
    bucket: string;
    caption: string;
    groupTitle: string;
  }> = [];
  const collectAsset = (
    asset: LopUploadedAsset | null | undefined,
    bucket: string,
    caption: string,
    groupTitle: string
  ) => {
    if (!asset) return;
    candidateImages.push({
      asset,
      bucket: extractBucketFromAssetUrl(asset.url, bucket),
      caption,
      groupTitle,
    });
  };

  if (docType === "ba-survei") {
    detail.surveiLingkunganFiles.forEach((a, i) =>
      collectAsset(
        a,
        "survei-lingkungan",
        `Evidence Lingkungan #${i + 1}: ${a.originalName}`,
        "LAMPIRAN EVIDENCE LINGKUNGAN"
      )
    );
    detail.otdrFiles.forEach((a, i) =>
      collectAsset(a, "otdr", `Evidence OTDR #${i + 1}: ${a.originalName}`, "LAMPIRAN EVIDENCE OTDR")
    );
    detail.kmlFiles.forEach((a, i) =>
      collectAsset(
        a,
        "kml",
        `Evidence KML / Jalur FO #${i + 1}: ${a.originalName}`,
        "LAMPIRAN EVIDENCE KML / JALUR FO"
      )
    );
    detail.evidentPekerjaanTasks.forEach((task) => {
      task.photos.forEach((p, idx) =>
        collectAsset(
          p,
          "evident-pekerjaan",
          `${task.label} #${idx + 1}`,
          `LAMPIRAN EVIDENCE ${task.label.toUpperCase()}`
        )
      );
    });
  } else if (docType === "bact") {
    detail.opmGroups.forEach((grp) => {
      if (grp.utamaPhoto) {
        collectAsset(
          grp.utamaPhoto,
          "opm",
          grp.utamaPhoto.caption?.trim() || `${grp.name} - Foto Utama`,
          "LAMPIRAN EVIDENCE OPM & PENGUKURAN PORT"
        );
      }
      grp.portPhotos.forEach((p, idx) =>
        collectAsset(
          p,
          "opm",
          p.caption?.trim() || `${grp.name} - Port ${idx + 1}`,
          "LAMPIRAN EVIDENCE OPM & PENGUKURAN PORT"
        )
      );
    });
    detail.otdrFiles.forEach((a, i) =>
      collectAsset(a, "otdr", `OTDR #${i + 1}: ${a.originalName}`, "LAMPIRAN EVIDENCE OTDR")
    );
    detail.formOpmFiles.forEach((a, i) =>
      collectAsset(a, "form-opm", `Form OPM #${i + 1}: ${a.originalName}`, "LAMPIRAN FORM OPM")
    );
  } else {
    detail.evidentUtGroups.forEach((grp) => {
      grp.photos.forEach((p, idx) =>
        collectAsset(
          p,
          "evident-ut",
          `${grp.label} #${idx + 1}`,
          `LAMPIRAN ${grp.label.toUpperCase()}`
        )
      );
    });
    detail.evidentPascaGroups.forEach((grp) => {
      grp.photos.forEach((p, idx) =>
        collectAsset(
          p,
          "evident-pasca",
          `${grp.label} ke-${idx + 1}`,
          `LAMPIRAN ${grp.label.toUpperCase()}`
        )
      );
    });
    detail.abdFiles.forEach((a, i) =>
      collectAsset(a, "abd", `ABD #${i + 1}: ${a.originalName}`, "LAMPIRAN AS BUILD DRAWING (ABD)")
    );
    detail.kmlFiles.forEach((a, i) =>
      collectAsset(
        a,
        "kml",
        `KML #${i + 1}: ${a.originalName}`,
        "LAMPIRAN EVIDENCE KML / JALUR FO"
      )
    );
  }

  const embeddedPhotos: EmbeddedPhoto[] = [];
  for (const item of candidateImages) {
    if (embeddedPhotos.length >= 16) break;
    const resolvedPath = resolveSafeUploadFile(lop.id, item.bucket, item.asset.fileName);
    if (!resolvedPath) continue;
    try {
      const buf = await fs.readFile(resolvedPath);
      const dim = readImageDimensions(buf, item.asset.mimeType, item.asset.originalName);
      if (!dim) continue;
      const scaled =
        docType === "ba-survei"
          ? scaleImageToTargetWidth(dim.width, dim.height)
          : scaleImageToEmu(dim.width, dim.height);
      const num = embeddedPhotos.length + 1;
      embeddedPhotos.push({
        rId: `rIdImg${num}`,
        fileName: `media/img_${num}.${dim.ext === "png" ? "png" : "jpg"}`,
        caption: item.caption,
        ext: dim.ext,
        mime: dim.mime,
        data: buf,
        emuWidth: scaled.emuWidth,
        emuHeight: scaled.emuHeight,
        groupTitle: item.groupTitle,
      });
    } catch {
      // Lewati file yang tidak ada/tidak bisa dibaca
    }
  }

  // Susun body XML
  const chunks: string[] = [];
  chunks.push(paragraphXml(meta.title, { bold: true, sizeHalfPt: 28, align: "center", spaceAfter: 40 }));
  chunks.push(paragraphXml(meta.subtitle, { sizeHalfPt: 19, align: "center", spaceAfter: 200 }));

  const kopRows = [
    ["Pekerjaan", ":", sp?.pekerjaan || "-"],
    [
      "No. Surat Pesanan",
      ":",
      sp ? `${sp.noSp} (Tanggal ${formatDateIndo(sp.tanggalSp)})` : "-",
    ],
    [
      "Kontrak KHS",
      ":",
      kontrak ? `${kontrak.noKhs} — ${kontrak.judul} (${formatDateIndo(kontrak.tanggal)})` : "-",
    ],
    ["Nama Lokasi / LOP", ":", lop.name],
    ["ID IHLD / ZRMM", ":", `${lop.idIhld || "-"} / ${lop.zrmm || lop.name || "-"}`],
    ["STO / District / Regional", ":", `${tokenMap.sto} / ${tokenMap.district} / ${tokenMap.regional}`],
    ["PID / WBS", ":", `${lop.pid || "-"} / ${lop.wbs || "-"}`],
    ["Pelaksana / Mandor", ":", `${tokenMap.pelaksana} / ${tokenMap.mandor}`],
    ["Project Manager (PM)", ":", pm ? `${pm.nama} (${pm.nik})` : "-"],
  ].map(([k, sep, v]) => {
    return `<w:tr>${makeTableCell(paragraphXml(k, { bold: true, spaceAfter: 20 }), 2500, { borderNone: true })}${makeTableCell(paragraphXml(sep, { spaceAfter: 20 }), 300, { borderNone: true })}${makeTableCell(paragraphXml(v, { spaceAfter: 20 }), 6838, { borderNone: true })}</w:tr>`;
  });
  chunks.push(makeTable([2500, 300, 6838], kopRows, true));

  const todayText = formatDateIndo();
  const introText =
    docType === "ba-survei"
      ? `Pada tanggal ${todayText}, telah dilaksanakan survei lapangan bersama untuk lokasi pekerjaan "${lop.name}" guna memastikan kelayakan rute, titik catuan, serta estimasi kebutuhan material DRM/BOQ.`
      : docType === "bact"
        ? `Pada tanggal ${todayText}, telah dilaksanakan Commissioning Test (pengujian redaman OPM, OTDR, dan pemeriksaan kesiapan jaringan) untuk lokasi "${lop.name}" sesuai standar teknis yang berlaku.`
        : `Pada tanggal ${todayText}, telah dilaksanakan Uji Terima (Acceptance Test) atas hasil pembangunan di lokasi "${lop.name}", dengan rincian volume aktual BOQ, kelengkapan dokumen, dan evidence lapangan sebagaimana terlampir.`;
  chunks.push(paragraphXml(introText, { sizeHalfPt: 20, spaceBefore: 180, spaceAfter: 180 }));

  // Tabel BOQ
  chunks.push(paragraphXml("I. RINCIAN VOLUME PEKERJAAN (BOQ)", { bold: true, sizeHalfPt: 22, spaceAfter: 100 }));

  if (detail.boqRows.length === 0) {
    chunks.push(
      paragraphXml("Belum ada baris BoQ terstruktur untuk lokasi ini.", {
        sizeHalfPt: 19,
        spaceAfter: 140,
      })
    );
  } else {
    chunks.push(
      buildVolumeBoqTableXml(detail.boqRows, {
        fontFamily: "Arial",
        totalWidthDxa: 9638,
      })
    );
  }

  // Kelengkapan Bahan & Berkas
  const pekPhotoCount = detail.evidentPekerjaanTasks.reduce((s, t) => s + t.photos.length, 0);
  const pascaPhotoCount = detail.evidentPascaGroups.reduce((s, g) => s + g.photos.length, 0);
  const opmPhotoCount = detail.opmGroups.reduce(
    (s, g) => s + (g.utamaPhoto ? 1 : 0) + g.portPhotos.length,
    0
  );
  const utPhotoCount = detail.evidentUtGroups.reduce((s, g) => s + g.photos.length, 0);

  chunks.push(paragraphXml("II. RINGKASAN KELENGKAPAN DOKUMEN & EVIDENCE", { bold: true, sizeHalfPt: 22, spaceBefore: 180, spaceAfter: 100 }));
  const chkRows = [
    ["Evidence Pekerjaan", `${pekPhotoCount} foto (${detail.evidentPekerjaanTasks.length} task)`],
    ["Evidence Pasca Pekerjaan", `${pascaPhotoCount} foto (${detail.evidentPascaGroups.length} label)`],
    ["Evidence ODP / OPM", `${opmPhotoCount} foto (${detail.opmGroups.length} ODP)`],
    ["OTDR / Form OPM", `${detail.otdrFiles.length} file OTDR · ${detail.formOpmFiles.length} file Form OPM`],
    ["KML / Mancore / ABD", `${detail.kmlFiles.length} KML · ${detail.mancoreFiles.length} Mancore · ${detail.abdFiles.length} ABD`],
    ["NDE & Evidence Uji Terima", `${detail.ndeUtFiles.length} NDE UT · ${utPhotoCount} foto Uji Terima`],
  ].map(([k, v]) => {
    return `<w:tr>${makeTableCell(paragraphXml(k, { bold: true, sizeHalfPt: 18, spaceAfter: 20 }), 3600)}${makeTableCell(paragraphXml(v, { sizeHalfPt: 18, spaceAfter: 20 }), 6038)}</w:tr>`;
  });
  chunks.push(makeTable([3600, 6038], chkRows));

  // Daftar Penandatangan
  const resolvedSigners: Array<{ slot: string; personel: MasterPersonel | null }> = [];
  for (const slot of db.penandatangans) {
    const matchesModule = slot.dipakaiDi.includes(meta.moduleLabel);
    const overrideId = lop.signers?.[slot.id];
    const effectiveId =
      overrideId === "__NONE__" ? "" : overrideId || slot.defaultPersonelId || "";
    const personel = effectiveId ? (personelMap.get(effectiveId) ?? null) : null;
    if (matchesModule || db.penandatangans.length <= 5) {
      resolvedSigners.push({ slot: slot.slot, personel });
    }
  }
  const activeSigners =
    resolvedSigners.length > 0
      ? resolvedSigners
      : db.penandatangans.map((slot) => {
          const ov = lop.signers?.[slot.id];
          const eid = ov === "__NONE__" ? "" : ov || slot.defaultPersonelId || "";
          return { slot: slot.slot, personel: eid ? (personelMap.get(eid) ?? null) : null };
        });

  chunks.push(paragraphXml("III. LEMBAR PENGESAHAN / PENANDA TANGAN", { bold: true, sizeHalfPt: 22, spaceBefore: 200, spaceAfter: 100 }));
  chunks.push(paragraphXml(`${lop.area || "Lokasi"}, ${todayText}`, { sizeHalfPt: 19, align: "right", spaceAfter: 120 }));

  if (activeSigners.length > 0) {
    const sigRowPairs: string[] = [];
    for (let i = 0; i < activeSigners.length; i += 2) {
      const pair = [activeSigners[i], activeSigners[i + 1]];
      const cellsXml = pair.map((entry) => {
        if (!entry) {
          return makeTableCell(paragraphXml("", { spaceAfter: 20 }), 4819, { borderNone: true });
        }
        const inner = [
          paragraphXml(entry.slot, { bold: true, sizeHalfPt: 19, align: "center", spaceAfter: 40 }),
          paragraphXml(entry.personel?.jabatan || " ", { sizeHalfPt: 18, align: "center", spaceAfter: 360 }),
          paragraphXml(entry.personel?.nama || "(..................................)", { bold: true, sizeHalfPt: 19, align: "center", spaceAfter: 20 }),
          paragraphXml(entry.personel?.nik ? `NIK. ${entry.personel.nik}` : "NIK. -", { sizeHalfPt: 18, align: "center", spaceAfter: 60 }),
        ].join("");
        return makeTableCell(inner, 4819);
      });
      sigRowPairs.push(`<w:tr>${cellsXml.join("")}</w:tr>`);
    }
    chunks.push(makeTable([4819, 4819], sigRowPairs));
  } else {
    chunks.push(
      paragraphXml(
        `Pelaksana: ${lop.pelaksana || "PT Mitra Akses Insani"} · Penanggung Jawab (PM): ${pm?.nama ?? "-"}`,
        { sizeHalfPt: 19, spaceAfter: 120 }
      )
    );
  }

  // Lampiran Foto Tersemat — setiap kelompok evidence wajib pada halaman tersendiri
  if (embeddedPhotos.length > 0) {
    const groupedMap = new Map<string, EmbeddedPhoto[]>();
    for (const photo of embeddedPhotos) {
      const key = photo.groupTitle || "LAMPIRAN EVIDENCE FOTO";
      const list = groupedMap.get(key) ?? [];
      list.push(docType === "ba-survei" ? { ...photo, caption: "" } : photo);
      groupedMap.set(key, list);
    }

    const fallbackDocPr = { nextId: 1 };
    const cols = docType === "ba-survei" ? 1 : 2;
    for (const [groupTitle, items] of groupedMap.entries()) {
      chunks.push(
        paragraphXml(groupTitle, {
          bold: true,
          sizeHalfPt: 22,
          align: "center",
          spaceAfter: 120,
          pageBreakBefore: true,
        })
      );
      chunks.push(
        buildPhotoGridTableXml({
          photos: items,
          cols,
          totalWidthDxa: 9638,
          fontFamily: "Arial",
          docPrState: fallbackDocPr,
          borderless: docType === "ba-survei",
        })
      );
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${chunks.join("\n")}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
</w:styles>`;

  const imgRels = embeddedPhotos
    .map(
      (img) =>
        `<Relationship Id="${img.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${img.fileName}"/>`
    )
    .join("");

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${imgRels}
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdDoc" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml);
  zip.file("_rels/.rels", rootRelsXml);
  zip.file("word/document.xml", documentXml);
  zip.file("word/styles.xml", stylesXml);
  zip.file("word/_rels/document.xml.rels", docRelsXml);
  for (const img of embeddedPhotos) {
    zip.file(`word/${img.fileName}`, img.data);
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
