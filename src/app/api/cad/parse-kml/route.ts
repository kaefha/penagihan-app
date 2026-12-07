import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { createTempWorkDir, removeTempWorkDir, runCadEngine } from "@/lib/cad-runner";

export async function POST(request: Request) {
  let workDir: string | null = null;
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const fetchRoads = formData.get("fetchRoads") !== "false";

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "File KML/KMZ tidak ditemukan." }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase();
    if (ext !== ".kml" && ext !== ".kmz") {
      return NextResponse.json({ error: "Format file harus .kml atau .kmz." }, { status: 400 });
    }

    workDir = await createTempWorkDir("kml-parse");
    const inputPath = path.join(workDir, `input${ext}`);
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(inputPath, buffer);

    const args = ["parse-kml", inputPath];
    if (fetchRoads) args.push("--fetch-roads");

    const result = await runCadEngine(args);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal memproses file KML/KMZ.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (workDir) await removeTempWorkDir(workDir);
  }
}
