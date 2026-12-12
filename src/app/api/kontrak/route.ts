import { NextResponse } from "next/server";
import {
  ALLOWED_KONTRAK_DOC_TYPES,
  readKontrakDocs,
  writeKontrakDocs,
} from "@/lib/kontrak-db";
import { createDefaultKontrakDocument } from "@/lib/kontrak-defaults";
import type { KontrakDocType, KontrakDocumentRecord } from "@/types/opname";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const typeParam = searchParams.get("type")?.trim() as KontrakDocType | undefined;
  const docs = await readKontrakDocs();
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
