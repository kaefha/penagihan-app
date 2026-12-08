import fs from "fs/promises";
import path from "path";
import JSZip from "jszip";
import { resolveSafeUploadFile } from "@/lib/lop-detail-db";
import {
  readTemplatesDb,
  renderDocxFromTemplateBuffer,
  resolveTemplateFilePath,
} from "@/lib/template-db";
import type {
  AppDatabase,
  CustomDocToken,
  LopBoqRow,
  LopProjectDetail,
  LopUploadedAsset,
  MasterKontrak,
  MasterLop,
  MasterPersonel,
  MasterSuratPesanan,
} from "@/types/opname";

export type BaDocType = "ba-survei" | "bact" | "baut";

interface EmbeddedPhoto {
  rId: string;
  fileName: string;
  caption: string;
  ext: "png" | "jpeg";
  mime: string;
  data: Buffer;
  emuWidth: number;
  emuHeight: number;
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
  }
): string {
  const pageBreak = opts?.pageBreakBefore ? "<w:pageBreakBefore/>" : "";
  const jc = opts?.align ? `<w:jc w:val="${opts.align}"/>` : "";
  const spacing = `<w:spacing w:before="${opts?.spaceBefore ?? 0}" w:after="${opts?.spaceAfter ?? 80}"/>`;
  const sz = opts?.sizeHalfPt ?? 20;
  const font = opts?.fontFamily ?? "Arial";
  const rPr = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${opts?.bold ? "<w:b/>" : ""}</w:rPr>`;
  return `<w:p><w:pPr>${pageBreak}${spacing}${jc}</w:pPr><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function makeTableCell(
  contentXml: string,
  widthDxa: number,
  opts?: { shadingFill?: string; vAlign?: "top" | "center"; borderNone?: boolean; gridSpan?: number }
): string {
  const span = opts?.gridSpan && opts.gridSpan > 1 ? `<w:gridSpan w:val="${opts.gridSpan}"/>` : "";
  const borders = opts?.borderNone
    ? `<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>`
    : "";
  const shd = opts?.shadingFill
    ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shadingFill}"/>`
    : "";
  const vAlign = opts?.vAlign ? `<w:vAlign w:val="${opts.vAlign}"/>` : "";
  const margins = `<w:tcMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>`;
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
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalWidth}" w:type="dxa"/>${tblBorders}</w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml.join("")}</w:tbl>`;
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
  fontFamily: string
): string {
  const hasCaption = Boolean(photo.caption && photo.caption.trim());
  const drawingPara =
    `<w:p><w:pPr><w:spacing w:before="60" w:after="${hasCaption ? 60 : 140}"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">` +
    `<wp:extent cx="${photo.emuWidth}" cy="${photo.emuHeight}"/>` +
    `<wp:docPr id="${docPrId}" name="Survey Photo ${docPrId}"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(photo.fileName)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${photo.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${photo.emuWidth}" cy="${photo.emuHeight}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;

  if (!hasCaption) return drawingPara;

  return (
    drawingPara +
    paragraphXml(photo.caption, {
      sizeHalfPt: 18,
      align: "center",
      spaceAfter: 80,
      fontFamily,
    })
  );
}

function buildPhotoGridTableXml(opts: {
  photos: EmbeddedPhoto[];
  cols: 1 | 2;
  totalWidthDxa: number;
  fontFamily: string;
  docPrState: { nextId: number };
  borderless?: boolean;
}): string {
  const colWidth = Math.floor(opts.totalWidthDxa / opts.cols);
  const colWidths = Array.from({ length: opts.cols }, () => colWidth);
  const rows: string[] = [];

  for (let i = 0; i < opts.photos.length; i += opts.cols) {
    const cells: string[] = [];
    for (let c = 0; c < opts.cols; c += 1) {
      const photo = opts.photos[i + c];
      if (!photo) {
        cells.push(
          makeTableCell(paragraphXml("", { spaceAfter: 20, fontFamily: opts.fontFamily }), colWidth, {
            borderNone: opts.borderless,
          })
        );
      } else {
        const curDocPrId = opts.docPrState.nextId++;
        cells.push(
          makeTableCell(buildPhotoCellContentXml(photo, curDocPrId, opts.fontFamily), colWidth, {
            vAlign: "center",
            borderNone: opts.borderless,
          })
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

function buildSurveyBoqTableXml(rows: LopBoqRow[], fontFamily: string): string {
  const boqTotals = summarizeBoq(rows);
  const widths = [550, 1450, 2876, 650, 750, 750, 2000];
  const header = makeTableRow(
    [
      ["No", widths[0], "center"],
      ["Designator", widths[1], "left"],
      ["Uraian Pekerjaan", widths[2], "left"],
      ["Sat", widths[3], "center"],
      ["DRM", widths[4], "right"],
      ["Aktual", widths[5], "right"],
      ["Nilai Aktual", widths[6], "right"],
    ]
      .map(([label, w, align]) =>
        makeTableCell(
          paragraphXml(String(label), {
            bold: true,
            sizeHalfPt: 18,
            align: align as "left" | "center" | "right",
            spaceAfter: 20,
            fontFamily,
          }),
          Number(w),
          { shadingFill: "F3F4F6" }
        )
      )
      .join(""),
    { cantSplit: true, tblHeader: true }
  );

  const body = rows.map((row, idx) => {
    const rowTotal = Math.round(
      Number(row.aktual || 0) * (Number(row.hargaMaterial || 0) + Number(row.hargaJasa || 0))
    );
    return makeTableRow(
      [
        [String(idx + 1), widths[0], "center"],
        [row.code, widths[1], "left"],
        [row.uraian, widths[2], "left"],
        [row.satuan, widths[3], "center"],
        [String(row.drm ?? 0), widths[4], "right"],
        [String(row.aktual ?? 0), widths[5], "right"],
        [formatRupiah(rowTotal), widths[6], "right"],
      ]
        .map(([val, w, align]) =>
          makeTableCell(
            paragraphXml(String(val), {
              sizeHalfPt: 18,
              align: align as "left" | "center" | "right",
              spaceAfter: 20,
              fontFamily,
            }),
            Number(w)
          )
        )
        .join(""),
      { cantSplit: true }
    );
  });

  const labelWidth = widths[0] + widths[1] + widths[2] + widths[3] + widths[4] + widths[5];
  const summaryRows = [
    ["Total Material", formatRupiah(boqTotals.material), "FAFAFA", 18],
    ["Total Jasa", formatRupiah(boqTotals.jasa), "FAFAFA", 18],
    ["TOTAL NILAI BOQ SURVEI", formatRupiah(boqTotals.total), "F3F4F6", 19],
  ].map(([label, val, fill, sz]) =>
    makeTableRow(
      makeTableCell(
        paragraphXml(String(label), {
          bold: true,
          sizeHalfPt: Number(sz),
          align: "right",
          spaceAfter: 20,
          fontFamily,
        }),
        labelWidth,
        { shadingFill: String(fill), gridSpan: 6 }
      ) +
        makeTableCell(
          paragraphXml(String(val), {
            bold: true,
            sizeHalfPt: Number(sz),
            align: "right",
            spaceAfter: 20,
            fontFamily,
          }),
          widths[6],
          { shadingFill: String(fill) }
        ),
      { cantSplit: true }
    )
  );

  return makeTable(widths, [header, ...body, ...summaryRows]);
}

async function appendSurveyAppendicesToDocxBuffer({
  baseDocxBuf,
  lopId,
  detail,
  includeBoq,
  includeEvidence,
}: {
  baseDocxBuf: Buffer;
  lopId: string;
  detail: LopProjectDetail;
  includeBoq: boolean;
  includeEvidence: boolean;
}): Promise<Buffer> {
  const fontFamily = "Arial Narrow";
  const rIdState = { nextSeq: 1 };
  const docPrState = { nextId: 100001 };
  const allPhotos: EmbeddedPhoto[] = [];
  const sectionChunks: string[] = [];

  const appendEvidenceSectionPage = async (opts: {
    title: string;
    subtitle: string;
    assets: LopUploadedAsset[];
    fallbackBucket: string;
    captionPrefix: string;
    cols: 1 | 2;
    maxW: number;
    maxH: number;
  }) => {
    if (opts.assets.length === 0) return;
    const loaded = await loadSectionMedia({
      lopId,
      assets: opts.assets,
      fallbackBucket: opts.fallbackBucket,
      captionPrefix: opts.captionPrefix,
      rIdState,
      maxW: opts.maxW,
      maxH: opts.maxH,
      scaleMode: "targetWidth",
      includeCaption: false,
    });
    if (loaded.photos.length === 0 && loaded.nonImageNames.length === 0) return;

    sectionChunks.push(
      paragraphXml(opts.title, {
        bold: true,
        sizeHalfPt: 26,
        align: "center",
        spaceAfter: 40,
        fontFamily,
        pageBreakBefore: true,
      })
    );
    sectionChunks.push(
      paragraphXml(opts.subtitle, {
        sizeHalfPt: 19,
        align: "center",
        spaceAfter: 160,
        fontFamily,
      })
    );

    if (loaded.photos.length > 0) {
      allPhotos.push(...loaded.photos);
      sectionChunks.push(
        buildPhotoGridTableXml({
          photos: loaded.photos,
          cols: opts.cols,
          totalWidthDxa: 9026,
          fontFamily,
          docPrState,
          borderless: true,
        })
      );
    }

    if (loaded.nonImageNames.length > 0) {
      sectionChunks.push(
        paragraphXml("Daftar Berkas Pendukung:", {
          bold: true,
          sizeHalfPt: 19,
          spaceBefore: loaded.photos.length > 0 ? 140 : 0,
          spaceAfter: 60,
          fontFamily,
        })
      );
      sectionChunks.push(buildFileListTableXml(loaded.nonImageNames, fontFamily));
    }
  };

  // Halaman tersendiri 1: Evidence Lingkungan
  if (includeEvidence) {
    await appendEvidenceSectionPage({
      title: "LAMPIRAN EVIDENCE LINGKUNGAN",
      subtitle: "Dokumentasi Kondisi Lingkungan & Lapangan Hasil Survei",
      assets: detail.surveiLingkunganFiles,
      fallbackBucket: "survei-lingkungan",
      captionPrefix: "Evidence Lingkungan",
      cols: 1,
      maxW: SURVEY_PHOTO_TARGET_WIDTH_EMU,
      maxH: SURVEY_PHOTO_MAX_HEIGHT_EMU,
    });
  }

  // Halaman tersendiri 2: BOQ Survei
  if (includeBoq && (detail.boqRows.length > 0 || detail.boqAttachments.length > 0)) {
    const boqMedia = await loadSectionMedia({
      lopId,
      assets: detail.boqAttachments,
      fallbackBucket: "boq",
      captionPrefix: "Lampiran BOQ",
      rIdState,
      maxW: SURVEY_PHOTO_TARGET_WIDTH_EMU,
      maxH: SURVEY_PHOTO_MAX_HEIGHT_EMU,
      scaleMode: "targetWidth",
      includeCaption: false,
    });

    if (
      detail.boqRows.length > 0 ||
      boqMedia.photos.length > 0 ||
      boqMedia.nonImageNames.length > 0
    ) {
      sectionChunks.push(
        paragraphXml("LAMPIRAN BOQ SURVEI", {
          bold: true,
          sizeHalfPt: 26,
          align: "center",
          spaceAfter: 40,
          fontFamily,
          pageBreakBefore: true,
        })
      );
      sectionChunks.push(
        paragraphXml("Rincian Kebutuhan Material & Jasa Hasil Survei Lapangan", {
          sizeHalfPt: 19,
          align: "center",
          spaceAfter: 160,
          fontFamily,
        })
      );

      if (detail.boqRows.length > 0) {
        sectionChunks.push(buildSurveyBoqTableXml(detail.boqRows, fontFamily));
      }

      if (boqMedia.photos.length > 0) {
        allPhotos.push(...boqMedia.photos);
        sectionChunks.push(
          paragraphXml("Lampiran Gambar BOQ Survei:", {
            bold: true,
            sizeHalfPt: 19,
            spaceBefore: 160,
            spaceAfter: 80,
            fontFamily,
          })
        );
        sectionChunks.push(
          buildPhotoGridTableXml({
            photos: boqMedia.photos,
            cols: 1,
            totalWidthDxa: 9026,
            fontFamily,
            docPrState,
            borderless: true,
          })
        );
      }

      if (boqMedia.nonImageNames.length > 0) {
        sectionChunks.push(
          paragraphXml("Berkas Lampiran BOQ:", {
            bold: true,
            sizeHalfPt: 19,
            spaceBefore: 140,
            spaceAfter: 60,
            fontFamily,
          })
        );
        sectionChunks.push(buildFileListTableXml(boqMedia.nonImageNames, fontFamily));
      }
    }
  }

  // Halaman tersendiri 3: Evidence OTDR
  if (includeEvidence) {
    await appendEvidenceSectionPage({
      title: "LAMPIRAN EVIDENCE OTDR",
      subtitle: "Hasil Ukur / Trace OTDR Survei",
      assets: detail.otdrFiles,
      fallbackBucket: "otdr",
      captionPrefix: "OTDR",
      cols: 1,
      maxW: SURVEY_PHOTO_TARGET_WIDTH_EMU,
      maxH: SURVEY_PHOTO_MAX_HEIGHT_EMU,
    });
  }

  // Halaman tersendiri 4: Evidence KML / Jalur FO
  if (includeEvidence) {
    await appendEvidenceSectionPage({
      title: "LAMPIRAN EVIDENCE KML / JALUR FO",
      subtitle: "Peta Jalur & Rute Kabel Fiber Optic Hasil Survei",
      assets: detail.kmlFiles,
      fallbackBucket: "kml",
      captionPrefix: "KML / Jalur FO",
      cols: 1,
      maxW: SURVEY_PHOTO_TARGET_WIDTH_EMU,
      maxH: SURVEY_PHOTO_MAX_HEIGHT_EMU,
    });
  }

  if (sectionChunks.length === 0) {
    return baseDocxBuf;
  }

  const zip = await JSZip.loadAsync(baseDocxBuf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return baseDocxBuf;

  let docXml = await docFile.async("string");
  docXml = docXml.replace(/<w:document\b([^>]*)>/, (full, attrs: string) => {
    let updatedAttrs = attrs;
    if (!updatedAttrs.includes("xmlns:r=")) {
      updatedAttrs +=
        ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    }
    if (!updatedAttrs.includes("xmlns:wp=")) {
      updatedAttrs +=
        ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
    }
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
  const rawOdpAwal = detail.opmConfig?.odpAwal?.trim() || "";
  const catuanOrigin =
    lop.sto?.trim() || (rawOdpAwal && rawOdpAwal !== "ODP-001" ? rawOdpAwal : "");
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
    district: lop.area || "-",
    lokasi: lop.name || "-",
    regional: lop.region || "-",
    region: lop.region || "-",
    sto: lop.sto || "-",
    titik_catuan: catuanOrigin || "-",
    rute_survei: ruteSurvei,
    pelaksana: lop.pelaksana || "PT. TELKOM AKSES",
    subcon: lop.subcon || "-",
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
  docType: BaDocType;
  db: AppDatabase;
  lop: MasterLop;
  detail: LopProjectDetail;
  customTokens: CustomDocToken[];
}): Record<string, string> {
  const sp = db.suratPesanans.find((s) => s.id === lop.suratPesananId) ?? null;
  const kontrak = sp ? (db.kontraks.find((k) => k.id === sp.kontrakId) ?? null) : null;
  const pm = db.personels.find((p) => p.id === lop.pmPersonelId) ?? null;
  const personelMap = new Map(db.personels.map((p) => [p.id, p]));

  return buildTokenMap({
    docType,
    db,
    lop,
    sp,
    kontrak,
    pm,
    personelMap,
    detail,
    customTokens,
  });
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
  const kontrak = sp ? (db.kontraks.find((k) => k.id === sp.kontrakId) ?? null) : null;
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
      return rendered;
    } catch {
      // Fallback ke generator programatik
    }
  }

  // Kumpulkan kandidat gambar lampiran sesuai jenis BA (maks 16 gambar agar ukuran dokumen cepat)
  const candidateImages: Array<{ asset: LopUploadedAsset; bucket: string; caption: string }> = [];
  const collectAsset = (asset: LopUploadedAsset | null | undefined, bucket: string, caption: string) => {
    if (!asset) return;
    candidateImages.push({
      asset,
      bucket: extractBucketFromAssetUrl(asset.url, bucket),
      caption,
    });
  };

  if (docType === "ba-survei") {
    detail.surveiLingkunganFiles.forEach((a, i) =>
      collectAsset(a, "survei-lingkungan", `Evidence Lingkungan #${i + 1}: ${a.originalName}`)
    );
    detail.otdrFiles.forEach((a, i) =>
      collectAsset(a, "otdr", `Evidence OTDR #${i + 1}: ${a.originalName}`)
    );
    detail.kmlFiles.forEach((a, i) =>
      collectAsset(a, "kml", `Evidence KML / Jalur FO #${i + 1}: ${a.originalName}`)
    );
    detail.evidentPekerjaanTasks.forEach((task) => {
      task.photos.forEach((p, idx) =>
        collectAsset(p, "evident-pekerjaan", `${task.label} #${idx + 1}`)
      );
    });
  } else if (docType === "bact") {
    detail.opmGroups.forEach((grp) => {
      if (grp.utamaPhoto) collectAsset(grp.utamaPhoto, "opm", `${grp.name} - Foto Utama`);
      grp.portPhotos.forEach((p, idx) =>
        collectAsset(p, "opm", `${grp.name} - Port ${idx + 1}`)
      );
    });
    detail.otdrFiles.forEach((a, i) => collectAsset(a, "otdr", `OTDR #${i + 1}: ${a.originalName}`));
    detail.formOpmFiles.forEach((a, i) => collectAsset(a, "form-opm", `Form OPM #${i + 1}: ${a.originalName}`));
  } else {
    detail.evidentUtGroups.forEach((grp) => {
      grp.photos.forEach((p, idx) =>
        collectAsset(p, "evident-ut", `${grp.label} #${idx + 1}`)
      );
    });
    detail.evidentPascaGroups.forEach((grp) => {
      grp.photos.forEach((p, idx) =>
        collectAsset(p, "evident-pasca", `${grp.label} ke-${idx + 1}`)
      );
    });
    detail.abdFiles.forEach((a, i) => collectAsset(a, "abd", `ABD #${i + 1}: ${a.originalName}`));
    detail.kmlFiles.forEach((a, i) => collectAsset(a, "kml", `KML #${i + 1}: ${a.originalName}`));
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
    ["STO / District / Regional", ":", `${lop.sto || "-"} / ${lop.area || "-"} / ${lop.region || "-"}`],
    ["PID / WBS", ":", `${lop.pid || "-"} / ${lop.wbs || "-"}`],
    ["Pelaksana / Subcon", ":", `${lop.pelaksana || "PT. TELKOM AKSES"} / ${lop.subcon || "-"}`],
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
  const boqTotals = summarizeBoq(detail.boqRows);

  if (detail.boqRows.length === 0) {
    chunks.push(
      paragraphXml(
        `Belum ada baris BoQ terstruktur untuk lokasi ini (Nilai SP tercatat: ${
          lop.nilaiSp && lop.nilaiSp > 0 ? formatRupiah(lop.nilaiSp) : "-"
        }).`,
        { sizeHalfPt: 19, spaceAfter: 140 }
      )
    );
  } else {
    const boqHeader = `<w:tr>${[
      ["No", 600, "center"],
      ["Designator", 1700, "left"],
      ["Uraian Pekerjaan", 3238, "left"],
      ["Sat", 700, "center"],
      ["DRM", 800, "right"],
      ["Aktual", 800, "right"],
      ["Nilai Aktual", 1800, "right"],
    ]
      .map(([h, w, a]) =>
        makeTableCell(
          paragraphXml(String(h), { bold: true, sizeHalfPt: 18, align: a as "left" | "center" | "right", spaceAfter: 20 }),
          Number(w),
          { shadingFill: "F3F4F6" }
        )
      )
      .join("")}</w:tr>`;

    const boqBody = detail.boqRows.map((row, idx) => {
      const rowTotal = Math.round(Number(row.aktual || 0) * (Number(row.hargaMaterial || 0) + Number(row.hargaJasa || 0)));
      return `<w:tr>${[
        [String(idx + 1), 600, "center"],
        [row.code, 1700, "left"],
        [row.uraian, 3238, "left"],
        [row.satuan, 700, "center"],
        [String(row.drm ?? 0), 800, "right"],
        [String(row.aktual ?? 0), 800, "right"],
        [formatRupiah(rowTotal), 1800, "right"],
      ]
        .map(([val, w, a]) =>
          makeTableCell(
            paragraphXml(String(val), { sizeHalfPt: 17, align: a as "left" | "center" | "right", spaceAfter: 20 }),
            Number(w)
          )
        )
        .join("")}</w:tr>`;
    });

    const boqSummary = `<w:tr>${makeTableCell(
      paragraphXml("Total Material", { bold: true, sizeHalfPt: 18, align: "right", spaceAfter: 20 }),
      7838,
      { shadingFill: "FAFAFA", gridSpan: 6 }
    )}${makeTableCell(
      paragraphXml(formatRupiah(boqTotals.material), { bold: true, sizeHalfPt: 18, align: "right", spaceAfter: 20 }),
      1800,
      { shadingFill: "FAFAFA" }
    )}</w:tr>`;
    const boqSummaryJasa = `<w:tr>${makeTableCell(
      paragraphXml("Total Jasa", { bold: true, sizeHalfPt: 18, align: "right", spaceAfter: 20 }),
      7838,
      { shadingFill: "FAFAFA", gridSpan: 6 }
    )}${makeTableCell(
      paragraphXml(formatRupiah(boqTotals.jasa), { bold: true, sizeHalfPt: 18, align: "right", spaceAfter: 20 }),
      1800,
      { shadingFill: "FAFAFA" }
    )}</w:tr>`;
    const boqSummaryTotal = `<w:tr>${makeTableCell(
      paragraphXml("TOTAL NILAI BOQ AKTUAL", { bold: true, sizeHalfPt: 19, align: "right", spaceAfter: 20 }),
      7838,
      { shadingFill: "F3F4F6", gridSpan: 6 }
    )}${makeTableCell(
      paragraphXml(formatRupiah(boqTotals.total), { bold: true, sizeHalfPt: 19, align: "right", spaceAfter: 20 }),
      1800,
      { shadingFill: "F3F4F6" }
    )}</w:tr>`;

    chunks.push(
      makeTable([600, 1700, 3238, 700, 800, 800, 1800], [
        boqHeader,
        ...boqBody,
        boqSummary,
        boqSummaryJasa,
        boqSummaryTotal,
      ])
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
        `Pelaksana: ${lop.pelaksana || "PT. TELKOM AKSES"} · Penanggung Jawab (PM): ${pm?.nama ?? "-"}`,
        { sizeHalfPt: 19, spaceAfter: 120 }
      )
    );
  }

  // Lampiran Foto Tersemat
  if (embeddedPhotos.length > 0) {
    if (docType === "ba-survei") {
      const baGroups = [
        {
          title: "LAMPIRAN EVIDENCE LINGKUNGAN",
          items: embeddedPhotos
            .filter((p) => p.caption.startsWith("Evidence Lingkungan"))
            .map((p) => ({ ...p, caption: "" })),
        },
        {
          title: "LAMPIRAN EVIDENCE OTDR",
          items: embeddedPhotos
            .filter((p) => p.caption.startsWith("Evidence OTDR"))
            .map((p) => ({ ...p, caption: "" })),
        },
        {
          title: "LAMPIRAN EVIDENCE KML / JALUR FO",
          items: embeddedPhotos
            .filter((p) => p.caption.startsWith("Evidence KML"))
            .map((p) => ({ ...p, caption: "" })),
        },
        {
          title: "LAMPIRAN EVIDENCE LAINNYA",
          items: embeddedPhotos
            .filter(
              (p) =>
                !p.caption.startsWith("Evidence Lingkungan") &&
                !p.caption.startsWith("Evidence OTDR") &&
                !p.caption.startsWith("Evidence KML")
            )
            .map((p) => ({ ...p, caption: "" })),
        },
      ].filter((g) => g.items.length > 0);

      const fallbackDocPr = { nextId: 1 };
      for (const grp of baGroups) {
        chunks.push(
          paragraphXml(grp.title, {
            bold: true,
            sizeHalfPt: 22,
            align: "center",
            spaceAfter: 120,
            pageBreakBefore: true,
          })
        );
        chunks.push(
          buildPhotoGridTableXml({
            photos: grp.items,
            cols: 1,
            totalWidthDxa: 9638,
            fontFamily: "Arial",
            docPrState: fallbackDocPr,
            borderless: true,
          })
        );
      }
    } else {
      chunks.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
      chunks.push(paragraphXml("IV. LAMPIRAN EVIDENCE FOTO", { bold: true, sizeHalfPt: 22, spaceAfter: 120 }));
      chunks.push(
        buildPhotoGridTableXml({
          photos: embeddedPhotos,
          cols: 2,
          totalWidthDxa: 9638,
          fontFamily: "Arial",
          docPrState: { nextId: 1 },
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
