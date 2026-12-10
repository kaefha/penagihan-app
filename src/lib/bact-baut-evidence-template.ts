import JSZip from "jszip";
import { replaceTelkomAksesLogoInDocxBuffer } from "@/lib/logo-mai";
import {
  buildEqualGridColWidths,
  computeCaptionIndentDxa,
  getBactBautGridMetrics,
  normalizeBactBautEvidenceSettings,
} from "@/lib/survey-evidence-settings";
import {
  buildSampleBoqTableXml,
  createProtoCanvas,
  encodeRgbaToPng,
  removeBookmarkBlockFromXml,
} from "@/lib/survey-evidence-template";
import type { BactBautEvidenceSettings } from "@/types/opname";

export { getBactBautGridMetrics, normalizeBactBautEvidenceSettings };

export const BACT_BAUT_PROTO_BOOKMARK_NAME = "EFHA_BACT_BAUT_PROTO";
const BACT_BAUT_PROTO_BOOKMARK_ID = "98101";

function escapeXml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Bangun paragraf page-break eksplisit (`w:br w:type="page"`) yang konsisten
 * di Microsoft Word, `docx-preview`, maupun Canvas Editor.
 */
export function pageBreakParagraphXml(): string {
  return '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr><w:r><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr><w:br w:type="page"/></w:r></w:p>';
}

/**
 * Bersihkan paragraf kosong di akhir body (tepat sebelum `w:sectPr` terakhir),
 * takeout bagian ABD pada BAUT bila masih ada di template, dan konversi `w:pageBreakBefore`
 * menjadi page-break eksplisit (kecuali tepat setelah `w:sectPr`).
 */
export function normalizeBaseDocxForAppending(
  docXml: string,
  docType: "bact" | "baut"
): string {
  const bodyMatch = docXml.match(/<w:body\b[^>]*>([\s\S]*?)<\/w:body>/);
  if (!bodyMatch) return docXml;

  const bodyInner = bodyMatch[1];
  const lastSectIdx = bodyInner.lastIndexOf("<w:sectPr");
  const trailingSect = lastSectIdx >= 0 ? bodyInner.slice(lastSectIdx) : "";
  let mainContent = lastSectIdx >= 0 ? bodyInner.slice(0, lastSectIdx) : bodyInner;

  if (docType === "baut") {
    const abdHeadingRegex = /<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*?<\/w:p>/g;
    let match: RegExpExecArray | null;
    while ((match = abdHeadingRegex.exec(mainContent)) !== null) {
      const plain = match[0].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
      if (/^BERITA ACARA AS\s*BUIL[TD]\s*DRAWING/i.test(plain)) {
        mainContent = mainContent.slice(0, match.index);
        break;
      }
    }
  }

  // Hapus paragraf kosong maupun pure page-break yatim di ujung sebelum sectPr terakhir agar tidak memicu halaman kosong
  while (true) {
    const trimmed = mainContent.replace(/\s+$/, "");
    if (!trimmed.endsWith("</w:p>")) break;
    const closeIdx = trimmed.length - "</w:p>".length;
    const lastSpaceP = trimmed.lastIndexOf("<w:p ", closeIdx);
    const lastExactP = trimmed.lastIndexOf("<w:p>", closeIdx);
    const openIdx = Math.max(lastSpaceP, lastExactP);
    if (openIdx < 0) break;
    const pXml = trimmed.slice(openIdx);
    if (/<\/w:tbl>/i.test(pXml)) break;
    const hasContent = /<w:t\b|<w:drawing\b|<w:pict\b/i.test(pXml);
    if (hasContent) break;
    mainContent = trimmed.slice(0, openIdx);
  }

  let prevHadSectPr = false;
  mainContent = mainContent.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (pXml) => {
    const hasSectPr = /<w:sectPr\b/.test(pXml);
    const hasPageBreakBefore = /<w:pageBreakBefore\b[^>]*\/>/.test(pXml);
    let updated = pXml;
    if (hasPageBreakBefore) {
      updated = updated.replace(/<w:pageBreakBefore\b[^>]*\/>/g, "");
      if (!prevHadSectPr) {
        updated = `${pageBreakParagraphXml()}\n${updated}`;
      }
    }
    prevHadSectPr = hasSectPr;
    return updated;
  });

  const newBodyInner = `${mainContent}${trailingSect}`;
  return docXml.replace(bodyMatch[1], () => newBodyInner);
}

function pXml(
  text: string,
  opts?: {
    bold?: boolean;
    sizeHalfPt?: number;
    align?: "left" | "center" | "right";
    spaceBefore?: number;
    spaceAfter?: number;
    fontFamily?: string;
    colorHex?: string;
    indLeftDxa?: number;
    indRightDxa?: number;
  }
): string {
  const jc = opts?.align ? `<w:jc w:val="${opts.align}"/>` : "";
  const spacing = `<w:spacing w:before="${opts?.spaceBefore ?? 0}" w:after="${opts?.spaceAfter ?? 60}"/>`;
  const ind =
    opts?.indLeftDxa || opts?.indRightDxa
      ? `<w:ind w:left="${opts.indLeftDxa ?? 0}" w:right="${opts.indRightDxa ?? 0}"/>`
      : "";
  const sz = opts?.sizeHalfPt ?? 18;
  const font = escapeXml(opts?.fontFamily ?? "Arial Narrow");
  const color = opts?.colorHex ? `<w:color w:val="${opts.colorHex}"/>` : "";
  const rPr = `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${color}${opts?.bold ? "<w:b/>" : ""}</w:rPr>`;
  return `<w:p><w:pPr>${spacing}${ind}${jc}</w:pPr><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

export function buildEvidenceHeaderTableXml(
  rows: Array<{ label: string; value: string }>,
  fontFamily: string,
  totalWidthDxa: number
): string {
  const labelW = Math.min(2200, Math.round(totalWidthDxa * 0.24));
  const colonW = 200;
  const valW = Math.max(2000, totalWidthDxa - labelW - colonW);
  const widths = [labelW, colonW, valW];

  const tableRows = rows
    .map((row, idx) => {
      const isLast = idx === rows.length - 1;
      const bottomBorder = isLast
        ? '<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="334155"/><w:right w:val="none"/></w:tcBorders>'
        : '<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>';

      const cell = (text: string, w: number, bold = false) =>
        `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${bottomBorder}<w:tcMar><w:top w:w="18" w:type="dxa"/><w:left w:w="40" w:type="dxa"/><w:bottom w:w="${isLast ? 55 : 18}" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tcMar></w:tcPr>${pXml(
          text,
          { bold, sizeHalfPt: 17, spaceAfter: 0, fontFamily }
        )}</w:tc>`;

      return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(row.label, widths[0], true)}${cell(
        ":",
        widths[1],
        false
      )}${cell(row.value, widths[2], false)}</w:tr>`;
    })
    .join("");

  return `<w:tbl><w:tblPr><w:tblW w:w="${totalWidthDxa}" w:type="dxa"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="single" w:sz="8" w:space="0" w:color="334155"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr><w:tblGrid>${widths
    .map((w) => `<w:gridCol w:w="${w}"/>`)
    .join("")}</w:tblGrid>${tableRows}</w:tbl>`;
}

export function buildTimUtSignatureXml(opts: {
  printableDxa: number;
  fontFamily: string;
  districtLabel: string;
  tanggalLabel: string;
  pelaksanaLabel: string;
  namaTif: string;
  nikTif: string;
  namaTa: string;
  nikTa: string;
}): string {
  const {
    printableDxa,
    fontFamily,
    districtLabel,
    tanggalLabel,
    pelaksanaLabel,
    namaTif,
    nikTif,
    namaTa,
    nikTa,
  } = opts;
  const halfW = Math.floor(printableDxa / 2);
  const rightW = printableDxa - halfW;
  const noneBorders =
    '<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>';

  const leftCell = `<w:tc><w:tcPr><w:tcW w:w="${halfW}" w:type="dxa"/>${noneBorders}<w:tcMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/></w:tcPr>${[
    pXml("", { sizeHalfPt: 17, align: "center", spaceAfter: 0, fontFamily }),
    pXml("TIM UJI TERIMA", { sizeHalfPt: 17, align: "center", spaceAfter: 20, fontFamily }),
    pXml("PT. Telkom Infrastruktur Indonesia", {
      sizeHalfPt: 17,
      align: "center",
      spaceAfter: 440,
      fontFamily,
    }),
    pXml(namaTif, { bold: true, sizeHalfPt: 17, align: "center", spaceAfter: 20, fontFamily }),
    pXml(`NIK. ${nikTif}`.trim(), {
      bold: true,
      sizeHalfPt: 17,
      align: "center",
      spaceAfter: 0,
      fontFamily,
    }),
  ].join("")}</w:tc>`;

  const rightCell = `<w:tc><w:tcPr><w:tcW w:w="${rightW}" w:type="dxa"/>${noneBorders}<w:tcMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar><w:vAlign w:val="top"/></w:tcPr>${[
    pXml(`${districtLabel}, ${tanggalLabel}`, {
      sizeHalfPt: 17,
      align: "center",
      spaceAfter: 20,
      fontFamily,
    }),
    pXml("TIM UJI TERIMA", { sizeHalfPt: 17, align: "center", spaceAfter: 20, fontFamily }),
    pXml(pelaksanaLabel, { sizeHalfPt: 17, align: "center", spaceAfter: 440, fontFamily }),
    pXml(namaTa, { bold: true, sizeHalfPt: 17, align: "center", spaceAfter: 20, fontFamily }),
    pXml(`NIK. ${nikTa}`.trim(), {
      bold: true,
      sizeHalfPt: 17,
      align: "center",
      spaceAfter: 0,
      fontFamily,
    }),
  ].join("")}</w:tc>`;

  return `<w:tbl><w:tblPr><w:tblW w:w="${printableDxa}" w:type="dxa"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="${halfW}"/><w:gridCol w:w="${rightW}"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${leftCell}${rightCell}</w:tr></w:tbl>`;
}

function generateProtoBoxPng(label: string, subtitle: string, width = 480, height = 340): Buffer {
  const cv = createProtoCanvas(width, height, [248, 250, 252]);
  cv.fillRect(10, 10, width - 20, height - 20, [241, 245, 249]);
  cv.drawDashedRect(10, 10, width - 20, height - 20, [148, 163, 184]);
  cv.fillRect(0, 0, width, 34, [51, 65, 85]);
  cv.drawTextCentered(label.slice(0, 32), 10, 2, [255, 255, 255]);
  cv.drawTextCentered(subtitle.slice(0, 34), Math.round(height / 2) - 8, 2, [71, 85, 105]);
  cv.drawTextCentered("PROTOTYPE SIMULASI", Math.round(height * 0.72), 2, [100, 116, 139]);
  return encodeRgbaToPng(width, height, cv.data);
}

function protoImageCellParaXml(opts: {
  rId: string;
  fileName: string;
  emuW: number;
  emuH: number;
  docPrId: number;
  caption?: string;
  fontFamily: string;
  containerWidthDxa?: number;
}): string {
  const drawing =
    `<w:p><w:pPr><w:spacing w:before="20" w:after="${opts.caption ? 20 : 40}"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">` +
    `<wp:extent cx="${opts.emuW}" cy="${opts.emuH}"/>` +
    `<wp:docPr id="${opts.docPrId}" name="Proto BB ${opts.docPrId}"/>` +
    `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
    `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
    `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${opts.docPrId}" name="${escapeXml(opts.fileName)}"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${opts.rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${opts.emuW}" cy="${opts.emuH}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  if (!opts.caption) return drawing;
  const captionIndent =
    opts.containerWidthDxa && opts.containerWidthDxa > 0
      ? computeCaptionIndentDxa(opts.containerWidthDxa, opts.emuW, "center")
      : { leftDxa: 0, rightDxa: 0 };
  return (
    drawing +
    pXml(opts.caption, {
      sizeHalfPt: 15,
      align: "center",
      spaceAfter: 30,
      fontFamily: opts.fontFamily,
      indLeftDxa: captionIndent.leftDxa,
      indRightDxa: captionIndent.rightDxa,
    })
  );
}

/**
 * Periksa apakah `.docx` sudah berisi blok bookmark prototype BACT / BAUT.
 */
export async function hasBactBautPrototypeInDocxBuffer(docxBuf: Buffer): Promise<boolean> {
  try {
    const zip = await JSZip.loadAsync(docxBuf);
    const docFile = zip.file("word/document.xml");
    if (!docFile) return false;
    const xml = await docFile.async("string");
    return xml.includes(BACT_BAUT_PROTO_BOOKMARK_NAME);
  } catch {
    return false;
  }
}

/**
 * Hapus blok prototype BACT / BAUT dari `word/document.xml` & bersihkan media/relasinya.
 */
export async function stripBactBautPrototypeFromDocxBuffer(docxBuf: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(docxBuf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return docxBuf;

  const origXml = await docFile.async("string");
  const docXml = removeBookmarkBlockFromXml(origXml, BACT_BAUT_PROTO_BOOKMARK_NAME);
  if (docXml === origXml) return docxBuf;

  zip.file("word/document.xml", docXml);

  const relsFile = zip.file("word/_rels/document.xml.rels");
  if (relsFile) {
    const relsXml = await relsFile.async("string");
    const protoRels = [
      ...relsXml.matchAll(
        /<Relationship\b[^>]*\bId="(rIdProtoBB\d+)"[^>]*\bTarget="(media\/proto_bb_[^"]+)"[^>]*\/?>/g
      ),
    ];
    let updatedRels = relsXml;
    for (const m of protoRels) {
      if (!docXml.includes(m[1])) {
        updatedRels = updatedRels.replace(m[0], "");
        zip.remove(`word/${m[2]}`);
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
 * Suntikkan atau perbarui komponen lampiran prototype ke template BACT (`bact`) atau BAUT (`baut`)
 * agar langsung tampil per halaman beserta header & TTD di Edit Canvas dan Preview Template.
 */
export async function injectOrUpdateBactBautPrototypeInDocxBuffer(
  docxBuf: Buffer,
  docType: "bact" | "baut",
  rawSettings?: Partial<BactBautEvidenceSettings> | null
): Promise<Buffer> {
  const settings = normalizeBactBautEvidenceSettings(rawSettings);
  const logoFixedBuf = await replaceTelkomAksesLogoInDocxBuffer(docxBuf);
  const strippedBuf = await stripBactBautPrototypeFromDocxBuffer(logoFixedBuf);
  if (!settings.enabled) {
    return strippedBuf;
  }

  const zip = await JSZip.loadAsync(strippedBuf);
  const docFile = zip.file("word/document.xml");
  if (!docFile) return strippedBuf;

  let docXml = normalizeBaseDocxForAppending(await docFile.async("string"), docType);
  const pgSzW = Number(docXml.match(/<w:pgSz\b[^>]*\bw:w="(\d+)"/)?.[1] || 11906);
  const marL = Number(docXml.match(/<w:pgMar\b[^>]*\bw:left="(\d+)"/)?.[1] || 992);
  const marR = Number(docXml.match(/<w:pgMar\b[^>]*\bw:right="(\d+)"/)?.[1] || 992);
  const printableDxa = Math.max(4500, pgSzW - marL - marR);

  const existingDocPrIds = [...docXml.matchAll(/<wp:docPr\b[^>]*\bid="(\d+)"/g)].map((m) =>
    Number(m[1])
  );
  let nextDocPrId = Math.max(88000, ...existingDocPrIds) + 1;
  let seq = 1;
  const mediaItems: Array<{ rId: string; fileName: string; data: Buffer }> = [];
  const chunks: string[] = [];
  const fontFamily = settings.fontFamily;
  const metrics = getBactBautGridMetrics(settings.gridPreset);

  const protoHeaderRows = [
    { label: "Proyek", value: "{{proyek}}" },
    { label: "Kontrak", value: "{{kontrak}}, Tanggal {{tgl_kontrak}}" },
    { label: "No Surat Pesanan", value: "{{no_sp}}, Tanggal {{tgl_spmk}}" },
    { label: "Branch", value: "{{district}}" },
    { label: "Lokasi", value: "{{lokasi}}" },
    { label: "Pelaksana", value: "{{pelaksana}}" },
  ];

  const pushHeader = (title: string) => {
    chunks.push(pageBreakParagraphXml());
    chunks.push(
      pXml(title, {
        bold: true,
        sizeHalfPt: 22,
        align: "center",
        spaceAfter: 50,
        fontFamily,
      })
    );
    chunks.push(buildEvidenceHeaderTableXml(protoHeaderRows, fontFamily, printableDxa));
    chunks.push(pXml("", { sizeHalfPt: 6, spaceAfter: 40, fontFamily }));
  };

  const addGridSection = (title: string, captionPrefix: string) => {
    pushHeader(title);
    const colWidths = buildEqualGridColWidths(printableDxa, 3);
    const emuW = Math.min(
      Math.round(metrics.photoWidthIn * 914400),
      Math.floor((printableDxa * 635 - 180000) / 3)
    );
    const emuH = Math.round(
      Math.min(metrics.photoMaxHeightIn * 914400, emuW * 0.7)
    );
    const rows: string[] = [];
    for (let r = 0; r < metrics.rows; r += 1) {
      const cells: string[] = [];
      for (let c = 0; c < 3; c += 1) {
        const idx = r * 3 + c + 1;
        const curSeq = seq++;
        const rId = `rIdProtoBB${curSeq}`;
        const fileName = `media/proto_bb_${curSeq}.png`;
        mediaItems.push({
          rId,
          fileName,
          data: generateProtoBoxPng(`${captionPrefix} #${idx}`, `${settings.gridPreset.toUpperCase()} (${metrics.perPage}/HAL)`, 420, 280),
        });
        const content = protoImageCellParaXml({
          rId,
          fileName,
          emuW,
          emuH,
          docPrId: nextDocPrId++,
          caption: `${captionPrefix} ke-${idx}`,
          fontFamily,
          containerWidthDxa: Math.max(400, colWidths[c] - 60),
        });
        cells.push(
          `<w:tc><w:tcPr><w:tcW w:w="${colWidths[c]}" w:type="dxa"/><w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders><w:tcMar><w:top w:w="25" w:type="dxa"/><w:left w:w="30" w:type="dxa"/><w:bottom w:w="25" w:type="dxa"/><w:right w:w="30" w:type="dxa"/></w:tcMar></w:tcPr>${content}</w:tc>`
        );
      }
      rows.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.join("")}</w:tr>`);
    }
    chunks.push(
      `<w:tbl><w:tblPr><w:tblW w:w="${printableDxa}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr><w:tblGrid>${colWidths
        .map((w) => `<w:gridCol w:w="${w}"/>`)
        .join("")}</w:tblGrid>${rows.join("")}</w:tbl>`
    );
  };

  const addOpmSection = () => {
    pushHeader("EVIDENT HASIL UKUR OPM");
    chunks.push(
      `<w:tbl><w:tblPr><w:tblW w:w="${printableDxa}" w:type="dxa"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tblBorders><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${printableDxa}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${printableDxa}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F1F5F9"/></w:tcPr>${pXml(
        "ODP-CONTOH/001",
        { bold: true, sizeHalfPt: 19, align: "center", spaceAfter: 0, fontFamily }
      )}</w:tc></w:tr></w:tbl>`
    );
    chunks.push(pXml("", { sizeHalfPt: 6, spaceAfter: 30, fontFamily }));

    const emuW = 1380000;
    const emuH = 980000;
    const utamaSeq = seq++;
    const utamaRId = `rIdProtoBB${utamaSeq}`;
    const utamaFile = `media/proto_bb_${utamaSeq}.png`;
    mediaItems.push({
      rId: utamaRId,
      fileName: utamaFile,
      data: generateProtoBoxPng("LABEL ODP", "FOTO UTAMA", 420, 280),
    });
    chunks.push(
      protoImageCellParaXml({
        rId: utamaRId,
        fileName: utamaFile,
        emuW,
        emuH,
        docPrId: nextDocPrId++,
        caption: "Label ODP",
        fontFamily,
        containerWidthDxa: printableDxa,
      })
    );

    const colWidths = buildEqualGridColWidths(printableDxa, 3);
    const labels = [
      "P.IN | -5,92 dBm",
      "Port 1 | -16,31 dBm",
      "Port 2 | -16,08 dBm",
      "Port 3 | -16,12 dBm",
      "Port 4 | -16,11 dBm",
      "Port 5 | -16,16 dBm",
      "Port 6 | -16,51 dBm",
      "Port 7 | -16,45 dBm",
      "Port 8 | -16,17 dBm",
    ];
    const rows: string[] = [];
    for (let r = 0; r < 3; r += 1) {
      const cells: string[] = [];
      for (let c = 0; c < 3; c += 1) {
        const lbl = labels[r * 3 + c];
        const curSeq = seq++;
        const rId = `rIdProtoBB${curSeq}`;
        const fileName = `media/proto_bb_${curSeq}.png`;
        mediaItems.push({
          rId,
          fileName,
          data: generateProtoBoxPng(lbl, "OPM PORT", 420, 280),
        });
        cells.push(
          `<w:tc><w:tcPr><w:tcW w:w="${colWidths[c]}" w:type="dxa"/><w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders><w:tcMar><w:top w:w="20" w:type="dxa"/><w:left w:w="30" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:right w:w="30" w:type="dxa"/></w:tcMar></w:tcPr>${protoImageCellParaXml(
            {
              rId,
              fileName,
              emuW,
              emuH,
              docPrId: nextDocPrId++,
              caption: lbl,
              fontFamily,
              containerWidthDxa: Math.max(400, colWidths[c] - 60),
            }
          )}</w:tc>`
        );
      }
      rows.push(`<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.join("")}</w:tr>`);
    }
    chunks.push(
      `<w:tbl><w:tblPr><w:tblW w:w="${printableDxa}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders></w:tblPr><w:tblGrid>${colWidths
        .map((w) => `<w:gridCol w:w="${w}"/>`)
        .join("")}</w:tblGrid>${rows.join("")}</w:tbl>`
    );
  };

  const addWideDocumentWithTtd = (
    title: string,
    bannerTitle: string,
    bannerSub: string,
    withSignature: boolean
  ) => {
    pushHeader(title);
    const curSeq = seq++;
    const rId = `rIdProtoBB${curSeq}`;
    const fileName = `media/proto_bb_${curSeq}.png`;
    mediaItems.push({
      rId,
      fileName,
      data: generateProtoBoxPng(bannerTitle, bannerSub, 900, 420),
    });
    const emuW = Math.round(((printableDxa * 914400) / 1440) * 0.94);
    const emuH = Math.round((emuW * 420) / 900);
    chunks.push(
      protoImageCellParaXml({
        rId,
        fileName,
        emuW,
        emuH,
        docPrId: nextDocPrId++,
        fontFamily,
      })
    );
    if (withSignature) {
      chunks.push(pXml("", { sizeHalfPt: 8, spaceAfter: 80, fontFamily }));
      chunks.push(
        buildTimUtSignatureXml({
          printableDxa,
          fontFamily,
          districtLabel: "{{district}}",
          tanggalLabel: "{{tanggal_ba_lap}}",
          pelaksanaLabel: "{{pelaksana}}",
          namaTif: "{{nama_tim_ut_tif}}",
          nikTif: "{{nik_tim_ut_tif}}",
          namaTa: "{{nama_tim_ut_ta}}",
          nikTa: "{{nik_tim_ut_ta}}",
        })
      );
    }
  };

  if (docType === "bact") {
    // 1. Bill of Quantity
    pushHeader("BILL OF QUANTITY");
    chunks.push(buildSampleBoqTableXml(printableDxa, fontFamily));
    // 2. Delivery Material
    addGridSection("EVIDENT DELIVERY MATERIAL", "Delivery Material");
    // 3. Instalasi Tiang
    addGridSection("EVIDENT INSTALASI TIANG", "Instalasi Tiang");
    // 4. Galian
    addGridSection("EVIDENT GALIAN", "Galian");
    // 5. Instalasi Kabel
    addGridSection("EVIDENT INSTALASI KABEL", "Instalasi Kabel");
    // 6. Instalasi ODC/ODP/FTM
    addGridSection("EVIDENT INSTALASI ODC/ODP/FTM", "Instalasi ODC/ODP/FTM");
    // 7. Evidence Pasca Pekerjaan
    addGridSection("EVIDENCE PASCA PEKERJAAN", "Evidence Pasca Pekerjaan");
    // 8. Evidence Hasil Ukur OPM
    addOpmSection();
    // 9. Form Hasil Ukur OPM + ttd
    addWideDocumentWithTtd("FORM HASIL UKUR OPM", "FORM HASIL UKUR OPM", "TABEL UKUR OPM", true);
    // 10. Lampiran Management Core + ttd
    addWideDocumentWithTtd(
      "LAMPIRAN MANAGEMENT CORE",
      "LAMPIRAN MANAGEMENT CORE",
      "DIAGRAM & TABEL MANCORE",
      true
    );
    // 11. Evidence OTDR
    addWideDocumentWithTtd("EVIDENT OTDR", "EVIDENCE OTDR", "TRACE & TABEL EVENT .SOR", false);
    // 12. Evidence KML
    addGridSection("EVIDENT KML", "Evidence KML");
  } else {
    // BAUT:
    if (settings.includeBoqInBaut) {
      pushHeader("BILL OF QUANTITY");
      chunks.push(buildSampleBoqTableXml(printableDxa, fontFamily));
    }
    // 1. Evidence Uji Terima
    addGridSection("EVIDENT UJI TERIMA", "EVIDENT UJI TERIMA");
    // 2. Evidence Pasca Pekerjaan
    addGridSection("EVIDENCE PASCA PEKERJAAN", "Evidence Pasca Pekerjaan");
    // 3. Evidence Hasil Ukur OPM
    addOpmSection();
    // 4. Form Hasil Ukur OPM + ttd
    addWideDocumentWithTtd("FORM HASIL UKUR OPM", "FORM HASIL UKUR OPM", "TABEL UKUR OPM", true);
    // 5. Lampiran Management Core + ttd
    addWideDocumentWithTtd(
      "LAMPIRAN MANAGEMENT CORE",
      "LAMPIRAN MANAGEMENT CORE",
      "DIAGRAM & TABEL MANCORE",
      true
    );
    // 6. Evidence OTDR
    addWideDocumentWithTtd("EVIDENT OTDR", "EVIDENCE OTDR", "TRACE & TABEL EVENT .SOR", false);
    // 7. Evidence KML
    addGridSection("EVIDENT KML", "Evidence KML");
  }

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

  const wrappedXml =
    `<w:bookmarkStart w:id="${BACT_BAUT_PROTO_BOOKMARK_ID}" w:name="${BACT_BAUT_PROTO_BOOKMARK_NAME}"/>` +
    chunks.join("\n") +
    `<w:bookmarkEnd w:id="${BACT_BAUT_PROTO_BOOKMARK_ID}"/>`;

  const sectPrIdx = docXml.lastIndexOf("<w:sectPr");
  if (sectPrIdx >= 0) {
    docXml = docXml.slice(0, sectPrIdx) + wrappedXml + docXml.slice(sectPrIdx);
  } else {
    docXml = docXml.replace("</w:body>", `${wrappedXml}</w:body>`);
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
      const ctXml = await ctFile.async("string");
      if (!/<Default[^>]*Extension="png"/i.test(ctXml)) {
        zip.file(
          "[Content_Types].xml",
          ctXml.replace("</Types>", '<Default Extension="png" ContentType="image/png"/></Types>')
        );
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
