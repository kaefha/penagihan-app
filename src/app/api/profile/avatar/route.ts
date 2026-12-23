import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { getAuthenticatedSessionUser } from "@/lib/auth-server";
import {
  readUsersDb,
  resolveUserAvatarPath,
  sanitizeAvatarSegment,
  sanitizeUser,
  USER_AVATAR_ROOT,
  writeUsersDb,
} from "@/lib/users-db";

export const runtime = "nodejs";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/webp": ".webp",
};
const ALLOWED_EXT_TO_MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function extractAvatarFileName(avatarPath: string | undefined): string | null {
  if (!avatarPath) return null;
  const queryIdx = avatarPath.indexOf("?");
  if (queryIdx < 0) return null;
  const params = new URLSearchParams(avatarPath.slice(queryIdx + 1));
  return params.get("file");
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const file = searchParams.get("file");
  if (!file) {
    return NextResponse.json({ error: "Parameter file wajib diisi." }, { status: 400 });
  }

  const resolved = resolveUserAvatarPath(file);
  if (!resolved) {
    return NextResponse.json({ error: "Path file tidak valid." }, { status: 400 });
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const contentType = ALLOWED_EXT_TO_MIME[ext] ?? "application/octet-stream";
    return new NextResponse(data, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "Foto profil tidak ditemukan." }, { status: 404 });
  }
}

export async function POST(req: Request) {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Format unggahan tidak valid." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File foto profil wajib diunggah." }, { status: 400 });
  }

  if (file.size <= 0 || file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json(
      { error: "Ukuran foto profil maksimal 5 MB." },
      { status: 400 }
    );
  }

  const rawExt = path.extname(file.name).toLowerCase();
  const ext =
    ALLOWED_MIME_TO_EXT[file.type] ??
    (rawExt in ALLOWED_EXT_TO_MIME ? rawExt : null);

  if (!ext) {
    return NextResponse.json(
      { error: "Format foto harus PNG, JPG, JPEG, atau WEBP." },
      { status: 400 }
    );
  }

  const db = await readUsersDb();
  const userIndex = db.users.findIndex((u) => u.id === auth.user.id);
  if (userIndex < 0) {
    return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
  }

  const existing = db.users[userIndex];
  const fileName = `${sanitizeAvatarSegment(existing.id)}-${Date.now()}${ext}`;
  const destPath = resolveUserAvatarPath(fileName);
  if (!destPath) {
    return NextResponse.json({ error: "Nama file tidak valid." }, { status: 400 });
  }

  await fs.mkdir(USER_AVATAR_ROOT, { recursive: true });
  const bytes = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(destPath, bytes);

  const oldFile = extractAvatarFileName(existing.avatarPath);
  if (oldFile) {
    const oldResolved = resolveUserAvatarPath(oldFile);
    if (oldResolved && oldResolved !== destPath) {
      await fs.unlink(oldResolved).catch(() => {});
    }
  }

  const updated = {
    ...existing,
    avatarPath: `/api/profile/avatar?file=${encodeURIComponent(fileName)}`,
    updatedAt: new Date().toISOString(),
  };

  db.users[userIndex] = updated;
  await writeUsersDb(db);

  return NextResponse.json({ user: sanitizeUser(updated) });
}
