import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export type KenaikanRabJenis = "MBB" | "FBB";

export interface KenaikanRabLog {
  id: string;
  workspaceId?: string;
  namaLop: string;
  jenis: KenaikanRabJenis;
  nilaiAwal: number;
  nilaiHasilSurvey: number;
  nilaiPrelim: number;
  boqTotalSurvey: number;
  nominalKenaikan: number;
  persentaseKenaikan: number;
  createdBy?: string;
  createdAt: string;
}

interface KenaikanRabDb {
  logs: KenaikanRabLog[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "kenaikan-rab-db.json");

export async function readKenaikanRabDb(): Promise<KenaikanRabDb> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<KenaikanRabDb>;
    return {
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    };
  } catch {
    return { logs: [] };
  }
}

export async function writeKenaikanRabDb(db: KenaikanRabDb): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

export function calculateKenaikanRab(input: {
  nilaiAwal: number;
  nilaiHasilSurvey: number;
  nilaiPrelim: number;
}) {
  const nilaiAwal = Number.isFinite(input.nilaiAwal) ? input.nilaiAwal : 0;
  const nilaiHasilSurvey = Number.isFinite(input.nilaiHasilSurvey)
    ? input.nilaiHasilSurvey
    : 0;
  const nilaiPrelim = Number.isFinite(input.nilaiPrelim) ? input.nilaiPrelim : 0;

  const boqTotalSurvey = nilaiHasilSurvey + nilaiPrelim;
  const nominalKenaikan = boqTotalSurvey - nilaiAwal;
  const persentaseKenaikan =
    nilaiAwal > 0 ? (nominalKenaikan / nilaiAwal) * 100 : 0;

  return {
    nilaiAwal,
    nilaiHasilSurvey,
    nilaiPrelim,
    boqTotalSurvey,
    nominalKenaikan,
    persentaseKenaikan,
  };
}

export async function createKenaikanRabLog(input: {
  workspaceId?: string;
  namaLop: string;
  jenis: KenaikanRabJenis;
  nilaiAwal: number;
  nilaiHasilSurvey: number;
  nilaiPrelim: number;
  createdBy?: string;
}): Promise<KenaikanRabLog> {
  const db = await readKenaikanRabDb();
  const calc = calculateKenaikanRab(input);

  const item: KenaikanRabLog = {
    id: `krab_${crypto.randomUUID().slice(0, 10)}`,
    workspaceId: input.workspaceId,
    namaLop: input.namaLop.trim(),
    jenis: input.jenis,
    ...calc,
    createdBy: input.createdBy,
    createdAt: new Date().toISOString(),
  };

  db.logs.unshift(item);
  await writeKenaikanRabDb(db);
  return item;
}

export async function deleteKenaikanRabLogById(id: string): Promise<boolean> {
  const db = await readKenaikanRabDb();
  const before = db.logs.length;
  db.logs = db.logs.filter((item) => item.id !== id);
  if (db.logs.length === before) return false;
  await writeKenaikanRabDb(db);
  return true;
}
