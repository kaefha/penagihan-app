export type VerificationStageStatus = "menunggu" | "disetujui" | "revisi";

export interface LopDocReadiness {
  survei: boolean;
  commissioning: boolean;
  ujiTerima: boolean;
  abd: boolean;
}

export interface LopGeneratedDoc {
  id: string;
  type: "BAUT" | "LACT";
  status: "DRAFT" | "FINAL";
  version: number;
  templateName: string;
  generatedAt: string;
}

export interface MasterLop {
  id: string;
  name: string;
  area: string;
  region: string;
  idIhld?: string;
  zrmm?: string;
  pmPersonelId?: string;
  sto?: string;
  pid?: string;
  wbs?: string;
  pelaksana?: string;
  suratPesananId?: string;
  subcon?: string;
  nilaiSp?: number;
  docReadiness?: LopDocReadiness;
  verifWaspang?: VerificationStageStatus;
  verifAdmin?: VerificationStageStatus;
  signers?: Record<string, string>;
  generatedDocs?: LopGeneratedDoc[];
}

export interface MasterDesignator {
  id: string;
  code: string;
  jenis: string;
  satuan: string;
  hargaSatuan: number;
  hargaMaterial?: number;
  hargaJasa?: number;
}

export interface MasterAlatKerja {
  id: string;
  name: string;
}

export interface MasterMandor {
  id: string;
  name: string;
  noKtp: string;
  noTelp: string;
  noRek: string;
}

export interface MasterMandorPrice {
  id: string;
  mandorId: string;
  designatorId: string;
  hargaSatuan: number;
}

export interface MasterKontrak {
  id: string;
  noKhs: string;
  judul: string;
  tanggal: string;
}

export interface MasterSuratPesanan {
  id: string;
  noSp: string;
  pekerjaan: string;
  kontrakId: string;
  tanggalSp: string;
}

export interface MasterPersonel {
  id: string;
  nama: string;
  nik: string;
  jabatan: string;
}

export interface MasterPenandatangan {
  id: string;
  slot: string;
  tokenKey: string;
  dipakaiDi: string[];
  defaultPersonelId: string;
}

export interface MasterSettings {
  retensiPersen: number;
  hdpeToleransiPersen: number;
  hdpeHargaPerMeter: number;
}

export interface ProgressEntry {
  id: string;
  tanggal: string;
  lopId: string;
  designatorId: string;
  jenis: string;
  volume: number;
  satuan: string;
  progressPersen: number;
  alatKerjaId: string;
  mandorId: string;
}

export interface KasbonEntry {
  id: string;
  tanggal: string;
  lopId: string;
  rincian: string;
  nilai: number;
  mandorId: string;
}

export interface HdpeUsageEntry {
  id: string;
  lopId: string;
  mandorId: string;
  hdpeDesainMeter: number;
  hdpeAktualMeter: number;
}

export interface AppDatabase {
  lops: MasterLop[];
  designators: MasterDesignator[];
  alatKerja: MasterAlatKerja[];
  mandors: MasterMandor[];
  mandorPrices: MasterMandorPrice[];
  kontraks: MasterKontrak[];
  suratPesanans: MasterSuratPesanan[];
  personels: MasterPersonel[];
  penandatangans: MasterPenandatangan[];
  settings: MasterSettings;
  progressEntries: ProgressEntry[];
  kasbonEntries: KasbonEntry[];
  hdpeUsages: HdpeUsageEntry[];
}

export interface LopUploadedAsset {
  id: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
  uploadedAt: string;
  caption?: string;
  lat?: string;
  lon?: string;
}

export interface LopOpmConfig {
  pekerjaanType: "BARU" | "EXISTING";
  kategori: "ODP" | "ODC" | "ODF";
  kapasitas: "8 Port" | "16 Port";
  jumlahOdp: number;
  odpAwal: string;
  judulKop?: string;
  pelaksana?: string;
  catatan?: string;
}

export interface LopOdpGroup {
  id: string;
  name: string;
  kategori: "ODP" | "ODC" | "ODF";
  kapasitas: string;
  utamaPhoto?: LopUploadedAsset | null;
  portPhotos: LopUploadedAsset[];
}

export interface LopBoqRow {
  id: string;
  designatorId: string;
  code: string;
  uraian: string;
  satuan: string;
  hargaMaterial: number;
  hargaJasa: number;
  drm: number;
  aktual: number;
}

export interface LopEvidentGroup {
  id: string;
  label: string;
  sequentialNumbering: boolean;
  photos: LopUploadedAsset[];
}

export interface LopProjectDetail {
  lopId: string;
  opmConfig: LopOpmConfig;
  opmGroups: LopOdpGroup[];
  evidentPekerjaan: LopUploadedAsset[];
  evidentPekerjaanTasks: LopEvidentGroup[];
  evidentPasca: LopUploadedAsset[];
  evidentPascaShowGps: boolean;
  evidentPascaGridCols: number;
  evidentPascaGridRows: number;
  evidentPascaGroups: LopEvidentGroup[];
  otdrFiles: LopUploadedAsset[];
  kmlFiles: LopUploadedAsset[];
  mancoreFiles: LopUploadedAsset[];
  boqRows: LopBoqRow[];
  boqAttachments: LopUploadedAsset[];
  formOpmFiles: LopUploadedAsset[];
  abdFiles: LopUploadedAsset[];
  ndeUtFiles: LopUploadedAsset[];
  evidentUtShowGps: boolean;
  evidentUtGridCols: number;
  evidentUtGridRows: number;
  evidentUtGroups: LopEvidentGroup[];
}

export type TemplateDocType = "ba-survei" | "bact" | "baut";

export interface TemplateManifestConfig {
  includeKop: boolean;
  includeBoq: boolean;
  includeSigners: boolean;
  includeEvidence: boolean;
  notes?: string;
}

export interface DocTemplateVersion {
  id: string;
  docType: TemplateDocType;
  version: number;
  fileName: string;
  originalName: string;
  tokens: string[];
  active: boolean;
  uploadedAt: string;
  manifest: TemplateManifestConfig;
}

export type CustomTokenScope = "ALL" | "ba-survei" | "bact" | "baut" | "bact-baut";

export interface CustomDocToken {
  id: string;
  tokenKey: string;
  value: string;
  appliesTo: CustomTokenScope;
  description?: string;
}

export interface TemplatesDatabase {
  templates: DocTemplateVersion[];
  customTokens: CustomDocToken[];
}
