import fs from "fs/promises";
import path from "path";
import JSZip from "jszip";
import { normalizeBactBautEvidenceSettings } from "@/lib/bact-baut-evidence-template";
import { replaceTelkomAksesLogoInDocxBuffer } from "@/lib/logo-mai";
import {
  normalizeSurveyEvidenceSettings,
  resolveSurveyEvidenceForDocType,
} from "@/lib/survey-evidence-settings";
import type {
  CustomDocToken,
  DocTemplateVersion,
  TemplateDocType,
  TemplateManifestConfig,
  TemplatesDatabase,
} from "@/types/opname";

const TEMPLATES_META_PATH = path.join(process.cwd(), "data", "templates.json");
export const TEMPLATES_FILE_ROOT = path.resolve(process.cwd(), "data", "templates");

export const ALLOWED_TEMPLATE_DOC_TYPES = new Set<TemplateDocType>([
  "ba-survei",
  "bact",
  "baut",
  "perizinan-pu",
  "perizinan-desa",
  "stripmap-pu",
  "kontrak-mandor",
  "pengajuan-upah",
  "pengajuan-gudang",
]);

export function sanitizeTemplateSegment(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "");
}

export function createDefaultManifest(docType?: TemplateDocType): TemplateManifestConfig {
  return {
    includeKop: true,
    includeBoq: true,
    includeSigners: true,
    includeEvidence: true,
    notes: "",
    ...(docType === "ba-survei"
      ? { surveyEvidence: normalizeSurveyEvidenceSettings(null) }
      : {}),
    ...(docType === "bact" || docType === "baut"
      ? { bactBautEvidence: normalizeBactBautEvidenceSettings(null) }
      : {}),
  };
}

export async function readTemplatesDb(): Promise<TemplatesDatabase> {
  try {
    const raw = await fs.readFile(TEMPLATES_META_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<TemplatesDatabase>;
    const templates: DocTemplateVersion[] = Array.isArray(parsed.templates)
      ? parsed.templates.map((t) => {
          const surveyEvidence = resolveSurveyEvidenceForDocType(
            t.docType,
            t.manifest?.surveyEvidence
          );
          const bactBautEvidence =
            t.docType === "bact" || t.docType === "baut"
              ? normalizeBactBautEvidenceSettings(t.manifest?.bactBautEvidence)
              : undefined;
          return {
            ...t,
            manifest: {
              ...createDefaultManifest(t.docType),
              ...(t.manifest ?? {}),
              ...(surveyEvidence ? { surveyEvidence } : {}),
              ...(bactBautEvidence ? { bactBautEvidence } : {}),
            },
            tokens: Array.isArray(t.tokens) ? t.tokens : [],
          };
        })
      : [];
    const customTokens: CustomDocToken[] = Array.isArray(parsed.customTokens)
      ? parsed.customTokens
      : [];
    return { templates, customTokens };
  } catch {
    return { templates: [], customTokens: [] };
  }
}

export async function writeTemplatesDb(db: TemplatesDatabase): Promise<void> {
  await fs.mkdir(path.dirname(TEMPLATES_META_PATH), { recursive: true });
  await fs.writeFile(TEMPLATES_META_PATH, JSON.stringify(db, null, 2), "utf-8");
}

/**
 * Ambil path file template `.docx` yang sedang aktif untuk jenis dokumen tertentu.
 */
export async function getActiveTemplateFilePath(
  docType: TemplateDocType
): Promise<string | null> {
  const db = await readTemplatesDb();
  const active = db.templates.find((t) => t.docType === docType && t.active);
  if (!active) return null;
  return resolveTemplateFilePath(docType, active.fileName);
}

export function resolveTemplateFilePath(
  docType: TemplateDocType,
  fileName: string
): string | null {
  const safeType = sanitizeTemplateSegment(docType);
  const safeFile = sanitizeTemplateSegment(fileName);
  if (!safeType || !safeFile || !ALLOWED_TEMPLATE_DOC_TYPES.has(docType)) {
    return null;
  }
  const resolved = path.resolve(TEMPLATES_FILE_ROOT, safeType, safeFile);
  if (!resolved.startsWith(TEMPLATES_FILE_ROOT + path.sep)) {
    return null;
  }
  return resolved;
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

function getTargetXmlPaths(zip: JSZip): string[] {
  return Object.keys(zip.files).filter((name) =>
    /^word\/(document|header\d+|footer\d+)\.xml$/i.test(name)
  );
}

/**
 * Ekstrak semua nama token `{{token}}` unik dari dokumen `.docx` meskipun Word memecah run `<w:t>`.
 */
export async function extractTokensFromDocxBuffer(buf: Buffer): Promise<string[]> {
  const zip = await JSZip.loadAsync(buf);
  const found = new Set<string>();
  const xmlPaths = getTargetXmlPaths(zip);

  for (const xmlPath of xmlPaths) {
    const file = zip.file(xmlPath);
    if (!file) continue;
    const xml = await file.async("string");
    const paragraphs = xml.match(/<w:p[\s>][\s\S]*?<\/w:p>/g) ?? [];
    for (const p of paragraphs) {
      const tMatches = [...p.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)];
      const combined = tMatches.map((m) => decodeXmlEntities(m[1])).join("");
      const tokenMatches = combined.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g);
      for (const m of tokenMatches) {
        const cleanKey = m[1].trim();
        if (cleanKey) found.add(cleanKey);
      }
    }
  }

  return Array.from(found);
}

interface TextRunSpan {
  openTagStart: number;
  contentStart: number;
  contentEnd: number;
  decoded: string;
  concatStart: number;
  concatEnd: number;
}

function replaceTokensInXmlParagraphs(
  xml: string,
  tokenValues: Record<string, string>
): string {
  return xml.replace(/<w:p[\s>][\s\S]*?<\/w:p>/g, (paragraphXml) => {
    const tRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    const spans: TextRunSpan[] = [];
    let concat = "";
    let m: RegExpExecArray | null;

    while ((m = tRegex.exec(paragraphXml)) !== null) {
      const fullTag = m[0];
      const openEnd = fullTag.indexOf(">") + 1;
      const contentStart = m.index + openEnd;
      const contentEnd = m.index + fullTag.length - 6; // "</w:t>".length
      const decoded = decodeXmlEntities(m[1]);
      const concatStart = concat.length;
      concat += decoded;
      spans.push({
        openTagStart: m.index,
        contentStart,
        contentEnd,
        decoded,
        concatStart,
        concatEnd: concat.length,
      });
    }

    if (spans.length === 0 || !concat.includes("{{")) {
      return paragraphXml;
    }

    const tokenMatches = [...concat.matchAll(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g)];
    if (tokenMatches.length === 0) return paragraphXml;

    // Peta teks baru untuk setiap span <w:t>
    const spanChars = spans.map((s) => s.decoded.split(""));
    let changed = false;

    for (const tm of tokenMatches) {
      const key = tm[1].trim();
      const lowerKey = key.toLowerCase();
      const val =
        key in tokenValues
          ? tokenValues[key]
          : lowerKey in tokenValues
            ? tokenValues[lowerKey]
            : undefined;
      if (val === undefined) continue;

      const matchStart = tm.index ?? 0;
      const matchEnd = matchStart + tm[0].length;
      changed = true;

      let placed = false;
      for (let sIdx = 0; sIdx < spans.length; sIdx += 1) {
        const sp = spans[sIdx];
        if (sp.concatEnd <= matchStart || sp.concatStart >= matchEnd) continue;
        const localStart = Math.max(0, matchStart - sp.concatStart);
        const localEnd = Math.min(sp.decoded.length, matchEnd - sp.concatStart);
        for (let c = localStart; c < localEnd; c += 1) {
          spanChars[sIdx][c] = "";
        }
        if (!placed) {
          spanChars[sIdx][localStart] = val;
          placed = true;
        }
      }
    }

    if (!changed) return paragraphXml;

    let result = "";
    let cursor = 0;
    for (let sIdx = 0; sIdx < spans.length; sIdx += 1) {
      const sp = spans[sIdx];
      const nextText = escapeXmlText(spanChars[sIdx].join(""));
      const rawOpen = paragraphXml.slice(sp.openTagStart, sp.contentStart);
      const openWithPreserve =
        nextText !== nextText.trim() && !rawOpen.includes("xml:space")
          ? rawOpen.replace(">", ' xml:space="preserve">')
          : rawOpen;
      result += paragraphXml.slice(cursor, sp.openTagStart) + openWithPreserve + nextText;
      cursor = sp.contentEnd;
    }
    result += paragraphXml.slice(cursor);
    return result;
  });
}

/**
 * Isi seluruh `{{token}}` di dalam file `.docx` template dan kembalikan buffer `.docx` hasil render.
 */
export async function renderDocxFromTemplateBuffer(
  templateBuf: Buffer,
  tokenValues: Record<string, string>
): Promise<Buffer> {
  const logoUpdatedBuf = await replaceTelkomAksesLogoInDocxBuffer(templateBuf);
  const zip = await JSZip.loadAsync(logoUpdatedBuf);
  for (const xmlPath of getTargetXmlPaths(zip)) {
    const file = zip.file(xmlPath);
    if (!file) continue;
    const xml = await file.async("string");
    const updated = replaceTokensInXmlParagraphs(xml, tokenValues);
    zip.file(xmlPath, updated);
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
