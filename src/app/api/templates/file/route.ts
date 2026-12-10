import fs from "fs/promises";
import { NextResponse } from "next/server";
import {
  appendBactBautAppendicesToDocxBuffer,
  appendSurveyAppendicesToDocxBuffer,
  buildBaTokenMapForLop,
} from "@/lib/ba-docx-generator";
import {
  hasBactBautPrototypeInDocxBuffer,
  injectOrUpdateBactBautPrototypeInDocxBuffer,
} from "@/lib/bact-baut-evidence-template";
import { convertDocxBufferToPdf } from "@/lib/docx-to-pdf";
import { readDb } from "@/lib/local-db";
import { replaceTelkomAksesLogoInDocxBuffer } from "@/lib/logo-mai";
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
    let buf: Buffer = await replaceTelkomAksesLogoInDocxBuffer(await fs.readFile(filePath));
    let downloadName = target.originalName.replace(/"/g, "");
    const sp = lopId ? (await readDb()).suratPesanans : null;
    void sp;

    if (lopId) {
      const appDb = await readDb();
      const lop = appDb.lops.find((l) => l.id === lopId);
      if (lop) {
        const detail = await readLopDetail(lop.id);
        const spItem = appDb.suratPesanans.find((s) => s.id === lop.suratPesananId) ?? null;
        const kontrakItem =
          (spItem?.kontrakId
            ? appDb.kontraks.find((k) => k.id === spItem.kontrakId)
            : undefined) ??
          appDb.kontraks.find((k) => k.id === lop.kontrakId) ??
          null;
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
        } else if (target.docType === "bact" || target.docType === "baut") {
          buf = await appendBactBautAppendicesToDocxBuffer({
            baseDocxBuf: buf,
            docType: target.docType,
            lopId: lop.id,
            detail,
            includeEvidence: target.manifest?.includeEvidence ?? true,
            lop,
            sp: spItem,
            kontrak: kontrakItem,
            tokenMap,
            bactBautEvidence: target.manifest?.bactBautEvidence,
          });
        }
        const safeLop = lop.name
          .replace(/[^a-zA-Z0-9._-]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .slice(0, 40);
        downloadName = `${safeLop}_${downloadName}`;
      }
    } else if (
      (target.docType === "bact" || target.docType === "baut") &&
      !(await hasBactBautPrototypeInDocxBuffer(buf))
    ) {
      buf = await injectOrUpdateBactBautPrototypeInDocxBuffer(
        buf,
        target.docType,
        target.manifest?.bactBautEvidence
      );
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
