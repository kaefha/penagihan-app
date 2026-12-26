import { NextRequest, NextResponse } from "next/server";
import {
  createKenaikanRabLog,
  deleteKenaikanRabLogById,
  readKenaikanRabDb,
  type KenaikanRabJenis,
} from "@/lib/kenaikan-rab-db";
import { belongsToWorkspace, getActiveWorkspaceContext } from "@/lib/workspace-db";

export async function GET() {
  try {
    const context = await getActiveWorkspaceContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = await readKenaikanRabDb();
    const logs = db.logs.filter((log) =>
      belongsToWorkspace(log.workspaceId, context.activeWorkspaceId)
    );

    return NextResponse.json({ logs });
  } catch (error) {
    console.error("Failed to fetch kenaikan RAB logs:", error);
    return NextResponse.json(
      { error: "Gagal memuat log kenaikan RAB" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const context = await getActiveWorkspaceContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      namaLop?: string;
      jenis?: string;
      nilaiAwal?: number;
      nilaiHasilSurvey?: number;
      nilaiPrelim?: number;
    };

    const namaLop = typeof body.namaLop === "string" ? body.namaLop.trim() : "";
    if (!namaLop) {
      return NextResponse.json(
        { error: "Nama LOP wajib diisi." },
        { status: 400 }
      );
    }

    const jenis: KenaikanRabJenis = body.jenis === "FBB" ? "FBB" : "MBB";
    const nilaiAwal = Number(body.nilaiAwal ?? 0);
    const nilaiHasilSurvey = Number(body.nilaiHasilSurvey ?? 0);
    const nilaiPrelim = Number(body.nilaiPrelim ?? 0);

    if (
      !Number.isFinite(nilaiAwal) ||
      !Number.isFinite(nilaiHasilSurvey) ||
      !Number.isFinite(nilaiPrelim) ||
      nilaiAwal < 0 ||
      nilaiHasilSurvey < 0 ||
      nilaiPrelim < 0
    ) {
      return NextResponse.json(
        { error: "Nilai nominal harus berupa angka valid (>= 0)." },
        { status: 400 }
      );
    }

    const log = await createKenaikanRabLog({
      workspaceId: context.activeWorkspaceId,
      namaLop,
      jenis,
      nilaiAwal,
      nilaiHasilSurvey,
      nilaiPrelim,
      createdBy: context.auth.user.name,
    });

    return NextResponse.json({ log }, { status: 201 });
  } catch (error) {
    console.error("Failed to create kenaikan RAB log:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan log kenaikan RAB" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const context = await getActiveWorkspaceContext();
    if (!context) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
    if (!id) {
      return NextResponse.json(
        { error: "Parameter id wajib disertakan." },
        { status: 400 }
      );
    }

    const db = await readKenaikanRabDb();
    const target = db.logs.find((item) => item.id === id);
    if (!target || !belongsToWorkspace(target.workspaceId, context.activeWorkspaceId)) {
      return NextResponse.json({ error: "Log tidak ditemukan." }, { status: 404 });
    }

    await deleteKenaikanRabLogById(id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Failed to delete kenaikan RAB log:", error);
    return NextResponse.json(
      { error: "Gagal menghapus log kenaikan RAB" },
      { status: 500 }
    );
  }
}
