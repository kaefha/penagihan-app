import type {
  LopDocReadiness,
  LopEvidentGroup,
  VerificationStageStatus,
} from "@/types/opname";

export const DEFAULT_EVIDENT_PEKERJAAN_TASK_LABELS = [
  "Delivery material",
  "Instalasi Tiang",
  "Galian",
  "Instalasi Kabel",
  "Instalasi ODC/ODP/FTM (Terminasi)",
] as const;

export function createDefaultEvidentPekerjaanTasks(): LopEvidentGroup[] {
  return DEFAULT_EVIDENT_PEKERJAAN_TASK_LABELS.map((label, idx) => ({
    id: `pekerjaan-task-${idx + 1}`,
    label,
    sequentialNumbering: true,
    photos: [],
  }));
}

export const DOC_READINESS_ITEMS: { key: keyof LopDocReadiness; label: string }[] = [
  { key: "survei", label: "BA Survei" },
  { key: "commissioning", label: "BA Commissioning Test" },
  { key: "ujiTerima", label: "BA Uji Terima" },
  { key: "abd", label: "ABD / BOQ" },
];

export const VERIFICATION_LABELS: Record<VerificationStageStatus, string> = {
  menunggu: "Menunggu",
  disetujui: "Disetujui",
  revisi: "Revisi",
};

export function countDocReadiness(doc?: LopDocReadiness): number {
  if (!doc) return 0;
  return Number(Boolean(doc.survei)) +
    Number(Boolean(doc.commissioning)) +
    Number(Boolean(doc.ujiTerima)) +
    Number(Boolean(doc.abd));
}

export function getVerificationBadgeClass(status?: VerificationStageStatus): string {
  if (status === "disetujui") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300";
  }
  if (status === "revisi") {
    return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300";
  }
  return "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300";
}
