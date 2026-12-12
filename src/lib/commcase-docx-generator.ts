import fs from "fs/promises";
import path from "path";
import JSZip from "jszip";
import { LOP_UPLOAD_ROOT, sanitizePathSegment } from "@/lib/lop-detail-db";
import type {
  LopCommcaseItem,
  LopProjectDetail,
  LopUploadedAsset,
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

function formatRp(n: number): string {
  return `Rp ${Math.round(Number(n) || 0).toLocaleString("id-ID")}`;
}

function getImageDimensions(
  buf: Buffer
): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
  }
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
  if (!dims) return { cx: maxCx, cy: Math.round(maxCx * 0.65) };
  const ratio = Math.min(maxCx / dims.width, maxCy / dims.height);
  return {
    cx: Math.max(100000, Math.round(dims.width * ratio)),
    cy: Math.max(100000, Math.round(dims.height * ratio)),
  };
}

function detectImageExt(
  filePath: string,
  buf: Buffer
): { ext: string; contentType: string } | null {
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50) {
    return { ext: "png", contentType: "image/png" };
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8) {
    return { ext: "jpeg", contentType: "image/jpeg" };
  }
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".png")) return { ext: "png", contentType: "image/png" };
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
    return { ext: "jpeg", contentType: "image/jpeg" };
  }
  return null;
}

function pXml(
  text: string,
  opts: {
    bold?: boolean;
    sizeHalfPt?: number;
    align?: "left" | "center" | "right" | "both";
    spaceBefore?: number;
    spaceAfter?: number;
    color?: string;
  } = {}
): string {
  const sz = opts.sizeHalfPt ?? 20;
  const jc = opts.align ? `<w:jc w:val="${opts.align}"/>` : "";
  const sp = `<w:spacing w:before="${opts.spaceBefore ?? 0}" w:after="${opts.spaceAfter ?? 80}"/>`;
  const b = opts.bold ? "<w:b/>" : "";
  const clr = opts.color ? `<w:color w:val="${opts.color}"/>` : "";
  return `<w:p><w:pPr>${sp}${jc}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${b}${clr}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r></w:p>`;
}

function cellXml(
  contentXml: string,
  widthDxa: number,
  opts: {
    fill?: string;
    borderNone?: boolean;
    vAlign?: "top" | "center";
  } = {}
): string {
  const borders = opts.borderNone
    ? `<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>`
    : `<w:tcBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tcBorders>`;
  const shd = opts.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.fill}"/>` : "";
  const va = opts.vAlign ? `<w:vAlign w:val="${opts.vAlign}"/>` : "";
  return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/>${borders}${shd}${va}<w:tcMar><w:top w:w="80" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tcMar></w:tcPr>${contentXml}</w:tc>`;
}

function drawingXml(
  rId: string,
  docPrId: number,
  name: string,
  cx: number,
  cy: number
): string {
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="${escapeXml(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

interface EmbeddedMedia {
  rId: string;
  fileName: string;
  ext: string;
  contentType: string;
  buffer: Buffer;
}

async function resolveCommcaseAssetBuffer(
  lopId: string,
  asset: LopUploadedAsset
): Promise<Buffer | null> {
  const safeLop = sanitizePathSegment(lopId);
  const safeFile = sanitizePathSegment(asset.fileName);
  if (!safeLop || !safeFile) return null;
  const fullPath = path.join(LOP_UPLOAD_ROOT, safeLop, "commcase", safeFile);
  try {
    return await fs.readFile(fullPath);
  } catch {
    return null;
  }
}

/**
 * Buat file `.docx` laporan Commcase (Biaya Preliminary) lengkap dengan tabel ringkasan dan lampiran evidence.
 */
export async function generateCommcaseDocxBuffer({
  lop,
  detail,
}: {
  lop: MasterLop;
  detail: LopProjectDetail;
}): Promise<Buffer> {
  const items: LopCommcaseItem[] = detail.commcaseItems ?? [];
  const totalNominal = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(Number(item.nominal) || 0)),
    0
  );

  // Lebar konten A4 (11906 - 2*1134 = 9638 dxa)
  const infoRows: Array<[string, string]> = [
    ["Nama LOP", lop.name],
    ["ID IHLD", lop.idIhld || "-"],
    ["Area / Region", `${lop.area || "-"} / ${lop.region || "-"}`],
    ["STO", lop.sto || "-"],
    ["Pelaksana", lop.pelaksana || "-"],
    ["Total Biaya Commcase", formatRp(totalNominal)],
  ];

  const infoTableXml = `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/></w:tblPr>${infoRows
    .map(
      ([k, v]) =>
        `<w:tr>${cellXml(pXml(k, { bold: true, sizeHalfPt: 18, spaceAfter: 0 }), 2600, { fill: "F1F5F9" })}${cellXml(pXml(v, { sizeHalfPt: 18, spaceAfter: 0, bold: k === "Total Biaya Commcase" }), 7038)}</w:tr>`
    )
    .join("")}</w:tbl>`;

  const mediaList: EmbeddedMedia[] = [];
  let mediaSeq = 1;
  let docPrId = 1;
  const itemBlocks: string[] = [];

  if (items.length === 0) {
    itemBlocks.push(
      `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/></w:tblPr><w:tr>${cellXml(
        pXml("Belum ada data Commcase.", {
          sizeHalfPt: 18,
          align: "center",
          spaceAfter: 0,
        }),
        9638
      )}</w:tr></w:tbl>`
    );
  } else {
    for (let idx = 0; idx < items.length; idx += 1) {
      const item = items[idx];
      const judul = item.judul.trim() || `Commcase ${idx + 1}`;
      const tanggal = (item.tanggalPenyerahan ?? "").trim() || "-";
      const pj = (item.penanggungJawab ?? "").trim() || "-";
      const catatan = item.catatan.trim() || "-";
      const evidences = item.evidences ?? [];

      const itemRows: Array<[string, string, boolean?]> = [
        ["Judul Commcase", judul, true],
        ["Nominal Commcase", formatRp(item.nominal || 0), true],
        ["Tanggal Penyerahan", tanggal],
        ["Nama Penanggung Jawab", pj],
        ["Catatan", catatan],
        ["Jumlah Evidence", `${evidences.length} file`],
      ];

      itemBlocks.push(
        pXml(`Commcase #${idx + 1}`, {
          bold: true,
          sizeHalfPt: 20,
          spaceBefore: 160,
          spaceAfter: 60,
        })
      );

      itemBlocks.push(
        `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/></w:tblPr>${itemRows
          .map(
            ([label, val, boldVal]) =>
              `<w:tr>${cellXml(
                pXml(label, { bold: true, sizeHalfPt: 18, spaceAfter: 0 }),
                2600,
                { fill: "F1F5F9" }
              )}${cellXml(
                pXml(val, { bold: boldVal, sizeHalfPt: 18, spaceAfter: 0 }),
                7038
              )}</w:tr>`
          )
          .join("")}</w:tbl>`
      );

      const imageBlocks: Array<{
        rId: string;
        name: string;
        cx: number;
        cy: number;
        caption: string;
      }> = [];
      const docNames: string[] = [];

      for (const asset of evidences) {
        const buf = await resolveCommcaseAssetBuffer(lop.id, asset);
        const imgInfo = buf
          ? detectImageExt(asset.originalName || asset.fileName, buf)
          : null;
        if (buf && imgInfo) {
          const rId = `rIdImg${mediaSeq++}`;
          const fileName = `commcase_${mediaSeq}.${imgInfo.ext}`;
          const { cx, cy } = fitEmu(buf, 13.5, 8.5);
          mediaList.push({
            rId,
            fileName,
            ext: imgInfo.ext,
            contentType: imgInfo.contentType,
            buffer: buf,
          });
          imageBlocks.push({
            rId,
            name: asset.originalName || asset.fileName,
            cx,
            cy,
            caption: asset.originalName || asset.fileName,
          });
        } else {
          docNames.push(asset.originalName || asset.fileName);
        }
      }

      if (imageBlocks.length > 0) {
        const photoRows = imageBlocks
          .map((img) => {
            const imgPara = `<w:p><w:pPr><w:spacing w:before="60" w:after="40"/><w:jc w:val="center"/></w:pPr>${drawingXml(
              img.rId,
              docPrId++,
              img.name,
              img.cx,
              img.cy
            )}</w:p>${pXml(img.caption, {
              sizeHalfPt: 16,
              align: "center",
              spaceAfter: 60,
              color: "475569",
            })}`;
            return `<w:tr>${cellXml(imgPara, 9638, {
              borderNone: true,
              vAlign: "center",
            })}</w:tr>`;
          })
          .join("");
        itemBlocks.push(
          `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/></w:tblPr>${photoRows}</w:tbl>`
        );
      }

      if (docNames.length > 0) {
        itemBlocks.push(
          pXml(`Lampiran Dokumen: ${docNames.join(", ")}`, {
            sizeHalfPt: 18,
            spaceBefore: 60,
            spaceAfter: 80,
            color: "334155",
          })
        );
      }
    }
  }

  const totalSummaryTableXml = `<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/></w:tblPr><w:tr>${cellXml(
    pXml("Total Preliminary (Commcase)", {
      bold: true,
      sizeHalfPt: 20,
      spaceAfter: 0,
    }),
    2600,
    { fill: "E2E8F0" }
  )}${cellXml(
    pXml(formatRp(totalNominal), {
      bold: true,
      sizeHalfPt: 20,
      spaceAfter: 0,
    }),
    7038,
    { fill: "F8FAFC" }
  )}</w:tr></w:tbl>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">
  <w:body>
    ${pXml("LAPORAN COMMCASE (BIAYA PRELIMINARY)", { bold: true, sizeHalfPt: 28, align: "center", spaceAfter: 160 })}
    ${infoTableXml}
    ${pXml("Rincian Biaya Commcase", { bold: true, sizeHalfPt: 22, spaceBefore: 200, spaceAfter: 40 })}
    ${itemBlocks.join("\n")}
    ${pXml("", { spaceAfter: 80 })}
    ${totalSummaryTableXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>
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
