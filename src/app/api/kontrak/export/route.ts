import { NextResponse } from "next/server";
import { readKontrakDocs, sanitizeKontrakSegment } from "@/lib/kontrak-db";
import { KONTRAK_PAGE_META } from "@/lib/kontrak-defaults";
import { generateKontrakDocxBuffer } from "@/lib/kontrak-docx-generator";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "Parameter id wajib diisi." }, { status: 400 });
    }

    const docs = await readKontrakDocs();
    const doc = docs.find((d) => d.id === id);
    if (!doc) {
      return NextResponse.json({ error: "Dokumen kontrak tidak ditemukan." }, { status: 404 });
    }

    const buf = await generateKontrakDocxBuffer(doc);
    const prefix = KONTRAK_PAGE_META[doc.docType]?.filePrefix ?? "Kontrak";
    const mandorSlug = sanitizeKontrakSegment(doc.mandorName || "Mandor");
    const fileName = `${prefix}_${mandorSlug}.docx`;

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal mengekspor dokumen kontrak." },
      { status: 500 }
    );
  }
}
