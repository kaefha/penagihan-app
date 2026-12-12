import { NextResponse } from "next/server";
import { generateCommcaseDocxBuffer } from "@/lib/commcase-docx-generator";
import { convertDocxBufferToPdf } from "@/lib/docx-to-pdf";
import { readDb } from "@/lib/local-db";
import { readLopDetail } from "@/lib/lop-detail-db";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const lopId = decodeURIComponent(id);
  const { searchParams } = new URL(request.url);
  const format = (searchParams.get("format") ?? "pdf").trim().toLowerCase();

  const db = await readDb();
  const lop = db.lops.find((item) => item.id === lopId);
  if (!lop) {
    return NextResponse.json(
      { error: "Data LOP tidak ditemukan." },
      { status: 404 }
    );
  }

  const detail = await readLopDetail(lop.id);
  const docxBuf = await generateCommcaseDocxBuffer({ lop, detail });

  const safeLopName =
    lop.name
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 60) || lop.id;

  if (format === "docx") {
    const fileName = `Commcase_${safeLopName}.docx`;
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
      { error: "Konversi PDF via Microsoft Word tidak tersedia." },
      { status: 503 }
    );
  }

  const pdfName = `Commcase_${safeLopName}.pdf`;
  return new NextResponse(new Uint8Array(pdfBuf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${pdfName}"`,
      "Cache-Control": "no-store",
    },
  });
}
