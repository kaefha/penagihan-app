import fs from "fs/promises";
import path from "path";
import JSZip from "jszip";
import { resolveStripmapAssetUrlToFile } from "@/lib/stripmap-db";
import { getActiveTemplateFilePath } from "@/lib/template-db";
import type { StripmapDocumentRecord, StripmapStation } from "@/types/opname";

const FALLBACK_TEMPLATE_DOCX_PATH = path.join(
  process.cwd(),
  "01 Referensi-Dokumen",
  "perbaikan template.docx"
);

async function loadStripmapTemplateBuffer(): Promise<Buffer> {
  const activePath = await getActiveTemplateFilePath("stripmap-pu");
  if (activePath) {
    try {
      return await fs.readFile(activePath);
    } catch {
      // fallback ke file referensi
    }
  }
  return fs.readFile(FALLBACK_TEMPLATE_DOCX_PATH);
}

function escapeXml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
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
  if (!dims) return { cx: maxCx, cy: Math.round(maxCx * 0.6) };
  const ratio = Math.min(maxCx / dims.width, maxCy / dims.height);
  return {
    cx: Math.max(80000, Math.round(dims.width * ratio)),
    cy: Math.max(80000, Math.round(dims.height * ratio)),
  };
}

function detectImageExt(
  filePath: string,
  buf: Buffer
): { ext: string; contentType: string } {
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50) {
    return { ext: "png", contentType: "image/png" };
  }
  if (filePath.toLowerCase().endsWith(".png")) {
    return { ext: "png", contentType: "image/png" };
  }
  return { ext: "jpeg", contentType: "image/jpeg" };
}

function fitCoverCellEmu(
  buf: Buffer,
  cellWTwips: number,
  cellHTwips: number
): {
  cx: number;
  cy: number;
  srcRect?: { l: number; t: number; r: number; b: number };
} {
  // Kurangi sedikit margin border (~20 twips) agar tabel tidak melebar
  const cx = Math.max(91440, Math.round(Math.max(200, cellWTwips - 20) * 635));
  const cy = Math.max(91440, Math.round(Math.max(200, cellHTwips - 20) * 635));
  const dim = getImageDimensions(buf);
  if (!dim || dim.width <= 0 || dim.height <= 0) {
    return { cx, cy };
  }
  const cellAspect = cx / cy;
  const imgAspect = dim.width / dim.height;
  if (Math.abs(imgAspect - cellAspect) < 0.01) {
    return { cx, cy };
  }
  if (imgAspect > cellAspect) {
    const visible = cellAspect / imgAspect;
    const crop = Math.max(0, Math.min(45000, Math.round(((1 - visible) / 2) * 100000)));
    return { cx, cy, srcRect: { l: crop, t: 0, r: crop, b: 0 } };
  }
  const visible = imgAspect / cellAspect;
  const crop = Math.max(0, Math.min(45000, Math.round(((1 - visible) / 2) * 100000)));
  return { cx, cy, srcRect: { l: 0, t: crop, r: 0, b: crop } };
}

function setZeroCellMargins(cellXmlStr: string): string {
  const zeroMar = `<w:tcMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar>`;
  if (/<w:tcPr>[\s\S]*?<\/w:tcPr>/.test(cellXmlStr)) {
    return cellXmlStr.replace(/<w:tcPr>([\s\S]*?)<\/w:tcPr>/, (_m, inner: string) => {
      const cleaned = inner.replace(/<w:tcMar\b[^>]*>[\s\S]*?<\/w:tcMar>/g, "");
      return `<w:tcPr>${cleaned}${zeroMar}</w:tcPr>`;
    });
  }
  return cellXmlStr.replace(/^(<w:tc\b[^>]*>)/, `$1<w:tcPr>${zeroMar}</w:tcPr>`);
}

function inlineDrawingXml(
  rId: string,
  docPrId: number,
  name: string,
  cx: number,
  cy: number,
  srcRect?: { l: number; t: number; r: number; b: number }
): string {
  const srcRectTag = srcRect
    ? `<a:srcRect l="${srcRect.l}" t="${srcRect.t}" r="${srcRect.r}" b="${srcRect.b}"/>`
    : "";
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="${escapeXml(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${escapeXml(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/>${srcRectTag}<a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

/**
 * Ekstrak daftar blok XML anak langsung (`<w:tr>...</w:tr>` atau `<w:tc>...</w:tc>`)
 * dengan memperhitungkan nesting tag yang sama.
 */
function splitTopLevelTags(xml: string, tagName: string): Array<{
  start: number;
  end: number;
  xml: string;
}> {
  const openTag = `<${tagName}`;
  const closeTag = `</${tagName}>`;
  const results: Array<{ start: number; end: number; xml: string }> = [];
  let pos = 0;

  while (pos < xml.length) {
    const start = xml.indexOf(openTag, pos);
    if (start === -1) break;
    const nextChar = xml[start + openTag.length];
    if (nextChar !== ">" && nextChar !== " " && nextChar !== "\t" && nextChar !== "\r" && nextChar !== "\n") {
      pos = start + openTag.length;
      continue;
    }

    let depth = 1;
    let cursor = start + openTag.length;
    while (depth > 0 && cursor < xml.length) {
      const nextOpen = xml.indexOf(openTag, cursor);
      const nextClose = xml.indexOf(closeTag, cursor);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        const nc = xml[nextOpen + openTag.length];
        if (nc === ">" || nc === " " || nc === "\t" || nc === "\r" || nc === "\n") {
          depth += 1;
        }
        cursor = nextOpen + openTag.length;
      } else {
        depth -= 1;
        cursor = nextClose + closeTag.length;
      }
    }

    if (depth === 0) {
      results.push({ start, end: cursor, xml: xml.slice(start, cursor) });
      pos = cursor;
    } else {
      break;
    }
  }
  return results;
}

/**
 * Ganti isi teks di dalam sebuah `<w:tc>` tanpa merusak `<w:tcPr>`, `<w:pPr>`, `<w:rPr>`, atau `<w:drawing>`.
 */
function replaceCellTextPreservingStyle(
  cellXmlStr: string,
  newText: string,
  opts: { keepDrawings?: boolean } = {}
): string {
  const tcPrEnd = cellXmlStr.indexOf("</w:tcPr>");
  const tcOpenEnd =
    tcPrEnd !== -1 ? tcPrEnd + "</w:tcPr>".length : cellXmlStr.indexOf(">") + 1;
  const tcCloseStart = cellXmlStr.lastIndexOf("</w:tc>");
  const prefix = cellXmlStr.slice(0, tcOpenEnd);
  let inner = cellXmlStr.slice(tcOpenEnd, tcCloseStart);

  if (!opts.keepDrawings) {
    inner = stripDrawingsFromCell(inner);
  }

  const lines = String(newText ?? "").split(/\r?\n/);
  let replacedFirst = false;

  inner = inner.replace(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g, (runXml) => {
    if (runXml.includes("<w:drawing>")) {
      return runXml;
    }
    if (!/<w:t\b[^>]*>[\s\S]*?<\/w:t>/.test(runXml)) {
      return runXml;
    }
    const rPrMatch = runXml.match(/<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/);
    const rPr = rPrMatch ? rPrMatch[0] : "";
    if (!replacedFirst) {
      replacedFirst = true;
      const runs = lines
        .map((line, i) => {
          const br = i > 0 ? "<w:br/>" : "";
          return `${br}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`;
        })
        .join("");
      return `<w:r>${rPr}${runs}</w:r>`;
    }
    // Kosongkan teks run berikutnya di sel yang sama agar tidak menumpuk teks lama
    return `<w:r>${rPr}<w:t></w:t></w:r>`;
  });

  if (!replacedFirst && newText) {
    const pPrMatch = inner.match(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/);
    const pPr = pPrMatch ? pPrMatch[0] : "";
    const runs = lines
      .map((line, i) => {
        const br = i > 0 ? "<w:br/>" : "";
        return `${br}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`;
      })
      .join("");
    const newPara = `<w:p>${pPr}<w:r><w:rPr><w:rFonts w:ascii="Tahoma" w:hAnsi="Tahoma" w:cs="Tahoma"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>${runs}</w:r></w:p>`;
    if (inner.includes("</w:p>")) {
      inner = inner.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/, newPara);
    } else {
      inner = newPara;
    }
  }

  return `${prefix}${inner}</w:tc>`;
}

/**
 * Ganti isi sebuah `<w:tc>` dengan `<w:p>` baru berisi konten XML kustom sambil mempertahankan `<w:tcPr>`.
 */
function replaceCellInnerParagraphs(
  cellXmlStr: string,
  paragraphsXml: string
): string {
  const tcPrEnd = cellXmlStr.indexOf("</w:tcPr>");
  const tcOpenEnd =
    tcPrEnd !== -1 ? tcPrEnd + "</w:tcPr>".length : cellXmlStr.indexOf(">") + 1;
  return `${cellXmlStr.slice(0, tcOpenEnd)}${paragraphsXml}</w:tc>`;
}

function stripDrawingsFromCell(cellXmlStr: string): string {
  return cellXmlStr.replace(
    /<w:r\b[^>]*>(?:(?!<\/w:r>)[\s\S])*?<w:drawing>[\s\S]*?<\/w:drawing>[\s\S]*?<\/w:r>/g,
    ""
  );
}

interface EmbeddedMedia {
  rId: string;
  fileName: string;
  ext: string;
  contentType: string;
  buffer: Buffer;
}

/**
 * Buat dokumen Word (.docx) Stripmap PUPR langsung menggunakan template resmi
 * `01 Referensi-Dokumen/perbaikan template.docx` agar layout, warna, panah, dan footer 100% identik.
 */
export async function generateStripmapDocxBuffer(
  doc: StripmapDocumentRecord
): Promise<Buffer> {
  const templateBuf = await loadStripmapTemplateBuffer();
  const zip = await JSZip.loadAsync(templateBuf);

  const docXmlRaw = await zip.file("word/document.xml")!.async("string");
  const relsXmlRaw = await zip.file("word/_rels/document.xml.rels")!.async("string");
  const contentTypesRaw = await zip.file("[Content_Types].xml")!.async("string");

  const bodyStart = docXmlRaw.indexOf("<w:body>") + "<w:body>".length;
  const sectPrStart = docXmlRaw.lastIndexOf("<w:sectPr");
  const bodyContent = docXmlRaw.slice(bodyStart, sectPrStart);

  const tblStart = bodyContent.indexOf("<w:tbl");
  const tblEnd = bodyContent.lastIndexOf("</w:tbl>") + "</w:tbl>".length;
  const kopXml = bodyContent.slice(0, tblStart);
  const templateTableXml = bodyContent.slice(tblStart, tblEnd);

  const newMedia: EmbeddedMedia[] = [];
  let mediaSeq = 100;
  let docPrSeq = 500;

  const registerMedia = (buf: Buffer, hintPath: string): EmbeddedMedia => {
    const { ext, contentType } = detectImageExt(hintPath, buf);
    const id = mediaSeq++;
    const rId = `rIdDyn${id}`;
    const fileName = `dyn_${id}.${ext}`;
    const entry: EmbeddedMedia = { rId, fileName, ext, contentType, buffer: buf };
    newMedia.push(entry);
    return entry;
  };

  let sigMedia: EmbeddedMedia | null = null;
  let sigSize = { cx: 0, cy: 0 };
  const sigDiskPath = resolveStripmapAssetUrlToFile(doc.signerSignaturePath);
  if (sigDiskPath) {
    try {
      const sigBuf = await fs.readFile(sigDiskPath);
      sigMedia = registerMedia(sigBuf, sigDiskPath);
      sigSize = fitEmu(sigBuf, 3.4, 1.35);
    } catch {
      sigMedia = null;
    }
  }

  // Paginate stations: 3 per page
  const stations = doc.stations.length > 0 ? doc.stations : [];
  const pages: Array<Array<StripmapStation | null>> = [];
  if (stations.length === 0) {
    pages.push([null, null, null]);
  } else {
    for (let i = 0; i < stations.length; i += 3) {
      pages.push([
        stations[i] ?? null,
        stations[i + 1] ?? null,
        stations[i + 2] ?? null,
      ]);
    }
  }

  const pageFragments: string[] = [];

  for (let pIdx = 0; pIdx < pages.length; pIdx += 1) {
    const pageStations = pages[pIdx];
    const hasAnyL = pageStations.some((st) => Boolean(st?.jarakInstalasiL?.trim()));
    const hasAnyR = pageStations.some((st) => Boolean(st?.jarakInstalasiR?.trim()));

    const rows = splitTopLevelTags(templateTableXml, "w:tr");
    const tblPrefix = templateTableXml.slice(0, rows[0].start);
    const tblSuffix = templateTableXml.slice(rows[rows.length - 1].end);

    const updatedRows = await Promise.all(
      rows.map(async (rowObj, rIdx) => {
        const cells = splitTopLevelTags(rowObj.xml, "w:tc");
        const rowPrefix = rowObj.xml.slice(0, cells[0].start);
        const rowSuffix = rowObj.xml.slice(cells[cells.length - 1].end);
        const newCells = cells.map((c) => c.xml);

        if (rIdx === 0) {
          newCells[0] = replaceCellTextPreservingStyle(
            newCells[0],
            `No. Ruas Jalan  : ${doc.noRuasJalan || "-"}`
          );
          newCells[2] = replaceCellTextPreservingStyle(
            newCells[2],
            doc.lokasiSurvey || "-"
          );
          newCells[3] = replaceCellTextPreservingStyle(
            newCells[3],
            `Tanggal   : ${doc.tanggal || "-"}`
          );
        } else if (rIdx === 1) {
          newCells[0] = replaceCellTextPreservingStyle(
            newCells[0],
            `Nama Ruas Jalan : ${doc.namaRuasJalan || "-"}`
          );
          newCells[2] = replaceCellTextPreservingStyle(
            newCells[2],
            doc.pekerjaan || "-"
          );
        } else if (rIdx === 2) {
          newCells[0] = replaceCellTextPreservingStyle(
            newCells[0],
            `Kabupaten/Kota  : ${doc.kabupatenKota || "-"}`
          );
          newCells[3] = replaceCellTextPreservingStyle(
            newCells[3],
            doc.koordinat || ""
          );
        } else if (rIdx === 5) {
          for (let c = 0; c < 3; c += 1) {
            newCells[c + 1] = replaceCellTextPreservingStyle(
              newCells[c + 1],
              pageStations[c]?.km ?? ""
            );
          }
        } else if (rIdx === 6) {
          if (!hasAnyL) {
            newCells[1] = stripDrawingsFromCell(newCells[1]);
          }
        } else if (rIdx === 7) {
          for (let c = 0; c < 3; c += 1) {
            newCells[c + 1] = replaceCellTextPreservingStyle(
              newCells[c + 1],
              pageStations[c]?.drainaseL ?? ""
            );
          }
        } else if (rIdx === 8) {
          for (let c = 0; c < 3; c += 1) {
            newCells[c + 1] = replaceCellTextPreservingStyle(
              newCells[c + 1],
              pageStations[c]?.bahuJalanL ?? ""
            );
          }
        } else if (rIdx === 9) {
          for (let c = 0; c < 3; c += 1) {
            newCells[c + 1] = replaceCellTextPreservingStyle(
              newCells[c + 1],
              pageStations[c]?.aspal ?? ""
            );
          }
        } else if (rIdx === 10) {
          for (let c = 0; c < 3; c += 1) {
            const st = pageStations[c];
            newCells[c + 1] = replaceCellTextPreservingStyle(
              newCells[c + 1],
              st?.bahuJalanR ?? "",
              { keepDrawings: Boolean(st?.jarakInstalasiR?.trim()) }
            );
          }
        } else if (rIdx === 11) {
          for (let c = 0; c < 3; c += 1) {
            const st = pageStations[c];
            newCells[c + 1] = replaceCellTextPreservingStyle(
              newCells[c + 1],
              st ? st.jarakInstalasiR?.trim() || st.drainaseR || "" : ""
            );
          }
        } else if (rIdx === 12) {
          if (!hasAnyR) {
            newCells[1] = stripDrawingsFromCell(newCells[1]);
          }
        } else if (rIdx === 13) {
          const rowHeightMatch = rowObj.xml.match(/<w:trHeight\b[^>]*\bw:val="(\d+)"/);
          const cellHTwips = rowHeightMatch ? Number(rowHeightMatch[1]) : 2117;
          for (let c = 0; c < 3; c += 1) {
            const st = pageStations[c];
            const diskPath = resolveStripmapAssetUrlToFile(st?.fotoPath);
            if (diskPath) {
              try {
                const buf = await fs.readFile(diskPath);
                const media = registerMedia(buf, diskPath);
                const tcWMatch = newCells[c + 1].match(/<w:tcW\b[^>]*\bw:w="(\d+)"/);
                const cellWTwips = tcWMatch ? Number(tcWMatch[1]) : c === 0 ? 4010 : 4263;
                const { cx, cy, srcRect } = fitCoverCellEmu(buf, cellWTwips, cellHTwips);
                const imgPara = `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr>${inlineDrawingXml(
                  media.rId,
                  docPrSeq++,
                  `Foto KM ${st?.km || c + 1}`,
                  cx,
                  cy,
                  srcRect
                )}</w:p>`;
                newCells[c + 1] = setZeroCellMargins(
                  replaceCellInnerParagraphs(newCells[c + 1], imgPara)
                );
                continue;
              } catch {
                // fallback ke teks
              }
            }
            newCells[c + 1] = replaceCellTextPreservingStyle(
              newCells[c + 1],
              st ? "(Belum ada foto)" : ""
            );
          }
        } else if (rIdx === 14) {
          for (let c = 0; c < 3; c += 1) {
            newCells[c + 1] = replaceCellTextPreservingStyle(
              newCells[c + 1],
              pageStations[c]?.catatan ?? ""
            );
          }
        } else if (rIdx === 15 && newCells.length >= 2) {
          // Pertahankan R15[0] (gambar legenda + srcRect + anchor) apa adanya dari template!
          // Pada R15[1], ganti langsung teks di paragraf asli template agar tinggi dan posisi sejajar 100%.
          let sigCell = newCells[1];
          sigCell = sigCell.replace(
            /<w:t\b[^>]*>MENGETAHUI\/MENYETUJUI<\/w:t>/,
            `<w:t>${escapeXml(doc.signerTitle || "MENGETAHUI/MENYETUJUI")}</w:t>`
          );
          sigCell = sigCell.replace(
            /<w:t\b[^>]*>-<\/w:t>/,
            `<w:t>${escapeXml(doc.signerName || "-")}</w:t>`
          );
          sigCell = sigCell.replace(
            /<w:t\b[^>]*>PMO Officer<\/w:t>/,
            `<w:t>${escapeXml(doc.signerRole || "")}</w:t>`
          );
          if (sigMedia) {
            const sigInline = inlineDrawingXml(
              sigMedia.rId,
              docPrSeq++,
              "TTD",
              sigSize.cx,
              sigSize.cy
            );
            sigCell = sigCell.replace(
              /<w:p\b[^>]*paraId="179DA054"[\s\S]*?<\/w:p>/,
              `<w:p><w:pPr><w:spacing w:before="0" w:after="20"/><w:jc w:val="center"/></w:pPr>${sigInline}</w:p>`
            );
            sigCell = sigCell.replace(/<w:p\b[^>]*paraId="7DDE6EF9"[\s\S]*?<\/w:p>/, "");
            sigCell = sigCell.replace(/<w:p\b[^>]*paraId="44EB88CC"[\s\S]*?<\/w:p>/, "");
          }
          newCells[1] = sigCell;
        }

        return `${rowPrefix}${newCells.join("")}${rowSuffix}`;
      })
    );

    const pageTblXml = `${tblPrefix}${updatedRows.join("")}${tblSuffix}`;
    const pageBreak =
      pIdx > 0 ? `<w:p><w:r><w:br w:type="page"/></w:r></w:p>` : "";
    pageFragments.push(`${pageBreak}${kopXml}${pageTblXml}`);
  }

  const trailingMinimalPara = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr></w:p>`;
  const nextDocXml =
    docXmlRaw.slice(0, bodyStart) +
    pageFragments.join("\n") +
    trailingMinimalPara +
    docXmlRaw.slice(sectPrStart);

  zip.file("word/document.xml", nextDocXml);

  if (newMedia.length > 0) {
    const newRelNodes = newMedia
      .map(
        (m) =>
          `<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.fileName}"/>`
      )
      .join("");
    const nextRels = relsXmlRaw.replace(
      "</Relationships>",
      `${newRelNodes}</Relationships>`
    );
    zip.file("word/_rels/document.xml.rels", nextRels);

    let nextCt = contentTypesRaw;
    for (const m of newMedia) {
      if (!nextCt.includes(`Extension="${m.ext}"`)) {
        nextCt = nextCt.replace(
          "</Types>",
          `<Default Extension="${m.ext}" ContentType="${m.contentType}"/></Types>`
        );
      }
      zip.file(`word/media/${m.fileName}`, m.buffer);
    }
    zip.file("[Content_Types].xml", nextCt);
  }

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
