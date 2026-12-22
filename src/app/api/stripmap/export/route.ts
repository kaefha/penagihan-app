import { NextResponse } from "next/server";
import { convertDocxBufferToPdf } from "@/lib/docx-to-pdf";
import { readStripmapDocs, sanitizeStripmapSegment } from "@/lib/stripmap-db";
import { generateStripmapDocxBuffer } from "@/lib/stripmap-docx-generator";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = (searchParams.get("id") ?? "").trim();
    const format = (searchParams.get("format") ?? "pdf").trim().toLowerCase();
    const disposition =
      (searchParams.get("disposition") ?? "attachment").trim().toLowerCase() ===
      "inline"
        ? "inline"
        : "attachment";

    if (!id) {
      return NextResponse.json(
        { error: "Parameter id wajib diisi." },
        { status: 400 }
      );
    }

    const docs = await readStripmapDocs();
    const doc = docs.find((d) => d.id === id);
    if (!doc) {
      return NextResponse.json(
        { error: "Dokumen Stripmap tidak ditemukan." },
        { status: 404 }
      );
    }

    const docxBuf = await generateStripmapDocxBuffer(doc);
    const slug = sanitizeStripmapSegment(doc.title || doc.noRuasJalan || doc.id);

    if (format === "docx") {
      const fileName = `Stripmap_${slug}.docx`;
      return new NextResponse(new Uint8Array(docxBuf), {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const pdfBuf = await convertDocxBufferToPdf(docxBuf);
    if (!pdfBuf) {
      return NextResponse.json(
        {
          error: "Konversi PDF via Microsoft Word tidak tersedia.",
          fallback: "docx-preview",
        },
        { status: 503 }
      );
    }

    const pdfName = `Stripmap_${slug}.pdf`;
    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${pdfName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal mengekspor dokumen Stripmap.",
      },
      { status: 500 }
    );
  }
}
