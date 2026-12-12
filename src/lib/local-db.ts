import fs from "fs/promises";
import path from "path";
import type {
  AppDatabase,
  MasterDistrict,
  MasterPelaksana,
  MasterSto,
} from "@/types/opname";

const DB_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DB_DIR, "app-db.json");

const DEFAULT_DISTRICTS: MasterDistrict[] = [
  { id: "dist-1", name: "Medan", region: "" },
];

const DEFAULT_PELAKSANAS: MasterPelaksana[] = [
  { id: "plk-1", name: "PT Mitra Akses Insani", keterangan: "Pelaksana Utama" },
];

const DEFAULT_DB: AppDatabase = {
  lops: [
    {
      id: "lop-1",
      name: "MDX054",
      area: "Medan",
      region: "",
      districtId: "dist-1",
      pelaksanaId: "plk-1",
      pelaksana: "PT Mitra Akses Insani",
    },
    {
      id: "lop-2",
      name: "MDX055",
      area: "Medan",
      region: "",
      districtId: "dist-1",
      pelaksanaId: "plk-1",
      pelaksana: "PT Mitra Akses Insani",
    },
  ],
  districts: DEFAULT_DISTRICTS,
  stos: [],
  pelaksanas: DEFAULT_PELAKSANAS,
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
    const rawLops = parsed.lops ?? DEFAULT_DB.lops;

    // Bangun master District otomatis dari area LOP yang sudah ada jika belum tersedia
    const districts: MasterDistrict[] = Array.isArray(parsed.districts)
      ? parsed.districts.map((d) => ({
          id: d.id,
          name: String(d.name ?? "").trim(),
          region: String(d.region ?? "").trim(),
        }))
      : [];
    if (!Array.isArray(parsed.districts)) {
      const seenDistrictNames = new Set<string>();
      for (const l of rawLops) {
        const areaName = String(l.area ?? "").trim();
        if (areaName && !seenDistrictNames.has(areaName.toLowerCase())) {
          seenDistrictNames.add(areaName.toLowerCase());
          districts.push({
            id: `dist-${districts.length + 1}`,
            name: areaName,
            region: String(l.region ?? "").trim(),
          });
        }
      }
      if (districts.length === 0) {
        districts.push(...DEFAULT_DISTRICTS);
      }
    }

    // Bangun master STO otomatis dari kode STO LOP yang sudah ada jika belum tersedia
    const stos: MasterSto[] = Array.isArray(parsed.stos)
      ? parsed.stos.map((s) => ({
          id: s.id,
          code: String(s.code ?? "").trim(),
          name: String(s.name ?? "").trim(),
          districtId: String(s.districtId ?? "").trim(),
        }))
      : [];
    if (!Array.isArray(parsed.stos)) {
      const seenSto = new Set<string>();
      for (const l of rawLops) {
        const stoCode = String(l.sto ?? "").trim();
        if (stoCode && !seenSto.has(stoCode.toLowerCase())) {
          seenSto.add(stoCode.toLowerCase());
          const matchDist = districts.find(
            (d) => d.name.toLowerCase() === String(l.area ?? "").trim().toLowerCase()
          );
          stos.push({
            id: `sto-${stos.length + 1}`,
            code: stoCode,
            name: stoCode,
            districtId: matchDist?.id ?? "",
          });
        }
      }
    }

    const pelaksanas: MasterPelaksana[] = Array.isArray(parsed.pelaksanas)
      ? parsed.pelaksanas.map((p) => ({
          id: p.id,
          name: String(p.name ?? "").trim(),
          keterangan: String(p.keterangan ?? "").trim(),
        }))
      : [...DEFAULT_PELAKSANAS];

    const mandors = parsed.mandors ?? DEFAULT_DB.mandors;
    const spList = parsed.suratPesanans ?? [];

    return {
      lops: rawLops.map((l) => {
        const matchedDist =
          (l.districtId ? districts.find((d) => d.id === l.districtId) : undefined) ??
          districts.find((d) => d.name.toLowerCase() === String(l.area ?? "").trim().toLowerCase());
        const matchedSto =
          (l.stoId ? stos.find((s) => s.id === l.stoId) : undefined) ??
          stos.find((s) => s.code.toLowerCase() === String(l.sto ?? "").trim().toLowerCase());
        const matchedPelaksana =
          (l.pelaksanaId ? pelaksanas.find((p) => p.id === l.pelaksanaId) : undefined) ??
          pelaksanas.find(
            (p) =>
              p.name.toLowerCase() ===
              String(l.pelaksana || "PT Mitra Akses Insani").trim().toLowerCase()
          );
        const matchedMandor =
          (l.mandorId ? mandors.find((m) => m.id === l.mandorId) : undefined) ??
          (l.subcon
            ? mandors.find(
                (m) => m.name.toLowerCase() === String(l.subcon ?? "").trim().toLowerCase()
              )
            : undefined);
        const matchedSp = l.suratPesananId
          ? spList.find((s) => s.id === l.suratPesananId)
          : undefined;

        return {
          ...l,
          region: l.region ?? matchedDist?.region ?? "",
          idIhld: l.idIhld ?? "",
          zrmm: l.zrmm ?? "",
          pmPersonelId: l.pmPersonelId ?? "",
          districtId: matchedDist?.id ?? l.districtId ?? "",
          area: matchedDist?.name ?? l.area ?? "",
          stoId: matchedSto?.id ?? l.stoId ?? "",
          sto: matchedSto?.code ?? l.sto ?? "",
          pid: l.pid ?? "",
          wbs: l.wbs ?? "",
          pelaksanaId: matchedPelaksana?.id ?? l.pelaksanaId ?? "",
          pelaksana: matchedPelaksana?.name ?? l.pelaksana ?? "",
          kontrakId: l.kontrakId ?? matchedSp?.kontrakId ?? "",
          suratPesananId: l.suratPesananId ?? "",
          mandorId: matchedMandor?.id ?? l.mandorId ?? "",
          subcon: matchedMandor?.name ?? l.subcon ?? "",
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
          activeDocs: Array.isArray(l.activeDocs) ? l.activeDocs : [],
        };
      }),
      districts,
      stos,
      pelaksanas,
      designators: (parsed.designators ?? DEFAULT_DB.designators).map((d) => ({
        ...d,
        kontrakId: typeof d.kontrakId === "string" ? d.kontrakId : "",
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
