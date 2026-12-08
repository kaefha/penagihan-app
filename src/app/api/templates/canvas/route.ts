import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { buildBaTokenMapForLop } from "@/lib/ba-docx-generator";
import { readDb } from "@/lib/local-db";
import { readLopDetail } from "@/lib/lop-detail-db";
import {
  applyCanvasPatchesToDocxBuffer,
  parseDocxToCanvasModel,
} from "@/lib/template-canvas";
import {
  createDefaultManifest,
  extractTokensFromDocxBuffer,
  readTemplatesDb,
  resolveTemplateFilePath,
  sanitizeTemplateSegment,
  TEMPLATES_FILE_ROOT,
  writeTemplatesDb,
} from "@/lib/template-db";
import type {
  CanvasParagraphPatch,
  DocTemplateVersion,
} from "@/types/opname";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = (searchParams.get("id") ?? "").trim();
  const lopId = (searchParams.get("lopId") ?? "").trim();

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
    return NextResponse.json({ error: "Path template tidak valid." }, { status: 400 });
  }

  try {
    const buf = await fs.readFile(filePath);
    const model = await parseDocxToCanvasModel(buf);
    let tokenValues: Record<string, string> | null = null;

    if (lopId && lopId !== "NONE") {
      const appDb = await readDb();
      const lop = appDb.lops.find((l) => l.id === lopId);
      if (lop) {
        const detail = await readLopDetail(lop.id);
        tokenValues = buildBaTokenMapForLop({
          docType: target.docType,
          db: appDb,
          lop,
          detail,
          customTokens: db.customTokens,
        });
      }
    }

    return NextResponse.json({
      template: target,
      model,
      tokenValues,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal membaca isi template." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as {
      id?: string;
      saveMode?: "overwrite" | "newVersion";
      patches?: CanvasParagraphPatch[];
    };

    const id = String(body.id ?? "").trim();
    const saveMode = body.saveMode === "newVersion" ? "newVersion" : "overwrite";
    const patches = Array.isArray(body.patches) ? body.patches : [];

    if (!id) {
      return NextResponse.json({ error: "ID template wajib disertakan." }, { status: 400 });
    }

    const db = await readTemplatesDb();
    const targetIdx = db.templates.findIndex((t) => t.id === id);
    if (targetIdx < 0) {
      return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
    }
    const target = db.templates[targetIdx];

    const srcPath = resolveTemplateFilePath(target.docType, target.fileName);
    if (!srcPath) {
      return NextResponse.json({ error: "Path template tidak valid." }, { status: 400 });
    }

    const srcBuf = await fs.readFile(srcPath);
    const nextBuf = await applyCanvasPatchesToDocxBuffer(srcBuf, patches);
    const tokens = await extractTokensFromDocxBuffer(nextBuf);

    let savedRecord: DocTemplateVersion;

    if (saveMode === "newVersion") {
      const sameType = db.templates.filter((t) => t.docType === target.docType);
      const nextVersion = sameType.reduce((maxV, t) => Math.max(maxV, t.version), 0) + 1;
      const safeOrig = sanitizeTemplateSegment(target.originalName) || "template.docx";
      const storedFileName = `v${nextVersion}-${Date.now()}-${safeOrig}`;
      const destPath = resolveTemplateFilePath(target.docType, storedFileName);
      if (!destPath) {
        return NextResponse.json({ error: "Path penyimpanan tidak valid." }, { status: 400 });
      }

      await fs.mkdir(path.join(TEMPLATES_FILE_ROOT, target.docType), { recursive: true });
      await fs.writeFile(destPath, nextBuf);

      db.templates = db.templates.map((t) =>
        t.docType === target.docType ? { ...t, active: false } : t
      );

      savedRecord = {
        id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docType: target.docType,
        version: nextVersion,
        fileName: storedFileName,
        originalName: target.originalName,
        tokens,
        active: true,
        uploadedAt: new Date().toISOString(),
        manifest: target.manifest ?? createDefaultManifest(),
      };

      db.templates.unshift(savedRecord);
    } else {
      await fs.writeFile(srcPath, nextBuf);
      savedRecord = {
        ...target,
        tokens,
      };
      db.templates[targetIdx] = savedRecord;
    }

    await writeTemplatesDb(db);
    const nextModel = await parseDocxToCanvasModel(nextBuf);

    return NextResponse.json({
      ok: true,
      template: savedRecord,
      model: nextModel,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan perubahan canvas." },
      { status: 500 }
    );
  }
}
