import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import {
  ALLOWED_UPLOAD_BUCKETS,
  LOP_UPLOAD_ROOT,
  resolveSafeUploadFile,
  sanitizePathSegment,
} from "@/lib/lop-detail-db";
import type { LopUploadedAsset } from "@/types/opname";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const lopId = sanitizePathSegment(String(formData.get("lopId") || ""));
    const bucket = sanitizePathSegment(String(formData.get("bucket") || ""));
    const caption = String(formData.get("caption") || "").trim();
    const lat = String(formData.get("lat") || "").trim();
    const lon = String(formData.get("lon") || "").trim();

    if (!lopId || !bucket || !ALLOWED_UPLOAD_BUCKETS.has(bucket)) {
      return NextResponse.json({ error: "Parameter LOP atau kategori tidak valid." }, { status: 400 });
    }

    const entries = formData.getAll("files");
    const uploadedFiles = entries.filter((f): f is File => f instanceof File && f.size > 0);
    if (uploadedFiles.length === 0) {
      return NextResponse.json({ error: "Tidak ada file yang diunggah." }, { status: 400 });
    }

    const targetDir = path.resolve(LOP_UPLOAD_ROOT, lopId, bucket);
    if (!targetDir.startsWith(LOP_UPLOAD_ROOT + path.sep)) {
      return NextResponse.json({ error: "Lokasi upload tidak valid." }, { status: 400 });
    }
    await fs.mkdir(targetDir, { recursive: true });

    const assets: LopUploadedAsset[] = [];
    const now = Date.now();
    for (let i = 0; i < uploadedFiles.length; i += 1) {
      const file = uploadedFiles[i];
      const safeOriginal = sanitizePathSegment(file.name) || `file-${i}`;
      const storedName = `${now}-${i}-${safeOriginal}`;
      const fullPath = path.join(targetDir, storedName);
      const buffer = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(fullPath, buffer);

      assets.push({
        id: `asset-${now}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        fileName: storedName,
        originalName: file.name,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        url: `/api/lop-files/${encodeURIComponent(lopId)}/${encodeURIComponent(bucket)}/${encodeURIComponent(storedName)}`,
        uploadedAt: new Date().toISOString(),
        caption: caption || file.name,
        lat: lat || undefined,
        lon: lon || undefined,
      });
    }

    return NextResponse.json({ ok: true, assets });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunggah file." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const lopId = searchParams.get("lopId") || "";
    const bucket = searchParams.get("bucket") || "";
    const fileName = searchParams.get("fileName") || "";
    const target = resolveSafeUploadFile(lopId, bucket, fileName);
    if (!target) {
      return NextResponse.json({ error: "Path file tidak valid." }, { status: 400 });
    }
    await fs.unlink(target).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus file." },
      { status: 500 }
    );
  }
}
