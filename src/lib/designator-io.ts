import type { MasterDesignator } from "@/types/opname";
import { resolveDesignatorPrices } from "@/components/lop/boq-io";
import {
  buildXlsxWorkbookBuffer,
  parseNumberLoose,
  readSpreadsheetFile,
  triggerBlobDownload,
} from "./spreadsheet-io";

export interface ImportedDesignatorRow {
  code: string;
  jenis: string;
  hargaMaterial: number;
  hargaJasa: number;
}

export const DESIGNATOR_TEMPLATE_HEADERS = [
  "DESIGNATOR",
  "URAIAN DESIGNATOR",
  "HARGA MATERIAL",
  "HARGA JASA",
] as const;

const SAMPLE_DESIGNATOR_ROWS: Array<[string, string, number, number]> = [
  ["PU-AS-7-150", "Pengadaan & Pemasangan Tiang Besi 7m", 950000, 300000],
  ["AC-OF-SM-12D", "Pengadaan & Pemasangan Kabel Udara Fiber Optik 12 Core", 12000, 8500],
];

/**
 * Unduh file template Excel (.xlsx) untuk Master Data Designator dengan 4 kolom wajib:
 * DESIGNATOR, URAIAN DESIGNATOR, HARGA MATERIAL, HARGA JASA.
 */
export async function downloadDesignatorTemplateXlsx(
  khsLabel: string,
  existingRows: MasterDesignator[]
): Promise<void> {
  const rows: Array<Array<string | number>> =
    existingRows.length > 0
      ? existingRows.map((d) => {
          const prices = resolveDesignatorPrices(d);
          return [d.code, d.jenis, prices.hargaMaterial, prices.hargaJasa];
        })
      : SAMPLE_DESIGNATOR_ROWS;

  const buffer = await buildXlsxWorkbookBuffer({
    sheetName: "Master Designator",
    headers: DESIGNATOR_TEMPLATE_HEADERS,
    rows,
    colWidths: [24, 54, 20, 20],
    numericColIndices: [2, 3],
  });

  const safeLabel =
    khsLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "standar";

  const arrayBuf = buffer.slice().buffer;
  const blob = new Blob([arrayBuf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerBlobDownload(blob, `template-designator-${safeLabel}.xlsx`);
}

function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Parse matriks sel menjadi daftar baris designator (designator, uraian designator, harga material, harga jasa).
 */
export function parseDesignatorMatrix(matrix: string[][]): {
  rows: ImportedDesignatorRow[];
  skipped: number;
} {
  if (matrix.length === 0) {
    throw new Error("File template kosong atau tidak terbaca.");
  }

  const headerIdx = matrix.findIndex((row) =>
    row.some((cell) => {
      const n = normalizeHeader(cell);
      return (
        n === "designator" ||
        n === "kode_designator" ||
        n === "code" ||
        n === "kode" ||
        n === "uraian_designator" ||
        n === "uraian" ||
        n === "harga_material" ||
        n === "harga_jasa"
      );
    })
  );

  const hasHeader = headerIdx >= 0;
  const headers = hasHeader ? matrix[headerIdx].map(normalizeHeader) : [];
  const dataRows = hasHeader ? matrix.slice(headerIdx + 1) : matrix;

  const findExactOrLooseCol = (
    exactList: string[],
    partialList: string[],
    fallbackIdx: number,
    excludeIndex?: number
  ) => {
    if (!hasHeader) return fallbackIdx;
    const exactIdx = headers.findIndex(
      (h, idx) => idx !== excludeIndex && exactList.includes(h)
    );
    if (exactIdx >= 0) return exactIdx;
    const partialIdx = headers.findIndex(
      (h, idx) => idx !== excludeIndex && partialList.some((p) => h.includes(p))
    );
    return partialIdx >= 0 ? partialIdx : fallbackIdx;
  };

  // Cari kolom uraian lebih dulu agar "uraian_designator" tidak tertukar dengan kolom "designator"
  const colJenis = findExactOrLooseCol(
    ["uraian_designator", "uraian", "jenis_pekerjaan", "jenis", "deskripsi"],
    ["uraian", "jenis", "deskripsi"],
    1
  );
  const colCode = findExactOrLooseCol(
    ["designator", "kode_designator", "code", "kode"],
    ["designator", "kode", "code"],
    0,
    colJenis
  );
  const colHargaMat = findExactOrLooseCol(
    ["harga_material", "material"],
    ["material"],
    2
  );
  const colHargaJasa = findExactOrLooseCol(
    ["harga_jasa", "jasa"],
    ["jasa"],
    3
  );

  const parsed: ImportedDesignatorRow[] = [];
  let skipped = 0;

  for (const r of dataRows) {
    const code = (r[colCode] ?? "").trim();
    const jenis = (r[colJenis] ?? "").trim();
    if (!code || !jenis) {
      skipped += 1;
      continue;
    }

    const hargaMaterial = Math.max(0, Math.round(parseNumberLoose(r[colHargaMat])));
    const hargaJasa = Math.max(0, Math.round(parseNumberLoose(r[colHargaJasa])));

    parsed.push({
      code,
      jenis,
      hargaMaterial,
      hargaJasa,
    });
  }

  return { rows: parsed, skipped };
}

/**
 * Parse file upload template designator (`.xlsx`, `.csv`, `.txt`).
 */
export async function parseDesignatorImportFile(file: File): Promise<{
  rows: ImportedDesignatorRow[];
  skipped: number;
}> {
  const matrix = await readSpreadsheetFile(file);
  return parseDesignatorMatrix(matrix);
}
