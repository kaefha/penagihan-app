import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import {
  findLopDetailBySurveiToken,
  resolveSafeUploadFile,
} from "@/lib/lop-detail-db";

export const dynamic = "force-dynamic";

const ALLOWED_PUBLIC_BUCKETS = new Set([
  "survei-lingkungan",
  "survei-tiang-existing",
  "survei-odp",
  "survei-tower",
  "survei-odc",
  "survei-catuan",
  "kml-plan",
  "kml",
]);

function guessContentType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".pdf") return "application/pdf";
  return "application/octet-stream";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const detail = await findLopDetailBySurveiToken(decodeURIComponent(token));
  if (!detail) {
    return NextResponse.json({ error: "Link tidak valid." }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const bucket = (searchParams.get("bucket") ?? "").trim();
  const fileName = (searchParams.get("fileName") ?? "").trim();
  if (!ALLOWED_PUBLIC_BUCKETS.has(bucket) || !fileName) {
    return NextResponse.json({ error: "Parameter tidak valid." }, { status: 400 });
  }

  const fullPath = resolveSafeUploadFile(detail.lopId, bucket, fileName);
  if (!fullPath) {
    return NextResponse.json({ error: "Path tidak valid." }, { status: 400 });
  }

  try {
    const buf = await fs.readFile(fullPath);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": guessContentType(fileName),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  }
}
