import JSZip from "jszip";

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function indexToColumnLetters(zeroBasedIndex: number): string {
  let n = zeroBasedIndex + 1;
  let res = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    res = String.fromCharCode(65 + rem) + res;
    n = Math.floor((n - 1) / 26);
  }
  return res || "A";
}

function columnLettersToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, index - 1);
}

/**
 * Parse angka format Indonesia/Inggris (mis. "Rp 1.250.000", "1,250,000", "12,5").
 */
export function parseNumberLoose(raw: string | undefined): number {
  if (!raw) return 0;
  let cleaned = raw
    .trim()
    .replace(/[^\d.,-]/g, "")
    .replace(/^[^\d-]+|[^\d]+$/g, "");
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
    const commaCount = (cleaned.match(/,/g) ?? []).length;
    const afterComma = cleaned.split(",")[1] ?? "";
    cleaned =
      commaCount > 1 || afterComma.length === 3
        ? cleaned.replace(/,/g, "")
        : cleaned.replace(",", ".");
  } else if (hasDot) {
    const dotCount = (cleaned.match(/\./g) ?? []).length;
    if (dotCount > 1 || /^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/\./g, "");
    }
  }

  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Parse teks CSV/TSV/semicolon menjadi matriks string baris x kolom.
 */
export function parseDelimitedText(text: string): string[][] {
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

/**
 * Parse worksheet pertama dari buffer `.xlsx` menjadi matriks string baris x kolom.
 */
export async function parseXlsxMatrix(buffer: ArrayBuffer): Promise<string[][]> {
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
 * Baca file Excel (`.xlsx`) atau teks (`.csv`/`.txt`) menjadi matriks sel.
 */
export async function readSpreadsheetFile(file: File): Promise<string[][]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".xlsx")) {
    return parseXlsxMatrix(await file.arrayBuffer());
  }
  return parseDelimitedText(await file.text());
}

/**
 * Bangun buffer `.xlsx` valid dengan header ber-styling, kolom angka ribuan, dan inline strings.
 */
export async function buildXlsxWorkbookBuffer({
  sheetName = "Template",
  headers,
  rows,
  colWidths = [],
  numericColIndices = [],
}: {
  sheetName?: string;
  headers: readonly string[];
  rows: Array<Array<string | number>>;
  colWidths?: number[];
  numericColIndices?: number[];
}): Promise<Uint8Array> {
  const numericSet = new Set(numericColIndices);
  const safeSheetName = xmlEscape(sheetName.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "Sheet1");

  const colsXml =
    colWidths.length > 0
      ? `<cols>${colWidths
          .map(
            (w, idx) =>
              `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
          )
          .join("")}</cols>`
      : "";

  const headerCells = headers
    .map((h, colIdx) => {
      const ref = `${indexToColumnLetters(colIdx)}1`;
      return `<c r="${ref}" s="1" t="inlineStr"><is><t>${xmlEscape(String(h))}</t></is></c>`;
    })
    .join("");
  const rowXmls: string[] = [`<row r="1" ht="22" customHeight="1">${headerCells}</row>`];

  rows.forEach((r, rowIdx) => {
    const excelRow = rowIdx + 2;
    const cells = headers
      .map((_, colIdx) => {
        const ref = `${indexToColumnLetters(colIdx)}${excelRow}`;
        const raw = r[colIdx];
        if (numericSet.has(colIdx)) {
          const num = Number(raw ?? 0);
          const safeNum = Number.isFinite(num) ? num : 0;
          return `<c r="${ref}" s="2"><v>${safeNum}</v></c>`;
        }
        return `<c r="${ref}" s="3" t="inlineStr"><is><t>${xmlEscape(String(raw ?? ""))}</t></is></c>`;
      })
      .join("");
    rowXmls.push(`<row r="${excelRow}">${cells}</row>`);
  });

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEAF0F6"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD0D7DE"/></left>
      <right style="thin"><color rgb="FFD0D7DE"/></right>
      <top style="thin"><color rgb="FFD0D7DE"/></top>
      <bottom style="thin"><color rgb="FFD0D7DE"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
  </cellXfs>
</styleSheet>`;

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${colsXml}
  <sheetData>${rowXmls.join("")}</sheetData>
</worksheet>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml);
  zip.file("_rels/.rels", rootRelsXml);
  zip.file("xl/workbook.xml", workbookXml);
  zip.file("xl/_rels/workbook.xml.rels", workbookRelsXml);
  zip.file("xl/styles.xml", stylesXml);
  zip.file("xl/worksheets/sheet1.xml", sheetXml);

  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
