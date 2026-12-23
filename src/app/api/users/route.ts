import { NextResponse } from "next/server";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { getAuthenticatedSessionUser, getSessionTtlSeconds } from "@/lib/auth-server";
import { createNotification } from "@/lib/notifications-db";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import {
  hashUserPassword,
  listPublicUsers,
  normalizeUsername,
  readUsersDb,
  resolveUserAvatarPath,
  sanitizeUser,
  writeUsersDb,
} from "@/lib/users-db";
import { normalizeUserRole, type StoredUser } from "@/types/user";

export const runtime = "nodejs";

function extractAvatarFileName(avatarPath: string | undefined): string | null {
  if (!avatarPath) return null;
  const queryIdx = avatarPath.indexOf("?");
  if (queryIdx < 0) return null;
  const params = new URLSearchParams(avatarPath.slice(queryIdx + 1));
  return params.get("file");
}

function isValidUsername(username: string): boolean {
  return username.length >= 3 && /^[a-z0-9._-]+$/.test(username);
}

export async function GET() {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const users = await listPublicUsers();
  return NextResponse.json({
    users,
    currentUserId: auth.user.id,
    canManage: auth.user.role === "admin",
  });
}

export async function POST(req: Request) {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }
  if (auth.user.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya user dengan role Admin yang dapat menambah user." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const username = normalizeUsername(body.username);
  if (!isValidUsername(username)) {
    return NextResponse.json(
      {
        error:
          "Username minimal 3 karakter dan hanya boleh berisi huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).",
      },
      { status: 400 }
    );
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json(
      { error: "Nama lengkap wajib diisi." },
      { status: 400 }
    );
  }

  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password minimal 6 karakter." },
      { status: 400 }
    );
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const jabatan = typeof body.jabatan === "string" ? body.jabatan.trim() : "";
  const divisi = typeof body.divisi === "string" ? body.divisi.trim() : "";
  const bio = typeof body.bio === "string" ? body.bio.trim() : "";
  const role = normalizeUserRole(body.role);
  const active = typeof body.active === "boolean" ? body.active : true;

  const db = await readUsersDb();
  if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    return NextResponse.json(
      { error: "Username sudah terdaftar." },
      { status: 409 }
    );
  }

  if (
    email &&
    db.users.some((u) => u.email.trim().toLowerCase() === email.toLowerCase())
  ) {
    return NextResponse.json(
      { error: "Email sudah digunakan user lain." },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();
  const newUser: StoredUser = {
    id: `usr_${crypto.randomUUID().slice(0, 8)}`,
    username,
    passwordHash: hashUserPassword(password),
    name,
    email,
    phone,
    role,
    jabatan,
    divisi,
    bio,
    avatarPath: "",
    active,
    createdAt: now,
    updatedAt: now,
  };

  db.users.push(newUser);
  await writeUsersDb(db);

  await createNotification({
    recipientUserIds: [newUser.id],
    type: "user",
    title: "Selamat Datang di Aplikasi Penagihan",
    message: `Akun Anda (@${newUser.username}) telah dibuat oleh ${auth.user.name}. Silakan lengkapi profil Anda.`,
    href: "/settings?tab=profile",
    actorName: auth.user.name,
  });

  return NextResponse.json({ user: sanitizeUser(newUser) }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }
  if (auth.user.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya user dengan role Admin yang dapat mengubah data user." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  if (!id) {
    return NextResponse.json({ error: "ID user wajib diisi." }, { status: 400 });
  }

  const db = await readUsersDb();
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx < 0) {
    return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
  }

  const existing = db.users[idx];
  const nextUsername =
    body.username !== undefined
      ? normalizeUsername(body.username)
      : existing.username;

  if (!isValidUsername(nextUsername)) {
    return NextResponse.json(
      {
        error:
          "Username minimal 3 karakter dan hanya boleh berisi huruf kecil, angka, titik (.), garis bawah (_), atau strip (-).",
      },
      { status: 400 }
    );
  }

  if (
    db.users.some(
      (u) =>
        u.id !== existing.id &&
        u.username.toLowerCase() === nextUsername.toLowerCase()
    )
  ) {
    return NextResponse.json(
      { error: "Username sudah digunakan user lain." },
      { status: 409 }
    );
  }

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

  const nextRole =
    body.role !== undefined ? normalizeUserRole(body.role) : existing.role;
  const nextActive =
    typeof body.active === "boolean" ? body.active : existing.active;

  if (existing.id === auth.user.id && (!nextActive || nextRole !== "admin")) {
    return NextResponse.json(
      {
        error:
          "Anda tidak dapat menonaktifkan atau menurunkan role akun Anda sendiri.",
      },
      { status: 400 }
    );
  }

  if (
    existing.role === "admin" &&
    existing.active &&
    (nextRole !== "admin" || !nextActive)
  ) {
    const activeAdmins = db.users.filter((u) => u.role === "admin" && u.active);
    if (activeAdmins.length <= 1) {
      return NextResponse.json(
        { error: "Minimal harus ada satu user Admin yang aktif." },
        { status: 400 }
      );
    }
  }

  let nextPasswordHash = existing.passwordHash;
  if (typeof body.password === "string" && body.password.length > 0) {
    if (body.password.length < 6) {
      return NextResponse.json(
        { error: "Password baru minimal 6 karakter." },
        { status: 400 }
      );
    }
    nextPasswordHash = hashUserPassword(body.password);
  }

  const updated: StoredUser = {
    ...existing,
    username: nextUsername,
    passwordHash: nextPasswordHash,
    name: nextName,
    email: nextEmail,
    phone: typeof body.phone === "string" ? body.phone.trim() : existing.phone,
    role: nextRole,
    jabatan:
      typeof body.jabatan === "string" ? body.jabatan.trim() : existing.jabatan,
    divisi:
      typeof body.divisi === "string" ? body.divisi.trim() : existing.divisi,
    bio: typeof body.bio === "string" ? body.bio.trim() : existing.bio,
    active: nextActive,
    updatedAt: new Date().toISOString(),
  };

  db.users[idx] = updated;
  await writeUsersDb(db);

  const res = NextResponse.json({ user: sanitizeUser(updated) });
  if (updated.id === auth.user.id) {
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
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ttl,
    });
  }

  return res;
}

export async function DELETE(req: Request) {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }
  if (auth.user.role !== "admin") {
    return NextResponse.json(
      { error: "Hanya user dengan role Admin yang dapat menghapus user." },
      { status: 403 }
    );
  }

  let id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
  if (!id) {
    try {
      const body = (await req.json()) as { id?: unknown };
      if (typeof body.id === "string") id = body.id.trim();
    } catch {
      // ignore empty JSON
    }
  }

  if (!id) {
    return NextResponse.json({ error: "ID user wajib diisi." }, { status: 400 });
  }

  if (id === auth.user.id) {
    return NextResponse.json(
      { error: "Tidak dapat menghapus akun yang sedang digunakan login." },
      { status: 400 }
    );
  }

  const db = await readUsersDb();
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx < 0) {
    return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
  }

  const target = db.users[idx];
  if (target.role === "admin" && target.active) {
    const activeAdmins = db.users.filter((u) => u.role === "admin" && u.active);
    if (activeAdmins.length <= 1) {
      return NextResponse.json(
        { error: "Minimal harus ada satu user Admin yang aktif." },
        { status: 400 }
      );
    }
  }

  const oldFile = extractAvatarFileName(target.avatarPath);
  if (oldFile) {
    const resolved = resolveUserAvatarPath(oldFile);
    if (resolved) {
      await fs.unlink(resolved).catch(() => {});
    }
  }

  db.users.splice(idx, 1);
  await writeUsersDb(db);

  return NextResponse.json({ ok: true });
}
