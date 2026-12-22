import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import {
  buildStripmapAssetUrl,
  resolveStripmapUploadFile,
  sanitizeStripmapSegment,
  STRIPMAP_UPLOAD_ROOT,
} from "@/lib/stripmap-db";

export const dynamic = "force-dynamic";

function guessContentType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const docId = searchParams.get("docId") ?? "";
  const file = searchParams.get("file") ?? "";
  const diskPath = resolveStripmapUploadFile(docId, file);
  if (!diskPath) {
    return NextResponse.json({ error: "Path file tidak valid." }, { status: 400 });
  }
  try {
    const buf = await fs.readFile(diskPath);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": guessContentType(file),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  }
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const docId = sanitizeStripmapSegment(String(formData.get("docId") ?? ""));
    const prefix =
      sanitizeStripmapSegment(String(formData.get("kind") ?? "foto")) || "foto";
    const file = formData.get("file");

    if (!docId) {
      return NextResponse.json({ error: "docId wajib diisi." }, { status: 400 });
    }
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "File gambar wajib dipilih." },
        { status: 400 }
      );
    }

    const ext = path.extname(file.name).toLowerCase() || ".jpg";
    if (![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
      return NextResponse.json(
        { error: "Format gambar harus PNG, JPG, JPEG, atau WEBP." },
        { status: 400 }
      );
    }

    const storedName = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`;
    const targetDir = path.resolve(STRIPMAP_UPLOAD_ROOT, docId);
    if (!targetDir.startsWith(STRIPMAP_UPLOAD_ROOT + path.sep)) {
      return NextResponse.json({ error: "Lokasi tidak valid." }, { status: 400 });
    }
    await fs.mkdir(targetDir, { recursive: true });
    const fullPath = path.join(targetDir, storedName);
    await fs.writeFile(fullPath, Buffer.from(await file.arrayBuffer()));

    return NextResponse.json({
      ok: true,
      url: buildStripmapAssetUrl(docId, storedName),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunggah gambar." },
      { status: 500 }
    );
  }
}
