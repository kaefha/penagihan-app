"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  fetchMasterDataPayload,
  removeMasterEntity,
  submitMasterEntity,
  type MasterDataPayload,
} from "./master-helpers";

/**
 * Shared state hook untuk memuat, menyimpan, dan menghapus entitas dari /api/master-data.
 */
export function useMasterData() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<MasterDataPayload>({
    lops: [],
    districts: [],
    stos: [],
    pelaksanas: [],
    tipeOrders: [],
    ptTypes: [],
    tematiks: [],
    milestoneTowers: [],
    kategoriTowers: [],
    designators: [],
    alatKerja: [],
    mandors: [],
    banks: [],
    mandorPrices: [],
    kontraks: [],
    suratPesanans: [],
    personels: [],
    penandatangans: [],
    settings: {
      retensiPersen: 5,
      hdpeToleransiPersen: 3,
      hdpeHargaPerMeter: 18000,
    },
  });

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const payload = await fetchMasterDataPayload();
      setData(payload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat Master Data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchMasterDataPayload()
      .then((payload) => {
        if (active) setData(payload);
      })
      .catch((err) => {
        if (active) {
          toast.error(err instanceof Error ? err.message : "Gagal memuat Master Data.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveEntity(
    entity: string,
    item: Record<string, unknown>,
    editId: string | null,
    onDone: () => void
  ) {
    const ok = await submitMasterEntity(entity, item, editId);
    if (!ok) return;
    onDone();
    await reload();
  }

  async function deleteEntity(entity: string, id: string) {
    const ok = await removeMasterEntity(entity, id);
    if (!ok) return;
    await reload();
  }

  return { loading, data, reload, saveEntity, deleteEntity };
}
