import type {
  LopAanwijzingType,
  LopBoqRow,
  LopCommcaseItem,
  MasterDesignator,
} from "@/types/opname";
import {
  escapeCsvCell,
  parseNumberLoose,
  readSpreadsheetFile,
  triggerBlobDownload,
} from "@/lib/spreadsheet-io";

export interface BoqTotalsSummary {
  material: number;
  jasa: number;
  total: number;
  aktualRowsCount: number;
}

/**
 * Filter dan prioritaskan daftar Designator berdasarkan Kontrak KHS aktif.
 * Designator khusus KHS didahulukan, lalu fallback ke Designator Standar/Umum (kontrakId kosong).
 */
export function resolveDesignatorsForKontrak(
  designators: MasterDesignator[],
  kontrakId?: string | null
): {
  khsDesignators: MasterDesignator[];
  umumDesignators: MasterDesignator[];
  effectiveDesignators: MasterDesignator[];
  hasKhsSpecific: boolean;
} {
  const umumDesignators = designators.filter((d) => !(d.kontrakId || ""));
  const khsDesignators = kontrakId
    ? designators.filter((d) => (d.kontrakId || "") === kontrakId)
    : [];
  const hasKhsSpecific = khsDesignators.length > 0;
  const khsCodes = new Set(khsDesignators.map((d) => d.code.trim().toLowerCase()));
  const nonConflictingUmum = umumDesignators.filter(
    (d) => !khsCodes.has(d.code.trim().toLowerCase())
  );
  const effectiveDesignators = hasKhsSpecific
    ? [...khsDesignators, ...nonConflictingUmum]
    : umumDesignators.length > 0
      ? umumDesignators
      : designators;

  return {
    khsDesignators,
    umumDesignators,
    effectiveDesignators,
    hasKhsSpecific,
  };
}

/**
 * Ambil pasangan harga material & jasa dari Master Designator.
 * Jika keduanya 0/belum diisi, hargaSatuan dipetakan ke jasa agar perhitungan BOQ tetap akurat.
 */
export function resolveDesignatorPrices(designator?: MasterDesignator | null): {
  hargaMaterial: number;
  hargaJasa: number;
} {
  if (!designator) return { hargaMaterial: 0, hargaJasa: 0 };
  const mat = Number(designator.hargaMaterial ?? 0);
  const jasa = Number(designator.hargaJasa ?? 0);
  if (mat > 0 || jasa > 0) {
    return {
      hargaMaterial: Number.isFinite(mat) ? mat : 0,
      hargaJasa: Number.isFinite(jasa) ? jasa : 0,
    };
  }
  const fallback = Number(designator.hargaSatuan ?? 0);
  return {
    hargaMaterial: 0,
    hargaJasa: Number.isFinite(fallback) ? fallback : 0,
  };
}

/**
 * Hitung total nilai BOQ aktual (Material, Jasa, dan Gabungan) dari baris BOQ terstruktur.
 */
export function computeBoqTotals(rows: LopBoqRow[]): BoqTotalsSummary {
  let material = 0;
  let jasa = 0;
  let aktualRowsCount = 0;

  for (const row of rows) {
    const qty = Number(row.aktual || 0);
    if (qty > 0) aktualRowsCount += 1;
    material += qty * Number(row.hargaMaterial || 0);
    jasa += qty * Number(row.hargaJasa || 0);
  }

  return {
    material: Math.round(material),
    jasa: Math.round(jasa),
    total: Math.round(material + jasa),
    aktualRowsCount,
  };
}

/**
 * Hitung total nilai BOQ PO/DRM (Material, Jasa, dan Gabungan) dari baris BOQ terstruktur.
 */
export function computeBoqDrmTotals(rows: LopBoqRow[]): {
  material: number;
  jasa: number;
  total: number;
} {
  let material = 0;
  let jasa = 0;

  for (const row of rows) {
    const qty = Number(row.drm || 0);
    material += qty * Number(row.hargaMaterial || 0);
    jasa += qty * Number(row.hargaJasa || 0);
  }

  return {
    material: Math.round(material),
    jasa: Math.round(jasa),
    total: Math.round(material + jasa),
  };
}

function formatRpPlain(value: number): string {
  return `Rp${Math.round(value).toLocaleString("id-ID")}`;
}

export interface AanwijzingSummaryInput {
  type: LopAanwijzingType;
  idIhld?: string;
  lopName: string;
  nilaiAwal: number;
  nilaiAanwijzing: number;
  portPlan: number;
  portAanwijzing: number;
  commcaseItems: LopCommcaseItem[];
}

export interface AanwijzingSummaryComputed {
  nilaiAwal: number;
  nilaiAanwijzing: number;
  cppPlan: number;
  cppAanwijzing: number;
  totalPreliminary: number;
  boqTotalAanwijzing: number;
  nominalKenaikan: number;
  persenKenaikan: number;
  copyText: string;
}

/**
 * Hitung ringkasan kenaikan nilai PO (DRM) vs Survei (Aktual) beserta detail Commcase
 * dan susun teks siap salin untuk format FBB maupun MBB.
 */
export function buildAanwijzingSummary(
  input: AanwijzingSummaryInput
): AanwijzingSummaryComputed {
  const nilaiAwal = Math.round(input.nilaiAwal || 0);
  const nilaiAanwijzing = Math.round(input.nilaiAanwijzing || 0);
  const portPlan = Math.max(0, Math.round(input.portPlan || 0));
  const portAanwijzing = Math.max(0, Math.round(input.portAanwijzing || 0));

  const cppPlan = portPlan > 0 ? Math.round(nilaiAwal / portPlan) : 0;
  const cppAanwijzing =
    portAanwijzing > 0 ? Math.round(nilaiAanwijzing / portAanwijzing) : 0;

  const totalPreliminary = Math.round(
    input.commcaseItems.reduce(
      (sum, item) => sum + Math.max(0, Number(item.nominal) || 0),
      0
    )
  );
  const boqTotalAanwijzing = nilaiAanwijzing + totalPreliminary;
  const nominalKenaikan = nilaiAanwijzing - nilaiAwal;
  const persenKenaikan =
    nilaiAwal > 0 ? Math.round((nominalKenaikan / nilaiAwal) * 100) : 0;

  const isTurun = nominalKenaikan < 0;
  const arrow = isTurun ? "🔻" : "🔺";
  const absPersen = Math.abs(persenKenaikan);

  if (input.type === "FBB") {
    const ihldPart = (input.idIhld || "").trim() || "-";
    const prelimLines = input.commcaseItems.map(
      (item, idx) =>
        `${idx + 1}. ${item.judul.trim() || `Commcase ${idx + 1}`} = ${formatRpPlain(item.nominal || 0)}`
    );
    prelimLines.push(
      `${prelimLines.length + 1}. Total Preliminary = ${formatRpPlain(totalPreliminary)}`
    );

    const copyText = [
      "FBB",
      `ID IHLD/LOP: ${ihldPart}/ ${input.lopName}`,
      `Nilai Awal : ${formatRpPlain(nilaiAwal)}`,
      `Port Plan : ${portPlan}`,
      `CPP Plan : ${formatRpPlain(cppPlan)}`,
      `Nilai Hasil Aanwijzing : ${formatRpPlain(nilaiAanwijzing)}`,
      `Port Aanwijzing : ${portAanwijzing}`,
      `Nilai CPP Aanwijzing : ${formatRpPlain(cppAanwijzing)}`,
      "",
      "*Biaya Preliminary*",
      ...prelimLines,
      "",
      `BoQ Total Aanwijzing : ${formatRpPlain(boqTotalAanwijzing)}`,
      `Nominal Kenaikan : ${formatRpPlain(nominalKenaikan)}`,
      `Kenaikan RAB : ${isTurun ? "Turun" : "Naik"} ${arrow}${absPersen}%`,
    ].join("\n");

    return {
      nilaiAwal,
      nilaiAanwijzing,
      cppPlan,
      cppAanwijzing,
      totalPreliminary,
      boqTotalAanwijzing,
      nominalKenaikan,
      persenKenaikan,
      copyText,
    };
  }

  const prelimLines =
    input.commcaseItems.length > 0
      ? input.commcaseItems.map(
          (item, idx) =>
            `${item.judul.trim() || `Commcase ${idx + 1}`} = ${formatRpPlain(item.nominal || 0)}`
        )
      : [`Total Preliminary = ${formatRpPlain(0)}`];

  const copyText = [
    "MBB",
    `*LOP:* ${input.lopName}`,
    `Nilai Awal : ${formatRpPlain(nilaiAwal)}`,
    `Nilai Hasil Aanwijzing : ${formatRpPlain(nilaiAanwijzing)}`,
    "",
    "Biaya Preliminary",
    ...prelimLines,
    `BoQ Total Aanwijzing : ${formatRpPlain(boqTotalAanwijzing)}`,
    `Nominal Kenaikan : ${formatRpPlain(nominalKenaikan)}`,
    `Kenaikan RAB : ${arrow}${absPersen}%`,
  ].join("\n");

  return {
    nilaiAwal,
    nilaiAanwijzing,
    cppPlan,
    cppAanwijzing,
    totalPreliminary,
    boqTotalAanwijzing,
    nominalKenaikan,
    persenKenaikan,
    copyText,
  };
}

function getBoqSourcePlaceholder() {
  return ["J-DS-SM-1", "Penyambungan kabel optik", "core", 0, 15000, 0, 0] as Array<string | number>;
}

/**
 * Unduh template CSV UTF-8 BOM yang langsung kompatibel dengan Excel Indonesia (; delimiter).
 */
export function downloadBoqTemplateCsv(
  lopName: string,
  rows: LopBoqRow[],
  designators: MasterDesignator[]
): void {
  const headers = [
    "CODE",
    "URAIAN",
    "SATUAN",
    "HARGA_MATERIAL",
    "HARGA_JASA",
    "DRM",
    "AKTUAL",
  ];

  const sourceRows: Array<Array<string | number>> =
    rows.length > 0
      ? rows.map((r) => [
          r.code,
          r.uraian,
          r.satuan,
          r.hargaMaterial,
          r.hargaJasa,
          r.drm,
          r.aktual,
        ])
      : designators.slice(0, 20).map((d) => {
          const prices = resolveDesignatorPrices(d);
          return [d.code, d.jenis, d.satuan, prices.hargaMaterial, prices.hargaJasa, 0, 0];
        });

  if (sourceRows.length === 0) {
    sourceRows.push(getBoqSourcePlaceholder());
  }

  const lines = [
    headers.join(";"),
    ...sourceRows.map((cells) => cells.map(escapeCsvCell).join(";")),
  ];

  const csvContent = `\uFEFF${lines.join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const safeName =
    lopName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "lop";
  triggerBlobDownload(blob, `template-boq-${safeName}.csv`);
}

/**
 * Parse file Excel (.xlsx) atau CSV menjadi daftar baris BOQ dengan sinkronisasi harga Master Designator.
 */
export async function parseBoqImportFile(
  file: File,
  designators: MasterDesignator[]
): Promise<{ rows: LopBoqRow[]; skipped: number }> {
  const matrix = await readSpreadsheetFile(file);

  if (matrix.length === 0) {
    throw new Error("File BOQ kosong atau tidak terbaca.");
  }

  const normalizeHeader = (h: string) =>
    h
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_");

  const headerIdx = matrix.findIndex((row) =>
    row.some((cell) => {
      const n = normalizeHeader(cell);
      return (
        n === "code" ||
        n === "kode" ||
        n === "designator" ||
        n === "uraian" ||
        n === "drm" ||
        n === "aktual"
      );
    })
  );

  const hasHeader = headerIdx >= 0;
  const headers = hasHeader ? matrix[headerIdx].map(normalizeHeader) : [];
  const dataRows = hasHeader ? matrix.slice(headerIdx + 1) : matrix;

  const findCol = (aliases: string[], fallbackIdx: number) => {
    if (!hasHeader) return fallbackIdx;
    const idx = headers.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));
    return idx;
  };

  const colCode = findCol(["code", "kode", "designator"], 0);
  const colUraian = findCol(["uraian", "jenis", "deskripsi", "pekerjaan"], 1);
  const colSatuan = findCol(["satuan", "unit"], 2);
  const colHargaMat = findCol(["harga_material", "material"], 3);
  const colHargaJasa = findCol(["harga_jasa", "jasa"], 4);
  const colDrm = findCol(["drm", "desain"], 5);
  const colAktual = findCol(["aktual", "realisasi"], 6);

  const byCode = new Map<string, MasterDesignator>();
  for (const d of designators) {
    byCode.set(d.code.trim().toLowerCase(), d);
  }

  const parsed: LopBoqRow[] = [];
  let skipped = 0;

  for (let i = 0; i < dataRows.length; i += 1) {
    const r = dataRows[i];
    const code = colCode >= 0 ? (r[colCode] ?? "").trim() : "";
    const uraianRaw = colUraian >= 0 ? (r[colUraian] ?? "").trim() : "";
    if (!code && !uraianRaw) {
      skipped += 1;
      continue;
    }

    const matched = byCode.get(code.toLowerCase());
    const defaults = resolveDesignatorPrices(matched);

    const parsedMat = colHargaMat >= 0 ? parseNumberLoose(r[colHargaMat]) : 0;
    const parsedJasa = colHargaJasa >= 0 ? parseNumberLoose(r[colHargaJasa]) : 0;
    const drm = colDrm >= 0 ? parseNumberLoose(r[colDrm]) : 0;
    const aktual = colAktual >= 0 ? parseNumberLoose(r[colAktual]) : 0;

    const hargaMaterial =
      parsedMat > 0 || parsedJasa > 0 ? parsedMat : defaults.hargaMaterial;
    const hargaJasa =
      parsedMat > 0 || parsedJasa > 0 ? parsedJasa : defaults.hargaJasa;

    parsed.push({
      id: `boq-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      designatorId: matched?.id ?? "",
      code: code || matched?.code || "-",
      uraian: uraianRaw || matched?.jenis || code,
      satuan: (colSatuan >= 0 ? r[colSatuan]?.trim() : "") || matched?.satuan || "ls",
      hargaMaterial,
      hargaJasa,
      drm,
      aktual,
    });
  }

  return { rows: parsed, skipped };
}
