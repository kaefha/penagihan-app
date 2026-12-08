import { NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/local-db";
import type { HdpeUsageEntry, KasbonEntry, ProgressEntry } from "@/types/opname";

export const dynamic = "force-dynamic";

type OpnameEntity = "progressEntries" | "kasbonEntries" | "hdpeUsages";

export async function GET() {
  const db = await readDb();
  return NextResponse.json(db);
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      entity: OpnameEntity;
      item: Record<string, unknown>;
    };
    const db = await readDb();

    if (body.entity === "progressEntries") {
      const created: ProgressEntry = {
        id: `prog-${Date.now()}`,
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
        (h) => h.lopId === lopId && h.mandorId === mandorId
      );
      const entry: HdpeUsageEntry = {
        id: existingIdx >= 0 ? db.hdpeUsages[existingIdx].id : `hdpe-${Date.now()}`,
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
      entity: OpnameEntity;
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
