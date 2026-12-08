import fs from "fs/promises";
import path from "path";
import type { AppDatabase } from "@/types/opname";

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "app-db.json");

const DEFAULT_DB: AppDatabase = {
  lops: [
    { id: "lop-1", name: "MDX054", area: "Medan", region: "1 SUMBAGUT" },
    { id: "lop-2", name: "MDX055", area: "Medan", region: "1 SUMBAGUT" },
  ],
  designators: [
    {
      id: "des-1",
      code: "PU-AS-7-150",
      jenis: "Pengadaan & Pemasangan Tiang Besi 7m",
      satuan: "Batang",
      hargaSatuan: 1250000,
    },
    {
      id: "des-2",
      code: "KU-12C",
      jenis: "Penarikan Kabel Udara 12 Core",
      satuan: "Meter",
      hargaSatuan: 8500,
    },
    {
      id: "des-3",
      code: "KT-HDPE-40/33",
      jenis: "Galian & Pemasangan Pipa HDPE 40/33",
      satuan: "Meter",
      hargaSatuan: 35000,
    },
    {
      id: "des-4",
      code: "ODP-SOLID-8",
      jenis: "Pemasangan ODP Solid 8 Port",
      satuan: "Unit",
      hargaSatuan: 450000,
    },
  ],
  alatKerja: [
    { id: "alat-1", name: "Fusion Splicer" },
    { id: "alat-2", name: "OTDR" },
    { id: "alat-3", name: "Alat Galian & Boring" },
    { id: "alat-4", name: "Toolkit Penarikan Kabel" },
  ],
  mandors: [
    {
      id: "mnd-1",
      name: "INDRO MARWASENO",
      noKtp: "1114073010750001",
      noTelp: "0853-8178-8762",
      noRek: "BSI 7148666312",
    },
  ],
  mandorPrices: [],
  kontraks: [],
  suratPesanans: [],
  personels: [],
  penandatangans: [],
  settings: {
    retensiPersen: 5,
    hdpeToleransiPersen: 3,
    hdpeHargaPerMeter: 18000,
  },
  progressEntries: [],
  kasbonEntries: [],
  hdpeUsages: [],
};

export async function readDb(): Promise<AppDatabase> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    return {
      lops: (parsed.lops ?? DEFAULT_DB.lops).map((l) => ({
        ...l,
        region: l.region ?? "",
        idIhld: l.idIhld ?? "",
        zrmm: l.zrmm ?? "",
        pmPersonelId: l.pmPersonelId ?? "",
        sto: l.sto ?? "",
        pid: l.pid ?? "",
        wbs: l.wbs ?? "",
        pelaksana: l.pelaksana ?? "",
        suratPesananId: l.suratPesananId ?? "",
        subcon: l.subcon ?? "",
        nilaiSp: typeof l.nilaiSp === "number" ? l.nilaiSp : 0,
        docReadiness: {
          survei: Boolean(l.docReadiness?.survei),
          commissioning: Boolean(l.docReadiness?.commissioning),
          ujiTerima: Boolean(l.docReadiness?.ujiTerima),
          abd: Boolean(l.docReadiness?.abd),
        },
        verifWaspang: l.verifWaspang ?? "menunggu",
        verifAdmin: l.verifAdmin ?? "menunggu",
        signers: l.signers ?? {},
        generatedDocs: Array.isArray(l.generatedDocs) ? l.generatedDocs : [],
      })),
      designators: (parsed.designators ?? DEFAULT_DB.designators).map((d) => ({
        ...d,
        hargaMaterial: typeof d.hargaMaterial === "number" ? d.hargaMaterial : 0,
        hargaJasa: typeof d.hargaJasa === "number" ? d.hargaJasa : 0,
      })),
      alatKerja: parsed.alatKerja ?? DEFAULT_DB.alatKerja,
      mandors: parsed.mandors ?? DEFAULT_DB.mandors,
      mandorPrices: parsed.mandorPrices ?? [],
      kontraks: parsed.kontraks ?? [],
      suratPesanans: parsed.suratPesanans ?? [],
      personels: parsed.personels ?? [],
      penandatangans: parsed.penandatangans ?? [],
      settings: parsed.settings ?? DEFAULT_DB.settings,
      progressEntries: parsed.progressEntries ?? [],
      kasbonEntries: parsed.kasbonEntries ?? [],
      hdpeUsages: parsed.hdpeUsages ?? [],
    };
  } catch {
    await writeDb(DEFAULT_DB);
    return DEFAULT_DB;
  }
}

export async function writeDb(db: AppDatabase): Promise<void> {
  await fs.mkdir(DB_DIR, { recursive: true });
  await fs.writeFile(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}
