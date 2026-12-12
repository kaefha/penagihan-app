import fs from "fs/promises";
import path from "path";
import type { KontrakDocType, KontrakDocumentRecord } from "@/types/opname";

const KONTRAK_DB_PATH = path.join(process.cwd(), "data", "kontrak-docs.json");
export const KONTRAK_UPLOAD_ROOT = path.resolve(process.cwd(), "data", "kontrak-uploads");

export const ALLOWED_KONTRAK_DOC_TYPES = new Set<KontrakDocType>([
  "kontrak-mandor",
  "pengajuan-upah",
  "pengajuan-gudang",
]);

export function sanitizeKontrakSegment(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "");
}

export async function readKontrakDocs(): Promise<KontrakDocumentRecord[]> {
  try {
    const raw = await fs.readFile(KONTRAK_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as KontrakDocumentRecord[]) : [];
  } catch {
    return [];
  }
}

export async function writeKontrakDocs(docs: KontrakDocumentRecord[]): Promise<void> {
  await fs.mkdir(path.dirname(KONTRAK_DB_PATH), { recursive: true });
  await fs.writeFile(KONTRAK_DB_PATH, JSON.stringify(docs, null, 2), "utf-8");
}

export function resolveKontrakUploadFile(
  docId: string,
  fileName: string
): string | null {
  const safeDoc = sanitizeKontrakSegment(docId);
  const safeFile = sanitizeKontrakSegment(fileName);
  if (!safeDoc || !safeFile) return null;
  const resolved = path.resolve(KONTRAK_UPLOAD_ROOT, safeDoc, safeFile);
  if (!resolved.startsWith(KONTRAK_UPLOAD_ROOT + path.sep)) return null;
  return resolved;
}

export function buildKontrakAssetUrl(docId: string, fileName: string): string {
  return `/api/kontrak/upload?docId=${encodeURIComponent(docId)}&file=${encodeURIComponent(fileName)}`;
}

/**
 * Mengambil path fisik dari URL asset internal `/api/kontrak/upload?docId=...&file=...`.
 */
export function resolveKontrakAssetUrlToFile(assetUrl?: string): string | null {
  if (!assetUrl) return null;
  try {
    const idx = assetUrl.indexOf("?");
    if (idx === -1) return null;
    const params = new URLSearchParams(assetUrl.slice(idx + 1));
    const docId = params.get("docId") ?? "";
    const file = params.get("file") ?? "";
    return resolveKontrakUploadFile(docId, file);
  } catch {
    return null;
  }
}
