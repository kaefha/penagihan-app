import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { resolveSafeUploadFile } from "@/lib/lop-detail-db";

export const dynamic = "force-dynamic";

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".csv": "text/csv; charset=utf-8",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".xls": "application/vnd.ms-excel",
  ".kml": "application/vnd.google-earth.kml+xml",
  ".kmz": "application/vnd.google-earth.kmz",
  ".dwg": "application/acad",
  ".dxf": "application/dxf",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  if (!Array.isArray(slug) || slug.length !== 3) {
    return NextResponse.json({ error: "Path file tidak valid." }, { status: 400 });
  }
  const [lopId, bucket, fileName] = slug.map((s) => decodeURIComponent(s));
  const fullPath = resolveSafeUploadFile(lopId, bucket, fileName);
  if (!fullPath) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }
  try {
    const data = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_MAP[ext] ?? "application/octet-stream";
    return new NextResponse(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
        "Content-Disposition": `inline; filename="${encodeURIComponent(path.basename(fullPath))}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  }
}
