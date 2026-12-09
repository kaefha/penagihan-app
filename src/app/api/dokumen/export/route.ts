import { NextResponse } from "next/server";
import { generateBaDocxBuffer, type BaDocType } from "@/lib/ba-docx-generator";
import { convertDocxBufferToPdf } from "@/lib/docx-to-pdf";
import { readDb } from "@/lib/local-db";
import { readLopDetail } from "@/lib/lop-detail-db";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set<BaDocType>([
  "ba-survei",
  "bact",
  "baut",
  "perizinan-pu",
  "perizinan-desa",
]);

const FILENAME_PREFIX: Record<BaDocType, string> = {
  "ba-survei": "BA_Survei",
  bact: "LACT_BACT",
  baut: "BAUT",
  "perizinan-pu": "Perizinan_PU",
  "perizinan-desa": "Perizinan_Desa",
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lopId = (searchParams.get("lopId") ?? "").trim();
  const typeParam = (searchParams.get("type") ?? "").trim().toLowerCase() as BaDocType;
  const formatParam = (searchParams.get("format") ?? "").trim().toLowerCase();

  if (!lopId || !ALLOWED_TYPES.has(typeParam)) {
    return NextResponse.json(
      { error: "Parameter lopId dan type dokumen wajib valid." },
      { status: 400 }
    );
  }

  const db = await readDb();
  const lop = db.lops.find((item) => item.id === lopId);
  if (!lop) {
    return NextResponse.json({ error: "Data LOP tidak ditemukan." }, { status: 404 });
  }

  const detail = await readLopDetail(lop.id);
  const buffer = await generateBaDocxBuffer({
    docType: typeParam,
    db,
    lop,
    detail,
  });

  const safeLopName = lop.name
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60) || lop.id;

  if (formatParam === "pdf") {
    const pdfBuf = await convertDocxBufferToPdf(buffer);
    if (!pdfBuf) {
      return NextResponse.json(
        { error: "Konversi PDF via Microsoft Word tidak tersedia.", fallback: "docx-preview" },
        { status: 503 }
      );
    }
    const pdfName = `${FILENAME_PREFIX[typeParam]}_${safeLopName}.pdf`;
    return new NextResponse(new Uint8Array(pdfBuf), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${pdfName}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const fileName = `${FILENAME_PREFIX[typeParam]}_${safeLopName}.docx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
