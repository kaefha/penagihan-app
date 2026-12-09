import fs from "fs/promises";
import path from "path";
import { createDefaultEvidentPekerjaanTasks } from "@/components/lop/lop-helpers";
import type { LopProjectDetail } from "@/types/opname";

const DETAIL_DIR = path.join(process.cwd(), "data", "lop-details");
export const LOP_UPLOAD_ROOT = path.resolve(process.cwd(), "data", "uploads", "lop");

export const ALLOWED_UPLOAD_BUCKETS = new Set([
  "survei-lingkungan",
  "evident-pekerjaan",
  "evident-pasca",
  "opm",
  "otdr",
  "kml",
  "mancore",
  "boq",
  "form-opm",
  "abd",
  "nde-ut",
  "evident-ut",
]);

/**
 * Bersihkan segmen path agar aman dari path traversal.
 */
export function sanitizePathSegment(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^\.+/, "");
}

export function createEmptyLopDetail(lopId: string): LopProjectDetail {
  return {
    lopId,
    infoEvidenceHeader: {
      mode: "tif",
      customRows: [],
      extraFields: [],
    },
    evidenceSectionHeaders: {},
    opmConfig: {
      pekerjaanType: "BARU",
      kategori: "ODP",
      kapasitas: "8 Port",
      jumlahOdp: 1,
      odpAwal: "ODP-001",
      judulKop: "",
      pelaksana: "PT. TELKOM AKSES",
      catatan: "",
      headerMode: "tif",
      headerProyek: "",
      headerKontrak: "",
      headerNoSp: "",
      headerDistrict: "",
      headerLokasi: "",
      headerExtraFields: [],
      headerCustomRows: [],
    },
    opmGroups: [],
    evidentPekerjaan: [],
    evidentPekerjaanTasks: createDefaultEvidentPekerjaanTasks(),
    evidentPasca: [],
    evidentPascaShowGps: false,
    evidentPascaGridCols: 3,
    evidentPascaGridRows: 2,
    evidentPascaGroups: [],
    surveiLingkunganFiles: [],
    otdrFiles: [],
    kmlFiles: [],
    mancoreFiles: [],
    boqRows: [],
    boqAttachments: [],
    formOpmFiles: [],
    abdFiles: [],
    ndeUtFiles: [],
    evidentUtShowGps: false,
    evidentUtGridCols: 3,
    evidentUtGridRows: 2,
    evidentUtGroups: [],
    tokenOverrides: {},
  };
}

export async function readLopDetail(lopId: string): Promise<LopProjectDetail> {
  const safeId = sanitizePathSegment(lopId);
  if (!safeId) return createEmptyLopDetail(lopId);
  const filePath = path.join(DETAIL_DIR, `${safeId}.json`);
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<LopProjectDetail>;
    const empty = createEmptyLopDetail(lopId);
    const legacyPekerjaan = Array.isArray(parsed.evidentPekerjaan) ? parsed.evidentPekerjaan : [];
    const legacyPasca = Array.isArray(parsed.evidentPasca) ? parsed.evidentPasca : [];

    let pekerjaanTasks = Array.isArray(parsed.evidentPekerjaanTasks)
      ? parsed.evidentPekerjaanTasks
      : empty.evidentPekerjaanTasks;
    if (!Array.isArray(parsed.evidentPekerjaanTasks) && legacyPekerjaan.length > 0 && pekerjaanTasks[0]) {
      pekerjaanTasks = [
        { ...pekerjaanTasks[0], photos: legacyPekerjaan },
        ...pekerjaanTasks.slice(1),
      ];
    }

    let pascaGroups = Array.isArray(parsed.evidentPascaGroups)
      ? parsed.evidentPascaGroups
      : [];
    if (!Array.isArray(parsed.evidentPascaGroups) && legacyPasca.length > 0) {
      pascaGroups = [
        {
          id: "evident-pasca-migrated",
          label: "EVIDENCE PASCA PEKERJAAN",
          sequentialNumbering: true,
          photos: legacyPasca,
        },
      ];
    }

    const migratedInfoHeader = parsed.infoEvidenceHeader
      ? {
          mode: parsed.infoEvidenceHeader.mode === "custom" ? ("custom" as const) : ("tif" as const),
          customRows: Array.isArray(parsed.infoEvidenceHeader.customRows)
            ? parsed.infoEvidenceHeader.customRows
            : [],
          extraFields: Array.isArray(parsed.infoEvidenceHeader.extraFields)
            ? parsed.infoEvidenceHeader.extraFields
            : [],
        }
      : {
          mode: parsed.opmConfig?.headerMode === "custom" ? ("custom" as const) : ("tif" as const),
          customRows: Array.isArray(parsed.opmConfig?.headerCustomRows)
            ? parsed.opmConfig.headerCustomRows
            : [],
          extraFields: Array.isArray(parsed.opmConfig?.headerExtraFields)
            ? parsed.opmConfig.headerExtraFields
            : [],
        };

    return {
      lopId,
      infoEvidenceHeader: migratedInfoHeader,
      evidenceSectionHeaders:
        parsed.evidenceSectionHeaders && typeof parsed.evidenceSectionHeaders === "object"
          ? parsed.evidenceSectionHeaders
          : {},
      tokenOverrides:
        parsed.tokenOverrides && typeof parsed.tokenOverrides === "object" && !Array.isArray(parsed.tokenOverrides)
          ? parsed.tokenOverrides
          : {},
      opmConfig: {
        ...empty.opmConfig,
        ...(parsed.opmConfig ?? {}),
        headerMode: parsed.opmConfig?.headerMode === "custom" ? "custom" : "tif",
        headerExtraFields: Array.isArray(parsed.opmConfig?.headerExtraFields)
          ? parsed.opmConfig.headerExtraFields
          : [],
        headerCustomRows: Array.isArray(parsed.opmConfig?.headerCustomRows)
          ? parsed.opmConfig.headerCustomRows
          : [],
      },
      opmGroups: Array.isArray(parsed.opmGroups) ? parsed.opmGroups : [],
      evidentPekerjaan: legacyPekerjaan,
      evidentPekerjaanTasks: pekerjaanTasks,
      evidentPasca: legacyPasca,
      evidentPascaShowGps: Boolean(parsed.evidentPascaShowGps),
      evidentPascaGridCols: Number(parsed.evidentPascaGridCols) || 3,
      evidentPascaGridRows: Number(parsed.evidentPascaGridRows) || 2,
      evidentPascaGroups: pascaGroups,
      surveiLingkunganFiles: Array.isArray(parsed.surveiLingkunganFiles)
        ? parsed.surveiLingkunganFiles
        : [],
      otdrFiles: Array.isArray(parsed.otdrFiles) ? parsed.otdrFiles : [],
      kmlFiles: Array.isArray(parsed.kmlFiles) ? parsed.kmlFiles : [],
      mancoreFiles: Array.isArray(parsed.mancoreFiles) ? parsed.mancoreFiles : [],
      boqRows: Array.isArray(parsed.boqRows) ? parsed.boqRows : [],
      boqAttachments: Array.isArray(parsed.boqAttachments) ? parsed.boqAttachments : [],
      formOpmFiles: Array.isArray(parsed.formOpmFiles) ? parsed.formOpmFiles : [],
      abdFiles: Array.isArray(parsed.abdFiles) ? parsed.abdFiles : [],
      ndeUtFiles: Array.isArray(parsed.ndeUtFiles) ? parsed.ndeUtFiles : [],
      evidentUtShowGps: Boolean(parsed.evidentUtShowGps),
      evidentUtGridCols: Number(parsed.evidentUtGridCols) || 3,
      evidentUtGridRows: Number(parsed.evidentUtGridRows) || 2,
      evidentUtGroups: Array.isArray(parsed.evidentUtGroups) ? parsed.evidentUtGroups : [],
    };
  } catch {
    return createEmptyLopDetail(lopId);
  }
}

export async function writeLopDetail(lopId: string, detail: LopProjectDetail): Promise<void> {
  const safeId = sanitizePathSegment(lopId);
  if (!safeId) throw new Error("ID LOP tidak valid.");
  await fs.mkdir(DETAIL_DIR, { recursive: true });
  const filePath = path.join(DETAIL_DIR, `${safeId}.json`);
  await fs.writeFile(filePath, JSON.stringify({ ...detail, lopId }, null, 2), "utf-8");
}

/**
 * Validasi path tujuan file berada ketat di dalam direktori upload LOP.
 */
export function resolveSafeUploadFile(
  lopId: string,
  bucket: string,
  fileName: string
): string | null {
  const safeLop = sanitizePathSegment(lopId);
  const safeBucket = sanitizePathSegment(bucket);
  const safeFile = sanitizePathSegment(fileName);
  if (!safeLop || !safeBucket || !safeFile || !ALLOWED_UPLOAD_BUCKETS.has(safeBucket)) {
    return null;
  }
  const resolved = path.resolve(LOP_UPLOAD_ROOT, safeLop, safeBucket, safeFile);
  if (!resolved.startsWith(LOP_UPLOAD_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}
