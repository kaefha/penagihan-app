export interface SystemTokenGuideItem {
  token: string;
  description: string;
  category: "Proyek & Kontrak" | "Lokasi (LOP)" | "BOQ & Nilai" | "Tanggal & PM";
}

export const SYSTEM_TOKEN_GUIDE: SystemTokenGuideItem[] = [
  { token: "proyek", description: "Nama pekerjaan pada Surat Pesanan (SP)", category: "Proyek & Kontrak" },
  { token: "kontrak", description: "Nomor Kontrak KHS terkait SP", category: "Proyek & Kontrak" },
  { token: "judul_kontrak", description: "Judul Kontrak KHS", category: "Proyek & Kontrak" },
  { token: "tgl_kontrak", description: "Tanggal Kontrak KHS (format Indonesia)", category: "Proyek & Kontrak" },
  { token: "no_sp", description: "Nomor Surat Pesanan (SP)", category: "Proyek & Kontrak" },
  { token: "tgl_sp", description: "Tanggal Surat Pesanan (alias tgl_spmk)", category: "Proyek & Kontrak" },
  { token: "tgl_spmk", description: "Tanggal SP / SPMK", category: "Proyek & Kontrak" },
  { token: "lokasi", description: "Nama LOP / Lapangan", category: "Lokasi (LOP)" },
  { token: "district", description: "District / Area lokasi", category: "Lokasi (LOP)" },
  { token: "regional", description: "Regional lokasi (mis. SUMBAGUT)", category: "Lokasi (LOP)" },
  { token: "region", description: "Alias Regional", category: "Lokasi (LOP)" },
  { token: "sto", description: "Kode STO", category: "Lokasi (LOP)" },
  { token: "pelaksana", description: "Nama pelaksana proyek (mis. PT. TELKOM AKSES)", category: "Lokasi (LOP)" },
  { token: "subcon", description: "Nama Subcon pelaksana", category: "Lokasi (LOP)" },
  { token: "id_ihld", description: "ID IHLD", category: "Lokasi (LOP)" },
  { token: "zrmm", description: "Kode/Nama ZRMM", category: "Lokasi (LOP)" },
  { token: "pid", description: "Kode PID", category: "Lokasi (LOP)" },
  { token: "wbs", description: "Kode WBS", category: "Lokasi (LOP)" },
  { token: "titik_catuan", description: "Titik catuan awal (dari STO / ODP awal)", category: "Lokasi (LOP)" },
  { token: "rute_survei", description: "Judul rute segmen survei (mis. ODC-TJM-FZ to MDX057)", category: "Lokasi (LOP)" },
  { token: "nilai_material", description: "Total nilai BOQ Material (format Rupiah)", category: "BOQ & Nilai" },
  { token: "nilai_jasa", description: "Total nilai BOQ Jasa (format Rupiah)", category: "BOQ & Nilai" },
  { token: "nilai_total", description: "Total nilai BOQ Aktual (Material + Jasa)", category: "BOQ & Nilai" },
  { token: "nilai_sp", description: "Nilai SP LOP tersimpan", category: "BOQ & Nilai" },
  { token: "jumlah_baris_boq", description: "Jumlah baris BOQ terstruktur", category: "BOQ & Nilai" },
  { token: "panjang_alur", description: "Estimasi panjang alur survei dari BOQ (mis. 250m)", category: "BOQ & Nilai" },
  { token: "kebutuhan_kabel", description: "Ringkasan kebutuhan kabel dari BOQ (mis. AC-OF-SM-ADSS-12D = 250m)", category: "BOQ & Nilai" },
  { token: "tanggal_hari_ini", description: "Tanggal saat dokumen digenerate", category: "Tanggal & PM" },
  { token: "tanggal_ba_lap", description: "Tanggal Berita Acara Lapangan", category: "Tanggal & PM" },
  { token: "hari_bact_text", description: "Nama hari BACT/BAUT (mis. Jum'at)", category: "Tanggal & PM" },
  { token: "tanggal_bact_text", description: "Tanggal terbilang huruf (mis. Tiga Puluh)", category: "Tanggal & PM" },
  { token: "bulan_bact_text", description: "Nama bulan huruf (mis. Oktober)", category: "Tanggal & PM" },
  { token: "tahun_bact_text", description: "Tahun terbilang huruf (mis. Dua Ribu Dua Puluh Enam)", category: "Tanggal & PM" },
  { token: "nama_pm", description: "Nama Project Manager LOP", category: "Tanggal & PM" },
  { token: "nik_pm", description: "NIK Project Manager LOP", category: "Tanggal & PM" },
  { token: "jabatan_pm", description: "Jabatan Project Manager LOP", category: "Tanggal & PM" },
];
