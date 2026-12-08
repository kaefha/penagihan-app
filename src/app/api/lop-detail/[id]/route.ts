import { NextResponse } from "next/server";
import { readLopDetail, writeLopDetail } from "@/lib/lop-detail-db";
import type { LopProjectDetail } from "@/types/opname";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const lopId = decodeURIComponent(id);
  const detail = await readLopDetail(lopId);
  return NextResponse.json({ detail });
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
    return NextResponse.json({ ok: true, detail: next });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan detail LOP." },
      { status: 500 }
    );
  }
}
