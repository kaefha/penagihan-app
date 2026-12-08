import { NextResponse } from "next/server";
import { runCadEngine } from "@/lib/cad-runner";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      bounds?: [number, number, number, number];
    };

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
  }
}
