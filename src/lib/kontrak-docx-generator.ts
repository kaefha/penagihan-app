import fs from "fs/promises";
import path from "path";
import JSZip from "jszip";
import { resolveKontrakAssetUrlToFile } from "@/lib/kontrak-db";
import { KONTRAK_DOC_TITLES } from "@/lib/kontrak-defaults";
import type { KontrakDocumentRecord, KontrakSectionConfig } from "@/types/opname";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function escapeXml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function formatRp(n: number): string {
  return `Rp ${Math.round(Number(n) || 0).toLocaleString("id-ID")}`;
}

function getImageDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  // PNG signature
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }
  // JPEG SOF0 / SOF2
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1];
      const len = buf.readUInt16BE(offset + 2);
      if (
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf)
      ) {
        const height = buf.readUInt16BE(offset + 5);
        const width = buf.readUInt16BE(offset + 7);
        if (width > 0 && height > 0) return { width, height };
      }
      offset += 2 + len;
    }
  }
  return null;
}

function fitEmu(
  buf: Buffer,
  maxWidthCm: number,
  maxHeightCm: number
): { cx: number; cy: number } {
  const EMU_PER_CM = 360000;
  const maxCx = Math.round(maxWidthCm * EMU_PER_CM);
  const maxCy = Math.round(maxHeightCm * EMU_PER_CM);
  const dims = getImageDimensions(buf);
  if (!dims) return { cx: maxCx, cy: Math.round(maxCx * 0.63) };
  const ratio = Math.min(maxCx / dims.width, maxCy / dims.height);
  return {
    cx: Math.max(100000, Math.round(dims.width * ratio)),
    cy: Math.max(100000, Math.round(dims.height * ratio)),
  };
}

interface EmbeddedMedia {
  rId: string;
  fileName: string;
  ext: string;
  contentType: string;
  buffer: Buffer;
}

function detectImageExt(filePath: string, buf: Buffer): { ext: string; contentType: string } {
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50) {
    return { ext: "png", contentType: "image/png" };
  }
  if (filePath.toLowerCase().endsWith(".png")) {
    return { ext: "png", contentType: "image/png" };
  }
  return { ext: "jpeg", contentType: "image/jpeg" };
}

function drawingXml(rId: string, docPrId: number, name: string, cx: number, cy: number): string {
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="${escapeXml(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

/**
 * Gambar mengambang (In Front of Text) di pojok kanan atas halaman A4.
 */
function floatingTopRightDrawingXml(
  rId: string,
  docPrId: number,
  name: string,
  cx: number,
  cy: number,
  insetCm = 0.6
): string {
  const EMU_PER_CM = 360000;
  const A4_WIDTH_EMU = 21.0 * EMU_PER_CM;
  const posX = Math.max(0, Math.round(A4_WIDTH_EMU - insetCm * EMU_PER_CM - cx));
  const posY = Math.round(insetCm * EMU_PER_CM);
  return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="251659264" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${posX}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${posY}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${docPrId}" name="${escapeXml(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
}

/**
 * Gambar tanda tangan mengambang (In Front of Text) di dalam sel tanda tangan,
 * diposisikan relatif terhadap margin halaman sesuai indeks kolom agar akurat di semua kolom.
 */
function floatingSignatureDrawingXml(
  rId: string,
  docPrId: number,
  name: string,
  cx: number,
  cy: number,
  colIndex: number,
  colWidthDxa: number,
  offsetXCm = 0,
  offsetYCm = 0
): string {
  const EMU_PER_CM = 360000;
  const EMU_PER_DXA = 635;
  const colWidthEmu = colWidthDxa * EMU_PER_DXA;
  const colStartEmu = colIndex * colWidthEmu;
  const posX = Math.round(colStartEmu + (colWidthEmu - cx) / 2 + offsetXCm * EMU_PER_CM);
  const posY = Math.round(offsetYCm * EMU_PER_CM);
  return `<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251659265 + docPrId}" behindDoc="0" locked="0" layoutInCell="0" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:posOffset>${posX}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>${posY}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${docPrId}" name="${escapeXml(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

function buildRunXml(
  text: string,
  opts: {
    sz: number;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: string;
  }
): string {
  const rPrParts = [
    `<w:rFonts w:ascii="Arial Narrow" w:hAnsi="Arial Narrow" w:cs="Arial"/>`,
    `<w:sz w:val="${opts.sz}"/><w:szCs w:val="${opts.sz}"/>`,
  ];
  if (opts.bold) rPrParts.push(`<w:b/><w:bCs/>`);
  if (opts.italic) rPrParts.push(`<w:i/><w:iCs/>`);
  if (opts.underline) rPrParts.push(`<w:u w:val="single"/>`);
  if (opts.color) rPrParts.push(`<w:color w:val="${opts.color}"/>`);

  const lines = text.split(/\r?\n/);
  return lines
    .map((line, i) => {
      const br = i > 0 ? "<w:br/>" : "";
      return `${br}<w:r><w:rPr>${rPrParts.join("")}</w:rPr><w:t xml:space="preserve">${escapeXml(
        line
      )}</w:t></w:r>`;
    })
    .join("");
}

function pXml(
  text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    sizeHalfPt?: number;
    align?: "left" | "center" | "right" | "both";
    spaceBefore?: number;
    spaceAfter?: number;
    leftIndent?: number;
    hanging?: number;
    color?: string;
  }
): string {
  const sz = opts?.sizeHalfPt ?? 20; // 10pt default
  const pPrParts: string[] = [];
  if (opts?.align) pPrParts.push(`<w:jc w:val="${opts.align}"/>`);
  if (opts?.spaceBefore !== undefined || opts?.spaceAfter !== undefined) {
    pPrParts.push(
      `<w:spacing w:before="${opts.spaceBefore ?? 0}" w:after="${opts.spaceAfter ?? 80}"/>`
    );
  } else {
    pPrParts.push(`<w:spacing w:after="80"/>`);
  }
  if (opts?.leftIndent !== undefined || opts?.hanging !== undefined) {
    pPrParts.push(
      `<w:ind w:left="${opts.leftIndent ?? 0}"${opts.hanging ? ` w:hanging="${opts.hanging}"` : ""}/>`
    );
  }

  // Parse inline HTML formatting tags (<b>, <strong>, <i>, <em>, <u>, <br/>)
  const normalized = String(text ?? "").replace(/<br\s*\/?>/gi, "\n");
  const tokenRegex = /<\/?(?:b|strong|i|em|u)\b[^>]*>/gi;
  const runs: string[] = [];
  let boldCount = opts?.bold ? 1 : 0;
  let italicCount = opts?.italic ? 1 : 0;
  let underlineCount = opts?.underline ? 1 : 0;
  let lastIndex = 0;

  for (const match of normalized.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      const chunk = decodeHtmlEntities(normalized.slice(lastIndex, idx).replace(/<[^>]+>/g, ""));
      if (chunk) {
        runs.push(
          buildRunXml(chunk, {
            sz,
            bold: boldCount > 0,
            italic: italicCount > 0,
            underline: underlineCount > 0,
            color: opts?.color,
          })
        );
      }
    }
    const tag = match[0].toLowerCase();
    const isClose = tag.startsWith("</");
    if (tag.includes("b") || tag.includes("strong")) {
      boldCount = Math.max(0, boldCount + (isClose ? -1 : 1));
    } else if (tag.includes("i") || tag.includes("em")) {
      italicCount = Math.max(0, italicCount + (isClose ? -1 : 1));
    } else if (tag.includes("u")) {
      underlineCount = Math.max(0, underlineCount + (isClose ? -1 : 1));
    }
    lastIndex = idx + match[0].length;
  }

  if (lastIndex < normalized.length) {
    const tail = decodeHtmlEntities(normalized.slice(lastIndex).replace(/<[^>]+>/g, ""));
    if (tail) {
      runs.push(
        buildRunXml(tail, {
          sz,
          bold: boldCount > 0,
          italic: italicCount > 0,
          underline: underlineCount > 0,
          color: opts?.color,
        })
      );
    }
  }

  return `<w:p><w:pPr>${pPrParts.join("")}</w:pPr>${runs.join("")}</w:p>`;
}

function cellXml(
  contentXml: string,
  widthDxa: number,
  opts?: {
    borders?: "all" | "none" | "dotted-bottom";
    shading?: string;
    gridSpan?: number;
    vAlign?: "top" | "center";
  }
): string {
  const tcBorders =
    opts?.borders === "all"
      ? `<w:tcBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="333333"/><w:left w:val="single" w:sz="4" w:space="0" w:color="333333"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="333333"/><w:right w:val="single" w:sz="4" w:space="0" w:color="333333"/></w:tcBorders>`
      : opts?.borders === "dotted-bottom"
        ? `<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="dotted" w:sz="4" w:space="0" w:color="999999"/><w:right w:val="nil"/></w:tcBorders>`
        : `<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tcBorders>`;

  const shd = opts?.shading ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shading}"/>` : "";
  const span = opts?.gridSpan && opts.gridSpan > 1 ? `<w:gridSpan w:val="${opts.gridSpan}"/>` : "";
  const vAlign = opts?.vAlign ? `<w:vAlign w:val="${opts.vAlign}"/>` : "";

  return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/>${span}${tcBorders}${shd}${vAlign}<w:tcMar><w:top w:w="50" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>${contentXml}</w:tc>`;
}

function tableXml(
  rowsXml: string[],
  colWidths: number[],
  opts?: { indentDxa?: number }
): string {
  const grid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const totalW = colWidths.reduce((a, b) => a + b, 0);
  const ind = opts?.indentDxa ? `<w:tblInd w:w="${opts.indentDxa}" w:type="dxa"/>` : "";
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/>${ind}<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rowsXml.join("")}</w:tbl>`;
}

function renderSectionBodyXml(
  section: KontrakSectionConfig,
  letterLabel: string
): string {
  const parts: string[] = [];
  parts.push(
    pXml(`${letterLabel}. ${section.title}`, {
      bold: true,
      sizeHalfPt: 21,
      spaceBefore: 240,
      spaceAfter: 90,
    })
  );

  if (section.introParagraph?.trim()) {
    parts.push(
      pXml(section.introParagraph.trim(), {
        sizeHalfPt: 20,
        align: "both",
        leftIndent: 280,
        spaceAfter: 80,
      })
    );
  }

  if (section.kind === "text_block") {
    for (const item of section.items) {
      if (!item.trim()) continue;
      parts.push(
        pXml(item, {
          sizeHalfPt: 20,
          align: "both",
          leftIndent: 280,
          spaceAfter: 80,
        })
      );
    }
  } else if (
    section.kind === "lop_list" ||
    section.kind === "numbered_list" ||
    section.kind === "alpha_list" ||
    section.kind === "upah_designator_list"
  ) {
    const items = section.items.filter((x) => x.trim().length > 0);
    if (items.length === 0) {
      parts.push(
        pXml("(Belum ada item)", {
          sizeHalfPt: 19,
          leftIndent: 360,
          spaceAfter: 80,
          color: "666666",
        })
      );
    } else {
      items.forEach((item, idx) => {
        const marker =
          section.kind === "alpha_list"
            ? `${LETTERS[idx % LETTERS.length].toLowerCase()}. `
            : `${idx + 1}. `;
        parts.push(
          pXml(`${marker}${item}`, {
            sizeHalfPt: 20,
            align: section.kind === "lop_list" ? "left" : "both",
            leftIndent: 560,
            hanging: 280,
            spaceAfter: 75,
          })
        );
      });
    }
  } else if (section.kind === "designator_table") {
    for (const item of section.items) {
      if (!item.trim()) continue;
      parts.push(
        pXml(item, {
          sizeHalfPt: 20,
          align: "both",
          leftIndent: 280,
          spaceAfter: 75,
        })
      );
    }

    const rows = section.designatorRows ?? [];
    const pricingMode = section.designatorPricingMode ?? "adjustment";
    if (pricingMode === "fixed") {
      const widths = [500, 5258, 1200, 2400];
      const headerRow = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${[
        cellXml(pXml("No", { bold: true, align: "center", sizeHalfPt: 18, spaceAfter: 0 }), widths[0], {
          borders: "all",
          shading: "EFEFEF",
          vAlign: "center",
        }),
        cellXml(
          pXml("Designator", { bold: true, align: "center", sizeHalfPt: 18, spaceAfter: 0 }),
          widths[1],
          { borders: "all", shading: "EFEFEF", vAlign: "center" }
        ),
        cellXml(
          pXml("Satuan", { bold: true, align: "center", sizeHalfPt: 18, spaceAfter: 0 }),
          widths[2],
          { borders: "all", shading: "EFEFEF", vAlign: "center" }
        ),
        cellXml(
          pXml("Harga Satuan", {
            bold: true,
            align: "center",
            sizeHalfPt: 18,
            spaceAfter: 0,
          }),
          widths[3],
          { borders: "all", shading: "EFEFEF", vAlign: "center" }
        ),
      ].join("")}</w:tr>`;

      const dataRows = rows.map((row, idx) => {
        return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${[
          cellXml(pXml(String(idx + 1), { align: "center", sizeHalfPt: 18, spaceAfter: 0 }), widths[0], {
            borders: "all",
            vAlign: "center",
          }),
          cellXml(pXml(row.designator, { sizeHalfPt: 18, spaceAfter: 0 }), widths[1], {
            borders: "all",
            vAlign: "center",
          }),
          cellXml(pXml(row.satuan, { align: "center", sizeHalfPt: 18, spaceAfter: 0 }), widths[2], {
            borders: "all",
            vAlign: "center",
          }),
          cellXml(
            pXml(formatRp(row.hargaMandor), { align: "right", sizeHalfPt: 18, spaceAfter: 0 }),
            widths[3],
            { borders: "all", vAlign: "center" }
          ),
        ].join("")}</w:tr>`;
      });

      parts.push(tableXml([headerRow, ...dataRows], widths, { indentDxa: 280 }));
      parts.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="100"/></w:pPr></w:p>`);
    } else {
      const pct = section.adjustmentPercent ?? 70;
      const widths = [500, 3958, 1000, 1950, 1950];
      const headerRow = `<w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${[
        cellXml(pXml("No", { bold: true, align: "center", sizeHalfPt: 18, spaceAfter: 0 }), widths[0], {
          borders: "all",
          shading: "EFEFEF",
          vAlign: "center",
        }),
        cellXml(
          pXml("Designator", { bold: true, align: "center", sizeHalfPt: 18, spaceAfter: 0 }),
          widths[1],
          { borders: "all", shading: "EFEFEF", vAlign: "center" }
        ),
        cellXml(
          pXml("Satuan", { bold: true, align: "center", sizeHalfPt: 18, spaceAfter: 0 }),
          widths[2],
          { borders: "all", shading: "EFEFEF", vAlign: "center" }
        ),
        cellXml(
          pXml("Harga Satuan Jasa TIF", {
            bold: true,
            align: "center",
            sizeHalfPt: 18,
            spaceAfter: 0,
          }),
          widths[3],
          { borders: "all", shading: "EFEFEF", vAlign: "center" }
        ),
        cellXml(
          pXml(`Adjustment ${pct}%`, {
            bold: true,
            align: "center",
            sizeHalfPt: 18,
            spaceAfter: 0,
          }),
          widths[4],
          { borders: "all", shading: "EFEFEF", vAlign: "center" }
        ),
      ].join("")}</w:tr>`;

      const dataRows = rows.map((row, idx) => {
        return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${[
          cellXml(pXml(String(idx + 1), { align: "center", sizeHalfPt: 18, spaceAfter: 0 }), widths[0], {
            borders: "all",
            vAlign: "center",
          }),
          cellXml(pXml(row.designator, { sizeHalfPt: 18, spaceAfter: 0 }), widths[1], {
            borders: "all",
            vAlign: "center",
          }),
          cellXml(pXml(row.satuan, { align: "center", sizeHalfPt: 18, spaceAfter: 0 }), widths[2], {
            borders: "all",
            vAlign: "center",
          }),
          cellXml(
            pXml(formatRp(row.hargaTif), { align: "right", sizeHalfPt: 18, spaceAfter: 0 }),
            widths[3],
            { borders: "all", vAlign: "center" }
          ),
          cellXml(
            pXml(formatRp(row.hargaMandor), { align: "right", sizeHalfPt: 18, spaceAfter: 0 }),
            widths[4],
            { borders: "all", vAlign: "center" }
          ),
        ].join("")}</w:tr>`;
      });

      parts.push(tableXml([headerRow, ...dataRows], widths, { indentDxa: 280 }));
      parts.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="100"/></w:pPr></w:p>`);
    }
  } else if (section.kind === "support_cost_table") {
    const rows = section.supportRows ?? [];
    if (rows.length > 0) {
      const widths = [600, 6250, 2500];
      const trs = rows.map((r, idx) => {
        return `<w:tr>${[
          cellXml(pXml(`${idx + 1}.`, { sizeHalfPt: 20, spaceAfter: 0 }), widths[0], {
            borders: "dotted-bottom",
          }),
          cellXml(pXml(r.uraian, { sizeHalfPt: 20, spaceAfter: 0 }), widths[1], {
            borders: "dotted-bottom",
          }),
          cellXml(
            pXml(formatRp(r.nilai), { bold: true, align: "right", sizeHalfPt: 20, spaceAfter: 0 }),
            widths[2],
            { borders: "dotted-bottom" }
          ),
        ].join("")}</w:tr>`;
      });
      parts.push(tableXml(trs, widths));
      parts.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="100"/></w:pPr></w:p>`);
    }
  } else if (section.kind === "gudang_detail") {
    const gd = section.gudangDetail ?? {
      alamat: "",
      googleMapsUrl: "",
      fotoNote: "Di halaman berikutnya",
      photoPaths: [],
    };
    const widths = [2000, 7350];
    const detailRows = [
      ["Alamat Gudang", `: ${gd.alamat || "-"}`],
      ["Google Maps", `: ${gd.googleMapsUrl || "-"}`],
      ["Lampiran Foto", `: ${gd.fotoNote || "Di halaman berikutnya"}`],
    ].map(
      ([lbl, val]) =>
        `<w:tr>${cellXml(pXml(lbl, { bold: true, sizeHalfPt: 20, spaceAfter: 0 }), widths[0], {
          borders: "dotted-bottom",
        })}${cellXml(pXml(val, { sizeHalfPt: 20, spaceAfter: 0 }), widths[1], {
          borders: "dotted-bottom",
        })}</w:tr>`
    );
    parts.push(tableXml(detailRows, widths));
    parts.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="100"/></w:pPr></w:p>`);
  }

  if (section.outroParagraph?.trim()) {
    parts.push(
      pXml(section.outroParagraph.trim(), {
        sizeHalfPt: 20,
        align: "both",
        leftIndent: 280,
        spaceBefore: 80,
        spaceAfter: 100,
      })
    );
  }

  return parts.join("");
}

export async function generateKontrakDocxBuffer(
  doc: KontrakDocumentRecord
): Promise<Buffer> {
  const mediaList: EmbeddedMedia[] = [];
  let rIdCounter = 1;
  let docPrCounter = 1;

  const registerImage = (buf: Buffer, filePathHint: string): EmbeddedMedia => {
    const { ext, contentType } = detectImageExt(filePathHint, buf);
    const idx = mediaList.length + 1;
    const rId = `rId${rIdCounter++}`;
    const fileName = `image${idx}.${ext}`;
    const entry: EmbeddedMedia = { rId, fileName, ext, contentType, buffer: buf };
    mediaList.push(entry);
    return entry;
  };

  // 1. QR Code mengambang (In Front of Text) di pojok kanan atas dokumen
  let headerQrRunXml = "";
  try {
    const qrBuf = await fs.readFile(path.join(process.cwd(), "public", "qr-kontrak.png"));
    const qrMedia = registerImage(qrBuf, "qr-kontrak.png");
    const { cx, cy } = fitEmu(qrBuf, 2.0, 2.0);
    headerQrRunXml = floatingTopRightDrawingXml(
      qrMedia.rId,
      docPrCounter++,
      "QR Code Kontrak",
      cx,
      cy,
      0.6
    );
  } catch {
    headerQrRunXml = "";
  }

  // 2. KTP Mandor image
  let ktpRowXml = "";
  const ktpDiskPath = resolveKontrakAssetUrlToFile(doc.ktpImagePath);
  if (ktpDiskPath) {
    try {
      const ktpBuf = await fs.readFile(ktpDiskPath);
      const ktpMedia = registerImage(ktpBuf, ktpDiskPath);
      const ktpMaxW = Math.min(14, Math.max(3, Number(doc.ktpWidthCm) || 8.0));
      const ktpMaxH = Math.round(ktpMaxW * 0.625 * 10) / 10;
      const { cx, cy } = fitEmu(ktpBuf, ktpMaxW, ktpMaxH);
      const ktpPara = `<w:p><w:pPr><w:spacing w:before="60" w:after="60"/></w:pPr>${drawingXml(
        ktpMedia.rId,
        docPrCounter++,
        "KTP Mandor",
        cx,
        cy
      )}</w:p>`;
      ktpRowXml = `<w:tr>${cellXml(pXml("Foto KTP", { sizeHalfPt: 20, spaceAfter: 0 }), 2000, {
        borders: "none",
      })}${cellXml(ktpPara, 7350, { borders: "none" })}</w:tr>`;
    } catch {
      ktpRowXml = "";
    }
  }

  // 3. Gudang Photos (jika ada)
  const gudangPhotoBlocks: string[] = [];
  for (const sec of doc.sections) {
    if (!sec.enabled || sec.kind !== "gudang_detail" || !sec.gudangDetail?.photoPaths?.length) {
      continue;
    }
    for (let i = 0; i < sec.gudangDetail.photoPaths.length; i++) {
      const diskPath = resolveKontrakAssetUrlToFile(sec.gudangDetail.photoPaths[i]);
      if (!diskPath) continue;
      try {
        const photoBuf = await fs.readFile(diskPath);
        const media = registerImage(photoBuf, diskPath);
        const { cx, cy } = fitEmu(photoBuf, 14.5, 9.5);
        gudangPhotoBlocks.push(
          pXml(`Lampiran Foto Gudang ${i + 1}`, {
            bold: true,
            sizeHalfPt: 20,
            align: "center",
            spaceBefore: 120,
            spaceAfter: 60,
          }) +
            `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="120"/></w:pPr>${drawingXml(
              media.rId,
              docPrCounter++,
              `Gudang ${i + 1}`,
              cx,
              cy
            )}</w:p>`
        );
      } catch {
        // ignore missing upload
      }
    }
  }

  // Build Identitas Mandor table
  const identityRows = [
    ["Nama", `: ${doc.mandorName || "-"}`],
    ["No. KTP", `: ${doc.mandorKtp || "-"}`],
    ["No. Telp / Email", `: ${doc.mandorTelpEmail || "-"}`],
    ["No. Rek", `: ${doc.mandorRek || "-"}`],
    ["Alamat", `: ${doc.mandorAlamat || "-"}`],
  ].map(
    ([label, value]) =>
      `<w:tr>${cellXml(pXml(label, { sizeHalfPt: 20, spaceAfter: 0 }), 2000, {
        borders: "dotted-bottom",
      })}${cellXml(pXml(value, { bold: label === "Nama", sizeHalfPt: 20, spaceAfter: 0 }), 7350, {
        borders: "dotted-bottom",
      })}</w:tr>`
  );
  if (ktpRowXml) identityRows.push(ktpRowXml);

  // Build enabled sections A, B, C...
  const enabledSections = doc.sections.filter((s) => s.enabled);
  const sectionsXml = enabledSections
    .map((sec, idx) => renderSectionBodyXml(sec, LETTERS[idx] ?? String(idx + 1)))
    .join("");

  // Build Signature Table
  const signers = doc.signers.length > 0 ? doc.signers : [{ header: "", name: doc.mandorName || "MANDOR", role: "MANDOR" }];
  const colW = Math.floor(9350 / signers.length);
  const sigWidths = signers.map(() => colW);

  const dateRow = `<w:tr>${signers
    .map((_, idx) =>
      cellXml(
        pXml(idx === 0 ? doc.placeAndDate : "", {
          sizeHalfPt: 20,
          align: "center",
          spaceAfter: 40,
        }),
        sigWidths[idx],
        { borders: "none" }
      )
    )
    .join("")}</w:tr>`;

  const headerRow = `<w:tr>${signers
    .map((s, idx) =>
      cellXml(
        pXml(s.header || "", { sizeHalfPt: 20, align: "center", spaceAfter: 40 }),
        sigWidths[idx],
        { borders: "none" }
      )
    )
    .join("")}</w:tr>`;

  const spacerCells = await Promise.all(
    signers.map(async (s, idx) => {
      const sigDiskPath = resolveKontrakAssetUrlToFile(s.signatureImagePath);
      if (sigDiskPath) {
        try {
          const sigBuf = await fs.readFile(sigDiskPath);
          const sigMedia = registerImage(sigBuf, sigDiskPath);
          const sigMaxW = Math.min(
            6.0,
            Math.max(1.5, Number(s.signatureWidthCm) || 3.5)
          );
          const { cx, cy } = fitEmu(sigBuf, sigMaxW, 8.0);
          const sigPara = `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>${floatingSignatureDrawingXml(
            sigMedia.rId,
            docPrCounter++,
            `TTD ${s.name || idx + 1}`,
            cx,
            cy,
            idx,
            sigWidths[idx],
            Number(s.signatureOffsetXCm) || 0,
            Number(s.signatureOffsetYCm) || 0
          )}</w:p>`;
          return cellXml(sigPara, sigWidths[idx], {
            borders: "none",
          });
        } catch {
          // fallback ke ruang kosong jika file tidak terbaca
        }
      }
      return cellXml(`<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>`, sigWidths[idx], {
        borders: "none",
      });
    })
  );
  const spacerRow = `<w:tr><w:trPr><w:trHeight w:val="720" w:hRule="exact"/></w:trPr>${spacerCells.join("")}</w:tr>`;

  const nameRow = `<w:tr>${signers
    .map((s, idx) =>
      cellXml(
        pXml(s.name || (s.role === "MANDOR" ? doc.mandorName || "-" : "-"), {
          bold: true,
          underline: true,
          sizeHalfPt: 20,
          align: "center",
          spaceAfter: 20,
        }),
        sigWidths[idx],
        { borders: "none" }
      )
    )
    .join("")}</w:tr>`;

  const roleRow = `<w:tr>${signers
    .map((s, idx) =>
      cellXml(
        pXml(s.role, { sizeHalfPt: 19, align: "center", spaceAfter: 0 }),
        sigWidths[idx],
        { borders: "none" }
      )
    )
    .join("")}</w:tr>`;

  const signatureTable = tableXml([dateRow, headerRow, spacerRow, nameRow, roleRow], sigWidths);

  const appendixXml =
    gudangPhotoBlocks.length > 0
      ? `<w:p><w:r><w:br w:type="page"/></w:r></w:p>${pXml("LAMPIRAN FOTO GUDANG", {
          bold: true,
          sizeHalfPt: 24,
          align: "center",
          spaceAfter: 120,
        })}${gudangPhotoBlocks.join("")}`
      : "";

  const docTitle = KONTRAK_DOC_TITLES[doc.docType];
  const titleParagraphXml = `<w:p><w:pPr><w:spacing w:before="0" w:after="140"/><w:jc w:val="center"/></w:pPr>${headerQrRunXml}${buildRunXml(
    docTitle,
    { sz: 24, bold: true }
  )}</w:p>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">
  <w:body>
    ${titleParagraphXml}
    ${pXml("Yang bertanda tangan dibawah ini:", { sizeHalfPt: 20, spaceAfter: 60 })}
    ${tableXml(identityRows, [2000, 7350])}
    ${pXml("Selanjutnya disebut MANDOR:", { bold: true, sizeHalfPt: 20, spaceBefore: 100, spaceAfter: 60 })}
    ${pXml(doc.introText, { sizeHalfPt: 20, align: "both", spaceAfter: 80 })}
    ${sectionsXml}
    ${pXml(doc.closingText, { sizeHalfPt: 20, align: "both", spaceBefore: 240, spaceAfter: 160 })}
    ${signatureTable}
    ${appendixXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="850" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const uniqueExts = new Map<string, string>();
  for (const m of mediaList) {
    uniqueExts.set(m.ext, m.contentType);
  }
  const extDefaults = Array.from(uniqueExts.entries())
    .map(([ext, ct]) => `<Default Extension="${ext}" ContentType="${ct}"/>`)
    .join("");

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  ${extDefaults}
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${mediaList
    .map(
      (m) =>
        `<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.fileName}"/>`
    )
    .join("\n  ")}
</Relationships>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml);
  zip.file("_rels/.rels", rootRelsXml);
  zip.file("word/_rels/document.xml.rels", docRelsXml);
  zip.file("word/document.xml", documentXml);
  for (const m of mediaList) {
    zip.file(`word/media/${m.fileName}`, m.buffer);
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
