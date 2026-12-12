import type {
  KontrakDocType,
  KontrakDocumentRecord,
  KontrakSectionConfig,
} from "@/types/opname";

export const KONTRAK_DOC_TITLES: Record<KontrakDocType, string> = {
  "kontrak-mandor": "KONTRAK KERJA ANTARA MITRA DAN PT. MITRA AKSES INSANI",
  "pengajuan-upah": "KONTRAK PENGAJUAN UPAH KERJA",
  "pengajuan-gudang": "KONTRAK PENGAJUAN GUDANG",
};

export const KONTRAK_PAGE_META: Record<
  KontrakDocType,
  {
    pageTitle: string;
    pageDescription: string;
    filePrefix: string;
  }
> = {
  "kontrak-mandor": {
    pageTitle: "Kontrak Pekerjaan Mandor",
    pageDescription:
      "Susun kontrak kerja mandor dengan poin A–G yang dapat diatur urutannya, ditampilkan/disembunyikan, diedit sub-poinnya, serta upload KTP mandor.",
    filePrefix: "Kontrak_Pekerjaan",
  },
  "pengajuan-upah": {
    pageTitle: "Kontrak Pengajuan Upah Mandor",
    pageDescription:
      "Susun pengajuan upah kerja mandor dengan daftar LOP, ketentuan harga designator, kebutuhan support survei, dan upload KTP mandor.",
    filePrefix: "Pengajuan_Upah",
  },
  "pengajuan-gudang": {
    pageTitle: "Kontrak Pengajuan Gudang Mandor",
    pageDescription:
      "Susun pengajuan sewa gudang & homebase mandor beserta daftar LOP, rincian biaya, detail lokasi, lampiran foto gudang, dan upload KTP mandor.",
    filePrefix: "Pengajuan_Gudang",
  },
};

function makeKontrakMandorSections(): KontrakSectionConfig[] {
  return [
    {
      id: "sec-lop",
      title: "LOP",
      enabled: true,
      kind: "lop_list",
      items: [],
    },
    {
      id: "sec-sanggup",
      title: "Mitra Kerja Sanggup:",
      enabled: true,
      kind: "numbered_list",
      items: [
        "Menyelesaikan seluruh pekerjaan yang tertulis pada LOP diatas baik secara fisik dan segala penyelesaian pending item UT (Uji Terima), sesuai spesifikasi teknis yang telah ditetapkan sehingga dapat dinyatakan diterima sepenuhnya 100% oleh PT. Telkom Indonesia Infrastruktur.",
        "Mengerjakan dan menyelesaikan pekerjaan sesuai dengan spesifikasi, apabila terdapat temuan yang tidak sesuai dengan spesifikasi tersebut, maka harus dilakukan repair atau diperbaiki sampai mendapatkan hasil yang sesuai dan diterima sepenuhnya oleh PT. Telkom Indonesia Infrastruktur.",
        "Mengerjakan dan menyelesaikan pekerjaan dengan spesifikasi kedalaman galian minimum 130 s/d 150 cm (jika kurang dari kedalaman tersebut, maka bersedia untuk dibongkar dan nilai pekerjaannya akan dihitung proporsional = kedalaman aktual / spesifikasi designator x harga satuan), serta menutup kembali bekas galian rojok atau open tidak boleh lebih dari 1 hari (galian yang dibuka harus ditutup pada hari yang sama).",
        "Tidak boleh ada kasus commcase hutang piutang di lokasi oleh mandor/anggotanya yang menyebabkan ketidaknyamanan dalam bekerja dan adanya komplain ke PT. Mitra Akses Insani.",
        "Mandor harus selalu ada di lokasi untuk menjaga ketertiban dan kedisiplinan anggotanya, terutama terkait kasbon tenaga, serta memastikan tidak ada anggota yang pulang sebelum selesai/tuntas pekerjaan. Jika terdapat teguran hal teknis dari supervisor PT. Mitra Akses Insani maka mandor harus mengendalikan anggotanya untuk patuh terhadap spesifikasi dan aturan PT. Telkom Indonesia Infrastruktur dan PT. Mitra Akses Insani, dan jika sampai ada tenaga yang pulang karena kasus indispliner maka mandor wajib mengganti personil baru sesuai jumlah anggota yang pulang tanpa melibatkan PT. Mitra Akses Insani (tanpa support kasbon PT. Mitra Akses Insani).",
        "Mematuhi prosedur PT. Mitra Akses Insani terkait perhitungan batas pengajuan kasbon, yakni nilai total pekerjaan (proporsional berdasarkan kondisi aktual) yang sudah diretensi terlebih dahulu 10% dikurangi total pengambilan Kasbon sementara.",
        "Retensi 5% terhadap total nilai pekerjaan sampai dengan 3 bulan setelah Uji Terima dinyatakan lolos untuk antisipasi kekurangan hasil Uji Terima serta komplain dari PU atau Desa/Masyarakat karena tanah turun akibat hujan dan lain-lain.",
        "PT. Mitra Akses Insani berhak memutuskan pekerjaan secara sepihak, jika mandor dinilai tidak mampu memenuhi kriteria teknis maupun non teknis dan tidak dapat berkomunikasi dengan baik dengan arahan personil PT. Mitra Akses Insani di lapangan maupun arahan management office Jakarta.",
        "Ikut bertanggung jawab terhadap Evidence (Foto & Video) Pelaksanaan yang dilengkapi dengan koordinat, karena penghitungan Kasbon Mandor berbanding lurus dengan ketersediaan Evidence (Foto & Video) dan Volume Pekerjaan.",
        "Evidence yang dilampirkan setiap material & jenis designator yang sudah terpasang maupun terimplementasi harus sejumlah dengan volume yang terpasang & terimplementasi. Jika ditemukan kekurangan evidence menjadi tanggung jawab MANDOR.",
      ],
    },
    {
      id: "sec-material",
      title: "Ketentuan Terkait Pengambilan Material Kerja",
      enabled: true,
      kind: "numbered_list",
      items: [
        "MANDOR berkewajiban mengambil material kerja dari gudang untuk melaksanakan pekerjaan.",
        "MATERIAL yang diambil hanya secukupnya, sesuai dengan LOP yang hendak dilaksanakan/akan dikerjakan. Jika pada nantinya terdapat MATERIAL yang tersisa, yang diakibatkan pengambilan yang tidak sesuai RFC atau berlebih, maka segala bentuk pengembalian biaya akan ditanggung oleh pihak MANDOR.",
        "Pihak PT. Mitra Akses Insani bertanggung jawab dalam menyiapkan RFC, tiket pengambilan material, administrasi lainnya yang berkenaan dengan pengambilan material, sampai dengan memastikan material bisa naik ke mobil mandor. Akan ada 1 perwakilan dari PT Mitra Akses Insani yang selalu mendampingi pengambilan material ini untuk memastikan bahwa material yang diambil sesuai dengan RFC yang diberikan.",
      ],
    },
    {
      id: "sec-harga",
      title: "Ketentuan Harga Designator & Pelaksanaan Pekerjaan",
      enabled: true,
      kind: "designator_table",
      adjustmentPercent: 70,
      items: [
        "Dengan adanya skema percepatan PT MAI melakukan skema 30:70 sebagai dasar perhitungan.",
        "PARA PIHAK sepakat menerapkan sistem pembagian nilai pekerjaan sebesar 30% (tiga puluh persen) untuk PIHAK PERTAMA dan 70% (tujuh puluh persen) untuk PIHAK KEDUA.",
        "Dasar perhitungan persentase 30:70 adalah Nilai BOQ/SPK Bersih (Dasar Pengenaan Pajak / sebelum PPN) yang telah diverifikasi dan disetujui oleh Pemberi Kerja (Owner/Main Contractor) berdasarkan hasil opname lapangan (BAPP/BAST). PIHAK PERTAMA bertanggung jawab atas semua pekerjaan sampai dengan Valins & Go Live. Nilai Pekerjaan akan dibayarkan 95% dengan retensi 5% yang akan dibayarkan setelah Uji Terima dengan catatan tidak ada punchlist saat Uji Terima.",
        "Biaya Survei sudah termasuk ke dalam persentase 70:30.",
      ],
      designatorRows: [
        { id: "des-1", designator: "AC-OF-SM-12D", satuan: "meter", hargaTif: 4000, hargaMandor: 2800 },
        { id: "des-2", designator: "AC-OF-SM-24D", satuan: "meter", hargaTif: 4000, hargaMandor: 2800 },
        { id: "des-3", designator: "PU-S7.0-400NM", satuan: "Unit", hargaTif: 200000, hargaMandor: 140000 },
        { id: "des-4", designator: "BC-TR-0.4", satuan: "meter", hargaTif: 15000, hargaMandor: 10500 },
        { id: "des-5", designator: "ODP Solid-PB-8 AS", satuan: "Bh", hargaTif: 150000, hargaMandor: 105000 },
      ],
    },
    {
      id: "sec-pelunasan",
      title: "PERMINTAAN PELUNASAN BIAYA SURVEI & IMPLEMENTASI",
      enabled: true,
      kind: "text_block",
      items: [
        "Permintaan pelunasan uang pekerjaan dapat diambil dan dibayarkan diawal 95% dengan justifikasi deliverable evidence/dokumentasi pekerjaan sesuai kebutuhan tim PT. Mitra Akses Insani, dan dapat dibuktikan dokumen-dokumennya yang telah dikonfirmasikan melalui Project Manager PT Mitra Akses Insani di area LOP terkait.",
      ],
    },
    {
      id: "sec-pendukung",
      title: "KESEPAKATAN PENDUKUNG MANDOR",
      enabled: true,
      kind: "numbered_list",
      items: [
        "Mobilisasi transport pekerja di lapangan + BBM tanggung jawab Mandor.",
        "Pengamanan, sosialisasi warga, pemuda/preman, Commcase tanggung jawab PT Mitra Akses Insani.",
        "Mess Pekerja: 1/2 Mandor + 1/2 PT Mitra Akses Insani apabila memang wajib sangat dibutuhkan Mess.",
        "Perizinan Desa (apabila ada biaya terkait commcase akan diselesaikan oleh PT Mitra Akses Insani dengan BA sesuai ketentuan yang berlaku saat ini, Photo KTP yang berkeberatan, Kwitansi yang ditandatangani yang bersangkutan di atas Materai 10.000, serta eviden penyerahan uang kepada yang bersangkutan).",
        "Delivery material tanggung jawab PT Mitra Akses Insani atau diberikan support BBM untuk mandor mengambil material di gudang PT MAI apabila kondisi gudang cukup jauh dari lokasi kerja.",
        "Apabila kondisi pekerjaan cukup banyak di lokasi yang diberikan, maka dibutuhkan gudang untuk penempatan Material yang akan ditanggung PT Mitra Akses Insani jika bisa sekalian ada tempat yang dipakai untuk tim progres pengerjaan serta tim pengawas PT Mitra Akses Insani.",
      ],
    },
    {
      id: "sec-waktu",
      title: "Waktu Pelaksanaan Pekerjaan:",
      enabled: true,
      kind: "alpha_list",
      items: [
        "Mandor sanggup mendatangkan pekerja on site di lokasi Kerja, selambat-lambatnya tanggal ...",
        "Mandor sanggup menyelesaikan Pekerjaan Fisik dan Sipil tersebut selambat-lambatnya tanggal ...",
      ],
    },
  ];
}

function makePengajuanUpahSections(): KontrakSectionConfig[] {
  return [
    {
      id: "sec-lop",
      title: "LOP",
      enabled: true,
      kind: "lop_list",
      items: [],
    },
    {
      id: "sec-upah-designator",
      title: "Ketentuan Harga Designator dan Pengambilan Material Kerja",
      enabled: true,
      kind: "upah_designator_list",
      items: [
        "AC-OF-SM-ADSS-12D, AC-OF-SM-ADSS-24D Pengadaan dan Pemasangan Kabel Udara Fiber Optik All Dielectric Self Supporting Cable (ADSS) Single Mode 12 & 24 Core G.652.D = Rp 2.500/meter",
        "PU-S7.0-140, Pengadaan dan pemasangan tiang besi 7 meter 3 segmen, berikut dengan pengecatan dan pengecoran = Rp 150.000/batang",
        "PU-S7.0-400NM, Pengadaan dan Pemasangan Tiang Besi Telekomunikasi 7 Meter dengan 2 Segmen untuk Kabel Distribusi beserta pengecatan & pengecoran = Rp 140.000/batang",
        "BC-TR-0.4, Pekerjaan galian, pengurugan kembali dan perbaikan kembali, pengisian pasir, warning tape dan tanda rute kabel serta tempat sambung kedalaman 0.4 meter = Rp 13.000/meter",
        "PU-AS-Existing, PU-AS-HL, PU-AS-SC Pemasangan Aksesoris Tiang Helical Performed Grip untuk Kabel ADSS, Suspension Clamp Corong untuk Kabel ADSS = Rp 3.000/pcs",
      ],
      outroParagraph:
        "Dan pekerjaan tambahan lainnya akan diajukan setelah survei. Selanjutnya saya sebagai MANDOR yang bertanggung jawab atas pekerjaan tersebut memohon izin untuk melakukan survei lapangan.",
    },
    {
      id: "sec-support-survei",
      title: "Kebutuhan Support Survei",
      enabled: true,
      kind: "support_cost_table",
      items: [],
      supportRows: [{ id: "sup-1", uraian: "Biaya survei LOP", nilai: 600000 }],
    },
  ];
}

function makePengajuanGudangSections(): KontrakSectionConfig[] {
  return [
    {
      id: "sec-lop",
      title: "LOP",
      enabled: true,
      kind: "lop_list",
      items: [],
      outroParagraph:
        "Untuk mendukung pekerjaan poin LOP diatas, saya sebagai MANDOR mengajukan biaya kebutuhan gudang dan homebase sebagai pendukung pekerjaan tersebut dengan detil dibawah:",
    },
    {
      id: "sec-support-gudang",
      title: "Kebutuhan Support Gudang",
      enabled: true,
      kind: "support_cost_table",
      items: [],
      supportRows: [{ id: "gd-1", uraian: "Biaya Sewa Gudang (2 bulan)", nilai: 2000000 }],
    },
    {
      id: "sec-detil-gudang",
      title: "Detil Gudang",
      enabled: true,
      kind: "gudang_detail",
      items: [],
      gudangDetail: {
        alamat: "",
        googleMapsUrl: "",
        fotoNote: "Di halaman berikutnya",
        photoPaths: [],
      },
    },
  ];
}

export function createDefaultKontrakDocument(
  docType: KontrakDocType,
  id?: string
): KontrakDocumentRecord {
  const now = new Date().toISOString();
  const todayFormatted = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const closingByType: Record<KontrakDocType, string> = {
    "kontrak-mandor":
      "Demikian Surat Kontrak Pekerjaan ini dibuat untuk dapat dipergunakan sebagaimana mestinya.",
    "pengajuan-upah":
      "Demikian Surat Pengajuan Upah Pekerjaan ini dibuat untuk dapat dipergunakan sebagaimana mestinya.",
    "pengajuan-gudang":
      "Demikian Surat Pengajuan Gudang ini dibuat untuk dapat dipergunakan sebagaimana mestinya.",
  };

  const signersByType: Record<KontrakDocType, KontrakDocumentRecord["signers"]> = {
    "kontrak-mandor": [
      { header: "PT Mitra Akses Insani", name: "NABILAH NISRINA", role: "DIREKTUR PT MAI" },
      { header: "", name: "HARUN PARINDURI", role: "PROJECT MANAGER PT MAI" },
      { header: "Penerima Tugas", name: "", role: "MANDOR" },
    ],
    "pengajuan-upah": [
      { header: "", name: "HARUN PARINDURI", role: "PROJECT MANAGER PT MAI" },
      { header: "Penerima Tugas", name: "", role: "MANDOR" },
    ],
    "pengajuan-gudang": [
      { header: "", name: "HARUN PARINDURI", role: "PROJECT MANAGER PT MAI" },
      { header: "Penerima Tugas", name: "", role: "MANDOR" },
    ],
  };

  const sections =
    docType === "kontrak-mandor"
      ? makeKontrakMandorSections()
      : docType === "pengajuan-upah"
        ? makePengajuanUpahSections()
        : makePengajuanGudangSections();

  return {
    id: id ?? `kdoc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    docType,
    title: `${KONTRAK_PAGE_META[docType].pageTitle} Baru`,
    mandorId: "",
    mandorName: "",
    mandorKtp: "",
    mandorTelpEmail: "",
    mandorRek: "",
    mandorAlamat: "",
    ktpImagePath: "",
    introText:
      "Dalam hal ini, telah bersama-sama menyepakati ketentuan yang berlaku untuk pekerjaan instalasi.",
    closingText: closingByType[docType],
    placeAndDate: `Jakarta, ${todayFormatted}`,
    signers: signersByType[docType],
    sections,
    createdAt: now,
    updatedAt: now,
  };
}
