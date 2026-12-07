import type { LucideIcon } from "lucide-react";
import {
  ClipboardCheck,
  Database,
  FileCheck2,
  FileSignature,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Map,
  Warehouse,
} from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Utama",
    items: [
      {
        title: "Dashboard",
        href: "/",
        icon: LayoutDashboard,
        description: "Ringkasan aplikasi penagihan dan akses cepat modul.",
      },
    ],
  },
  {
    label: "Berita Acara",
    items: [
      {
        title: "BA Survei",
        href: "/berita-acara/survei",
        icon: FileText,
        description: "Pembuatan dokumen Berita Acara Survei (DOCX & PDF).",
      },
      {
        title: "BA Commissioning Test",
        href: "/berita-acara/commissioning-test",
        icon: ClipboardCheck,
        description: "Pembuatan dokumen Berita Acara Commissioning Test.",
      },
      {
        title: "BA Uji Terima",
        href: "/berita-acara/uji-terima",
        icon: FileCheck2,
        description: "Pembuatan dokumen Berita Acara Uji Terima.",
      },
    ],
  },
  {
    label: "Draft Kontrak",
    items: [
      {
        title: "Kontrak Pekerjaan Mandor",
        href: "/kontrak/pekerjaan-mandor",
        icon: FileSignature,
        description: "Draft kontrak pekerjaan antara Mitra dan perusahaan.",
      },
      {
        title: "Kontrak Pengajuan Upah",
        href: "/kontrak/pengajuan-upah",
        icon: FileSpreadsheet,
        description: "Draft kontrak pengajuan upah kerja mandor.",
      },
      {
        title: "Kontrak Pengajuan Gudang",
        href: "/kontrak/pengajuan-gudang",
        icon: Warehouse,
        description: "Draft kontrak pengajuan gudang mandor.",
      },
    ],
  },
  {
    label: "Tools & Data",
    items: [
      {
        title: "KML & DWG Tools",
        href: "/tools/kml-dwg",
        icon: Map,
        description: "Baca file .kml / .dwg dan konversi .kml ke .dwg.",
      },
      {
        title: "Master Data",
        href: "/master-data",
        icon: Database,
        description: "Kelola data mandor, proyek, dan referensi pekerjaan.",
      },
    ],
  },
];

export function findNavByPath(pathname: string): { group: string; item: NavItem } | null {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (item.href === pathname) {
        return { group: group.label, item };
      }
    }
  }
  return null;
}
