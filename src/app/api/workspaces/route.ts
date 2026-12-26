import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createNotification } from "@/lib/notifications-db";
import {
  getActiveWorkspaceContext,
  readWorkspacesDb,
  writeWorkspacesDb,
} from "@/lib/workspace-db";
import {
  WORKSPACE_COOKIE_NAME,
  type WorkspaceProject,
  type WorkspaceProjectType,
} from "@/types/workspace";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getActiveWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  return NextResponse.json({
    workspaces: ctx.accessibleWorkspaces,
    activeWorkspaceId: ctx.activeWorkspaceId,
    activeWorkspace: ctx.activeWorkspace,
    isAdmin: ctx.isAdmin,
  });
}

export async function POST(req: Request) {
  const ctx = await getActiveWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }
  if (!ctx.isAdmin) {
    return NextResponse.json(
      { error: "Hanya Admin yang dapat membuat project / workspace baru." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json(
      { error: "Nama project / workspace wajib diisi." },
      { status: 400 }
    );
  }

  const code =
    typeof body.code === "string" && body.code.trim()
      ? body.code.trim().toUpperCase()
      : `PRJ-${String(ctx.allWorkspaces.length + 1).padStart(2, "0")}`;
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const icon =
    typeof body.icon === "string" && body.icon.trim() ? body.icon.trim() : "📁";
  const projectType: WorkspaceProjectType =
    body.projectType === "MBB" ? "MBB" : "FBB";

  const rawMembers = Array.isArray(body.memberIds)
    ? body.memberIds.map((m) => String(m).trim()).filter(Boolean)
    : [];
  const memberIds = Array.from(new Set([ctx.auth.user.id, ...rawMembers]));

  const now = new Date().toISOString();
  const created: WorkspaceProject = {
    id: `ws_${crypto.randomUUID().slice(0, 8)}`,
    name,
    code,
    projectType,
    description,
    icon,
    memberIds,
    createdBy: ctx.auth.user.id,
    createdAt: now,
    updatedAt: now,
  };

  const db = await readWorkspacesDb();
  db.workspaces.push(created);
  await writeWorkspacesDb(db);

  const otherMembers = memberIds.filter((id) => id !== ctx.auth.user.id);
  if (otherMembers.length > 0) {
    await createNotification({
      recipientUserIds: otherMembers,
      workspaceId: created.id,
      type: "workspace",
      title: `Project Baru: ${created.name}`,
      message: `${ctx.auth.user.name} menambahkan Anda ke workspace project ${created.name} (${created.code}).`,
      href: "/",
      actorName: ctx.auth.user.name,
    });
  }

  const res = NextResponse.json({ workspace: created }, { status: 201 });
  if (body.switchToNew) {
    res.cookies.set(WORKSPACE_COOKIE_NAME, created.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return res;
}

export async function PATCH(req: Request) {
  const ctx = await getActiveWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }
  if (!ctx.isAdmin) {
    return NextResponse.json(
      { error: "Hanya Admin yang dapat mengubah project / workspace." },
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
    return NextResponse.json({ error: "ID workspace wajib diisi." }, { status: 400 });
  }

  const db = await readWorkspacesDb();
  const idx = db.workspaces.findIndex((w) => w.id === id);
  if (idx < 0) {
    return NextResponse.json({ error: "Workspace tidak ditemukan." }, { status: 404 });
  }

  const existing = db.workspaces[idx];
  const nextName =
    typeof body.name === "string" ? body.name.trim() : existing.name;
  if (!nextName) {
    return NextResponse.json(
      { error: "Nama project / workspace wajib diisi." },
      { status: 400 }
    );
  }

  const nextMemberIds = Array.isArray(body.memberIds)
    ? Array.from(
        new Set(body.memberIds.map((m) => String(m).trim()).filter(Boolean))
      )
    : existing.memberIds;

  const addedMembers = nextMemberIds.filter(
    (m) => !existing.memberIds.includes(m) && m !== ctx.auth.user.id
  );

  const updated: WorkspaceProject = {
    ...existing,
    name: nextName,
    code:
      typeof body.code === "string" && body.code.trim()
        ? body.code.trim().toUpperCase()
        : existing.code,
    projectType:
      body.projectType === "MBB"
        ? "MBB"
        : body.projectType === "FBB"
          ? "FBB"
          : (existing.projectType ?? "FBB"),
    description:
      typeof body.description === "string"
        ? body.description.trim()
        : existing.description,
    icon:
      typeof body.icon === "string" && body.icon.trim()
        ? body.icon.trim()
        : existing.icon,
    memberIds: nextMemberIds,
    updatedAt: new Date().toISOString(),
  };

  db.workspaces[idx] = updated;
  await writeWorkspacesDb(db);

  if (addedMembers.length > 0) {
    await createNotification({
      recipientUserIds: addedMembers,
      workspaceId: updated.id,
      type: "workspace",
      title: `Akses Project: ${updated.name}`,
      message: `${ctx.auth.user.name} menugaskan Anda ke workspace project ${updated.name} (${updated.code}).`,
      href: "/",
      actorName: ctx.auth.user.name,
    });
  }

  return NextResponse.json({ workspace: updated });
}

export async function DELETE(req: Request) {
  const ctx = await getActiveWorkspaceContext();
  if (!ctx) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }
  if (!ctx.isAdmin) {
    return NextResponse.json(
      { error: "Hanya Admin yang dapat menghapus project / workspace." },
      { status: 403 }
    );
  }

  const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "ID workspace wajib diisi." }, { status: 400 });
  }

  const db = await readWorkspacesDb();
  if (db.workspaces.length <= 1) {
    return NextResponse.json(
      { error: "Minimal harus ada satu workspace project yang tersisa." },
      { status: 400 }
    );
  }

  const idx = db.workspaces.findIndex((w) => w.id === id);
  if (idx < 0) {
    return NextResponse.json({ error: "Workspace tidak ditemukan." }, { status: 404 });
  }

  db.workspaces.splice(idx, 1);
  await writeWorkspacesDb(db);

  return NextResponse.json({ ok: true });
}
