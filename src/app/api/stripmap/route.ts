import { NextResponse } from "next/server";
import { createNotification } from "@/lib/notifications-db";
import { readStripmapDocs, writeStripmapDocs } from "@/lib/stripmap-db";
import {
  belongsToWorkspace,
  getActiveWorkspaceContext,
} from "@/lib/workspace-db";
import { DEFAULT_WORKSPACE_ID } from "@/types/workspace";
import type { StripmapDocumentRecord } from "@/types/opname";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getActiveWorkspaceContext();
  const activeWsId = ctx ? ctx.activeWorkspaceId : DEFAULT_WORKSPACE_ID;
  const docs = (await readStripmapDocs()).filter((d) =>
    belongsToWorkspace(d.workspaceId, activeWsId)
  );
  return NextResponse.json({ docs });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      doc?: StripmapDocumentRecord;
    };
    const incoming = body.doc;
    if (!incoming || !incoming.id) {
      return NextResponse.json(
        { error: "Data dokumen Stripmap tidak valid." },
        { status: 400 }
      );
    }

    const ctx = await getActiveWorkspaceContext();
    const activeWsId = ctx?.activeWorkspaceId ?? DEFAULT_WORKSPACE_ID;

    const now = new Date().toISOString();
    const docs = await readStripmapDocs();
    const idx = docs.findIndex((d) => d.id === incoming.id);
    const saved: StripmapDocumentRecord = {
      ...incoming,
      workspaceId:
        idx >= 0 ? docs[idx].workspaceId || activeWsId : incoming.workspaceId || activeWsId,
      createdAt: idx >= 0 ? docs[idx].createdAt : incoming.createdAt || now,
      updatedAt: now,
    };

    if (idx >= 0) {
      docs[idx] = saved;
    } else {
      docs.unshift(saved);
    }
    await writeStripmapDocs(docs);

    if (ctx?.activeWorkspace) {
      const recipients = ctx.activeWorkspace.memberIds.filter(
        (id) => id !== ctx.auth.user.id
      );
      if (recipients.length > 0) {
        await createNotification({
          recipientUserIds: recipients,
          workspaceId: activeWsId,
          type: "dokumen",
          title: idx >= 0 ? "Stripmap PU Diperbarui" : "Stripmap PU Baru",
          message: `${ctx.auth.user.name} menyimpan "${saved.title || saved.namaRuasJalan}" pada project ${ctx.activeWorkspace.name}.`,
          href: "/dokumen/perizinan/stritmappu",
          actorName: ctx.auth.user.name,
        });
      }
    }

    return NextResponse.json({ ok: true, doc: saved });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal menyimpan dokumen Stripmap.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") ?? "").trim();
  if (!id) {
    return NextResponse.json(
      { error: "Parameter id wajib diisi." },
      { status: 400 }
    );
  }
  const docs = await readStripmapDocs();
  const next = docs.filter((d) => d.id !== id);
  await writeStripmapDocs(next);
  return NextResponse.json({ ok: true });
}
