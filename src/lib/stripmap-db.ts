import fs from "fs/promises";
import path from "path";
import type { StripmapDocumentRecord } from "@/types/opname";

const DATA_DIR = path.join(process.cwd(), "data");
const STRIPMAP_DOCS_PATH = path.join(DATA_DIR, "stripmap-docs.json");
export const STRIPMAP_UPLOAD_ROOT = path.resolve(DATA_DIR, "stripmap-uploads");

export function sanitizeStripmapSegment(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "");
}

export async function readStripmapDocs(): Promise<StripmapDocumentRecord[]> {
  try {
    const raw = await fs.readFile(STRIPMAP_DOCS_PATH, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StripmapDocumentRecord[]) : [];
  } catch {
    return [];
  }
}

export async function writeStripmapDocs(
  docs: StripmapDocumentRecord[]
): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(
    STRIPMAP_DOCS_PATH,
    JSON.stringify(docs, null, 2),
    "utf-8"
  );
}

export function buildStripmapAssetUrl(docId: string, fileName: string): string {
  return `/api/stripmap/upload?docId=${encodeURIComponent(docId)}&file=${encodeURIComponent(fileName)}`;
}

export function resolveStripmapUploadFile(
  docId: string,
  fileName: string
): string | null {
  const safeDoc = sanitizeStripmapSegment(docId);
  const safeFile = sanitizeStripmapSegment(fileName);
  if (!safeDoc || !safeFile) return null;
  const full = path.resolve(STRIPMAP_UPLOAD_ROOT, safeDoc, safeFile);
  if (!full.startsWith(STRIPMAP_UPLOAD_ROOT + path.sep)) return null;
  return full;
}

export function resolveStripmapAssetUrlToFile(
  urlOrPath?: string | null
): string | null {
  if (!urlOrPath) return null;
  try {
    const parsed = new URL(urlOrPath, "http://localhost");
    const docId = parsed.searchParams.get("docId") ?? "";
    const file = parsed.searchParams.get("file") ?? "";
    return resolveStripmapUploadFile(docId, file);
  } catch {
    return null;
  }
}
