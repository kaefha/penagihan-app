import fs from "fs/promises";
import path from "path";
import { createDefaultEvidentPekerjaanTasks } from "@/components/lop/lop-helpers";
import type { AppDatabase, LopProjectDetail, MasterDesignator, MasterLop } from "@/types/opname";

const DETAIL_DIR = path.join(process.cwd(), "data", "lop-details");
export const LOP_UPLOAD_ROOT = path.resolve(process.cwd(), "data", "uploads", "lop");

export const ALLOWED_UPLOAD_BUCKETS = new Set([
  "survei-lingkungan",
  "survei-tiang-existing",
  "survei-odp",
  "survei-tower",
  "survei-odc",
  "survei-catuan",
  "evident-pekerjaan",
  "evident-pasca",
  "opm",
  "otdr",
  "kml",
  "kml-plan",
  "mancore",
  "boq",
  "form-opm",
  "abd",
  "nde-ut",
  "evident-ut",
  "commcase",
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
    commcaseItems: [],
    timelineTasks: [],
    boqSummaryConfig: {
      type: "FBB",
      portPlan: 0,
      portAanwijzing: 0,
    },
    opmConfig: {
      pekerjaanType: "BARU",
      kategori: "ODP",
      kapasitas: "8 Port",
      jumlahOdp: 1,
      odpAwal: "ODP-001",
      judulKop: "",
      pelaksana: "PT Mitra Akses Insani",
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
    evidentPascaGridRows: 4,
    evidentPascaGroups: [],
    surveiLingkunganFiles: [],
    surveiTiangExistingFiles: [],
    surveiOdpFiles: [],
    surveiTowerFiles: [],
    surveiOdcFiles: [],
    surveiCatuanFiles: [],
    surveiShareToken: undefined,
    otdrFiles: [],
    kmlFiles: [],
    kmlPlanFiles: [],
    mancoreFiles: [],
    boqRows: [],
    boqAttachments: [],
    formOpmFiles: [],
    abdFiles: [],
    ndeUtFiles: [],
    evidentUtShowGps: false,
    evidentUtGridCols: 3,
    evidentUtGridRows: 4,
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
      commcaseItems: Array.isArray(parsed.commcaseItems) ? parsed.commcaseItems : [],
      timelineTasks: Array.isArray(parsed.timelineTasks) ? parsed.timelineTasks : [],
      boqSummaryConfig:
        parsed.boqSummaryConfig &&
        (parsed.boqSummaryConfig.type === "FBB" || parsed.boqSummaryConfig.type === "MBB")
          ? {
              type: parsed.boqSummaryConfig.type,
              portPlan: Number(parsed.boqSummaryConfig.portPlan ?? 0) || 0,
              portAanwijzing: Number(parsed.boqSummaryConfig.portAanwijzing ?? 0) || 0,
            }
          : { type: "FBB", portPlan: 0, portAanwijzing: 0 },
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
      evidentPascaGridRows: Number(parsed.evidentPascaGridRows) || 4,
      evidentPascaGroups: pascaGroups,
      surveiLingkunganFiles: Array.isArray(parsed.surveiLingkunganFiles)
        ? parsed.surveiLingkunganFiles
        : [],
      surveiTiangExistingFiles: Array.isArray(parsed.surveiTiangExistingFiles)
        ? parsed.surveiTiangExistingFiles
        : [],
      surveiOdpFiles: Array.isArray(parsed.surveiOdpFiles)
        ? parsed.surveiOdpFiles
        : [],
      surveiTowerFiles: Array.isArray(parsed.surveiTowerFiles)
        ? parsed.surveiTowerFiles
        : [],
      surveiOdcFiles: Array.isArray(parsed.surveiOdcFiles)
        ? parsed.surveiOdcFiles
        : [],
      surveiCatuanFiles: Array.isArray(parsed.surveiCatuanFiles)
        ? parsed.surveiCatuanFiles
        : [],
      surveiShareToken:
        typeof parsed.surveiShareToken === "string" && parsed.surveiShareToken.trim()
          ? parsed.surveiShareToken.trim()
          : undefined,
      otdrFiles: Array.isArray(parsed.otdrFiles) ? parsed.otdrFiles : [],
      kmlFiles: Array.isArray(parsed.kmlFiles) ? parsed.kmlFiles : [],
      kmlPlanFiles: Array.isArray(parsed.kmlPlanFiles) ? parsed.kmlPlanFiles : [],
      mancoreFiles: Array.isArray(parsed.mancoreFiles) ? parsed.mancoreFiles : [],
      boqKontrakId: typeof parsed.boqKontrakId === "string" ? parsed.boqKontrakId : undefined,
      boqRows: Array.isArray(parsed.boqRows) ? parsed.boqRows : [],
      boqAttachments: Array.isArray(parsed.boqAttachments) ? parsed.boqAttachments : [],
      formOpmFiles: Array.isArray(parsed.formOpmFiles) ? parsed.formOpmFiles : [],
      abdFiles: Array.isArray(parsed.abdFiles) ? parsed.abdFiles : [],
      ndeUtFiles: Array.isArray(parsed.ndeUtFiles) ? parsed.ndeUtFiles : [],
      evidentUtShowGps: Boolean(parsed.evidentUtShowGps),
      evidentUtGridCols: Number(parsed.evidentUtGridCols) || 3,
      evidentUtGridRows: Number(parsed.evidentUtGridRows) || 4,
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
 * Daftar semua `lopId` yang sudah memiliki file detail tersimpan di `data/lop-details`.
 */
export async function listSavedLopDetailIds(): Promise<string[]> {
  try {
    const entries = await fs.readdir(DETAIL_DIR, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && e.name.endsWith(".json"))
      .map((e) => e.name.slice(0, -5));
  } catch {
    return [];
  }
}

/**
 * Cari detail LOP berdasarkan token link survei lapangan.
 */
export async function findLopDetailBySurveiToken(
  token: string
): Promise<LopProjectDetail | null> {
  const clean = token.trim();
  if (!clean) return null;
  const ids = await listSavedLopDetailIds();
  for (const id of ids) {
    const detail = await readLopDetail(id);
    if (detail.surveiShareToken && detail.surveiShareToken === clean) {
      return detail;
    }
  }
  return null;
}

/**
 * Sinkronkan perubahan Master Designator (kode, uraian, satuan, harga material & jasa)
 * ke baris BOQ pada `data/lop-details/*.json` yang memakai designator tersebut.
 */
export async function syncDesignatorToSavedLopDetails(
  designator: MasterDesignator,
  db: AppDatabase
): Promise<number> {
  const ids = await listSavedLopDetailIds();
  const desKontrak = designator.kontrakId || "";
  const desCodeLower = designator.code.trim().toLowerCase();
  const mat = Number(designator.hargaMaterial ?? 0);
  const jasa = Number(designator.hargaJasa ?? 0);
  const fallback = Number(designator.hargaSatuan ?? 0);
  const nextMat = mat > 0 || jasa > 0 ? mat : 0;
  const nextJasa = mat > 0 || jasa > 0 ? jasa : fallback;
  let updatedCount = 0;

  for (const lopId of ids) {
    const detail = await readLopDetail(lopId);
    if (detail.boqRows.length === 0) continue;
    const lop = db.lops.find((l) => l.id === lopId);
    const sp = lop?.suratPesananId
      ? db.suratPesanans.find((s) => s.id === lop.suratPesananId)
      : undefined;
    const lopKontrak =
      detail.boqKontrakId === "__UMUM__"
        ? ""
        : detail.boqKontrakId || lop?.kontrakId || sp?.kontrakId || "";

    // Pastikan designator khusus KHS tidak menimpa LOP dari KHS lain
    if (desKontrak && lopKontrak && desKontrak !== lopKontrak) continue;

    let changed = false;
    const nextRows = detail.boqRows.map((row) => {
      const matchById = row.designatorId === designator.id;
      const matchByCode =
        !row.designatorId && row.code.trim().toLowerCase() === desCodeLower;
      if (!matchById && !matchByCode) return row;
      if (
        row.designatorId === designator.id &&
        row.code === designator.code &&
        row.uraian === designator.jenis &&
        row.satuan === designator.satuan &&
        row.hargaMaterial === nextMat &&
        row.hargaJasa === nextJasa
      ) {
        return row;
      }
      changed = true;
      return {
        ...row,
        designatorId: designator.id,
        code: designator.code,
        uraian: designator.jenis,
        satuan: designator.satuan,
        hargaMaterial: nextMat,
        hargaJasa: nextJasa,
      };
    });

    if (changed) {
      await writeLopDetail(lopId, { ...detail, boqRows: nextRows });
      updatedCount += 1;
    }
  }
  return updatedCount;
}

/**
 * Sinkronkan `pelaksana` pada `opmConfig` di `data/lop-details/<id>.json` agar selalu selaras dengan Master LOP.
 */
export async function syncLopMasterToSavedDetail(lop: MasterLop): Promise<void> {
  const safeId = sanitizePathSegment(lop.id);
  if (!safeId) return;
  const filePath = path.join(DETAIL_DIR, `${safeId}.json`);
  try {
    await fs.access(filePath);
  } catch {
    return;
  }
  const detail = await readLopDetail(lop.id);
  const nextPelaksana = lop.pelaksana || "PT Mitra Akses Insani";
  if (detail.opmConfig.pelaksana !== nextPelaksana) {
    await writeLopDetail(lop.id, {
      ...detail,
      opmConfig: {
        ...detail.opmConfig,
        pelaksana: nextPelaksana,
      },
    });
  }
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
