import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { readDb } from "@/lib/local-db";
import {
  findLopDetailBySurveiToken,
  LOP_UPLOAD_ROOT,
  resolveSafeUploadFile,
  sanitizePathSegment,
  writeLopDetail,
} from "@/lib/lop-detail-db";
import type { LopProjectDetail, LopUploadedAsset } from "@/types/opname";

export const dynamic = "force-dynamic";

type SurveiPublicBucket =
  | "survei-lingkungan"
  | "survei-tiang-existing"
  | "survei-odp"
  | "survei-tower"
  | "survei-odc"
  | "survei-catuan"
  | "kml-plan"
  | "kml";

const BUCKET_TO_DETAIL_KEY: Record<
  SurveiPublicBucket,
  keyof Pick<
    LopProjectDetail,
    | "surveiLingkunganFiles"
    | "surveiTiangExistingFiles"
    | "surveiOdpFiles"
    | "surveiTowerFiles"
    | "surveiOdcFiles"
    | "surveiCatuanFiles"
    | "kmlPlanFiles"
    | "kmlFiles"
  >
> = {
  "survei-lingkungan": "surveiLingkunganFiles",
  "survei-tiang-existing": "surveiTiangExistingFiles",
  "survei-odp": "surveiOdpFiles",
  "survei-tower": "surveiTowerFiles",
  "survei-odc": "surveiOdcFiles",
  "survei-catuan": "surveiCatuanFiles",
  "kml-plan": "kmlPlanFiles",
  kml: "kmlFiles",
};

function isAllowedPublicBucket(bucket: string): bucket is SurveiPublicBucket {
  return bucket in BUCKET_TO_DETAIL_KEY;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const detail = await findLopDetailBySurveiToken(decodeURIComponent(token));
  if (!detail) {
    return NextResponse.json(
      { error: "Link survei tidak ditemukan atau sudah tidak berlaku." },
      { status: 404 }
    );
  }

  const db = await readDb();
  const lop = db.lops.find((l) => l.id === detail.lopId);

  return NextResponse.json({
    ok: true,
    lop: {
      id: detail.lopId,
      name: lop?.name ?? detail.lopId,
      idIhld: lop?.idIhld ?? "",
      area: lop?.area ?? "",
      region: lop?.region ?? "",
      sto: lop?.sto ?? "",
    },
    sections: {
      "survei-lingkungan": detail.surveiLingkunganFiles ?? [],
      "survei-tiang-existing": detail.surveiTiangExistingFiles ?? [],
      "survei-odp": detail.surveiOdpFiles ?? [],
      "survei-tower": detail.surveiTowerFiles ?? [],
      "survei-odc": detail.surveiOdcFiles ?? [],
      "survei-catuan": detail.surveiCatuanFiles ?? [],
      "kml-plan": detail.kmlPlanFiles ?? [],
      kml: detail.kmlFiles ?? [],
    },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const detail = await findLopDetailBySurveiToken(decodeURIComponent(token));
    if (!detail) {
      return NextResponse.json(
        { error: "Link survei tidak ditemukan atau sudah tidak berlaku." },
        { status: 404 }
      );
    }

    const formData = await request.formData();
    const bucketRaw = String(formData.get("bucket") ?? "").trim();
    if (!isAllowedPublicBucket(bucketRaw)) {
      return NextResponse.json(
        { error: "Kategori upload tidak valid." },
        { status: 400 }
      );
    }

    const entries = formData.getAll("files");
    const uploadedFiles = entries.filter(
      (f): f is File => f instanceof File && f.size > 0
    );
    if (uploadedFiles.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada file yang dipilih." },
        { status: 400 }
      );
    }

    const safeLopId = sanitizePathSegment(detail.lopId);
    const targetDir = path.resolve(LOP_UPLOAD_ROOT, safeLopId, bucketRaw);
    if (!targetDir.startsWith(LOP_UPLOAD_ROOT + path.sep)) {
      return NextResponse.json(
        { error: "Lokasi upload tidak valid." },
        { status: 400 }
      );
    }
    await fs.mkdir(targetDir, { recursive: true });

    const newAssets: LopUploadedAsset[] = [];
    const now = Date.now();
    for (let i = 0; i < uploadedFiles.length; i += 1) {
      const file = uploadedFiles[i];
      const safeOriginal = sanitizePathSegment(file.name) || `file-${i}`;
      const storedName = `${now}-${i}-${safeOriginal}`;
      const fullPath = path.join(targetDir, storedName);
      const buffer = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(fullPath, buffer);

      newAssets.push({
        id: `asset-${now}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        fileName: storedName,
        originalName: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        url: `/api/lop-files/${encodeURIComponent(safeLopId)}/${encodeURIComponent(bucketRaw)}/${encodeURIComponent(storedName)}`,
        uploadedAt: new Date().toISOString(),
        caption: file.name,
      });
    }

    const detailKey = BUCKET_TO_DETAIL_KEY[bucketRaw];
    const existing = detail[detailKey] ?? [];
    const updatedList = [...existing, ...newAssets];
    const nextDetail: LopProjectDetail = {
      ...detail,
      [detailKey]: updatedList,
    };
    await writeLopDetail(detail.lopId, nextDetail);

    return NextResponse.json({
      ok: true,
      bucket: bucketRaw,
      assets: updatedList,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunggah file." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const detail = await findLopDetailBySurveiToken(decodeURIComponent(token));
    if (!detail) {
      return NextResponse.json(
        { error: "Link survei tidak ditemukan atau sudah tidak berlaku." },
        { status: 404 }
      );
    }

    const { searchParams } = new URL(request.url);
    const bucketRaw = (searchParams.get("bucket") ?? "").trim();
    const fileName = (searchParams.get("fileName") ?? "").trim();
    if (!isAllowedPublicBucket(bucketRaw) || !fileName) {
      return NextResponse.json(
        { error: "Parameter bucket atau fileName tidak valid." },
        { status: 400 }
      );
    }

    const target = resolveSafeUploadFile(detail.lopId, bucketRaw, fileName);
    if (target) {
      await fs.unlink(target).catch(() => undefined);
    }

    const detailKey = BUCKET_TO_DETAIL_KEY[bucketRaw];
    const updatedList = (detail[detailKey] ?? []).filter(
      (a) => a.fileName !== fileName
    );
    await writeLopDetail(detail.lopId, {
      ...detail,
      [detailKey]: updatedList,
    });

    return NextResponse.json({
      ok: true,
      bucket: bucketRaw,
      assets: updatedList,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus file." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const detail = await findLopDetailBySurveiToken(decodeURIComponent(token));
    if (!detail) {
      return NextResponse.json(
        { error: "Link survei tidak ditemukan atau sudah tidak berlaku." },
        { status: 404 }
      );
    }

    const body = (await request.json()) as {
      bucket?: string;
      assetId?: string;
      caption?: string;
    };
    const bucketRaw = (body.bucket ?? "").trim();
    const assetId = (body.assetId ?? "").trim();
    if (!isAllowedPublicBucket(bucketRaw) || !assetId) {
      return NextResponse.json(
        { error: "Parameter bucket atau assetId tidak valid." },
        { status: 400 }
      );
    }

    const detailKey = BUCKET_TO_DETAIL_KEY[bucketRaw];
    const trimmed = (body.caption ?? "").trim();
    const updatedList = (detail[detailKey] ?? []).map((a) =>
      a.id === assetId
        ? { ...a, caption: trimmed || a.originalName }
        : a
    );
    await writeLopDetail(detail.lopId, {
      ...detail,
      [detailKey]: updatedList,
    });

    return NextResponse.json({
      ok: true,
      bucket: bucketRaw,
      assets: updatedList,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan deskripsi." },
      { status: 500 }
    );
  }
}
