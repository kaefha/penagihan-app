import { NextResponse } from "next/server";
import { readDb } from "@/lib/local-db";
import { readLopDetail } from "@/lib/lop-detail-db";
import { readNotificationsDb } from "@/lib/notifications-db";
import { belongsToWorkspace, getActiveWorkspaceContext } from "@/lib/workspace-db";
import type { LopUploadedAsset } from "@/types/opname";

export interface DashboardActivityEvent {
  timestamp: string;
  category: "evidence" | "dokumen" | "opname" | "aktivitas";
}

export interface DashboardLopSummaryItem {
  id: string;
  name: string;
  site: string;
  namaSite: string;
  area: string;
  region: string;
  districtName: string;
  sto: string;
  tematik: string;
  batch: string;
  tanggalWo: string;
  milestoneMain: string;
  milestoneSub: string;
  kendalaList: string[];
  nilaiAwal: number;
  nilaiSurvei: number;
  nilaiPrelim: number;
}

export async function GET() {
  try {
    const [workspaceContext, db, notificationsDb] = await Promise.all([
      getActiveWorkspaceContext(),
      readDb(),
      readNotificationsDb(),
    ]);

    if (!workspaceContext) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { activeWorkspaceId } = workspaceContext;

    const districtMap = new Map(db.districts.map((d) => [d.id, d.name]));
    const workspaceLops = db.lops.filter((lop) =>
      belongsToWorkspace(lop.workspaceId, activeWorkspaceId)
    );

    const details = await Promise.all(
      workspaceLops.map((lop) => readLopDetail(lop.id))
    );

    const activityEvents: DashboardActivityEvent[] = [];
    const pushTimestamp = (
      timestamp: string | undefined,
      category: DashboardActivityEvent["category"]
    ) => {
      if (!timestamp) return;
      const ms = Date.parse(timestamp);
      if (Number.isFinite(ms)) {
        activityEvents.push({ timestamp, category });
      }
    };

    const collectAssets = (assets: LopUploadedAsset[] | undefined) => {
      if (!assets) return;
      for (const asset of assets) {
        pushTimestamp(asset.uploadedAt, "evidence");
      }
    };

    const lops: DashboardLopSummaryItem[] = workspaceLops.map((lop, index) => {
      const detail = details[index];
      const boqRows = detail?.boqRows ?? [];
      const commcaseItems = detail?.commcaseItems ?? [];

      if (detail) {
        collectAssets(detail.evidentPekerjaan);
        collectAssets(detail.evidentPasca);
        collectAssets(detail.surveiLingkunganFiles);
        collectAssets(detail.surveiTiangExistingFiles);
        collectAssets(detail.surveiOdpFiles);
        collectAssets(detail.surveiTowerFiles);
        collectAssets(detail.surveiOdcFiles);
        collectAssets(detail.surveiCatuanFiles);
        collectAssets(detail.otdrFiles);
        collectAssets(detail.kmlFiles);
        collectAssets(detail.kmlPlanFiles);
        collectAssets(detail.mancoreFiles);
        collectAssets(detail.boqAttachments);
        collectAssets(detail.formOpmFiles);
        collectAssets(detail.abdFiles);
        collectAssets(detail.ndeUtFiles);
        for (const grp of detail.evidentPekerjaanTasks ?? []) collectAssets(grp.photos);
        for (const grp of detail.evidentPascaGroups ?? []) collectAssets(grp.photos);
        for (const grp of detail.evidentUtGroups ?? []) collectAssets(grp.photos);
        for (const cc of commcaseItems) collectAssets(cc.evidences);
      }

      for (const doc of lop.generatedDocs ?? []) {
        pushTimestamp(doc.generatedAt, "dokumen");
      }

      const nilaiAwal = boqRows.reduce(
        (sum, row) => sum + (row.hargaMaterial + row.hargaJasa) * (row.drm || 0),
        0
      );
      const nilaiSurvei = boqRows.reduce(
        (sum, row) => sum + (row.hargaMaterial + row.hargaJasa) * (row.aktual || 0),
        0
      );
      const nilaiPrelim = commcaseItems.reduce(
        (sum, item) => sum + (item.nominal || 0),
        0
      );

      return {
        id: lop.id,
        name: lop.name,
        site: lop.site ?? "",
        namaSite: lop.namaSite ?? "",
        area: lop.area ?? "",
        region: lop.region?.trim() || "Umum",
        districtName: lop.districtId ? districtMap.get(lop.districtId) ?? "" : "",
        sto: lop.sto ?? "",
        tematik: lop.tematik ?? "",
        batch: lop.batch ?? "",
        tanggalWo: lop.tanggalWo ?? "",
        milestoneMain: lop.milestoneMain ?? "",
        milestoneSub: lop.milestoneSub ?? "",
        kendalaList: Array.isArray(lop.kendalaList) ? lop.kendalaList : [],
        nilaiAwal,
        nilaiSurvei,
        nilaiPrelim,
      };
    });

    for (const entry of db.progressEntries) {
      if (!belongsToWorkspace(entry.workspaceId, activeWorkspaceId)) continue;
      pushTimestamp(entry.tanggal, "opname");
    }

    for (const ntf of notificationsDb.notifications) {
      if (!belongsToWorkspace(ntf.workspaceId, activeWorkspaceId)) continue;
      pushTimestamp(ntf.createdAt, "aktivitas");
    }

    return NextResponse.json({
      activeWorkspaceId,
      totalLops: lops.length,
      lops,
      activityEvents,
    });
  } catch (error) {
    console.error("Failed to build dashboard summary:", error);
    return NextResponse.json(
      { error: "Gagal memuat ringkasan dashboard" },
      { status: 500 }
    );
  }
}
