import { NextResponse } from "next/server";
import { getSessionTtlSeconds } from "@/lib/auth-server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { findUserByLogin, sanitizeUser, verifyUserPassword } from "@/lib/users-db";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const identifier = body.username?.trim() ?? "";
    const password = body.password ?? "";

    const user = await findUserByLogin(identifier);
    if (!user || !verifyUserPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "Username / email atau password salah." },
        { status: 401 }
      );
    }

    if (!user.active) {
      return NextResponse.json(
        { error: "Akun ini sedang dinonaktifkan. Hubungi Administrator." },
        { status: 403 }
      );
    }

    const ttlSeconds = getSessionTtlSeconds();
    const token = await createSessionToken(
      {
        userId: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
      },
      ttlSeconds
    );

    const response = NextResponse.json({
      ok: true,
      user: sanitizeUser(user),
    });
    response.cookies.set({
      name: SESSION_COOKIE_NAME,
      value: token,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: ttlSeconds,
    });

    return response;
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }
}
