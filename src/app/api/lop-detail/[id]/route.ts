import { NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/local-db";
import { readLopDetail, writeLopDetail } from "@/lib/lop-detail-db";
import type { LopProjectDetail } from "@/types/opname";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const lopId = decodeURIComponent(id);
    const detail = await readLopDetail(lopId);
    return NextResponse.json({ detail });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat detail LOP." },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const lopId = decodeURIComponent(id);
    const body = (await request.json()) as { detail?: Partial<LopProjectDetail> };
    const current = await readLopDetail(lopId);
    const next: LopProjectDetail = {
      ...current,
      ...(body.detail ?? {}),
      lopId,
      opmConfig: {
        ...current.opmConfig,
        ...(body.detail?.opmConfig ?? {}),
      },
    };
    await writeLopDetail(lopId, next);

    // Sinkronkan pemakaian HDPE dari BOQ LOP ke modul Opname jika Mandor sudah ditetapkan
    if (body.detail?.boqRows !== undefined) {
      const db = await readDb();
      const lop = db.lops.find((l) => l.id === lopId);
      if (lop?.mandorId) {
        const hdpeRows = next.boqRows.filter(
          (r) => /hdpe/i.test(r.code) || /hdpe/i.test(r.uraian)
        );
        if (hdpeRows.length > 0) {
          const hdpeDesainMeter = hdpeRows.reduce((s, r) => s + Number(r.drm || 0), 0);
          const hdpeAktualMeter = hdpeRows.reduce((s, r) => s + Number(r.aktual || 0), 0);
          const idx = db.hdpeUsages.findIndex(
            (h) => h.lopId === lopId && h.mandorId === lop.mandorId
          );
          if (idx >= 0) {
            db.hdpeUsages[idx] = {
              ...db.hdpeUsages[idx],
              hdpeDesainMeter,
              hdpeAktualMeter,
            };
          } else {
            db.hdpeUsages.push({
              id: `hdpe-${Date.now()}`,
              lopId,
              mandorId: lop.mandorId,
              hdpeDesainMeter,
              hdpeAktualMeter,
            });
          }
          await writeDb(db);
        }
      }
    }

    return NextResponse.json({ ok: true, detail: next });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan detail LOP." },
      { status: 500 }
    );
  }
}
