import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { createTempWorkDir, removeTempWorkDir, runCadEngine } from "@/lib/cad-runner";

export async function POST(request: Request) {
  let workDir: string | null = null;
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const useTemplate = formData.get("useTemplate") === "true";
    const crs = String(formData.get("crs") || "EPSG:32647");

    workDir = await createTempWorkDir("dwg-read");
    let inputPath: string;

    if (useTemplate) {
      inputPath = path.join(process.cwd(), "01 Referensi-Dokumen", "TEMPLATE.dxf");
      await fs.access(inputPath);
    } else {
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "File DWG/DXF tidak ditemukan." }, { status: 400 });
      }
      const ext = path.extname(file.name).toLowerCase();
      if (ext !== ".dwg" && ext !== ".dxf") {
        return NextResponse.json({ error: "Format file harus .dwg atau .dxf." }, { status: 400 });
      }
      inputPath = path.join(workDir, `input${ext}`);
      const buffer = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(inputPath, buffer);
    }

    const result = await runCadEngine(["read-dwg", inputPath, workDir, "--crs", crs]);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal membaca file DWG/DXF.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (workDir) await removeTempWorkDir(workDir);
  }
}
