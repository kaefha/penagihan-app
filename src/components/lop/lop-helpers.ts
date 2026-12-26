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

export interface LopMilestoneGroup {
  value: string;
  label: string;
  subOptions: readonly string[];
}

export const LOP_MILESTONE_GROUPS: readonly LopMilestoneGroup[] = [
  {
    value: "0. Drop",
    label: "0. Drop",
    subOptions: [
      "0.1 Overbudget",
      "0.2 Cancel DWS",
      "0.3 Cancel TSEL",
      "0.4 FO Eksisting",
      "0.5 Double Order",
      "0.6 Gagal Izin Desa/Lurah",
      "0.6 Gagal Izin Private Area",
      "0.7 Gagal Izin PU Nas",
      "0.8 Gagal Izin PU Prov",
      "0.9 Gagal Izin PU Kot",
      "0.10 Gagal Izin Pemilik Lahan/Warga",
      "0.11 Gagal Izin LSM",
      "0.12 Unavailable FO",
      "0.13 Material Not Ready",
    ],
  },
  {
    value: "1. Penunjukan Subkon",
    label: "1. Penunjukan Subkon",
    subOptions: ["1.1 Penunjukan Subkon"],
  },
  {
    value: "2. Aanwijzing",
    label: "2. Aanwijzing",
    subOptions: [
      "2.1 Penjadwalan Aanwijzing",
      "2.2 Ongoing Aanwijzing",
      "2.3 Pembuatan BoQ Aanwijzing",
      "2.4 Review Hasil Aanwijzing",
      "2.5 Redesign",
      "2.6 Kendala Catuan Butuh QE",
      "2.7 OLT/Mini OLT Penuh",
      "2.8 Site Not Ready",
    ],
  },
  {
    value: "3. Perizinan",
    label: "3. Perizinan",
    subOptions: [
      "3.1 Desa/Lurah",
      "3.2 LSM",
      "3.3 Private Area",
      "3.4 PU Nas",
      "3.5 PU Prov",
      "3.6 PU Kot",
      "3.7 PU Kab",
      "3.8 Pemilik Lahan",
      "3.9 TP - Pemilik Lahan/Warga",
    ],
  },
  {
    value: "4. Matdel",
    label: "4. Matdel",
    subOptions: [
      "4.1 Pengiriman WH ke Site",
      "4.2 Pengiriman Pabrik ke WH",
      "4.3 Transfer antar Gudang (TAG)",
      "4.4 Material Onsite",
      "4.5 Material Not Ready",
      "4.6 Menunggu Manpower",
    ],
  },
  {
    value: "5. Instalasi",
    label: "5. Instalasi",
    subOptions: [
      "5.1 Proses Gali/Rojok",
      "5.2 Proses Tanam Tiang/Penarikan Kabel",
      "5.3 Proses Terminasi Catuan/Pemasangan OTB & ONT",
    ],
  },
  {
    value: "6. RFS",
    label: "6. RFS",
    subOptions: ["6.1 RFS"],
  },
];

export const LOP_KENDALA_OPTIONS: readonly string[] = [
  "Commcase Warga",
  "Commcase TP-Pemilik Lahan",
  "Commcase LSM",
  "Redaman Tinggi",
  "Catuan Butuh QE",
  "Site Not Ready",
  "Site Dismantle",
  "Operasional Subkon",
  "Daerah Bencana",
  "Cuaca Buruk",
  "OLT/MOLT Full",
  "Material Not Ready",
];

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
