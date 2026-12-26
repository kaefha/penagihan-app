import { NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/local-db";
import { readLopDetail } from "@/lib/lop-detail-db";
import {
  belongsToWorkspace,
  getActiveWorkspaceContext,
} from "@/lib/workspace-db";
import { DEFAULT_WORKSPACE_ID } from "@/types/workspace";
import type {
  HdpeUsageEntry,
  KasbonEntry,
  LopMandorSchemeEntry,
  OpnameMandorScheme,
  ProgressEntry,
} from "@/types/opname";

export const dynamic = "force-dynamic";

type OpnameDbEntity =
  | "progressEntries"
  | "kasbonEntries"
  | "hdpeUsages"
  | "lopMandorSchemes";
type OpnameEntity = OpnameDbEntity | "syncFromBoq";

export async function GET() {
  const ctx = await getActiveWorkspaceContext();
  const activeWsId = ctx ? ctx.activeWorkspaceId : DEFAULT_WORKSPACE_ID;
  const db = await readDb();
  return NextResponse.json({
    ...db,
    lops: db.lops.filter((x) => belongsToWorkspace(x.workspaceId, activeWsId)),
    mandors: db.mandors.filter((x) => belongsToWorkspace(x.workspaceId, activeWsId)),
    mandorPrices: db.mandorPrices.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    kontraks: db.kontraks.filter((x) => belongsToWorkspace(x.workspaceId, activeWsId)),
    suratPesanans: db.suratPesanans.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    personels: db.personels.filter((x) => belongsToWorkspace(x.workspaceId, activeWsId)),
    penandatangans: db.penandatangans.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    progressEntries: db.progressEntries.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    kasbonEntries: db.kasbonEntries.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    hdpeUsages: db.hdpeUsages.filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
    lopMandorSchemes: (db.lopMandorSchemes ?? []).filter((x) =>
      belongsToWorkspace(x.workspaceId, activeWsId)
    ),
  });
}

export async function POST(request: Request) {
  try {
    const ctx = await getActiveWorkspaceContext();
    const activeWsId = ctx?.activeWorkspaceId ?? DEFAULT_WORKSPACE_ID;
    const body = (await request.json()) as {
      entity: OpnameEntity;
      item: Record<string, unknown>;
    };
    const db = await readDb();

    if (body.entity === "progressEntries") {
      const created: ProgressEntry = {
        id: `prog-${Date.now()}`,
        workspaceId: activeWsId,
        tanggal: String(body.item.tanggal || ""),
        lopId: String(body.item.lopId || ""),
        designatorId: String(body.item.designatorId || ""),
        jenis: String(body.item.jenis || ""),
        volume: Number(body.item.volume || 0),
        satuan: String(body.item.satuan || ""),
        progressPersen: Number(body.item.progressPersen || 0),
        alatKerjaId: String(body.item.alatKerjaId || ""),
        mandorId: String(body.item.mandorId || ""),
      };
      db.progressEntries.push(created);
      await writeDb(db);
      return NextResponse.json({ ok: true, item: created });
    }

    if (body.entity === "kasbonEntries") {
      const created: KasbonEntry = {
        id: `ksb-${Date.now()}`,
        workspaceId: activeWsId,
        tanggal: String(body.item.tanggal || ""),
        lopId: String(body.item.lopId || ""),
        rincian: String(body.item.rincian || ""),
        nilai: Number(body.item.nilai || 0),
        mandorId: String(body.item.mandorId || ""),
      };
      db.kasbonEntries.push(created);
      await writeDb(db);
      return NextResponse.json({ ok: true, item: created });
    }

    if (body.entity === "hdpeUsages") {
      const lopId = String(body.item.lopId || "");
      const mandorId = String(body.item.mandorId || "");
      const existingIdx = db.hdpeUsages.findIndex(
        (h) =>
          belongsToWorkspace(h.workspaceId, activeWsId) &&
          h.lopId === lopId &&
          h.mandorId === mandorId
      );
      const entry: HdpeUsageEntry = {
        id: existingIdx >= 0 ? db.hdpeUsages[existingIdx].id : `hdpe-${Date.now()}`,
        workspaceId: existingIdx >= 0 ? (db.hdpeUsages[existingIdx].workspaceId || activeWsId) : activeWsId,
        lopId,
        mandorId,
        hdpeDesainMeter: Number(body.item.hdpeDesainMeter || 0),
        hdpeAktualMeter: Number(body.item.hdpeAktualMeter || 0),
      };
      if (existingIdx >= 0) {
        db.hdpeUsages[existingIdx] = entry;
      } else {
        db.hdpeUsages.push(entry);
      }
      await writeDb(db);
      return NextResponse.json({ ok: true, item: entry });
    }

    if (body.entity === "lopMandorSchemes") {
      const lopId = String(body.item.lopId || "");
      const mandorId = String(body.item.mandorId || "");
      const scheme: OpnameMandorScheme =
        body.item.scheme === "70_30" ? "70_30" : "normal";
      const list = db.lopMandorSchemes ?? [];
      const existingIdx = list.findIndex(
        (s) =>
          belongsToWorkspace(s.workspaceId, activeWsId) &&
          s.lopId === lopId &&
          s.mandorId === mandorId
      );
      const entry: LopMandorSchemeEntry = {
        id:
          existingIdx >= 0
            ? list[existingIdx].id
            : `scheme-${Date.now()}`,
        workspaceId:
          existingIdx >= 0
            ? list[existingIdx].workspaceId || activeWsId
            : activeWsId,
        lopId,
        mandorId,
        scheme,
      };
      if (existingIdx >= 0) {
        list[existingIdx] = entry;
      } else {
        list.push(entry);
      }
      db.lopMandorSchemes = list;
      await writeDb(db);
      return NextResponse.json({ ok: true, item: entry });
    }

    if (body.entity === "syncFromBoq") {
      const targetLopId = String(body.item?.lopId || "").trim();
      const targetLops = targetLopId
        ? db.lops.filter(
            (l) => l.id === targetLopId && belongsToWorkspace(l.workspaceId, activeWsId)
          )
        : db.lops.filter(
            (l) => Boolean(l.mandorId) && belongsToWorkspace(l.workspaceId, activeWsId)
          );
      const today = new Date().toISOString().slice(0, 10);
      let syncedHdpe = 0;
      let syncedProgress = 0;

      for (const lop of targetLops) {
        if (!lop.mandorId) continue;
        const detail = await readLopDetail(lop.id);
        if (detail.boqRows.length === 0) continue;

        const hdpeRows = detail.boqRows.filter(
          (r) => /hdpe/i.test(r.code) || /hdpe/i.test(r.uraian)
        );
        if (hdpeRows.length > 0) {
          const hdpeDesainMeter = hdpeRows.reduce((s, r) => s + Number(r.drm || 0), 0);
          const hdpeAktualMeter = hdpeRows.reduce((s, r) => s + Number(r.aktual || 0), 0);
          const idx = db.hdpeUsages.findIndex(
            (h) =>
              belongsToWorkspace(h.workspaceId, activeWsId) &&
              h.lopId === lop.id &&
              h.mandorId === lop.mandorId
          );
          if (idx >= 0) {
            db.hdpeUsages[idx] = {
              ...db.hdpeUsages[idx],
              workspaceId: db.hdpeUsages[idx].workspaceId || activeWsId,
              hdpeDesainMeter,
              hdpeAktualMeter,
            };
          } else {
            db.hdpeUsages.push({
              id: `hdpe-${Date.now()}-${lop.id}`,
              workspaceId: activeWsId,
              lopId: lop.id,
              mandorId: lop.mandorId,
              hdpeDesainMeter,
              hdpeAktualMeter,
            });
          }
          syncedHdpe += 1;
        }

        for (const row of detail.boqRows) {
          const aktual = Number(row.aktual || 0);
          if (aktual <= 0 || !row.designatorId) continue;
          const exists = db.progressEntries.some(
            (p) =>
              p.lopId === lop.id &&
              p.mandorId === lop.mandorId &&
              p.designatorId === row.designatorId
          );
          if (!exists) {
            const drm = Number(row.drm || 0);
            const pct = drm > 0 ? Math.min(100, Math.round((aktual / drm) * 100)) : 100;
            db.progressEntries.push({
              id: `prog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              workspaceId: activeWsId,
              tanggal: today,
              lopId: lop.id,
              designatorId: row.designatorId,
              jenis: row.uraian || row.code,
              volume: aktual,
              satuan: row.satuan || "-",
              progressPersen: pct,
              alatKerjaId: db.alatKerja[0]?.id ?? "",
              mandorId: lop.mandorId,
            });
            syncedProgress += 1;
          }
        }
      }

      await writeDb(db);
      return NextResponse.json({ ok: true, syncedHdpe, syncedProgress });
    }

    return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan data opname." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as {
      entity: OpnameDbEntity;
      item: { id: string } & Record<string, unknown>;
    };
    const db = await readDb();
    const list = db[body.entity] as { id: string }[];
    const idx = list.findIndex((x) => x.id === body.item.id);
    if (idx === -1) {
      return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
    }
    list[idx] = { ...list[idx], ...body.item };
    await writeDb(db);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui data opname." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const entity = searchParams.get("entity") as OpnameEntity | null;
    const id = searchParams.get("id");
    if (!entity || !id) {
      return NextResponse.json({ error: "Parameter tidak valid." }, { status: 400 });
    }

    const db = await readDb();
    if (entity === "progressEntries") {
      db.progressEntries = db.progressEntries.filter((x) => x.id !== id);
    } else if (entity === "kasbonEntries") {
      db.kasbonEntries = db.kasbonEntries.filter((x) => x.id !== id);
    } else if (entity === "hdpeUsages") {
      db.hdpeUsages = db.hdpeUsages.filter((x) => x.id !== id);
    } else if (entity === "lopMandorSchemes") {
      db.lopMandorSchemes = (db.lopMandorSchemes ?? []).filter((x) => x.id !== id);
    } else {
      return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });
    }

    await writeDb(db);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus data opname." },
      { status: 500 }
    );
  }
}
