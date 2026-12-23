import { NextResponse } from "next/server";
import {
  ALLOWED_KONTRAK_DOC_TYPES,
  readKontrakDocs,
  writeKontrakDocs,
} from "@/lib/kontrak-db";
import { createDefaultKontrakDocument } from "@/lib/kontrak-defaults";
import { createNotification } from "@/lib/notifications-db";
import {
  belongsToWorkspace,
  getActiveWorkspaceContext,
} from "@/lib/workspace-db";
import { DEFAULT_WORKSPACE_ID } from "@/types/workspace";
import type { KontrakDocType, KontrakDocumentRecord } from "@/types/opname";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await getActiveWorkspaceContext();
  const activeWsId = ctx ? ctx.activeWorkspaceId : DEFAULT_WORKSPACE_ID;

  const { searchParams } = new URL(request.url);
  const typeParam = searchParams.get("type")?.trim() as KontrakDocType | undefined;
  const docs = (await readKontrakDocs()).filter((d) =>
    belongsToWorkspace(d.workspaceId, activeWsId)
  );
  const filtered =
    typeParam && ALLOWED_KONTRAK_DOC_TYPES.has(typeParam)
      ? docs.filter((d) => d.docType === typeParam)
      : docs;
  return NextResponse.json({ docs: filtered });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<KontrakDocumentRecord>;
    const docType = body.docType;
    if (!docType || !ALLOWED_KONTRAK_DOC_TYPES.has(docType)) {
      return NextResponse.json(
        { error: "Jenis dokumen kontrak tidak valid." },
        { status: 400 }
      );
    }

    const ctx = await getActiveWorkspaceContext();
    const activeWsId = ctx?.activeWorkspaceId ?? DEFAULT_WORKSPACE_ID;

    const docs = await readKontrakDocs();
    const now = new Date().toISOString();
    const existingIdx = body.id ? docs.findIndex((d) => d.id === body.id) : -1;
    const base =
      existingIdx >= 0
        ? docs[existingIdx]
        : createDefaultKontrakDocument(docType, body.id);

    const nextRecord: KontrakDocumentRecord = {
      ...base,
      ...body,
      id: base.id,
      workspaceId: base.workspaceId || activeWsId,
      docType,
      title: String(body.title ?? base.title ?? "").trim() || base.title,
      mandorName: String(body.mandorName ?? base.mandorName ?? "").trim(),
      mandorKtp: String(body.mandorKtp ?? base.mandorKtp ?? "").trim(),
      mandorTelpEmail: String(body.mandorTelpEmail ?? base.mandorTelpEmail ?? "").trim(),
      mandorRek: String(body.mandorRek ?? base.mandorRek ?? "").trim(),
      mandorAlamat: String(body.mandorAlamat ?? base.mandorAlamat ?? "").trim(),
      ktpImagePath: String(body.ktpImagePath ?? base.ktpImagePath ?? "").trim(),
      introText: String(body.introText ?? base.introText ?? ""),
      closingText: String(body.closingText ?? base.closingText ?? ""),
      placeAndDate: String(body.placeAndDate ?? base.placeAndDate ?? ""),
      signers: Array.isArray(body.signers) ? body.signers : base.signers,
      sections: Array.isArray(body.sections) ? body.sections : base.sections,
      createdAt: existingIdx >= 0 ? base.createdAt : now,
      updatedAt: now,
    };

    if (existingIdx >= 0) {
      docs[existingIdx] = nextRecord;
    } else {
      docs.unshift(nextRecord);
    }

    await writeKontrakDocs(docs);

    if (ctx?.activeWorkspace && ctx.activeWorkspace.memberIds.length > 0) {
      const recipients = ctx.activeWorkspace.memberIds.filter(
        (id) => id !== ctx.auth.user.id
      );
      if (recipients.length > 0) {
        const href =
          docType === "pengajuan-upah"
            ? "/kontrak/pengajuan-upah"
            : docType === "pengajuan-gudang"
              ? "/kontrak/pengajuan-gudang"
              : "/kontrak/pekerjaan-mandor";
        await createNotification({
          recipientUserIds: recipients,
          workspaceId: activeWsId,
          type: "kontrak",
          title:
            existingIdx >= 0
              ? `Dokumen Kontrak Diperbarui`
              : `Dokumen Kontrak Baru`,
          message: `${ctx.auth.user.name} menyimpan "${nextRecord.title}" pada project ${ctx.activeWorkspace.name}.`,
          href,
          actorName: ctx.auth.user.name,
        });
      }
    }

    return NextResponse.json({ ok: true, doc: nextRecord });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan dokumen kontrak." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "Parameter id wajib diisi." }, { status: 400 });
    }
    const docs = await readKontrakDocs();
    const next = docs.filter((d) => d.id !== id);
    await writeKontrakDocs(next);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus dokumen kontrak." },
      { status: 500 }
    );
  }
}
