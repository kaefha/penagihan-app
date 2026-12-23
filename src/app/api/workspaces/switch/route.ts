import { NextResponse } from "next/server";
import { getAuthenticatedSessionUser } from "@/lib/auth-server";
import {
  getUserAccessibleWorkspaces,
  readWorkspacesDb,
} from "@/lib/workspace-db";
import { WORKSPACE_COOKIE_NAME } from "@/types/workspace";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  let body: { workspaceId?: unknown };
  try {
    body = (await req.json()) as { workspaceId?: unknown };
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const workspaceId =
    typeof body.workspaceId === "string" ? body.workspaceId.trim() : "";
  if (!workspaceId) {
    return NextResponse.json(
      { error: "ID workspace wajib diisi." },
      { status: 400 }
    );
  }

  const db = await readWorkspacesDb();
  const accessible = getUserAccessibleWorkspaces(auth.user, db.workspaces);
  const target = accessible.find((w) => w.id === workspaceId);

  if (!target) {
    return NextResponse.json(
      { error: "Anda tidak memiliki akses ke project ini." },
      { status: 403 }
    );
  }

  const res = NextResponse.json({ ok: true, activeWorkspace: target });
  res.cookies.set(WORKSPACE_COOKIE_NAME, target.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
