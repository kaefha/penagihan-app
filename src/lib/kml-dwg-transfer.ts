import type { KmlParseResult } from "@/types/cad";

export interface KmlToDwgTransferPayload {
  fileName: string;
  data: KmlParseResult;
  featureSymbols: Record<string, string>;
  featureColors: Record<string, number>;
  layerSymbols: Record<string, string>;
  layerColors: Record<string, number>;
}

const TRANSFER_STORAGE_KEY = "kml_dwg_span_transfer_v1";

export function saveKmlToDwgTransfer(payload: KmlToDwgTransferPayload): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(TRANSFER_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function peekKmlToDwgTransfer(): KmlToDwgTransferPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(TRANSFER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<KmlToDwgTransferPayload>;
    if (!parsed || !parsed.data || !Array.isArray(parsed.data.features)) {
      return null;
    }
    return {
      fileName: parsed.fileName || "hasil-span",
      data: parsed.data,
      featureSymbols: parsed.featureSymbols ?? {},
      featureColors: parsed.featureColors ?? {},
      layerSymbols: parsed.layerSymbols ?? {},
      layerColors: parsed.layerColors ?? {},
    };
  } catch {
    return null;
  }
}

export function clearKmlToDwgTransfer(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(TRANSFER_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
