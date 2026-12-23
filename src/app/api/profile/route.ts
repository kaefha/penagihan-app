import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import { getAuthenticatedSessionUser, getSessionTtlSeconds } from "@/lib/auth-server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import {
  hashUserPassword,
  readUsersDb,
  resolveUserAvatarPath,
  sanitizeUser,
  verifyUserPassword,
  writeUsersDb,
} from "@/lib/users-db";

export const runtime = "nodejs";

function extractAvatarFileName(avatarPath: string | undefined): string | null {
  if (!avatarPath) return null;
  const queryIdx = avatarPath.indexOf("?");
  if (queryIdx < 0) return null;
  const params = new URLSearchParams(avatarPath.slice(queryIdx + 1));
  return params.get("file");
}

export async function GET() {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }
  return NextResponse.json({ user: sanitizeUser(auth.user) });
}

export async function PATCH(req: Request) {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const db = await readUsersDb();
  const userIndex = db.users.findIndex((u) => u.id === auth.user.id);
  if (userIndex < 0) {
    return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
  }

  const existing = db.users[userIndex];
  const nextName =
    typeof body.name === "string" ? body.name.trim() : existing.name;
  if (!nextName) {
    return NextResponse.json(
      { error: "Nama lengkap wajib diisi." },
      { status: 400 }
    );
  }

  const nextEmail =
    typeof body.email === "string" ? body.email.trim() : existing.email;
  if (
    nextEmail &&
    db.users.some(
      (u) =>
        u.id !== existing.id &&
        u.email.trim().toLowerCase() === nextEmail.toLowerCase()
    )
  ) {
    return NextResponse.json(
      { error: "Email sudah digunakan user lain." },
      { status: 409 }
    );
  }

  const nextPhone =
    typeof body.phone === "string" ? body.phone.trim() : existing.phone;
  const nextJabatan =
    typeof body.jabatan === "string" ? body.jabatan.trim() : existing.jabatan;
  const nextDivisi =
    typeof body.divisi === "string" ? body.divisi.trim() : existing.divisi;
  const nextBio =
    typeof body.bio === "string" ? body.bio.trim() : existing.bio;

  let nextPasswordHash = existing.passwordHash;
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  const currentPassword =
    typeof body.currentPassword === "string" ? body.currentPassword : "";

  if (newPassword || currentPassword) {
    if (!currentPassword) {
      return NextResponse.json(
        { error: "Password saat ini wajib diisi." },
        { status: 400 }
      );
    }
    if (!verifyUserPassword(currentPassword, existing.passwordHash)) {
      return NextResponse.json(
        { error: "Password saat ini tidak sesuai." },
        { status: 400 }
      );
    }
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "Password baru minimal 6 karakter." },
        { status: 400 }
      );
    }
    nextPasswordHash = hashUserPassword(newPassword);
  }

  let nextAvatarPath = existing.avatarPath;
  if (body.avatarPath === "" || body.avatarPath === null) {
    const oldFile = extractAvatarFileName(existing.avatarPath);
    if (oldFile) {
      const resolvedOld = resolveUserAvatarPath(oldFile);
      if (resolvedOld) {
        await fs.unlink(resolvedOld).catch(() => {});
      }
    }
    nextAvatarPath = "";
  }

  const updated = {
    ...existing,
    name: nextName,
    email: nextEmail,
    phone: nextPhone,
    jabatan: nextJabatan,
    divisi: nextDivisi,
    bio: nextBio,
    avatarPath: nextAvatarPath,
    passwordHash: nextPasswordHash,
    updatedAt: new Date().toISOString(),
  };

  db.users[userIndex] = updated;
  await writeUsersDb(db);

  const ttl = getSessionTtlSeconds();
  const token = await createSessionToken(
    {
      userId: updated.id,
      username: updated.username,
      name: updated.name,
      role: updated.role,
    },
    ttl
  );

  const res = NextResponse.json({ user: sanitizeUser(updated) });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ttl,
  });
  return res;
}
