import JSZip from "jszip";
import type { LopBoqRow, MasterDesignator } from "@/types/opname";

export interface BoqTotalsSummary {
  material: number;
  jasa: number;
  total: number;
  aktualRowsCount: number;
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

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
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
    sourceRows.push(["J-DS-SM-1", "Penyambungan kabel optik", "core", 0, 15000, 0, 0]);
  }

  const lines = [
    headers.join(";"),
    ...sourceRows.map((cells) => cells.map(escapeCsvCell).join(";")),
  ];

  const csvContent = `\uFEFF${lines.join("\r\n")}`;
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const safeName = lopName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "lop";
  anchor.href = url;
  anchor.download = `template-boq-${safeName}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function parseNumberLoose(raw: string | undefined): number {
  if (!raw) return 0;
  let cleaned = raw.trim().replace(/[^\d.,-]/g, "");
  if (!cleaned) return 0;

  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (hasComma) {
    const afterComma = cleaned.split(",")[1] ?? "";
    cleaned = afterComma.length === 3 ? cleaned.replace(/,/g, "") : cleaned.replace(",", ".");
  }

  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseDelimitedText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/)[0] ?? "";
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;

  let delimiter = ",";
  if (semiCount >= commaCount && semiCount >= tabCount && semiCount > 0) delimiter = ";";
  else if (tabCount > commaCount && tabCount > 0) delimiter = "\t";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.length > 0));
}

function columnLettersToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

async function parseXlsxRows(file: File): Promise<string[][]> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const parser = new DOMParser();

  const sharedStrings: string[] = [];
  const sharedEntry = zip.file("xl/sharedStrings.xml");
  if (sharedEntry) {
    const xml = await sharedEntry.async("string");
    const doc = parser.parseFromString(xml, "application/xml");
    const siNodes = Array.from(doc.getElementsByTagName("si"));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName("t"));
      sharedStrings.push(tNodes.map((n) => n.textContent ?? "").join(""));
    }
  }

  const sheetPath =
    Object.keys(zip.files)
      .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
      .sort()[0] ?? "";
  if (!sheetPath) {
    throw new Error("Worksheet tidak ditemukan di file .xlsx.");
  }

  const sheetXml = await zip.file(sheetPath)!.async("string");
  const sheetDoc = parser.parseFromString(sheetXml, "application/xml");
  const rowNodes = Array.from(sheetDoc.getElementsByTagName("row"));

  const table: string[][] = [];
  for (const rowNode of rowNodes) {
    const rowValues: string[] = [];
    const cellNodes = Array.from(rowNode.getElementsByTagName("c"));
    for (let fallbackIdx = 0; fallbackIdx < cellNodes.length; fallbackIdx += 1) {
      const c = cellNodes[fallbackIdx];
      const ref = c.getAttribute("r") ?? "";
      const colMatch = ref.match(/^([A-Z]+)/i);
      const colIdx = colMatch ? columnLettersToIndex(colMatch[1].toUpperCase()) : fallbackIdx;
      const cellType = c.getAttribute("t") ?? "";

      let textVal = "";
      if (cellType === "inlineStr") {
        textVal = Array.from(c.getElementsByTagName("t"))
          .map((t) => t.textContent ?? "")
          .join("");
      } else {
        const vNode = c.getElementsByTagName("v")[0];
        const rawV = vNode?.textContent ?? "";
        if (cellType === "s") {
          const idx = Number(rawV);
          textVal = Number.isFinite(idx) ? (sharedStrings[idx] ?? "") : "";
        } else {
          textVal = rawV;
        }
      }

      while (rowValues.length <= colIdx) rowValues.push("");
      rowValues[colIdx] = textVal.trim();
    }

    if (rowValues.some((v) => v.length > 0)) {
      table.push(rowValues);
    }
  }

  return table;
}

/**
 * Parse file Excel (.xlsx) atau CSV menjadi daftar baris BOQ dengan sinkronisasi harga Master Designator.
 */
export async function parseBoqImportFile(
  file: File,
  designators: MasterDesignator[]
): Promise<{ rows: LopBoqRow[]; skipped: number }> {
  const lower = file.name.toLowerCase();
  const matrix = lower.endsWith(".xlsx")
    ? await parseXlsxRows(file)
    : parseDelimitedText(await file.text());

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
