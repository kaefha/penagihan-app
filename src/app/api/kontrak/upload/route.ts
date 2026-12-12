import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import {
  buildKontrakAssetUrl,
  KONTRAK_UPLOAD_ROOT,
  resolveKontrakUploadFile,
  sanitizeKontrakSegment,
} from "@/lib/kontrak-db";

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
  const diskPath = resolveKontrakUploadFile(docId, file);
  if (!diskPath) {
    return NextResponse.json({ error: "Path file tidak valid." }, { status: 400 });
  }
  try {
    const buf = await fs.readFile(diskPath);
    return new NextResponse(buf, {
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
    const docId = sanitizeKontrakSegment(String(formData.get("docId") ?? ""));
    const prefix = sanitizeKontrakSegment(String(formData.get("kind") ?? "lampiran")) || "lampiran";
    const file = formData.get("file");

    if (!docId) {
      return NextResponse.json({ error: "docId wajib diisi." }, { status: 400 });
    }
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "File gambar wajib dipilih." }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase() || ".jpg";
    if (![".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
      return NextResponse.json(
        { error: "Format gambar harus PNG, JPG, JPEG, atau WEBP." },
        { status: 400 }
      );
    }

    const storedName = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}${ext}`;
    const dest = resolveKontrakUploadFile(docId, storedName);
    if (!dest) {
      return NextResponse.json({ error: "Path penyimpanan tidak valid." }, { status: 400 });
    }

    await fs.mkdir(path.join(KONTRAK_UPLOAD_ROOT, docId), { recursive: true });
    await fs.writeFile(dest, Buffer.from(await file.arrayBuffer()));

    return NextResponse.json({
      ok: true,
      fileName: storedName,
      url: buildKontrakAssetUrl(docId, storedName),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengunggah gambar." },
      { status: 500 }
    );
  }
}
