import { NextResponse } from "next/server";
import { getAuthenticatedSessionUser } from "@/lib/auth-server";
import {
  dismissNotification,
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/notifications-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const data = await listNotificationsForUser(auth.user.id);
  return NextResponse.json(data);
}

export async function PATCH(req: Request) {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  let body: { id?: unknown; markAll?: unknown };
  try {
    body = (await req.json()) as { id?: unknown; markAll?: unknown };
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  if (body.markAll === true) {
    await markAllNotificationsRead(auth.user.id);
  } else if (typeof body.id === "string" && body.id.trim()) {
    await markNotificationRead(auth.user.id, body.id.trim());
  }

  const data = await listNotificationsForUser(auth.user.id);
  return NextResponse.json(data);
}

export async function DELETE(req: Request) {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "ID notifikasi wajib diisi." }, { status: 400 });
  }

  await dismissNotification(auth.user.id, id);
  const data = await listNotificationsForUser(auth.user.id);
  return NextResponse.json(data);
}
