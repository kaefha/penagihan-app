import type {
  BactBautEvidenceSettings,
  BactBautGridPreset,
  SurveyEvidenceSectionConfig,
  SurveyEvidenceSectionKey,
  SurveyEvidenceSettings,
  TemplateDocType,
} from "@/types/opname";

export const SURVEY_SECTION_ORDER: Array<{
  key: SurveyEvidenceSectionKey;
  label: string;
}> = [
  { key: "lingkungan", label: "Evidence Lingkungan" },
  { key: "boq", label: "BOQ Survei" },
  { key: "otdr", label: "Evidence OTDR" },
  { key: "kml", label: "Evidence KML / Jalur FO" },
];

export function recommendedPhotoWidthForCols(cols: 1 | 2 | 3): number {
  if (cols === 3) return 1.95;
  if (cols === 2) return 2.9;
  return 4.5;
}

export function createDefaultSurveyEvidenceSettings(): SurveyEvidenceSettings {
  return {
    enabled: true,
    photoWidthIn: 1.95,
    photoMaxHeightIn: 8.3,
    photoAlign: "center",
    photoCols: 3,
    separatePages: true,
    includeCaption: false,
    fontFamily: "Arial Narrow",
    titleFontSizePt: 13,
    subtitleFontSizePt: 9.5,
    includeBoqTable: true,
    includeBoqPhotos: true,
    sections: {
      lingkungan: {
        enabled: true,
        title: "LAMPIRAN EVIDENCE LINGKUNGAN",
        subtitle: "Dokumentasi Kondisi Lingkungan & Lapangan Hasil Survei",
        prototypePhotoCount: 4,
      },
      boq: {
        enabled: true,
        title: "LAMPIRAN BOQ SURVEI",
        subtitle: "Rincian Kebutuhan Material & Jasa Hasil Survei Lapangan",
        prototypePhotoCount: 4,
      },
      otdr: {
        enabled: true,
        title: "LAMPIRAN EVIDENCE OTDR",
        subtitle: "Hasil Ukur / Trace OTDR Survei",
        prototypePhotoCount: 4,
      },
      kml: {
        enabled: true,
        title: "LAMPIRAN EVIDENCE KML / JALUR FO",
        subtitle: "Peta Jalur & Rute Kabel Fiber Optic Hasil Survei",
        prototypePhotoCount: 4,
      },
    },
  };
}

function normalizeSection(
  raw: Partial<SurveyEvidenceSectionConfig> | undefined,
  fallback: SurveyEvidenceSectionConfig
): SurveyEvidenceSectionConfig {
  const n = Number(raw?.prototypePhotoCount);
  const count = Number.isFinite(n)
    ? Math.max(1, Math.min(9, Math.round(n)))
    : fallback.prototypePhotoCount;
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : fallback.enabled,
    title: String(raw?.title ?? fallback.title).trim() || fallback.title,
    subtitle: String(raw?.subtitle ?? fallback.subtitle).trim() || fallback.subtitle,
    prototypePhotoCount: count,
  };
}

export function normalizeSurveyEvidenceSettings(
  raw?: Partial<SurveyEvidenceSettings> | null
): SurveyEvidenceSettings {
  const def = createDefaultSurveyEvidenceSettings();
  if (!raw) return def;

  const clampNum = (val: unknown, min: number, max: number, fb: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fb;
    return Math.round(Math.max(min, Math.min(max, n)) * 100) / 100;
  };

  const photoAlign =
    raw.photoAlign === "left" || raw.photoAlign === "right" || raw.photoAlign === "center"
      ? raw.photoAlign
      : def.photoAlign;
  const photoCols: 1 | 2 | 3 =
    raw.photoCols === 1 ? 1 : raw.photoCols === 2 ? 2 : 3;

  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : def.enabled,
    photoWidthIn: clampNum(raw.photoWidthIn, 1.0, 7.2, def.photoWidthIn),
    photoMaxHeightIn: clampNum(raw.photoMaxHeightIn, 1.5, 9.5, def.photoMaxHeightIn),
    photoAlign,
    photoCols,
    separatePages:
      raw.separatePages !== undefined ? Boolean(raw.separatePages) : def.separatePages,
    includeCaption:
      raw.includeCaption !== undefined ? Boolean(raw.includeCaption) : def.includeCaption,
    fontFamily: String(raw.fontFamily ?? def.fontFamily).trim() || def.fontFamily,
    titleFontSizePt: clampNum(raw.titleFontSizePt, 9, 24, def.titleFontSizePt),
    subtitleFontSizePt: clampNum(raw.subtitleFontSizePt, 7.5, 18, def.subtitleFontSizePt),
    includeBoqTable:
      raw.includeBoqTable !== undefined ? Boolean(raw.includeBoqTable) : def.includeBoqTable,
    includeBoqPhotos:
      raw.includeBoqPhotos !== undefined ? Boolean(raw.includeBoqPhotos) : def.includeBoqPhotos,
    sections: {
      lingkungan: normalizeSection(raw.sections?.lingkungan, def.sections.lingkungan),
      boq: normalizeSection(raw.sections?.boq, def.sections.boq),
      otdr: normalizeSection(raw.sections?.otdr, def.sections.otdr),
      kml: normalizeSection(raw.sections?.kml, def.sections.kml),
    },
  };
}

export function buildEqualGridColWidths(totalDxa: number, cols: 1 | 2 | 3): number[] {
  const base = Math.floor(totalDxa / cols);
  const rem = totalDxa - base * cols;
  return Array.from({ length: cols }, (_, i) => (i === 0 ? base + rem : base));
}

/**
 * Hitung indentasi kiri/kanan (dxa) untuk caption di bawah foto agar lebar teks
 * mengikuti lebar foto dan tidak meluber melebihi bingkai foto.
 */
export function computeCaptionIndentDxa(
  containerDxa: number,
  photoEmuW: number,
  align: "left" | "center" | "right" = "center"
): { leftDxa: number; rightDxa: number } {
  const photoDxa = Math.round(photoEmuW / 635);
  const diff = Math.max(0, containerDxa - photoDxa);
  if (diff <= 0) return { leftDxa: 0, rightDxa: 0 };
  if (align === "left") return { leftDxa: 0, rightDxa: diff };
  if (align === "right") return { leftDxa: diff, rightDxa: 0 };
  const leftDxa = Math.round(diff / 2);
  return { leftDxa, rightDxa: diff - leftDxa };
}

export function computeSurveyPhotoTargetDimensionsEmu(opts: {
  photoWidthIn: number;
  photoMaxHeightIn: number;
  photoCols: 1 | 2 | 3;
  printableDxa: number;
}): {
  targetWidthEmu: number;
  maxHeightEmu: number;
  cellMarginSideDxa: number;
} {
  const printableEmu = opts.printableDxa * 635;
  const cellMarginSideDxa = opts.photoCols >= 3 ? 45 : opts.photoCols === 2 ? 70 : 100;
  const desiredW = Math.round(opts.photoWidthIn * 914400);
  const colMaxEmu =
    opts.photoCols > 1
      ? Math.max(
          900000,
          Math.floor(
            (printableEmu - opts.photoCols * (cellMarginSideDxa * 2 * 635 + 30000)) /
              opts.photoCols
          )
        )
      : Math.max(1200000, printableEmu - 91440);

  return {
    targetWidthEmu: Math.min(desiredW, colMaxEmu),
    maxHeightEmu: Math.round(opts.photoMaxHeightIn * 914400),
    cellMarginSideDxa,
  };
}

export function resolveSurveyEvidenceForDocType(
  docType: TemplateDocType,
  raw?: Partial<SurveyEvidenceSettings> | null
): SurveyEvidenceSettings | undefined {
  if (docType !== "ba-survei") return undefined;
  return normalizeSurveyEvidenceSettings(raw);
}

export function normalizeBactBautEvidenceSettings(
  raw?: Partial<BactBautEvidenceSettings> | null
): BactBautEvidenceSettings {
  const gridPreset: BactBautGridPreset = raw?.gridPreset === "3x3" ? "3x3" : "4x3";
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : true,
    gridPreset,
    includeBoqInBaut:
      raw?.includeBoqInBaut !== undefined ? Boolean(raw.includeBoqInBaut) : true,
    fontFamily: String(raw?.fontFamily ?? "Arial Narrow").trim() || "Arial Narrow",
  };
}

export function getBactBautGridMetrics(preset: BactBautGridPreset): {
  cols: 3;
  rows: 3 | 4;
  perPage: 9 | 12;
  photoWidthIn: number;
  photoMaxHeightIn: number;
} {
  if (preset === "3x3") {
    return {
      cols: 3,
      rows: 3,
      perPage: 9,
      photoWidthIn: 1.92,
      photoMaxHeightIn: 1.5,
    };
  }
  return {
    cols: 3,
    rows: 4,
    perPage: 12,
    photoWidthIn: 1.62,
    photoMaxHeightIn: 1.18,
  };
}
