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

export type OpnameMandorScheme = "normal" | "70_30";

export interface LopMandorSchemeEntry {
  id: string;
  workspaceId?: string;
  lopId: string;
  mandorId: string;
  scheme: OpnameMandorScheme;
}

export interface LopDateChangeLog {
  id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  changedBy: string;
  changedAt: string;
}

export interface LopDetailProgress {
  targetAanwijzing?: string;
  permitSite?: "OK" | "NOK" | "";
  keteranganDetil?: string;
}

export interface MasterLop {
  id: string;
  workspaceId?: string;
  name: string;
  area: string;
  region: string;
  idIhld?: string;
  zrmm?: string;
  pmPersonelId?: string;
  districtId?: string;
  stoId?: string;
  sto?: string;
  pid?: string;
  wbs?: string;
  site?: string;
  namaSite?: string;
  tematik?: string;
  batch?: string;
  tanggalWo?: string;
  jarakAwal?: string;
  catuanAwal?: string;
  catuanFo?: string;
  tipeOrderId?: string;
  nimOrder?: string;
  ptTypeId?: string;
  tematikId?: string;
  milestoneTowerId?: string;
  kategoriTowerId?: string;
  milestoneMain?: string;
  milestoneSub?: string;
  statusUpdatedAt?: string;
  subStatusUpdatedAt?: string;
  planGoLive?: string;
  realGoLive?: string;
  keterangan?: string;
  portPlan?: string;
  portReal?: string;
  planK12?: string;
  planK24?: string;
  planK48?: string;
  targetDate?: string;
  targetDateLogs?: LopDateChangeLog[];
  rfsDate?: string;
  rfsDateLogs?: LopDateChangeLog[];
  detailProgress?: LopDetailProgress;
  kendalaList?: string[];
  pelaksanaId?: string;
  pelaksana?: string;
  kontrakId?: string;
  suratPesananId?: string;
  mandorId?: string;
  subcon?: string;
  opnameScheme?: OpnameMandorScheme;
  nilaiSp?: number;
  docReadiness?: LopDocReadiness;
  verifWaspang?: VerificationStageStatus;
  verifAdmin?: VerificationStageStatus;
  signers?: Record<string, string>;
  generatedDocs?: LopGeneratedDoc[];
  /** Daftar jenis dokumen yang sudah ditambahkan (dibutuhkan) untuk LOP ini. */
  activeDocs?: TemplateDocType[];
}

export interface MasterDesignator {
  id: string;
  kontrakId?: string;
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
  workspaceId?: string;
  name: string;
  noKtp: string;
  noTelp: string;
  bankId?: string;
  bankName?: string;
  noRek: string;
}

export interface MasterBank {
  id: string;
  code: string;
  name: string;
  color?: string;
  logoUrl?: string;
  keterangan?: string;
}

export interface MasterMandorPrice {
  id: string;
  workspaceId?: string;
  mandorId: string;
  designatorId: string;
  hargaSatuan: number;
}

export interface MasterDistrict {
  id: string;
  name: string;
  region: string;
}

export interface MasterSto {
  id: string;
  code: string;
  name: string;
  districtId?: string;
}

export interface MasterPelaksana {
  id: string;
  name: string;
  keterangan?: string;
}

export interface MasterTipeOrder {
  id: string;
  workspaceId?: string;
  name: string;
  keterangan?: string;
}

export interface MasterPtType {
  id: string;
  workspaceId?: string;
  name: string;
  keterangan?: string;
}

export interface MasterTematik {
  id: string;
  workspaceId?: string;
  name: string;
  keterangan?: string;
}

export interface MasterMilestoneTower {
  id: string;
  workspaceId?: string;
  name: string;
  keterangan?: string;
}

export interface MasterKategoriTower {
  id: string;
  workspaceId?: string;
  name: string;
  keterangan?: string;
}

export interface MasterKontrak {
  id: string;
  workspaceId?: string;
  noKhs: string;
  judul: string;
  tanggal: string;
}

export interface MasterSuratPesanan {
  id: string;
  workspaceId?: string;
  noSp: string;
  pekerjaan: string;
  kontrakId: string;
  tanggalSp: string;
}

export interface MasterPersonel {
  id: string;
  workspaceId?: string;
  nama: string;
  nik: string;
  jabatan: string;
}

export interface MasterPenandatangan {
  id: string;
  workspaceId?: string;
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
  workspaceId?: string;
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
  workspaceId?: string;
  tanggal: string;
  lopId: string;
  rincian: string;
  nilai: number;
  mandorId: string;
}

export interface HdpeUsageEntry {
  id: string;
  workspaceId?: string;
  lopId: string;
  mandorId: string;
  hdpeDesainMeter: number;
  hdpeAktualMeter: number;
}

export interface StripmapStation {
  id: string;
  km: string;
  jarakInstalasiL: string;
  drainaseL: string;
  bahuJalanL: string;
  aspal: string;
  bahuJalanR: string;
  drainaseR: string;
  jarakInstalasiR: string;
  fotoPath?: string;
  catatan: string;
}

export interface StripmapDocumentRecord {
  id: string;
  workspaceId?: string;
  title: string;
  noRuasJalan: string;
  namaRuasJalan: string;
  kabupatenKota: string;
  lokasiSurvey: string;
  pekerjaan: string;
  tanggal: string;
  koordinat: string;
  signerTitle: string;
  signerName: string;
  signerRole: string;
  signerSignaturePath?: string;
  stations: StripmapStation[];
  createdAt: string;
  updatedAt: string;
}

export interface AppDatabase {
  lops: MasterLop[];
  districts: MasterDistrict[];
  stos: MasterSto[];
  pelaksanas: MasterPelaksana[];
  tipeOrders?: MasterTipeOrder[];
  ptTypes?: MasterPtType[];
  tematiks?: MasterTematik[];
  milestoneTowers?: MasterMilestoneTower[];
  kategoriTowers?: MasterKategoriTower[];
  designators: MasterDesignator[];
  alatKerja: MasterAlatKerja[];
  mandors: MasterMandor[];
  banks?: MasterBank[];
  mandorPrices: MasterMandorPrice[];
  kontraks: MasterKontrak[];
  suratPesanans: MasterSuratPesanan[];
  personels: MasterPersonel[];
  penandatangans: MasterPenandatangan[];
  settings: MasterSettings;
  progressEntries: ProgressEntry[];
  kasbonEntries: KasbonEntry[];
  hdpeUsages: HdpeUsageEntry[];
  lopMandorSchemes?: LopMandorSchemeEntry[];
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

export interface LopOpmExtraField {
  id: string;
  label: string;
  value: string;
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
  headerMode?: "tif" | "custom";
  headerProyek?: string;
  headerKontrak?: string;
  headerNoSp?: string;
  headerDistrict?: string;
  headerLokasi?: string;
  headerExtraFields?: LopOpmExtraField[];
  headerCustomRows?: LopOpmExtraField[];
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

export interface LopEvidenceHeaderConfig {
  mode: "tif" | "custom";
  customRows: LopOpmExtraField[];
  extraFields: LopOpmExtraField[];
}

export interface LopSectionEvidenceHeaderConfig extends LopEvidenceHeaderConfig {
  useInfoEvidence: boolean;
}

export interface LopCommcaseItem {
  id: string;
  judul: string;
  nominal: number;
  tanggalPenyerahan?: string;
  penanggungJawab?: string;
  catatan: string;
  evidences: LopUploadedAsset[];
}

export type LopAanwijzingType = "FBB" | "MBB";

export type LopTimelineStatus = "todo" | "in_progress" | "review" | "done";
export type LopTimelinePriority = "low" | "medium" | "high" | "critical";

export interface LopTimelineTask {
  id: string;
  parentId?: string | null;
  nextTaskIds?: string[];
  title: string;
  phase: string;
  status: LopTimelineStatus;
  priority: LopTimelinePriority;
  assignee: string;
  startDate: string;
  endDate: string;
  progress: number;
  isMilestone?: boolean;
  notes?: string;
}

export interface LopBoqSummaryConfig {
  type: LopAanwijzingType;
  portPlan?: number;
  portAanwijzing?: number;
}

export interface LopProjectDetail {
  lopId: string;
  infoEvidenceHeader?: LopEvidenceHeaderConfig;
  evidenceSectionHeaders?: Record<string, LopSectionEvidenceHeaderConfig>;
  commcaseItems?: LopCommcaseItem[];
  timelineTasks?: LopTimelineTask[];
  boqSummaryConfig?: LopBoqSummaryConfig;
  opmConfig: LopOpmConfig;
  opmGroups: LopOdpGroup[];
  evidentPekerjaan: LopUploadedAsset[];
  evidentPekerjaanTasks: LopEvidentGroup[];
  evidentPasca: LopUploadedAsset[];
  evidentPascaShowGps: boolean;
  evidentPascaGridCols: number;
  evidentPascaGridRows: number;
  evidentPascaGroups: LopEvidentGroup[];
  surveiLingkunganFiles: LopUploadedAsset[];
  surveiTiangExistingFiles?: LopUploadedAsset[];
  surveiOdpFiles?: LopUploadedAsset[];
  surveiTowerFiles?: LopUploadedAsset[];
  surveiOdcFiles?: LopUploadedAsset[];
  surveiCatuanFiles?: LopUploadedAsset[];
  surveiShareToken?: string;
  otdrFiles: LopUploadedAsset[];
  kmlFiles: LopUploadedAsset[];
  kmlPlanFiles?: LopUploadedAsset[];
  mancoreFiles: LopUploadedAsset[];
  boqKontrakId?: string;
  boqRows: LopBoqRow[];
  boqAttachments: LopUploadedAsset[];
  formOpmFiles: LopUploadedAsset[];
  abdFiles: LopUploadedAsset[];
  ndeUtFiles: LopUploadedAsset[];
  evidentUtShowGps: boolean;
  evidentUtGridCols: number;
  evidentUtGridRows: number;
  evidentUtGroups: LopEvidentGroup[];
  tokenOverrides?: Record<string, string>;
}

export type KontrakDocType =
  | "kontrak-mandor"
  | "pengajuan-upah"
  | "pengajuan-gudang";

export type TemplateDocType =
  | "ba-survei"
  | "bact"
  | "baut"
  | "perizinan-pu"
  | "perizinan-desa"
  | "stripmap-pu"
  | KontrakDocType;

export type KontrakSectionKind =
  | "lop_list"
  | "numbered_list"
  | "alpha_list"
  | "designator_table"
  | "upah_designator_list"
  | "support_cost_table"
  | "gudang_detail"
  | "text_block";

export interface KontrakDesignatorRow {
  id: string;
  designator: string;
  satuan: string;
  hargaTif: number;
  hargaMandor: number;
}

export interface KontrakSupportCostRow {
  id: string;
  uraian: string;
  nilai: number;
}

export interface KontrakGudangDetail {
  alamat: string;
  googleMapsUrl: string;
  fotoNote: string;
  photoPaths: string[];
}

export interface KontrakSectionConfig {
  id: string;
  title: string;
  enabled: boolean;
  kind: KontrakSectionKind;
  introParagraph?: string;
  outroParagraph?: string;
  items: string[];
  designatorPricingMode?: "adjustment" | "fixed";
  adjustmentPercent?: number;
  designatorRows?: KontrakDesignatorRow[];
  supportRows?: KontrakSupportCostRow[];
  gudangDetail?: KontrakGudangDetail;
}

export interface KontrakSignerItem {
  header?: string;
  name: string;
  role: string;
  signatureImagePath?: string;
  signatureWidthCm?: number;
  signatureOffsetXCm?: number;
  signatureOffsetYCm?: number;
}

export interface KontrakDocumentRecord {
  id: string;
  workspaceId?: string;
  docType: KontrakDocType;
  title: string;
  mandorId?: string;
  mandorName: string;
  mandorKtp: string;
  mandorTelpEmail: string;
  mandorRek: string;
  mandorAlamat: string;
  ktpImagePath?: string;
  ktpWidthCm?: number;
  introText: string;
  closingText: string;
  placeAndDate: string;
  signers: KontrakSignerItem[];
  sections: KontrakSectionConfig[];
  createdAt: string;
  updatedAt: string;
}

export type SurveyEvidenceSectionKey = "lingkungan" | "boq" | "otdr" | "kml";

export interface SurveyEvidenceSectionConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  prototypePhotoCount: number;
}

export interface SurveyEvidenceSettings {
  enabled: boolean;
  photoWidthIn: number;
  photoMaxHeightIn: number;
  photoAlign: "left" | "center" | "right";
  photoCols: 1 | 2 | 3;
  separatePages: boolean;
  includeCaption: boolean;
  fontFamily: string;
  titleFontSizePt: number;
  subtitleFontSizePt: number;
  includeBoqTable: boolean;
  includeBoqPhotos: boolean;
  sections: Record<SurveyEvidenceSectionKey, SurveyEvidenceSectionConfig>;
}

export type BactBautGridPreset = "3x3" | "4x3";

export interface BactBautEvidenceSettings {
  enabled: boolean;
  gridPreset: BactBautGridPreset;
  includeBoqInBaut: boolean;
  fontFamily: string;
}

export interface TemplateManifestConfig {
  includeKop: boolean;
  includeBoq: boolean;
  includeSigners: boolean;
  includeEvidence: boolean;
  notes?: string;
  surveyEvidence?: SurveyEvidenceSettings;
  bactBautEvidence?: BactBautEvidenceSettings;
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

export type CanvasTextAlign = "left" | "center" | "right" | "both";

export interface CanvasTextRun {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  fontFamily: string;
  fontSizePt: number;
  color?: string;
  highlight?: string;
}

export interface CanvasImageItem {
  id: string;
  targetPart: "header" | "body";
  xmlPath?: string;
  drawIndex: number;
  paraIndex?: number;
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  align?: "left" | "center" | "right";
  isRule?: boolean;
  cropRect?: { l: number; t: number; r: number; b: number };
  isFloating?: boolean;
  offsetXPx?: number;
  offsetYPx?: number;
}

export interface CanvasPageLayout {
  widthPx: number;
  heightPx: number;
  marginTopPx: number;
  marginRightPx: number;
  marginBottomPx: number;
  marginLeftPx: number;
  headerOffsetPx: number;
  defaultFontFamily: string;
  defaultFontSizePt: number;
  defaultLineHeight: number;
}

export interface CanvasTableBorders {
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
  insideH: boolean;
  insideV: boolean;
}

export interface CanvasParagraphItem {
  paraIndex: number;
  text: string;
  runs: CanvasTextRun[];
  align: CanvasTextAlign;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  fontSizePt: number;
  fontFamily: string;
  spaceBeforePt: number;
  spaceAfterPt: number;
  lineHeightRatio: number;
  indentLeftPx: number;
  indentFirstLinePx: number;
  listMarker?: string;
  hasImage: boolean;
  imageItems: CanvasImageItem[];
  hasHorizontalRule: boolean;
  hasPageBreak: boolean;
  hasSectBreak?: boolean;
  editable: boolean;
}

export interface CanvasTableCell {
  widthDxa: number;
  gridSpan: number;
  vMerge?: "restart" | "continue";
  vAlign?: "top" | "middle" | "bottom";
  shadingFill?: string;
  paddingTopPx: number;
  paddingRightPx: number;
  paddingBottomPx: number;
  paddingLeftPx: number;
  paragraphs: CanvasParagraphItem[];
}

export interface CanvasTableRow {
  minHeightPx?: number;
  cells: CanvasTableCell[];
}

export type CanvasBlock =
  | {
      kind: "paragraph";
      paragraph: CanvasParagraphItem;
    }
  | {
      kind: "table";
      colWidths: number[];
      totalWidthPx: number;
      tableAlign?: "left" | "center" | "right";
      borders: CanvasTableBorders;
      hasBorders: boolean;
      rows: CanvasTableRow[];
    };

export interface CanvasDocumentModel {
  page: CanvasPageLayout;
  headerItems: CanvasImageItem[];
  headerImages: string[];
  blocks: CanvasBlock[];
  usedTokens: string[];
}

export interface CanvasParagraphPatch {
  paraIndex: number;
  text: string;
  align?: CanvasTextAlign;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSizePt?: number;
  fontFamily?: string;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  lineHeightRatio?: number;
  indentFirstLinePx?: number;
  indentLeftPx?: number;
}

export interface CanvasImagePatch {
  id: string;
  widthPx: number;
  heightPx: number;
  align?: "left" | "center" | "right";
  offsetXPx?: number;
  offsetYPx?: number;
}

export interface CanvasTablePatch {
  tableIndex: number;
  colWidths?: number[];
  rowHeightsPx?: Array<{ rowIndex: number; heightPx: number }>;
}

export interface CanvasPageMarginPatch {
  marginTopPx: number;
  marginRightPx: number;
  marginBottomPx: number;
  marginLeftPx: number;
}

export interface CanvasDocumentPatchPayload {
  paragraphs?: CanvasParagraphPatch[];
  images?: CanvasImagePatch[];
  tables?: CanvasTablePatch[];
  pageMargin?: CanvasPageMarginPatch;
}
