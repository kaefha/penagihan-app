import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { createTempWorkDir, removeTempWorkDir, runCadEngine } from "@/lib/cad-runner";

export async function POST(request: Request) {
  let workDir: string | null = null;
  try {
    const body = (await request.json()) as {
      bounds?: [number, number, number, number];
      features?: unknown[];
      bufferMeters?: number;
    };

    if (Array.isArray(body.features) && body.features.length > 0) {
      workDir = await createTempWorkDir("cad-corridor");
      const payloadPath = path.join(workDir, "corridor.json");
      await fs.writeFile(
        payloadPath,
        JSON.stringify({
          features: body.features,
          bufferMeters: Number(body.bufferMeters) || 150,
        }),
        "utf-8"
      );
      const result = await runCadEngine(["fetch-roads-corridor", payloadPath]);
      return NextResponse.json(result);
    }

    if (!Array.isArray(body.bounds) || body.bounds.length !== 4) {
      return NextResponse.json(
        { error: "Parameter bounds [south, west, north, east] tidak valid." },
        { status: 400 }
      );
    }

    const [south, west, north, east] = body.bounds.map(Number);
    if (![south, west, north, east].every(Number.isFinite)) {
      return NextResponse.json({ error: "Koordinat bounds harus berupa angka." }, { status: 400 });
    }

    const result = await runCadEngine([
      "fetch-roads",
      String(south),
      String(west),
      String(north),
      String(east),
    ]);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Gagal mengambil data jalan.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (workDir) await removeTempWorkDir(workDir);
  }
}
