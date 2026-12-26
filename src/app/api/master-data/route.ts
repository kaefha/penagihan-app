import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/local-db";
import {
  LOP_UPLOAD_ROOT,
  sanitizePathSegment,
  syncDesignatorToSavedLopDetails,
  syncLopMasterToSavedDetail,
} from "@/lib/lop-detail-db";
import { createNotification } from "@/lib/notifications-db";
import {
  belongsToWorkspace,
  getActiveWorkspaceContext,
} from "@/lib/workspace-db";
import { DEFAULT_WORKSPACE_ID } from "@/types/workspace";
import type {
  AppDatabase,
  LopDocReadiness,
  LopGeneratedDoc,
  MasterAlatKerja,
  MasterBank,
  MasterDesignator,
  MasterDistrict,
  MasterKontrak,
  MasterLop,
  MasterMandor,
  MasterMandorPrice,
  MasterPelaksana,
  MasterPenandatangan,
  MasterPersonel,
  MasterSto,
  MasterSuratPesanan,
  MasterTipeOrder,
  VerificationStageStatus,
} from "@/types/opname";

export const dynamic = "force-dynamic";

type MasterEntity =
  | "lops"
  | "districts"
  | "stos"
  | "pelaksanas"
  | "tipeOrders"
  | "ptTypes"
  | "tematiks"
  | "milestoneTowers"
  | "kategoriTowers"
  | "banks"
  | "designators"
  | "alatKerja"
  | "mandors"
  | "mandorPrices"
  | "kontraks"
  | "suratPesanans"
  | "personels"
  | "penandatangans"
  | "settings";

type AssignableLopEntity =
  | "suratPesanans"
  | "kontraks"
  | "districts"
  | "stos"
  | "mandors"
  | "pelaksanas"
  | "personels";

function normalizeTokenKey(raw: unknown): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizeDipakaiDi(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((x) => String(x || "").trim()).filter(Boolean)));
}

function normalizeVerifStatus(
  raw: unknown,
  fallback: VerificationStageStatus = "menunggu"
): VerificationStageStatus {
  const s = String(raw || "")
    .trim()
    .toLowerCase();
  if (s === "disetujui" || s === "revisi" || s === "menunggu") return s;
  return fallback;
}

function normalizeDocReadiness(raw: unknown, fallback?: LopDocReadiness): LopDocReadiness {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    survei: obj.survei !== undefined ? Boolean(obj.survei) : Boolean(fallback?.survei),
    commissioning:
      obj.commissioning !== undefined ? Boolean(obj.commissioning) : Boolean(fallback?.commissioning),
    ujiTerima:
      obj.ujiTerima !== undefined ? Boolean(obj.ujiTerima) : Boolean(fallback?.ujiTerima),
    abd: obj.abd !== undefined ? Boolean(obj.abd) : Boolean(fallback?.abd),
  };
}

const ACTIVE_DOC_TYPES = new Set(["ba-survei", "bact", "baut", "perizinan-pu", "perizinan-desa"]);

function normalizeActiveDocs(raw: unknown, fallback?: MasterLop["activeDocs"]): NonNullable<MasterLop["activeDocs"]> {
  if (!Array.isArray(raw)) return fallback ?? [];
  return Array.from(
    new Set(raw.map((x) => String(x || "").trim()).filter((x) => ACTIVE_DOC_TYPES.has(x)))
  ) as NonNullable<MasterLop["activeDocs"]>;
}

function buildLopRecord(
  id: string,
  item: Record<string, unknown>,
  existing?: MasterLop,
  db?: AppDatabase
): MasterLop {
  const signersRaw =
    typeof item.signers === "object" && item.signers !== null
      ? (item.signers as Record<string, unknown>)
      : undefined;
  const signers: Record<string, string> = signersRaw
    ? Object.fromEntries(
        Object.entries(signersRaw)
          .map(([k, v]) => [k, String(v || "").trim()])
          .filter(([, v]) => Boolean(v))
      )
    : (existing?.signers ?? {});

  const generatedDocs = Array.isArray(item.generatedDocs)
    ? (item.generatedDocs as LopGeneratedDoc[])
    : (existing?.generatedDocs ?? []);

  const districtId = String(item.districtId ?? existing?.districtId ?? "").trim();
  const stoId = String(item.stoId ?? existing?.stoId ?? "").trim();
  const pelaksanaId = String(item.pelaksanaId ?? existing?.pelaksanaId ?? "").trim();
  const mandorId = String(item.mandorId ?? existing?.mandorId ?? "").trim();
  const suratPesananId = String(item.suratPesananId ?? existing?.suratPesananId ?? "").trim();
  let kontrakId = String(item.kontrakId ?? existing?.kontrakId ?? "").trim();

  const distObj = districtId ? db?.districts.find((d) => d.id === districtId) : undefined;
  const stoObj = stoId ? db?.stos.find((s) => s.id === stoId) : undefined;
  const plkObj = pelaksanaId ? db?.pelaksanas.find((p) => p.id === pelaksanaId) : undefined;
  const mandorObj = mandorId ? db?.mandors.find((m) => m.id === mandorId) : undefined;
  const spObj = suratPesananId ? db?.suratPesanans.find((s) => s.id === suratPesananId) : undefined;

  if (!kontrakId && spObj?.kontrakId) {
    kontrakId = spObj.kontrakId;
  }

  const area = distObj
    ? distObj.name
    : item.districtId !== undefined && districtId === ""
      ? String(item.area ?? "").trim()
      : String(item.area ?? existing?.area ?? "").trim();

  const regionInput = String(item.region ?? existing?.region ?? "").trim();
  const region = regionInput || distObj?.region || "";

  const sto = stoObj
    ? stoObj.code
    : item.stoId !== undefined && stoId === ""
      ? String(item.sto ?? "").trim()
      : String(item.sto ?? existing?.sto ?? "").trim();

  const pelaksana = plkObj
    ? plkObj.name
    : item.pelaksanaId !== undefined && pelaksanaId === ""
      ? String(item.pelaksana ?? "").trim()
      : String(item.pelaksana ?? existing?.pelaksana ?? "").trim();

  const subcon = mandorObj
    ? mandorObj.name
    : item.mandorId !== undefined && mandorId === ""
      ? ""
      : String(item.subcon ?? existing?.subcon ?? "").trim();

  return {
    id,
    name: String(item.name ?? existing?.name ?? "").trim(),
    area,
    region,
    idIhld: String(item.idIhld ?? existing?.idIhld ?? "").trim(),
    zrmm: String(item.zrmm ?? existing?.zrmm ?? "").trim(),
    pmPersonelId: String(item.pmPersonelId ?? existing?.pmPersonelId ?? "").trim(),
    districtId,
    stoId,
    sto,
    pid: String(item.pid ?? existing?.pid ?? "").trim(),
    wbs: String(item.wbs ?? existing?.wbs ?? "").trim(),
    site: String(item.site ?? existing?.site ?? "").trim(),
    namaSite: String(item.namaSite ?? existing?.namaSite ?? "").trim(),
    tematik: String(item.tematik ?? existing?.tematik ?? "").trim(),
    batch: String(item.batch ?? existing?.batch ?? "").trim(),
    tanggalWo: String(item.tanggalWo ?? existing?.tanggalWo ?? "").trim(),
    jarakAwal: String(item.jarakAwal ?? existing?.jarakAwal ?? "").trim(),
    catuanAwal: String(item.catuanAwal ?? existing?.catuanAwal ?? "").trim(),
    catuanFo: String(item.catuanFo ?? existing?.catuanFo ?? "").trim(),
    tipeOrderId: String(item.tipeOrderId ?? existing?.tipeOrderId ?? "").trim(),
    nimOrder: String(item.nimOrder ?? existing?.nimOrder ?? "").trim(),
    ptTypeId: String(item.ptTypeId ?? existing?.ptTypeId ?? "").trim(),
    tematikId: String(item.tematikId ?? existing?.tematikId ?? "").trim(),
    milestoneTowerId: String(item.milestoneTowerId ?? existing?.milestoneTowerId ?? "").trim(),
    kategoriTowerId: String(item.kategoriTowerId ?? existing?.kategoriTowerId ?? "").trim(),
    milestoneMain: String(item.milestoneMain ?? existing?.milestoneMain ?? "").trim(),
    milestoneSub: String(item.milestoneSub ?? existing?.milestoneSub ?? "").trim(),
    statusUpdatedAt: String(item.statusUpdatedAt ?? existing?.statusUpdatedAt ?? "").trim(),
    subStatusUpdatedAt: String(item.subStatusUpdatedAt ?? existing?.subStatusUpdatedAt ?? "").trim(),
    planGoLive: String(item.planGoLive ?? existing?.planGoLive ?? "").trim(),
    realGoLive: String(item.realGoLive ?? existing?.realGoLive ?? "").trim(),
    keterangan: String(item.keterangan ?? existing?.keterangan ?? "").trim(),
    portPlan: String(item.portPlan ?? existing?.portPlan ?? "").trim(),
    portReal: String(item.portReal ?? existing?.portReal ?? "").trim(),
    planK12: String(item.planK12 ?? existing?.planK12 ?? "").trim(),
    planK24: String(item.planK24 ?? existing?.planK24 ?? "").trim(),
    planK48: String(item.planK48 ?? existing?.planK48 ?? "").trim(),
    targetDate: String(item.targetDate ?? existing?.targetDate ?? "").trim(),
    targetDateLogs: Array.isArray(item.targetDateLogs)
      ? (item.targetDateLogs as MasterLop["targetDateLogs"])
      : (existing?.targetDateLogs ?? []),
    rfsDate: String(item.rfsDate ?? existing?.rfsDate ?? "").trim(),
    rfsDateLogs: Array.isArray(item.rfsDateLogs)
      ? (item.rfsDateLogs as MasterLop["rfsDateLogs"])
      : (existing?.rfsDateLogs ?? []),
    detailProgress:
      typeof item.detailProgress === "object" && item.detailProgress !== null
        ? (item.detailProgress as MasterLop["detailProgress"])
        : existing?.detailProgress,
    kendalaList: Array.isArray(item.kendalaList)
      ? item.kendalaList.map((k) => String(k || "").trim()).filter(Boolean)
      : (existing?.kendalaList ?? []),
    pelaksanaId,
    pelaksana,
    kontrakId,
    suratPesananId,
    mandorId,
    subcon,
    nilaiSp: item.nilaiSp !== undefined ? Number(item.nilaiSp || 0) : (existing?.nilaiSp ?? 0),
    docReadiness: normalizeDocReadiness(item.docReadiness, existing?.docReadiness),
    verifWaspang:
      item.verifWaspang !== undefined
        ? normalizeVerifStatus(item.verifWaspang, existing?.verifWaspang ?? "menunggu")
        : (existing?.verifWaspang ?? "menunggu"),
    verifAdmin:
      item.verifAdmin !== undefined
        ? normalizeVerifStatus(item.verifAdmin, existing?.verifAdmin ?? "menunggu")
        : (existing?.verifAdmin ?? "menunggu"),
    signers,
    generatedDocs,
    activeDocs: normalizeActiveDocs(item.activeDocs, existing?.activeDocs),
  };
}

const DEFAULT_PT_TYPES = [
  { id: "pt-1", name: "PT1", keterangan: "Pembangunan / Tipe PT1" },
  { id: "pt-2", name: "PT2", keterangan: "Pembangunan / Tipe PT2" },
  { id: "pt-3", name: "PT3", keterangan: "Pembangunan / Tipe PT3" },
  { id: "pt-4", name: "PT4", keterangan: "Pembangunan / Tipe PT4" },
];

const DEFAULT_BANKS: MasterBank[] = [
  { id: "bank-bca", code: "BCA", name: "Bank Central Asia (BCA)", color: "#00529C" },
  { id: "bank-bri", code: "BRI", name: "Bank Rakyat Indonesia (BRI)", color: "#00529B" },
  { id: "bank-bni", code: "BNI", name: "Bank Negara Indonesia (BNI)", color: "#F15A22" },
  { id: "bank-mandiri", code: "MANDIRI", name: "Bank Mandiri", color: "#003D79" },
  { id: "bank-bsi", code: "BSI", name: "Bank Syariah Indonesia (BSI)", color: "#00A39D" },
  { id: "bank-cimb", code: "CIMB", name: "CIMB Niaga", color: "#790008" },
  { id: "bank-btn", code: "BTN", name: "Bank Tabungan Negara (BTN)", color: "#0054A6" },
  { id: "bank-permata", code: "PERMATA", name: "Bank Permata", color: "#198754" },
  { id: "bank-danamon", code: "DANAMON", name: "Bank Danamon", color: "#F7941D" },
  { id: "bank-muamalat", code: "BMI", name: "Bank Muamalat", color: "#4B286D" },
];

export async function GET() {
  const ctx = await getActiveWorkspaceContext();
  const activeWsId = ctx ? ctx.activeWorkspaceId : DEFAULT_WORKSPACE_ID;
  const db = await readDb();
  return NextResponse.json({
    lops: db.lops.filter((x) => belongsToWorkspace(x.workspaceId, activeWsId)),
    districts: db.districts,
    stos: db.stos,
    pelaksanas: db.pelaksanas,
    tipeOrders: db.tipeOrders ?? [],
    ptTypes: db.ptTypes && db.ptTypes.length > 0 ? db.ptTypes : DEFAULT_PT_TYPES,
    tematiks: db.tematiks ?? [],
    milestoneTowers: db.milestoneTowers ?? [],
    kategoriTowers: db.kategoriTowers ?? [],
    banks: db.banks && db.banks.length > 0 ? db.banks : DEFAULT_BANKS,
    designators: db.designators,
    alatKerja: db.alatKerja,
    mandors: db.mandors.filter((x) => belongsToWorkspace(x.workspaceId, activeWsId)),
    mandorPrices: db.mandorPrices.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    kontraks: db.kontraks.filter((x) => belongsToWorkspace(x.workspaceId, activeWsId)),
    suratPesanans: db.suratPesanans.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    personels: db.personels.filter((x) => belongsToWorkspace(x.workspaceId, activeWsId)),
    penandatangans: db.penandatangans.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    settings: db.settings,
  });
}

function applyAssignLopsToDb(
  db: AppDatabase,
  entity: AssignableLopEntity,
  targetId: string,
  lopIds: string[],
  spIds?: string[]
): { error?: string } {
  const existingLopIds = new Set(db.lops.map((l) => l.id));
  const invalidLop = lopIds.find((lid) => !existingLopIds.has(lid));
  if (invalidLop) {
    return { error: "Semua LOP yang dipilih harus sudah terdaftar di Master LOP terlebih dahulu." };
  }
  const selectedSet = new Set(lopIds);

  if (entity === "suratPesanans") {
    const target = db.suratPesanans.find((x) => x.id === targetId);
    if (!target) return { error: "Surat Pesanan tidak ditemukan." };
    db.lops = db.lops.map((l) => {
      if (selectedSet.has(l.id)) {
        return {
          ...l,
          suratPesananId: target.id,
          kontrakId: target.kontrakId || l.kontrakId || "",
        };
      }
      if (l.suratPesananId === target.id) {
        return { ...l, suratPesananId: "" };
      }
      return l;
    });
    return {};
  }

  if (entity === "kontraks") {
    const target = db.kontraks.find((x) => x.id === targetId);
    if (!target) return { error: "Kontrak tidak ditemukan." };
    if (Array.isArray(spIds)) {
      const selectedSpSet = new Set(spIds);
      db.suratPesanans = db.suratPesanans.map((sp) => {
        if (selectedSpSet.has(sp.id)) return { ...sp, kontrakId: target.id };
        if (sp.kontrakId === target.id) return { ...sp, kontrakId: "" };
        return sp;
      });
    }
    db.lops = db.lops.map((l) => {
      if (selectedSet.has(l.id)) return { ...l, kontrakId: target.id };
      if (l.kontrakId === target.id) return { ...l, kontrakId: "" };
      return l;
    });
    return {};
  }

  if (entity === "districts") {
    const target = db.districts.find((x) => x.id === targetId);
    if (!target) return { error: "District tidak ditemukan." };
    db.lops = db.lops.map((l) => {
      if (selectedSet.has(l.id)) {
        return {
          ...l,
          districtId: target.id,
          area: target.name,
          region: target.region || l.region || "",
        };
      }
      if (l.districtId === target.id) {
        return { ...l, districtId: "", area: "" };
      }
      return l;
    });
    return {};
  }

  if (entity === "stos") {
    const target = db.stos.find((x) => x.id === targetId);
    if (!target) return { error: "STO tidak ditemukan." };
    const linkedDist = target.districtId
      ? db.districts.find((d) => d.id === target.districtId)
      : undefined;
    db.lops = db.lops.map((l) => {
      if (selectedSet.has(l.id)) {
        return {
          ...l,
          stoId: target.id,
          sto: target.code,
          ...(linkedDist && !l.districtId
            ? {
                districtId: linkedDist.id,
                area: linkedDist.name,
                region: linkedDist.region || l.region || "",
              }
            : {}),
        };
      }
      if (l.stoId === target.id) {
        return { ...l, stoId: "", sto: "" };
      }
      return l;
    });
    return {};
  }

  if (entity === "mandors") {
    const target = db.mandors.find((x) => x.id === targetId);
    if (!target) return { error: "Mandor tidak ditemukan." };
    db.lops = db.lops.map((l) => {
      if (selectedSet.has(l.id)) {
        return { ...l, mandorId: target.id, subcon: target.name };
      }
      if (l.mandorId === target.id) {
        return { ...l, mandorId: "", subcon: "" };
      }
      return l;
    });
    return {};
  }

  if (entity === "pelaksanas") {
    const target = db.pelaksanas.find((x) => x.id === targetId);
    if (!target) return { error: "Pelaksana tidak ditemukan." };
    db.lops = db.lops.map((l) => {
      if (selectedSet.has(l.id)) {
        return { ...l, pelaksanaId: target.id, pelaksana: target.name };
      }
      if (l.pelaksanaId === target.id) {
        return { ...l, pelaksanaId: "", pelaksana: "" };
      }
      return l;
    });
    return {};
  }

  if (entity === "personels") {
    const target = db.personels.find((x) => x.id === targetId);
    if (!target) return { error: "Personel tidak ditemukan." };
    db.lops = db.lops.map((l) => {
      if (selectedSet.has(l.id)) return { ...l, pmPersonelId: target.id };
      if (l.pmPersonelId === target.id) return { ...l, pmPersonelId: "" };
      return l;
    });
    return {};
  }

  return { error: "Entity relasi LOP tidak valid." };
}

/**
 * Helper bersama untuk menyalin atau mengimpor baris designator ke Kontrak KHS target ("" = Standar/Umum).
 */
function upsertDesignatorsForKontrak(
  db: AppDatabase,
  toId: string,
  rows: Array<{
    code: string;
    jenis: string;
    satuan?: string;
    hargaSatuan?: number;
    hargaMaterial: number;
    hargaJasa: number;
  }>,
  overwrite: boolean
): { createdCount: number; updatedCount: number; skippedCount: number } {
  let createdCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  const baseStamp = Date.now();

  rows.forEach((src, i) => {
    const code = String(src.code || "").trim();
    const jenis = String(src.jenis || "").trim();
    if (!code || !jenis) {
      skippedCount += 1;
      return;
    }

    const mat = Number.isFinite(src.hargaMaterial) ? Math.max(0, src.hargaMaterial) : 0;
    const jasa = Number.isFinite(src.hargaJasa) ? Math.max(0, src.hargaJasa) : 0;
    const total =
      typeof src.hargaSatuan === "number" && Number.isFinite(src.hargaSatuan) && src.hargaSatuan > 0
        ? src.hargaSatuan
        : mat + jasa;

    const key = code.toLowerCase();
    const existingIdx = db.designators.findIndex(
      (d) => (d.kontrakId || "") === toId && d.code.trim().toLowerCase() === key
    );

    if (existingIdx !== -1) {
      if (overwrite) {
        db.designators[existingIdx] = {
          ...db.designators[existingIdx],
          jenis,
          satuan: src.satuan ? src.satuan : db.designators[existingIdx].satuan,
          hargaSatuan: total,
          hargaMaterial: mat,
          hargaJasa: jasa,
        };
        updatedCount += 1;
      } else {
        skippedCount += 1;
      }
      return;
    }

    db.designators.push({
      id: `des-${baseStamp}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      kontrakId: toId,
      code,
      jenis,
      satuan: src.satuan || "-",
      hargaSatuan: total,
      hargaMaterial: mat,
      hargaJasa: jasa,
    });
    createdCount += 1;
  });

  return { createdCount, updatedCount, skippedCount };
}

export async function POST(request: Request) {
  try {
    const ctx = await getActiveWorkspaceContext();
    const activeWsId = ctx?.activeWorkspaceId ?? DEFAULT_WORKSPACE_ID;
    const body = (await request.json()) as {
      action?: string;
      entity: MasterEntity;
      id?: string;
      lopIds?: string[];
      spIds?: string[];
      fromKontrakId?: string;
      toKontrakId?: string;
      kontrakId?: string;
      overwriteExisting?: boolean;
      rows?: Array<{
        code: string;
        jenis: string;
        hargaMaterial: number;
        hargaJasa: number;
      }>;
      item?: Record<string, unknown>;
    };
    const db = await readDb();

    if (body.action === "cloneDesignators") {
      const fromId = String(body.fromKontrakId || "").trim();
      const toId = String(body.toKontrakId || "").trim();
      const overwrite = Boolean(body.overwriteExisting);
      if (fromId === toId) {
        return NextResponse.json(
          { error: "KHS sumber dan tujuan tidak boleh sama." },
          { status: 400 }
        );
      }
      if (toId && !db.kontraks.some((k) => k.id === toId)) {
        return NextResponse.json({ error: "Kontrak KHS tujuan tidak ditemukan." }, { status: 404 });
      }
      const sourceRows = db.designators.filter((d) => (d.kontrakId || "") === fromId);
      if (sourceRows.length === 0) {
        return NextResponse.json(
          { error: "KHS sumber belum memiliki data designator untuk disalin." },
          { status: 400 }
        );
      }
      const counts = upsertDesignatorsForKontrak(
        db,
        toId,
        sourceRows.map((s) => ({
          code: s.code,
          jenis: s.jenis,
          satuan: s.satuan,
          hargaSatuan: s.hargaSatuan,
          hargaMaterial: s.hargaMaterial ?? 0,
          hargaJasa: s.hargaJasa ?? 0,
        })),
        overwrite
      );
      await writeDb(db);
      return NextResponse.json({
        ok: true,
        clonedCount: counts.createdCount,
        updatedCount: counts.updatedCount,
        skippedCount: counts.skippedCount,
      });
    }

    if (body.action === "importDesignators") {
      const targetKontrakId = String(body.kontrakId || "").trim();
      if (targetKontrakId && !db.kontraks.some((k) => k.id === targetKontrakId)) {
        return NextResponse.json({ error: "Kontrak KHS tujuan tidak ditemukan." }, { status: 404 });
      }
      const incoming = Array.isArray(body.rows) ? body.rows : [];
      if (incoming.length === 0) {
        return NextResponse.json(
          { error: "Tidak ada baris designator yang valid untuk diunggah." },
          { status: 400 }
        );
      }
      const counts = upsertDesignatorsForKontrak(
        db,
        targetKontrakId,
        incoming.map((r) => ({
          code: String(r.code || ""),
          jenis: String(r.jenis || ""),
          hargaMaterial: Number(r.hargaMaterial || 0),
          hargaJasa: Number(r.hargaJasa || 0),
        })),
        Boolean(body.overwriteExisting)
      );
      await writeDb(db);
      return NextResponse.json({ ok: true, ...counts });
    }

    if (body.action === "assignLops") {
      const targetId = String(body.id || "").trim();
      const lopIds = Array.isArray(body.lopIds)
        ? body.lopIds.map((x) => String(x || "").trim()).filter(Boolean)
        : [];
      const spIds = Array.isArray(body.spIds)
        ? body.spIds.map((x) => String(x || "").trim()).filter(Boolean)
        : undefined;
      if (!targetId) {
        return NextResponse.json({ error: "ID entitas wajib diisi." }, { status: 400 });
      }
      const res = applyAssignLopsToDb(
        db,
        body.entity as AssignableLopEntity,
        targetId,
        lopIds,
        spIds
      );
      if (res.error) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      await writeDb(db);
      return NextResponse.json({ ok: true, assignedCount: lopIds.length });
    }

    const item = body.item ?? {};

    if (body.entity === "settings") {
      db.settings = {
        retensiPersen: Number(item.retensiPersen ?? db.settings.retensiPersen),
        hdpeToleransiPersen: Number(
          item.hdpeToleransiPersen ?? db.settings.hdpeToleransiPersen
        ),
        hdpeHargaPerMeter: Number(item.hdpeHargaPerMeter ?? db.settings.hdpeHargaPerMeter),
      };
      await writeDb(db);
      return NextResponse.json({ ok: true, settings: db.settings });
    }

    let id = `${body.entity}-${Date.now()}`;
    if (body.entity === "lops") {
      const rawCustomId = String(item.id || "").trim();
      if (rawCustomId) {
        const cleanId = rawCustomId.replace(/\s+/g, "-");
        if (!/^[a-zA-Z0-9._-]+$/.test(cleanId)) {
          return NextResponse.json(
            { error: "ID LOP hanya boleh berisi huruf, angka, titik, strip (-), atau underscore (_)." },
            { status: 400 }
          );
        }
        if (db.lops.some((l) => l.id.toLowerCase() === cleanId.toLowerCase())) {
          return NextResponse.json(
            { error: `ID LOP "${cleanId}" sudah digunakan.` },
            { status: 400 }
          );
        }
        id = cleanId;
      }
      const created = {
        ...buildLopRecord(id, item, undefined, db),
        workspaceId: activeWsId,
      };
      if (!created.name) {
        return NextResponse.json({ error: "Nama LOP wajib diisi." }, { status: 400 });
      }
      db.lops.push(created);

      if (ctx?.activeWorkspace) {
        const recipients = ctx.activeWorkspace.memberIds.filter(
          (uid) => uid !== ctx.auth.user.id
        );
        if (recipients.length > 0) {
          await createNotification({
            recipientUserIds: recipients,
            workspaceId: activeWsId,
            type: "lop",
            title: `LOP Baru: ${created.name}`,
            message: `${ctx.auth.user.name} menambahkan LOP "${created.name}" pada project ${ctx.activeWorkspace.name}.`,
            href: `/lop/${created.id}`,
            actorName: ctx.auth.user.name,
          });
        }
      }
    } else if (body.entity === "districts") {
      const created: MasterDistrict = {
        id,
        name: String(item.name || "").trim(),
        region: String(item.region || "").trim(),
      };
      if (!created.name) {
        return NextResponse.json({ error: "Nama District wajib diisi." }, { status: 400 });
      }
      db.districts.push(created);
    } else if (body.entity === "stos") {
      const created: MasterSto = {
        id,
        code: String(item.code || "").trim().toUpperCase(),
        name: String(item.name || "").trim(),
        districtId: String(item.districtId || "").trim(),
      };
      if (!created.code) {
        return NextResponse.json({ error: "Kode STO wajib diisi." }, { status: 400 });
      }
      db.stos.push(created);
    } else if (body.entity === "pelaksanas") {
      const created: MasterPelaksana = {
        id,
        name: String(item.name || "").trim(),
        keterangan: String(item.keterangan || "").trim(),
      };
      if (!created.name) {
        return NextResponse.json({ error: "Nama Pelaksana wajib diisi." }, { status: 400 });
      }
      db.pelaksanas.push(created);
    } else if (
      body.entity === "tipeOrders" ||
      body.entity === "ptTypes" ||
      body.entity === "tematiks" ||
      body.entity === "milestoneTowers" ||
      body.entity === "kategoriTowers"
    ) {
      const created: MasterTipeOrder = {
        id,
        name: String(item.name || "").trim(),
        keterangan: String(item.keterangan || "").trim(),
      };
      if (!created.name) {
        return NextResponse.json({ error: "Nama wajib diisi." }, { status: 400 });
      }
      const existingList =
        body.entity === "ptTypes" && (!db.ptTypes || db.ptTypes.length === 0)
          ? DEFAULT_PT_TYPES
          : (db[body.entity] ?? []);
      db[body.entity] = [...existingList, created];
    } else if (body.entity === "banks") {
      const existingList =
        db.banks && db.banks.length > 0 ? db.banks : [...DEFAULT_BANKS];
      const created: MasterBank = {
        id,
        code: String(item.code || "").trim().toUpperCase(),
        name: String(item.name || "").trim(),
        color: String(item.color || "#0f172a").trim(),
        logoUrl: String(item.logoUrl || "").trim() || undefined,
        keterangan: String(item.keterangan || "").trim() || undefined,
      };
      if (!created.code || !created.name) {
        return NextResponse.json(
          { error: "Kode dan Nama Bank wajib diisi." },
          { status: 400 }
        );
      }
      db.banks = [...existingList, created];
    } else if (body.entity === "designators") {
      const kontrakId = String(item.kontrakId || "").trim();
      if (kontrakId && !db.kontraks.some((k) => k.id === kontrakId)) {
        return NextResponse.json({ error: "Kontrak KHS tidak ditemukan." }, { status: 400 });
      }
      const hargaMaterial = Number(item.hargaMaterial ?? 0);
      const hargaJasa = Number(item.hargaJasa ?? 0);
      const created: MasterDesignator = {
        id,
        kontrakId,
        code: String(item.code || "").trim(),
        jenis: String(item.jenis || "").trim(),
        satuan: String(item.satuan || "").trim(),
        hargaSatuan: Number(item.hargaSatuan || 0),
        hargaMaterial: Number.isFinite(hargaMaterial) ? hargaMaterial : 0,
        hargaJasa: Number.isFinite(hargaJasa) ? hargaJasa : 0,
      };
      if (!created.code || !created.jenis) {
        return NextResponse.json(
          { error: "Kode dan Jenis Designator wajib diisi." },
          { status: 400 }
        );
      }
      if (
        db.designators.some(
          (d) =>
            (d.kontrakId || "") === kontrakId &&
            d.code.trim().toLowerCase() === created.code.toLowerCase()
        )
      ) {
        return NextResponse.json(
          { error: `Kode designator "${created.code}" sudah ada pada KHS ini.` },
          { status: 400 }
        );
      }
      db.designators.push(created);
    } else if (body.entity === "alatKerja") {
      const created: MasterAlatKerja = {
        id,
        name: String(item.name || "").trim(),
      };
      if (!created.name) {
        return NextResponse.json({ error: "Nama Alat Kerja wajib diisi." }, { status: 400 });
      }
      db.alatKerja.push(created);
    } else if (body.entity === "mandors") {
      const banksList = db.banks && db.banks.length > 0 ? db.banks : DEFAULT_BANKS;
      const bankId = String(item.bankId || "").trim();
      const bankObj = bankId ? banksList.find((b) => b.id === bankId) : undefined;
      const created: MasterMandor = {
        id,
        workspaceId: activeWsId,
        name: String(item.name || "").trim(),
        noKtp: String(item.noKtp || "").trim(),
        noTelp: String(item.noTelp || "").trim(),
        bankId: bankId || undefined,
        bankName: bankObj?.name ?? (String(item.bankName || "").trim() || undefined),
        noRek: String(item.noRek || "").trim(),
      };
      if (!created.name) {
        return NextResponse.json({ error: "Nama Mandor wajib diisi." }, { status: 400 });
      }
      db.mandors.push(created);
    } else if (body.entity === "mandorPrices") {
      const mandorId = String(item.mandorId || "").trim();
      const designatorId = String(item.designatorId || "").trim();
      const hargaSatuan = Number(item.hargaSatuan ?? 0);
      if (!mandorId || !designatorId) {
        return NextResponse.json(
          { error: "Mandor dan Designator wajib dipilih." },
          { status: 400 }
        );
      }
      const existingIdx = db.mandorPrices.findIndex(
        (mp) =>
          belongsToWorkspace(mp.workspaceId, activeWsId) &&
          mp.mandorId === mandorId &&
          mp.designatorId === designatorId
      );
      if (existingIdx >= 0) {
        db.mandorPrices[existingIdx].hargaSatuan = hargaSatuan;
        await writeDb(db);
        return NextResponse.json({ ok: true, id: db.mandorPrices[existingIdx].id });
      }
      const created: MasterMandorPrice = {
        id,
        workspaceId: activeWsId,
        mandorId,
        designatorId,
        hargaSatuan,
      };
      db.mandorPrices.push(created);
    } else if (body.entity === "kontraks") {
      const created: MasterKontrak = {
        id,
        workspaceId: activeWsId,
        noKhs: String(item.noKhs || "").trim(),
        judul: String(item.judul || "").trim(),
        tanggal: String(item.tanggal || "").trim(),
      };
      if (!created.noKhs || !created.judul) {
        return NextResponse.json(
          { error: "No. KHS dan Judul Kontrak wajib diisi." },
          { status: 400 }
        );
      }
      db.kontraks.push(created);
    } else if (body.entity === "suratPesanans") {
      const created: MasterSuratPesanan = {
        id,
        workspaceId: activeWsId,
        noSp: String(item.noSp || "").trim(),
        pekerjaan: String(item.pekerjaan || "").trim(),
        kontrakId: String(item.kontrakId || "").trim(),
        tanggalSp: String(item.tanggalSp || "").trim(),
      };
      if (!created.noSp || !created.pekerjaan) {
        return NextResponse.json(
          { error: "No. SP dan Pekerjaan wajib diisi." },
          { status: 400 }
        );
      }
      db.suratPesanans.push(created);
    } else if (body.entity === "personels") {
      const created: MasterPersonel = {
        id,
        workspaceId: activeWsId,
        nama: String(item.nama || "").trim(),
        nik: String(item.nik || "").trim(),
        jabatan: String(item.jabatan || "").trim(),
      };
      if (!created.nama) {
        return NextResponse.json({ error: "Nama Personel wajib diisi." }, { status: 400 });
      }
      db.personels.push(created);
    } else if (body.entity === "penandatangans") {
      const slot = String(item.slot || "").trim();
      const tokenKey = normalizeTokenKey(item.tokenKey);
      if (!slot || !tokenKey) {
        return NextResponse.json(
          { error: "Nama Slot dan Kode Token wajib diisi." },
          { status: 400 }
        );
      }
      if (
        db.penandatangans.some(
          (p) =>
            belongsToWorkspace(p.workspaceId, activeWsId) &&
            p.tokenKey === tokenKey
        )
      ) {
        return NextResponse.json(
          { error: `Token "${tokenKey}" sudah digunakan pada slot lain.` },
          { status: 400 }
        );
      }
      const created: MasterPenandatangan = {
        id,
        workspaceId: activeWsId,
        slot,
        tokenKey,
        dipakaiDi: normalizeDipakaiDi(item.dipakaiDi),
        defaultPersonelId: String(item.defaultPersonelId || "").trim(),
      };
      db.penandatangans.push(created);
    } else {
      return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });
    }

    const ASSIGNABLE_ENTITIES = new Set<string>([
      "suratPesanans",
      "kontraks",
      "districts",
      "stos",
      "mandors",
      "pelaksanas",
      "personels",
    ]);

    if (ASSIGNABLE_ENTITIES.has(body.entity) && Array.isArray(item.assignLopIds)) {
      const lopIds = item.assignLopIds.map((x) => String(x || "").trim()).filter(Boolean);
      const spIds = Array.isArray(item.assignSpIds)
        ? item.assignSpIds.map((x) => String(x || "").trim()).filter(Boolean)
        : undefined;
      const assignRes = applyAssignLopsToDb(
        db,
        body.entity as AssignableLopEntity,
        id,
        lopIds,
        spIds
      );
      if (assignRes.error) {
        return NextResponse.json({ error: assignRes.error }, { status: 400 });
      }
    }

    await writeDb(db);
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan master data." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as {
      entity: Exclude<MasterEntity, "settings">;
      item: { id: string } & Record<string, unknown>;
    };
    const db = await readDb();

    if (body.entity === "lops") {
      const idx = db.lops.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const oldId = db.lops[idx].id;
      const rawNextId = String(body.item.nextId ?? oldId).trim().replace(/\s+/g, "-");
      if (!rawNextId || !/^[a-zA-Z0-9._-]+$/.test(rawNextId)) {
        return NextResponse.json(
          { error: "ID LOP hanya boleh berisi huruf, angka, titik, strip (-), atau underscore (_)." },
          { status: 400 }
        );
      }
      if (
        rawNextId !== oldId &&
        db.lops.some((x) => x.id.toLowerCase() === rawNextId.toLowerCase())
      ) {
        return NextResponse.json(
          { error: `ID LOP "${rawNextId}" sudah digunakan.` },
          { status: 400 }
        );
      }
      const prevLop = db.lops[idx];
      const nextLop = {
        ...buildLopRecord(rawNextId, body.item, prevLop, db),
        workspaceId: prevLop.workspaceId || DEFAULT_WORKSPACE_ID,
      };
      const nowIso = new Date().toISOString();
      if ((prevLop.milestoneMain ?? "") !== (nextLop.milestoneMain ?? "")) {
        nextLop.statusUpdatedAt = nowIso;
      }
      if ((prevLop.milestoneSub ?? "") !== (nextLop.milestoneSub ?? "")) {
        nextLop.subStatusUpdatedAt = nowIso;
      }
      if (nextLop.tematikId) {
        const matchedTematik = (db.tematiks ?? []).find((t) => t.id === nextLop.tematikId);
        if (matchedTematik) nextLop.tematik = matchedTematik.name;
      }
      const ctxForLog = await getActiveWorkspaceContext();
      const actorName = ctxForLog?.auth.user.name ?? "System";
      if (
        body.item.targetDate !== undefined &&
        (prevLop.targetDate ?? "") !== (nextLop.targetDate ?? "")
      ) {
        nextLop.targetDateLogs = [
          {
            id: `log-tgt-${Date.now()}`,
            fromDate: prevLop.targetDate ?? "",
            toDate: nextLop.targetDate ?? "",
            reason: String(body.item.targetDateReason ?? "").trim() || "-",
            changedBy: actorName,
            changedAt: nowIso,
          },
          ...(prevLop.targetDateLogs ?? []),
        ];
      }
      if (
        body.item.rfsDate !== undefined &&
        (prevLop.rfsDate ?? "") !== (nextLop.rfsDate ?? "")
      ) {
        nextLop.rfsDateLogs = [
          {
            id: `log-rfs-${Date.now()}`,
            fromDate: prevLop.rfsDate ?? "",
            toDate: nextLop.rfsDate ?? "",
            reason: String(body.item.rfsDateReason ?? "").trim() || "-",
            changedBy: actorName,
            changedAt: nowIso,
          },
          ...(prevLop.rfsDateLogs ?? []),
        ];
      }
      const updated = nextLop;
      if (!updated.name) {
        return NextResponse.json({ error: "Nama LOP wajib diisi." }, { status: 400 });
      }
      db.lops[idx] = updated;

      if (
        prevLop.verifWaspang !== updated.verifWaspang ||
        prevLop.verifAdmin !== updated.verifAdmin
      ) {
        const ctx = await getActiveWorkspaceContext();
        if (ctx?.activeWorkspace) {
          const recipients = ctx.activeWorkspace.memberIds.filter(
            (uid) => uid !== ctx.auth.user.id
          );
          if (recipients.length > 0) {
            await createNotification({
              recipientUserIds: recipients,
              workspaceId: updated.workspaceId,
              type: "lop",
              title: `Verifikasi LOP: ${updated.name}`,
              message: `${ctx.auth.user.name} memperbarui verifikasi LOP "${updated.name}" (Waspang: ${updated.verifWaspang ?? "menunggu"}, Admin: ${updated.verifAdmin ?? "menunggu"}).`,
              href: `/lop/${updated.id}`,
              actorName: ctx.auth.user.name,
            });
          }
        }
      }
      if (rawNextId !== oldId) {
        db.progressEntries = db.progressEntries.map((p) =>
          p.lopId === oldId ? { ...p, lopId: rawNextId } : p
        );
        db.kasbonEntries = db.kasbonEntries.map((k) =>
          k.lopId === oldId ? { ...k, lopId: rawNextId } : k
        );
        db.hdpeUsages = db.hdpeUsages.map((h) =>
          h.lopId === oldId ? { ...h, lopId: rawNextId } : h
        );
        const safeOld = sanitizePathSegment(oldId);
        const safeNew = sanitizePathSegment(rawNextId);
        if (safeOld && safeNew && safeOld !== safeNew) {
          const detailDir = path.join(process.cwd(), "data", "lop-details");
          await fs
            .rename(path.join(detailDir, `${safeOld}.json`), path.join(detailDir, `${safeNew}.json`))
            .catch(() => undefined);
          await fs
            .rename(path.join(LOP_UPLOAD_ROOT, safeOld), path.join(LOP_UPLOAD_ROOT, safeNew))
            .catch(() => undefined);
        }
        body.item.id = rawNextId;
      }
    } else if (body.entity === "districts") {
      const idx = db.districts.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const name = String(body.item.name ?? db.districts[idx].name).trim();
      if (!name) {
        return NextResponse.json({ error: "Nama District wajib diisi." }, { status: 400 });
      }
      const region = String(body.item.region ?? db.districts[idx].region).trim();
      db.districts[idx] = { id: body.item.id, name, region };
      // Sinkronkan area & region pada seluruh LOP yang terkait District ini
      db.lops = db.lops.map((l) =>
        l.districtId === body.item.id
          ? { ...l, area: name, region: region || l.region || "" }
          : l
      );
    } else if (body.entity === "stos") {
      const idx = db.stos.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const code = String(body.item.code ?? db.stos[idx].code).trim().toUpperCase();
      if (!code) {
        return NextResponse.json({ error: "Kode STO wajib diisi." }, { status: 400 });
      }
      const name = String(body.item.name ?? db.stos[idx].name).trim();
      const districtId = String(body.item.districtId ?? db.stos[idx].districtId ?? "").trim();
      db.stos[idx] = { id: body.item.id, code, name, districtId };
      db.lops = db.lops.map((l) =>
        l.stoId === body.item.id ? { ...l, sto: code } : l
      );
    } else if (body.entity === "pelaksanas") {
      const idx = db.pelaksanas.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const name = String(body.item.name ?? db.pelaksanas[idx].name).trim();
      if (!name) {
        return NextResponse.json({ error: "Nama Pelaksana wajib diisi." }, { status: 400 });
      }
      db.pelaksanas[idx] = {
        id: body.item.id,
        name,
        keterangan: String(body.item.keterangan ?? db.pelaksanas[idx].keterangan ?? "").trim(),
      };
      db.lops = db.lops.map((l) =>
        l.pelaksanaId === body.item.id ? { ...l, pelaksana: name } : l
      );
    } else if (
      body.entity === "tipeOrders" ||
      body.entity === "ptTypes" ||
      body.entity === "tematiks" ||
      body.entity === "milestoneTowers" ||
      body.entity === "kategoriTowers"
    ) {
      const list =
        body.entity === "ptTypes" && (!db.ptTypes || db.ptTypes.length === 0)
          ? [...DEFAULT_PT_TYPES]
          : [...(db[body.entity] ?? [])];
      const idx = list.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const name = String(body.item.name ?? list[idx].name).trim();
      if (!name) {
        return NextResponse.json({ error: "Nama wajib diisi." }, { status: 400 });
      }
      list[idx] = {
        id: body.item.id,
        name,
        keterangan: String(body.item.keterangan ?? list[idx].keterangan ?? "").trim(),
      };
      db[body.entity] = list;
    } else if (body.entity === "banks") {
      const list =
        db.banks && db.banks.length > 0 ? [...db.banks] : [...DEFAULT_BANKS];
      const idx = list.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const code = String(body.item.code ?? list[idx].code).trim().toUpperCase();
      const name = String(body.item.name ?? list[idx].name).trim();
      if (!code || !name) {
        return NextResponse.json(
          { error: "Kode dan Nama Bank wajib diisi." },
          { status: 400 }
        );
      }
      list[idx] = {
        id: body.item.id,
        code,
        name,
        color: String(body.item.color ?? list[idx].color ?? "#0f172a").trim(),
        logoUrl:
          body.item.logoUrl !== undefined
            ? String(body.item.logoUrl || "").trim() || undefined
            : list[idx].logoUrl,
        keterangan:
          body.item.keterangan !== undefined
            ? String(body.item.keterangan || "").trim() || undefined
            : list[idx].keterangan,
      };
      db.banks = list;
      db.mandors = db.mandors.map((m) =>
        m.bankId === body.item.id ? { ...m, bankName: name } : m
      );
    } else if (body.entity === "designators") {
      const idx = db.designators.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const kontrakId = String(body.item.kontrakId ?? db.designators[idx].kontrakId ?? "").trim();
      if (kontrakId && !db.kontraks.some((k) => k.id === kontrakId)) {
        return NextResponse.json({ error: "Kontrak KHS tidak ditemukan." }, { status: 400 });
      }
      const nextCode = String(body.item.code ?? db.designators[idx].code).trim();
      const nextJenis = String(body.item.jenis ?? db.designators[idx].jenis).trim();
      if (!nextCode || !nextJenis) {
        return NextResponse.json(
          { error: "Kode dan Jenis Designator wajib diisi." },
          { status: 400 }
        );
      }
      if (
        db.designators.some(
          (d) =>
            d.id !== body.item.id &&
            (d.kontrakId || "") === kontrakId &&
            d.code.trim().toLowerCase() === nextCode.toLowerCase()
        )
      ) {
        return NextResponse.json(
          { error: `Kode designator "${nextCode}" sudah ada pada KHS ini.` },
          { status: 400 }
        );
      }
      const hargaMaterial = Number(
        body.item.hargaMaterial ?? db.designators[idx].hargaMaterial ?? 0
      );
      const hargaJasa = Number(body.item.hargaJasa ?? db.designators[idx].hargaJasa ?? 0);
      db.designators[idx] = {
        id: body.item.id,
        kontrakId,
        code: nextCode,
        jenis: nextJenis,
        satuan: String(body.item.satuan ?? db.designators[idx].satuan).trim(),
        hargaSatuan: Number(body.item.hargaSatuan ?? db.designators[idx].hargaSatuan),
        hargaMaterial: Number.isFinite(hargaMaterial) ? hargaMaterial : 0,
        hargaJasa: Number.isFinite(hargaJasa) ? hargaJasa : 0,
      };
    } else if (body.entity === "alatKerja") {
      const idx = db.alatKerja.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      db.alatKerja[idx] = {
        id: body.item.id,
        name: String(body.item.name ?? db.alatKerja[idx].name).trim(),
      };
    } else if (body.entity === "mandors") {
      const idx = db.mandors.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const nextMandorName = String(body.item.name ?? db.mandors[idx].name).trim();
      const banksList = db.banks && db.banks.length > 0 ? db.banks : DEFAULT_BANKS;
      const bankId =
        body.item.bankId !== undefined
          ? String(body.item.bankId || "").trim()
          : (db.mandors[idx].bankId ?? "");
      const bankObj = bankId ? banksList.find((b) => b.id === bankId) : undefined;
      db.mandors[idx] = {
        ...db.mandors[idx],
        id: body.item.id,
        name: nextMandorName,
        noKtp: String(body.item.noKtp ?? db.mandors[idx].noKtp).trim(),
        noTelp: String(body.item.noTelp ?? db.mandors[idx].noTelp).trim(),
        bankId: bankId || undefined,
        bankName: bankId ? (bankObj?.name ?? db.mandors[idx].bankName) : undefined,
        noRek: String(body.item.noRek ?? db.mandors[idx].noRek).trim(),
      };
      db.lops = db.lops.map((l) =>
        l.mandorId === body.item.id ? { ...l, subcon: nextMandorName } : l
      );
    } else if (body.entity === "mandorPrices") {
      const idx = db.mandorPrices.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      db.mandorPrices[idx] = {
        id: body.item.id,
        mandorId: String(body.item.mandorId ?? db.mandorPrices[idx].mandorId).trim(),
        designatorId: String(body.item.designatorId ?? db.mandorPrices[idx].designatorId).trim(),
        hargaSatuan: Number(body.item.hargaSatuan ?? db.mandorPrices[idx].hargaSatuan),
      };
    } else if (body.entity === "kontraks") {
      const idx = db.kontraks.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const noKhs = String(body.item.noKhs ?? db.kontraks[idx].noKhs).trim();
      const judul = String(body.item.judul ?? db.kontraks[idx].judul).trim();
      if (!noKhs || !judul) {
        return NextResponse.json(
          { error: "No. KHS dan Judul Kontrak wajib diisi." },
          { status: 400 }
        );
      }
      db.kontraks[idx] = {
        id: body.item.id,
        noKhs,
        judul,
        tanggal: String(body.item.tanggal ?? db.kontraks[idx].tanggal).trim(),
      };
    } else if (body.entity === "suratPesanans") {
      const idx = db.suratPesanans.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const noSp = String(body.item.noSp ?? db.suratPesanans[idx].noSp).trim();
      const pekerjaan = String(body.item.pekerjaan ?? db.suratPesanans[idx].pekerjaan).trim();
      if (!noSp || !pekerjaan) {
        return NextResponse.json(
          { error: "No. SP dan Pekerjaan wajib diisi." },
          { status: 400 }
        );
      }
      const kontrakId = String(body.item.kontrakId ?? db.suratPesanans[idx].kontrakId).trim();
      db.suratPesanans[idx] = {
        id: body.item.id,
        noSp,
        pekerjaan,
        kontrakId,
        tanggalSp: String(body.item.tanggalSp ?? db.suratPesanans[idx].tanggalSp).trim(),
      };
      if (kontrakId) {
        db.lops = db.lops.map((l) =>
          l.suratPesananId === body.item.id ? { ...l, kontrakId } : l
        );
      }
    } else if (body.entity === "personels") {
      const idx = db.personels.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const nama = String(body.item.nama ?? db.personels[idx].nama).trim();
      if (!nama) {
        return NextResponse.json({ error: "Nama Personel wajib diisi." }, { status: 400 });
      }
      db.personels[idx] = {
        id: body.item.id,
        nama,
        nik: String(body.item.nik ?? db.personels[idx].nik).trim(),
        jabatan: String(body.item.jabatan ?? db.personels[idx].jabatan).trim(),
      };
    } else if (body.entity === "penandatangans") {
      const idx = db.penandatangans.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const slot = String(body.item.slot ?? db.penandatangans[idx].slot).trim();
      const tokenKey =
        body.item.tokenKey !== undefined
          ? normalizeTokenKey(body.item.tokenKey)
          : db.penandatangans[idx].tokenKey;
      if (!slot || !tokenKey) {
        return NextResponse.json(
          { error: "Nama Slot dan Kode Token wajib diisi." },
          { status: 400 }
        );
      }
      if (db.penandatangans.some((p) => p.id !== body.item.id && p.tokenKey === tokenKey)) {
        return NextResponse.json(
          { error: `Token "${tokenKey}" sudah digunakan pada slot lain.` },
          { status: 400 }
        );
      }
      db.penandatangans[idx] = {
        id: body.item.id,
        slot,
        tokenKey,
        dipakaiDi:
          body.item.dipakaiDi !== undefined
            ? normalizeDipakaiDi(body.item.dipakaiDi)
            : db.penandatangans[idx].dipakaiDi,
        defaultPersonelId: String(
          body.item.defaultPersonelId ?? db.penandatangans[idx].defaultPersonelId
        ).trim(),
      };
    } else {
      return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });
    }

    if (
      (body.entity === "suratPesanans" ||
        body.entity === "kontraks" ||
        body.entity === "districts" ||
        body.entity === "stos" ||
        body.entity === "mandors" ||
        body.entity === "pelaksanas" ||
        body.entity === "personels") &&
      Array.isArray(body.item.assignLopIds)
    ) {
      const lopIds = body.item.assignLopIds
        .map((x) => String(x || "").trim())
        .filter(Boolean);
      const spIds = Array.isArray(body.item.assignSpIds)
        ? body.item.assignSpIds.map((x) => String(x || "").trim()).filter(Boolean)
        : undefined;
      const assignRes = applyAssignLopsToDb(db, body.entity, body.item.id, lopIds, spIds);
      if (assignRes.error) {
        return NextResponse.json({ error: assignRes.error }, { status: 400 });
      }
    }

    await writeDb(db);

    if (body.entity === "designators") {
      const updatedDes = db.designators.find((d) => d.id === body.item.id);
      if (updatedDes) {
        await syncDesignatorToSavedLopDetails(updatedDes, db);
      }
    } else if (body.entity === "lops") {
      const updatedLop = db.lops.find((l) => l.id === body.item.id);
      if (updatedLop) {
        await syncLopMasterToSavedDetail(updatedLop);
      }
    } else if (body.entity === "pelaksanas") {
      for (const lop of db.lops) {
        if (lop.pelaksanaId === body.item.id) {
          await syncLopMasterToSavedDetail(lop);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui master data." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const entity = searchParams.get("entity") as Exclude<MasterEntity, "settings"> | null;
    const id = searchParams.get("id");

    if (!entity || !id) {
      return NextResponse.json({ error: "Parameter tidak valid." }, { status: 400 });
    }

    const db = await readDb();
    if (entity === "lops") db.lops = db.lops.filter((x) => x.id !== id);
    else if (entity === "districts") {
      db.districts = db.districts.filter((x) => x.id !== id);
      db.stos = db.stos.map((s) => (s.districtId === id ? { ...s, districtId: "" } : s));
      db.lops = db.lops.map((l) => (l.districtId === id ? { ...l, districtId: "", area: "" } : l));
    } else if (entity === "stos") {
      db.stos = db.stos.filter((x) => x.id !== id);
      db.lops = db.lops.map((l) => (l.stoId === id ? { ...l, stoId: "", sto: "" } : l));
    } else if (entity === "pelaksanas") {
      db.pelaksanas = db.pelaksanas.filter((x) => x.id !== id);
      db.lops = db.lops.map((l) =>
        l.pelaksanaId === id ? { ...l, pelaksanaId: "", pelaksana: "" } : l
      );
    } else if (
      entity === "tipeOrders" ||
      entity === "ptTypes" ||
      entity === "tematiks" ||
      entity === "milestoneTowers" ||
      entity === "kategoriTowers"
    ) {
      const baseList =
        entity === "ptTypes" && (!db.ptTypes || db.ptTypes.length === 0)
          ? DEFAULT_PT_TYPES
          : (db[entity] ?? []);
      db[entity] = baseList.filter((x) => x.id !== id);
      if (entity === "tipeOrders") {
        db.lops = db.lops.map((l) => (l.tipeOrderId === id ? { ...l, tipeOrderId: "" } : l));
      } else if (entity === "ptTypes") {
        db.lops = db.lops.map((l) => (l.ptTypeId === id ? { ...l, ptTypeId: "" } : l));
      } else if (entity === "tematiks") {
        db.lops = db.lops.map((l) => (l.tematikId === id ? { ...l, tematikId: "" } : l));
      } else if (entity === "milestoneTowers") {
        db.lops = db.lops.map((l) =>
          l.milestoneTowerId === id ? { ...l, milestoneTowerId: "" } : l
        );
      } else if (entity === "kategoriTowers") {
        db.lops = db.lops.map((l) =>
          l.kategoriTowerId === id ? { ...l, kategoriTowerId: "" } : l
        );
      }
    } else if (entity === "designators") db.designators = db.designators.filter((x) => x.id !== id);
    else if (entity === "alatKerja") db.alatKerja = db.alatKerja.filter((x) => x.id !== id);
    else if (entity === "banks") {
      const base =
        db.banks && db.banks.length > 0 ? db.banks : [...DEFAULT_BANKS];
      db.banks = base.filter((x) => x.id !== id);
      db.mandors = db.mandors.map((m) =>
        m.bankId === id ? { ...m, bankId: undefined, bankName: undefined } : m
      );
    } else if (entity === "mandors") {
      db.mandors = db.mandors.filter((x) => x.id !== id);
      db.mandorPrices = db.mandorPrices.filter((x) => x.mandorId !== id);
      db.lops = db.lops.map((l) =>
        l.mandorId === id ? { ...l, mandorId: "", subcon: "" } : l
      );
    } else if (entity === "mandorPrices") {
      db.mandorPrices = db.mandorPrices.filter((x) => x.id !== id);
    } else if (entity === "kontraks") {
      db.kontraks = db.kontraks.filter((x) => x.id !== id);
      db.suratPesanans = db.suratPesanans.map((sp) =>
        sp.kontrakId === id ? { ...sp, kontrakId: "" } : sp
      );
      db.lops = db.lops.map((l) => (l.kontrakId === id ? { ...l, kontrakId: "" } : l));
      db.designators = db.designators.map((d) =>
        d.kontrakId === id ? { ...d, kontrakId: "" } : d
      );
    } else if (entity === "suratPesanans") {
      db.suratPesanans = db.suratPesanans.filter((x) => x.id !== id);
      db.lops = db.lops.map((l) => (l.suratPesananId === id ? { ...l, suratPesananId: "" } : l));
    } else if (entity === "personels") {
      db.personels = db.personels.filter((x) => x.id !== id);
      db.penandatangans = db.penandatangans.map((p) =>
        p.defaultPersonelId === id ? { ...p, defaultPersonelId: "" } : p
      );
      db.lops = db.lops.map((l) => {
        const nextSigners = l.signers
          ? Object.fromEntries(Object.entries(l.signers).filter(([, pId]) => pId !== id))
          : {};
        return {
          ...l,
          pmPersonelId: l.pmPersonelId === id ? "" : l.pmPersonelId,
          signers: nextSigners,
        };
      });
    } else if (entity === "penandatangans") {
      db.penandatangans = db.penandatangans.filter((x) => x.id !== id);
    } else return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });

    await writeDb(db);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus master data." },
      { status: 500 }
    );
  }
}
