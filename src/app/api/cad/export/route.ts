import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { createTempWorkDir, removeTempWorkDir, runCadEngine } from "@/lib/cad-runner";

interface ExportResult {
  ok: boolean;
  format: "dwg" | "dxf";
  filePath: string;
  epsg: number;
  utmZone: string;
  converter: string;
}

export async function POST(request: Request) {
  let workDir: string | null = null;
  try {
    const body = (await request.json()) as {
      filename?: string;
      features?: unknown[];
      roads?: unknown[];
      options?: {
        includeCoordLabels?: boolean;
        includeRoadLabels?: boolean;
        format?: "dwg" | "dxf";
      };
    };

    const rawName = (body.filename || "export-kml").replace(/[^a-zA-Z0-9_-]/g, "_");
    const basename = rawName || "export-kml";

    workDir = await createTempWorkDir("cad-export");
    const payloadPath = path.join(workDir, "payload.json");
    const outDir = path.join(workDir, "out");
    await fs.writeFile(payloadPath, JSON.stringify(body), "utf-8");

    const result = await runCadEngine<ExportResult>([
      "export-cad",
      payloadPath,
      outDir,
      basename,
    ]);

    const fileBuffer = await fs.readFile(result.filePath);
    const outFilename = `${basename}.${result.format}`;

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${outFilename}"`,
        "X-UTM-Zone": result.utmZone,
        "X-Converter": result.converter,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengonversi ke CAD.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (workDir) await removeTempWorkDir(workDir);
  }
}
