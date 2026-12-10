import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import {
  injectOrUpdateBactBautPrototypeInDocxBuffer,
  normalizeBactBautEvidenceSettings,
} from "@/lib/bact-baut-evidence-template";
import { normalizeSurveyEvidenceSettings } from "@/lib/survey-evidence-settings";
import { replaceTelkomAksesLogoInDocxBuffer } from "@/lib/logo-mai";
import { injectOrUpdateSurveyPrototypeInDocxBuffer } from "@/lib/survey-evidence-template";
import {
  ALLOWED_TEMPLATE_DOC_TYPES,
  createDefaultManifest,
  extractTokensFromDocxBuffer,
  readTemplatesDb,
  resolveTemplateFilePath,
  sanitizeTemplateSegment,
  TEMPLATES_FILE_ROOT,
  writeTemplatesDb,
} from "@/lib/template-db";
import type {
  CustomDocToken,
  CustomTokenScope,
  DocTemplateVersion,
  TemplateDocType,
  TemplateManifestConfig,
} from "@/types/opname";

export const dynamic = "force-dynamic";

function normalizeTokenKey(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/^\{\{|\}\}$/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizeScope(raw: unknown): CustomTokenScope {
  const s = String(raw ?? "").trim();
  if (s === "ba-survei" || s === "bact" || s === "baut" || s === "bact-baut") {
    return s;
  }
  return "ALL";
}

export async function GET() {
  const db = await readTemplatesDb();
  return NextResponse.json(db);
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";
    const db = await readTemplatesDb();

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const docType = String(formData.get("docType") ?? "").trim().toLowerCase() as TemplateDocType;
      const uploaded = formData.get("file");

      if (!ALLOWED_TEMPLATE_DOC_TYPES.has(docType)) {
        return NextResponse.json(
          { error: "Jenis dokumen harus ba-survei, bact, atau baut." },
          { status: 400 }
        );
      }

      if (!(uploaded instanceof File) || uploaded.size === 0) {
        return NextResponse.json(
          { error: "File template .docx wajib dipilih." },
          { status: 400 }
        );
      }

      if (!uploaded.name.toLowerCase().endsWith(".docx")) {
        return NextResponse.json(
          { error: "Format file template harus .docx." },
          { status: 400 }
        );
      }

      const rawBuf = Buffer.from(await uploaded.arrayBuffer());
      let buf = await replaceTelkomAksesLogoInDocxBuffer(rawBuf);
      if (docType === "ba-survei") {
        buf = await injectOrUpdateSurveyPrototypeInDocxBuffer(
          buf,
          normalizeSurveyEvidenceSettings(null)
        );
      } else if (docType === "bact" || docType === "baut") {
        buf = await injectOrUpdateBactBautPrototypeInDocxBuffer(
          buf,
          docType,
          normalizeBactBautEvidenceSettings(null)
        );
      }
      let tokens: string[] = [];
      try {
        tokens = await extractTokensFromDocxBuffer(buf);
      } catch {
        return NextResponse.json(
          { error: "File .docx tidak valid atau korup saat dibaca." },
          { status: 400 }
        );
      }

      const existingSameType = db.templates.filter((t) => t.docType === docType);
      const nextVersion =
        existingSameType.reduce((maxV, t) => Math.max(maxV, t.version), 0) + 1;
      const hasActive = existingSameType.some((t) => t.active);

      const safeOrig = sanitizeTemplateSegment(uploaded.name) || "template.docx";
      const storedFileName = `v${nextVersion}-${Date.now()}-${safeOrig}`;
      const destPath = resolveTemplateFilePath(docType, storedFileName);
      if (!destPath) {
        return NextResponse.json({ error: "Path penyimpanan tidak valid." }, { status: 400 });
      }

      await fs.mkdir(path.join(TEMPLATES_FILE_ROOT, docType), { recursive: true });
      await fs.writeFile(destPath, buf);

      const record: DocTemplateVersion = {
        id: `tpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docType,
        version: nextVersion,
        fileName: storedFileName,
        originalName: uploaded.name,
        tokens,
        active: !hasActive,
        uploadedAt: new Date().toISOString(),
        manifest: createDefaultManifest(docType),
      };

      db.templates.unshift(record);
      await writeTemplatesDb(db);
      return NextResponse.json({ ok: true, template: record });
    }

    // Tambah Token Kustom
    const body = (await request.json()) as {
      tokenKey?: string;
      value?: string;
      appliesTo?: string;
      description?: string;
    };
    const tokenKey = normalizeTokenKey(body.tokenKey);
    const value = String(body.value ?? "").trim();
    if (!tokenKey) {
      return NextResponse.json({ error: "Nama token wajib diisi (snake_case)." }, { status: 400 });
    }
    if (!value) {
      return NextResponse.json({ error: "Nilai token wajib diisi." }, { status: 400 });
    }

    const dup = db.customTokens.some((t) => t.tokenKey === tokenKey);
    if (dup) {
      return NextResponse.json(
        { error: `Token {{${tokenKey}}} sudah ada.` },
        { status: 409 }
      );
    }

    const tokenRecord: CustomDocToken = {
      id: `tok-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tokenKey,
      value,
      appliesTo: normalizeScope(body.appliesTo),
      description: String(body.description ?? "").trim(),
    };

    db.customTokens.push(tokenRecord);
    await writeTemplatesDb(db);
    return NextResponse.json({ ok: true, customToken: tokenRecord });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memproses permintaan." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: "activate" | "manifest" | "updateToken";
      id?: string;
      manifest?: Partial<TemplateManifestConfig>;
      tokenKey?: string;
      value?: string;
      appliesTo?: string;
      description?: string;
    };
    const db = await readTemplatesDb();
    const id = String(body.id ?? "").trim();
    if (!id) {
      return NextResponse.json({ error: "ID wajib disertakan." }, { status: 400 });
    }

    if (body.action === "activate") {
      const target = db.templates.find((t) => t.id === id);
      if (!target) {
        return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
      }
      db.templates = db.templates.map((t) =>
        t.docType === target.docType ? { ...t, active: t.id === id } : t
      );
      await writeTemplatesDb(db);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "manifest") {
      const idx = db.templates.findIndex((t) => t.id === id);
      if (idx < 0) {
        return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
      }
      const targetTpl = db.templates[idx];
      const normalizedSurvey =
        targetTpl.docType === "ba-survei"
          ? normalizeSurveyEvidenceSettings({
              ...(targetTpl.manifest?.surveyEvidence ?? {}),
              ...(body.manifest?.surveyEvidence ?? {}),
            })
          : undefined;
      db.templates[idx] = {
        ...targetTpl,
        manifest: {
          ...createDefaultManifest(targetTpl.docType),
          ...targetTpl.manifest,
          ...(body.manifest ?? {}),
          ...(normalizedSurvey ? { surveyEvidence: normalizedSurvey } : {}),
        },
      };
      if (targetTpl.docType === "ba-survei" && body.manifest?.surveyEvidence) {
        const tplPath = resolveTemplateFilePath(targetTpl.docType, targetTpl.fileName);
        if (tplPath) {
          try {
            const curBuf = await fs.readFile(tplPath);
            const updatedBuf = await injectOrUpdateSurveyPrototypeInDocxBuffer(
              curBuf,
              normalizedSurvey
            );
            await fs.writeFile(tplPath, updatedBuf);
          } catch {
            // Biarkan penyimpanan manifest tetap berhasil meski file tidak bisa dimutakhirkan
          }
        }
      }
      await writeTemplatesDb(db);
      return NextResponse.json({ ok: true, template: db.templates[idx] });
    }

    if (body.action === "updateToken") {
      const idx = db.customTokens.findIndex((t) => t.id === id);
      if (idx < 0) {
        return NextResponse.json({ error: "Token kustom tidak ditemukan." }, { status: 404 });
      }
      const nextKey = normalizeTokenKey(body.tokenKey ?? db.customTokens[idx].tokenKey);
      const nextVal = String(body.value ?? db.customTokens[idx].value).trim();
      if (!nextKey || !nextVal) {
        return NextResponse.json({ error: "Nama dan nilai token wajib diisi." }, { status: 400 });
      }
      db.customTokens[idx] = {
        ...db.customTokens[idx],
        tokenKey: nextKey,
        value: nextVal,
        appliesTo: body.appliesTo !== undefined ? normalizeScope(body.appliesTo) : db.customTokens[idx].appliesTo,
        description: body.description !== undefined ? String(body.description).trim() : db.customTokens[idx].description,
      };
      await writeTemplatesDb(db);
      return NextResponse.json({ ok: true, customToken: db.customTokens[idx] });
    }

    return NextResponse.json({ error: "Aksi PUT tidak dikenali." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui data template." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const entity = (searchParams.get("entity") ?? "").trim();
  const id = (searchParams.get("id") ?? "").trim();

  if (!entity || !id) {
    return NextResponse.json({ error: "Parameter entity dan id wajib diisi." }, { status: 400 });
  }

  const db = await readTemplatesDb();

  if (entity === "template") {
    const target = db.templates.find((t) => t.id === id);
    if (!target) {
      return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
    }
    const filePath = resolveTemplateFilePath(target.docType, target.fileName);
    if (filePath) {
      await fs.unlink(filePath).catch(() => {});
    }
    db.templates = db.templates.filter((t) => t.id !== id);
    if (target.active) {
      const replacement = db.templates
        .filter((t) => t.docType === target.docType)
        .sort((a, b) => b.version - a.version)[0];
      if (replacement) replacement.active = true;
    }
    await writeTemplatesDb(db);
    return NextResponse.json({ ok: true });
  }

  if (entity === "token") {
    const before = db.customTokens.length;
    db.customTokens = db.customTokens.filter((t) => t.id !== id);
    if (db.customTokens.length === before) {
      return NextResponse.json({ error: "Token tidak ditemukan." }, { status: 404 });
    }
    await writeTemplatesDb(db);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });
}
