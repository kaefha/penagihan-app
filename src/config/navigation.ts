import type { LucideIcon } from "lucide-react";
import {
  Calculator,
  ClipboardCheck,
  Database,
  FileCode2,
  FileSignature,
  FileText,
  LayoutDashboard,
  Map,
  MapPin,
  Settings,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

export interface NavSubItem {
  title: string;
  href: string;
}

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  description: string;
  children?: NavSubItem[];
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
      {
        title: "LOP",
        href: "/lop",
        icon: MapPin,
        description: "Manajemen lokasi proyek, kesiapan dokumen, dan verifikasi 2-tahap.",
      },
    ],
  },
  {
    label: "Mandor",
    items: [
      {
        title: "Opname Mandor",
        href: "/opname-mandor/status",
        icon: Calculator,
        description: "Status LOP mandor, input progress pekerjaan, dan kasbon mandor.",
        children: [
          { title: "Status LOP-LOP Mandor", href: "/opname-mandor/status" },
          { title: "Input Progress Mandor", href: "/opname-mandor/progress" },
          { title: "Input Kasbon Mandor", href: "/opname-mandor/kasbon" },
        ],
      },
      {
        title: "Kontrak",
        href: "/kontrak/pekerjaan-mandor",
        icon: FileSignature,
        description: "Draft kontrak pekerjaan mandor, pengajuan upah, dan pengajuan gudang.",
        children: [
          { title: "Pekerjaan Mandor", href: "/kontrak/pekerjaan-mandor" },
          { title: "Pengajuan Upah", href: "/kontrak/pengajuan-upah" },
          { title: "Pengajuan Gudang", href: "/kontrak/pengajuan-gudang" },
        ],
      },
    ],
  },
  {
    label: "Dokumen",
    items: [
      {
        title: "Status BA",
        href: "/dokumen/status",
        icon: ClipboardCheck,
        description: "Ringkasan status kesiapan BA Survei, BA Commissioning Test, dan BA Uji Terima.",
      },
      {
        title: "Berita Acara",
        href: "/dokumen/berita-acara/ba-survei",
        icon: FileText,
        description: "Pratinjau dan ekspor dokumen Berita Acara per jenis BA.",
        children: [
          { title: "BA Survei", href: "/dokumen/berita-acara/ba-survei" },
          { title: "BA Commissioning Test", href: "/dokumen/berita-acara/bact" },
          { title: "BA Uji Terima", href: "/dokumen/berita-acara/baut" },
        ],
      },
      {
        title: "Perizinan",
        href: "/dokumen/perizinan/pu",
        icon: ShieldCheck,
        description: "Kelola dokumen perizinan proyek untuk instansi PU dan Desa.",
        children: [
          { title: "Perizinan PU", href: "/dokumen/perizinan/pu" },
          { title: "Stripmap PU", href: "/dokumen/perizinan/stritmappu" },
          { title: "Perizinan Desa", href: "/dokumen/perizinan/desa" },
        ],
      },
    ],
  },
  {
    label: "Tools & Data",
    items: [
      {
        title: "Manajemen Template",
        href: "/templates",
        icon: FileCode2,
        description: "Kelola versi template Word (.docx), atur manifest, dan tambah token kustom.",
      },
      {
        title: "KML & DWG Tools",
        href: "/tools/kml-dwg",
        icon: Map,
        description: "Konversi KML ↔ DWG dan generator titik & span rute.",
        children: [
          { title: "KML / KMZ → DWG", href: "/tools/kml-dwg/kml-to-dwg" },
          { title: "DWG / DXF → KML", href: "/tools/kml-dwg/read-dwg" },
          { title: "Generator Titik & Span", href: "/tools/kml-dwg/span-generator" },
        ],
      },
      {
        title: "Kalkulator Kenaikan",
        href: "/tools/kenaikan-rab",
        icon: TrendingUp,
        description: "Hitung persentase & nominal kenaikan RAB (MBB/FBB), salin format laporan, dan simpan log.",
      },
      {
        title: "Master Data",
        href: "/master-data/lop",
        icon: Database,
        description: "Kelola LOP, designator, alat kerja, mandor, kontrak, surat pesanan, personel, dan penandatangan.",
        children: [
          { title: "LOP", href: "/master-data/lop" },
          { title: "District", href: "/master-data/district" },
          { title: "STO", href: "/master-data/sto" },
          { title: "Designator", href: "/master-data/designator" },
          { title: "Alat Kerja", href: "/master-data/alat-kerja" },
          { title: "Mandor", href: "/master-data/mandor" },
          { title: "Bank", href: "/master-data/bank" },
          { title: "Pelaksana", href: "/master-data/pelaksana" },
          { title: "Tipe Order", href: "/master-data/tipe-order" },
          { title: "PT (FBB)", href: "/master-data/pt" },
          { title: "Tematik (MBB)", href: "/master-data/tematik" },
          { title: "Milestone Tower", href: "/master-data/milestone-tower" },
          { title: "Kategori Tower", href: "/master-data/kategori-tower" },
          { title: "Kontrak", href: "/master-data/kontrak" },
          { title: "Surat Pesanan", href: "/master-data/surat-pesanan" },
          { title: "Personel", href: "/master-data/personel" },
          { title: "Penandatangan", href: "/master-data/penandatangan" },
          { title: "Retensi & HDPE", href: "/master-data/pengaturan" },
          { title: "Project / Workspace", href: "/master-data/projects" },
          { title: "User", href: "/master-data/users" },
        ],
      },
      {
        title: "Pengaturan",
        href: "/settings",
        icon: Settings,
        description: "Atur mode tampilan dan tema warna aplikasi.",
      },
    ],
  },
];

export function isNavHrefActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

export function findNavByPath(pathname: string): { group: string; item: NavItem; subTitle?: string } | null {
  for (const group of NAV_GROUPS) {
    for (const item of group.items) {
      if (isNavHrefActive(pathname, item.href) && !item.children) {
        return { group: group.label, item };
      }
      if (item.children) {
        const sub = item.children.find((c) => isNavHrefActive(pathname, c.href));
        if (sub) {
          return { group: group.label, item, subTitle: sub.title };
        }
        if (isNavHrefActive(pathname, item.href)) {
          return { group: group.label, item };
        }
      }
    }
  }
  return null;
}
