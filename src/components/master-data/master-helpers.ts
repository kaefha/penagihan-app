import { toast } from "sonner";
import type {
  MasterAlatKerja,
  MasterBank,
  MasterDesignator,
  MasterDistrict,
  MasterKategoriTower,
  MasterKontrak,
  MasterLop,
  MasterMandor,
  MasterMandorPrice,
  MasterMilestoneTower,
  MasterPelaksana,
  MasterPenandatangan,
  MasterPersonel,
  MasterPtType,
  MasterSettings,
  MasterSto,
  MasterSuratPesanan,
  MasterTematik,
  MasterTipeOrder,
} from "@/types/opname";

export interface MasterDataPayload {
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
}

export type AssignableLopEntity =
  | "suratPesanans"
  | "kontraks"
  | "districts"
  | "stos"
  | "mandors"
  | "pelaksanas"
  | "personels";

export const DOCUMENT_MODULE_OPTIONS = [
  "BA Survei",
  "BA Commissioning Test",
  "BA Uji Terima",
  "Kontrak Pekerjaan Mandor",
  "Pengajuan Upah",
  "Pengajuan Gudang",
] as const;

/**
 * Format angka nominal menjadi string Rupiah tanpa desimal.
 */
export function formatRp(val: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(val);
}

/**
 * Bentuk kode token snake_case yang bersih dari input nama slot atau teks token.
 */
export function normalizeTokenSuffix(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Ambil seluruh master data dari endpoint /api/master-data.
 */
export async function fetchMasterDataPayload(): Promise<MasterDataPayload> {
  const res = await fetch("/api/master-data", { cache: "no-store" });
  if (!res.ok) throw new Error("Gagal memuat Master Data.");
  const data = (await res.json()) as Partial<MasterDataPayload>;
  return {
    lops: data.lops ?? [],
    districts: data.districts ?? [],
    stos: data.stos ?? [],
    pelaksanas: data.pelaksanas ?? [],
    designators: data.designators ?? [],
    alatKerja: data.alatKerja ?? [],
    mandors: data.mandors ?? [],
    mandorPrices: data.mandorPrices ?? [],
    kontraks: data.kontraks ?? [],
    suratPesanans: data.suratPesanans ?? [],
    personels: data.personels ?? [],
    penandatangans: data.penandatangans ?? [],
    settings: data.settings ?? {
      retensiPersen: 5,
      hdpeToleransiPersen: 3,
      hdpeHargaPerMeter: 18000,
    },
  };
}

/**
 * Tetapkan daftar LOP (dan opsional SP) ke satu entitas master data secara massal.
 */
export async function assignMasterEntityLops({
  entity,
  id,
  lopIds,
  spIds,
}: {
  entity: AssignableLopEntity;
  id: string;
  lopIds: string[];
  spIds?: string[];
}): Promise<boolean> {
  try {
    const res = await fetch("/api/master-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "assignLops",
        entity,
        id,
        lopIds,
        ...(spIds ? { spIds } : {}),
      }),
    });
    const result = (await res.json()) as { error?: string; assignedCount?: number };
    if (!res.ok) throw new Error(result.error || "Gagal memperbarui penetapan LOP.");
    toast.success(`${lopIds.length} LOP ditetapkan ke master data.`);
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Gagal menyimpan relasi LOP.");
    return false;
  }
}

/**
 * Simpan atau perbarui entitas master data melalui endpoint /api/master-data.
 */
export async function submitMasterEntity(
  entity: string,
  item: Record<string, unknown>,
  editId: string | null
): Promise<boolean> {
  try {
    const method = editId && entity !== "settings" ? "PUT" : "POST";
    const res = await fetch("/api/master-data", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity,
        item: editId ? { ...item, id: editId } : item,
      }),
    });
    const result = (await res.json()) as { error?: string };
    if (!res.ok) throw new Error(result.error || "Gagal menyimpan data.");
    toast.success(editId ? "Data diperbarui." : "Data berhasil disimpan.");
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Gagal menyimpan.");
    return false;
  }
}

/**
 * Hapus entitas master data berdasarkan entity dan id melalui endpoint /api/master-data.
 */
export async function removeMasterEntity(entity: string, id: string): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/master-data?entity=${encodeURIComponent(entity)}&id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    const result = (await res.json()) as { error?: string };
    if (!res.ok) throw new Error(result.error || "Gagal menghapus data.");
    toast.success("Data dihapus.");
    return true;
  } catch (err) {
    toast.error(err instanceof Error ? err.message : "Gagal menghapus.");
    return false;
  }
}
