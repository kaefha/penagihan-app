import fs from "fs/promises";
import { NextResponse } from "next/server";
import {
  appendSurveyAppendicesToDocxBuffer,
  buildBaTokenMapForLop,
} from "@/lib/ba-docx-generator";
import { convertDocxBufferToPdf } from "@/lib/docx-to-pdf";
import { readDb } from "@/lib/local-db";
import { readLopDetail } from "@/lib/lop-detail-db";
import {
  readTemplatesDb,
  renderDocxFromTemplateBuffer,
  resolveTemplateFilePath,
} from "@/lib/template-db";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") ?? "").trim();
  const lopId = (searchParams.get("lopId") ?? "").trim();
  const format = (searchParams.get("format") ?? "").trim().toLowerCase();

  if (!id) {
    return NextResponse.json({ error: "Parameter id wajib diisi." }, { status: 400 });
  }

  const db = await readTemplatesDb();
  const target = db.templates.find((t) => t.id === id);
  if (!target) {
    return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
  }

  const filePath = resolveTemplateFilePath(target.docType, target.fileName);
  if (!filePath) {
    return NextResponse.json({ error: "Path file tidak valid." }, { status: 400 });
  }

  try {
    let buf: Buffer = await fs.readFile(filePath);
    let downloadName = target.originalName.replace(/"/g, "");

    if (lopId) {
      const appDb = await readDb();
      const lop = appDb.lops.find((l) => l.id === lopId);
      if (lop) {
        const detail = await readLopDetail(lop.id);
        const tokenMap = buildBaTokenMapForLop({
          docType: target.docType,
          db: appDb,
          lop,
          detail,
          customTokens: db.customTokens,
        });
        buf = await renderDocxFromTemplateBuffer(buf, tokenMap);
        if (target.docType === "ba-survei") {
          buf = await appendSurveyAppendicesToDocxBuffer({
            baseDocxBuf: buf,
            lopId: lop.id,
            detail,
            includeBoq: target.manifest?.includeBoq ?? true,
            includeEvidence: target.manifest?.includeEvidence ?? true,
            surveyEvidence: target.manifest?.surveyEvidence,
          });
        }
        const safeLop = lop.name
          .replace(/[^a-zA-Z0-9._-]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 40);
        downloadName = `${safeLop}_${downloadName}`;
      }
    }

    if (format === "pdf") {
      const pdfBuf = await convertDocxBufferToPdf(buf);
      if (!pdfBuf) {
        return NextResponse.json(
          { error: "Konversi PDF via Microsoft Word tidak tersedia.", fallback: "docx-preview" },
          { status: 503 }
        );
      }
      const pdfName = downloadName.replace(/\.docx$/i, ".pdf");
      return new NextResponse(new Uint8Array(pdfBuf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="${pdfName}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${downloadName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "File template tidak ditemukan di penyimpanan." },
      { status: 404 }
    );
  }
}
