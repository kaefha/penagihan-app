import { NextResponse } from "next/server";
import { readStripmapDocs, writeStripmapDocs } from "@/lib/stripmap-db";
import type { StripmapDocumentRecord } from "@/types/opname";

export const dynamic = "force-dynamic";

export async function GET() {
  const docs = await readStripmapDocs();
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

    const now = new Date().toISOString();
    const docs = await readStripmapDocs();
    const idx = docs.findIndex((d) => d.id === incoming.id);
    const saved: StripmapDocumentRecord = {
      ...incoming,
      createdAt: idx >= 0 ? docs[idx].createdAt : incoming.createdAt || now,
      updatedAt: now,
    };

    if (idx >= 0) {
      docs[idx] = saved;
    } else {
      docs.unshift(saved);
    }
    await writeStripmapDocs(docs);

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
