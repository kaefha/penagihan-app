import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { createTempWorkDir, removeTempWorkDir, runCadEngine } from "@/lib/cad-runner";

interface ExportKmlResult {
  ok: boolean;
  filePath: string;
  featureCount: number;
  layerCount: number;
}

export async function POST(request: Request) {
  let workDir: string | null = null;
  try {
    const body = (await request.json()) as {
      filename?: string;
      docName?: string;
      features?: unknown[];
    };

    const rawName = (body.filename || "export-cad").replace(/[^a-zA-Z0-9_-]/g, "_");
    const basename = rawName || "export-cad";

    workDir = await createTempWorkDir("kml-export");
    const payloadPath = path.join(workDir, "payload.json");
    const outPath = path.join(workDir, "out", `${basename}.kml`);
    await fs.writeFile(payloadPath, JSON.stringify(body), "utf-8");

    const result = await runCadEngine<ExportKmlResult>([
      "export-kml",
      payloadPath,
      outPath,
    ]);

    const fileBuffer = await fs.readFile(result.filePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.google-earth.kml+xml",
        "Content-Disposition": `attachment; filename="${basename}.kml"`,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengekspor ke KML.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (workDir) await removeTempWorkDir(workDir);
  }
}
