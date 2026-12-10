import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";

const TELKOM_AKSES_MD5_SET = new Set([
  "7af9135f20587546ae40d42ae5b97a86", // New-Logo-TA-2016.png (340x113)
]);

const MAI_LOGO_PATH = path.join(process.cwd(), "public", "logo-mai.png");
const MAI_LOGO_SIDE_EMU = 754380; // ~2.1 cm persegi (serasi dengan BA Survei & Perizinan Desa)

let cachedMaiLogo: Buffer | null = null;

async function getMaiLogoBuffer(): Promise<Buffer | null> {
  if (cachedMaiLogo) return cachedMaiLogo;
  try {
    cachedMaiLogo = await fs.readFile(MAI_LOGO_PATH);
    return cachedMaiLogo;
  } catch {
    return null;
  }
}

/**
 * Pastikan setiap `<w:sectPr>` (mis. halaman Cover/Daftar Isi pada template multi-section seperti LACT)
 * memiliki `<w:headerReference>` apabila dokumen memiliki header utama.
 */
export function ensureHeaderReferenceOnAllSectionsXml(docXml: string): string {
  const sectMatches = [...docXml.matchAll(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g)];
  if (sectMatches.length <= 1) return docXml;

  let templateHeaderRef = "";
  for (const m of sectMatches) {
    const hdr = m[0].match(/<w:headerReference\b[^>]*w:type="default"[^>]*\/>/);
    if (hdr) {
      templateHeaderRef = hdr[0];
      break;
    }
  }
  if (!templateHeaderRef) return docXml;

  return docXml.replace(/<w:sectPr\b[^>]*>[\s\S]*?<\/w:sectPr>/g, (sectXml) => {
    if (/<w:headerReference\b/.test(sectXml)) return sectXml;
    return sectXml.replace(/(<w:sectPr\b[^>]*>)/, `$1${templateHeaderRef}`);
  });
}

function patchTaDrawingToMai(dXml: string): string {
  const side = MAI_LOGO_SIDE_EMU;
  let out = dXml.replace(
    /<wp:extent\s+cx="\d+"\s+cy="\d+"\s*\/>/,
    `<wp:extent cx="${side}" cy="${side}"/>`
  );
  out = out.replace(
    /(<a:xfrm\b[^>]*>[\s\S]*?)<a:ext\s+cx="\d+"\s+cy="\d+"\s*\/>([\s\S]*?<\/a:xfrm>)/,
    `$1<a:ext cx="${side}" cy="${side}"/>$2`
  );
  // Pastikan logo kanan tetap sejajar kanan setelah lebar berubah menjadi persegi
  out = out.replace(/<wp:positionH\b[^>]*>[\s\S]*?<\/wp:positionH>/, (posXml) => {
    const offM = posXml.match(/<wp:posOffset>(-?\d+)<\/wp:posOffset>/);
    const offVal = offM ? Number(offM[1]) : 0;
    if (/<wp:align>right<\/wp:align>/.test(posXml) || offVal >= 2743200) {
      return '<wp:positionH relativeFrom="margin"><wp:align>right</wp:align></wp:positionH>';
    }
    return posXml;
  });
  out = out.replace(
    /(<wp:docPr\b[^>]*\bdescr=")[^"]*(")/i,
    `$1PT Mitra Akses Insani$2`
  );
  return out;
}

/**
 * Ganti seluruh logo Telkom Akses yang tertanam di `.docx` (header/footer/body) dengan logo MAI,
 * serta pastikan setiap section memiliki headerReference bila dokumen punya header.
 */
export async function replaceTelkomAksesLogoInDocxBuffer(buf: Buffer): Promise<Buffer> {
  const maiLogoBuf = await getMaiLogoBuffer();
  if (!maiLogoBuf) return buf;

  const zip = await JSZip.loadAsync(buf);
  const replacedMediaTargets = new Set<string>();

  // 1. Deteksi dari hash biner media
  for (const name of Object.keys(zip.files)) {
    if (!/^word\/media\/.+/.test(name)) continue;
    const f = zip.file(name);
    if (!f || f.dir) continue;
    const raw = await f.async("nodebuffer");
    const md5 = crypto.createHash("md5").update(raw).digest("hex");
    if (TELKOM_AKSES_MD5_SET.has(md5)) {
      replacedMediaTargets.add(name);
      zip.file(name, maiLogoBuf);
    }
  }

  // 2. Deteksi tambahan melalui descr/name pada <wp:docPr> di header/footer/document
  const xmlParts = Object.keys(zip.files).filter((n) =>
    /^word\/(document|header\d+|footer\d+)\.xml$/i.test(n)
  );

  for (const xmlPath of xmlParts) {
    const xmlFile = zip.file(xmlPath);
    if (!xmlFile) continue;
    const xml = await xmlFile.async("string");
    const relsPath = xmlPath.replace(/^word\//, "word/_rels/") + ".rels";
    const relsFile = zip.file(relsPath);
    const rIdToMedia = new Map<string, string>();
    if (relsFile) {
      const relsXml = await relsFile.async("string");
      for (const m of relsXml.matchAll(
        /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"[^>]*\/?>/g
      )) {
        const target = m[2].startsWith("media/") ? `word/${m[2]}` : m[2];
        rIdToMedia.set(m[1], target);
      }
    }

    for (const dm of xml.matchAll(/<w:drawing>[\s\S]*?<\/w:drawing>/g)) {
      const dXml = dm[0];
      const docPrM = dXml.match(/<wp:docPr\b([^>]*)\/?>/);
      const docPrAttrs = docPrM?.[1] ?? "";
      const isTaMeta = /New-Logo-TA|Telkom\s*Akses|TelkomAkses/i.test(docPrAttrs);
      const embedId = dXml.match(/\br:embed="([^"]+)"/)?.[1];
      const mediaPath = embedId ? rIdToMedia.get(embedId) : undefined;
      if (isTaMeta && mediaPath && zip.file(mediaPath)) {
        if (!replacedMediaTargets.has(mediaPath)) {
          replacedMediaTargets.add(mediaPath);
          zip.file(mediaPath, maiLogoBuf);
        }
      }
    }
  }

  let modified = replacedMediaTargets.size > 0;

  // 3. Perbarui ukuran/alignment drawing yang mengarah ke media MAI pengganti & lengkapi header section
  for (const xmlPath of xmlParts) {
    const xmlFile = zip.file(xmlPath);
    if (!xmlFile) continue;
    const xml = await xmlFile.async("string");
    const relsPath = xmlPath.replace(/^word\//, "word/_rels/") + ".rels";
    const relsFile = zip.file(relsPath);
    const matchedRIds = new Set<string>();
    if (relsFile) {
      const relsXml = await relsFile.async("string");
      for (const m of relsXml.matchAll(
        /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"[^>]*\/?>/g
      )) {
        const mediaPath = m[2].startsWith("media/") ? `word/${m[2]}` : m[2];
        if (replacedMediaTargets.has(mediaPath)) {
          matchedRIds.add(m[1]);
        }
      }
    }

    let nextXml = xml;
    if (matchedRIds.size > 0) {
      nextXml = nextXml.replace(/<w:drawing>[\s\S]*?<\/w:drawing>/g, (dXml) => {
        const embedId = dXml.match(/\br:embed="([^"]+)"/)?.[1];
        if (embedId && matchedRIds.has(embedId)) {
          return patchTaDrawingToMai(dXml);
        }
        return dXml;
      });
    }

    if (xmlPath === "word/document.xml") {
      nextXml = ensureHeaderReferenceOnAllSectionsXml(nextXml);
    }

    if (nextXml !== xml) {
      modified = true;
      zip.file(xmlPath, nextXml);
    }
  }

  if (!modified) return buf;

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

  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
