import { NextResponse } from "next/server";
import { readDb, writeDb } from "@/lib/local-db";
import type {
  LopDocReadiness,
  LopGeneratedDoc,
  MasterAlatKerja,
  MasterDesignator,
  MasterKontrak,
  MasterLop,
  MasterMandor,
  MasterMandorPrice,
  MasterPenandatangan,
  MasterPersonel,
  MasterSuratPesanan,
  VerificationStageStatus,
} from "@/types/opname";

export const dynamic = "force-dynamic";

type MasterEntity =
  | "lops"
  | "designators"
  | "alatKerja"
  | "mandors"
  | "mandorPrices"
  | "kontraks"
  | "suratPesanans"
  | "personels"
  | "penandatangans"
  | "settings";

function normalizeTokenKey(raw: unknown): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function normalizeDipakaiDi(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.map((x) => String(x || "").trim()).filter(Boolean)));
}

function normalizeVerifStatus(
  raw: unknown,
  fallback: VerificationStageStatus = "menunggu"
): VerificationStageStatus {
  const s = String(raw || "")
    .trim()
    .toLowerCase();
  if (s === "disetujui" || s === "revisi" || s === "menunggu") return s;
  return fallback;
}

function normalizeDocReadiness(raw: unknown, fallback?: LopDocReadiness): LopDocReadiness {
  const obj = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    survei: obj.survei !== undefined ? Boolean(obj.survei) : Boolean(fallback?.survei),
    commissioning:
      obj.commissioning !== undefined ? Boolean(obj.commissioning) : Boolean(fallback?.commissioning),
    ujiTerima:
      obj.ujiTerima !== undefined ? Boolean(obj.ujiTerima) : Boolean(fallback?.ujiTerima),
    abd: obj.abd !== undefined ? Boolean(obj.abd) : Boolean(fallback?.abd),
  };
}

function buildLopRecord(
  id: string,
  item: Record<string, unknown>,
  existing?: MasterLop
): MasterLop {
  const signersRaw =
    typeof item.signers === "object" && item.signers !== null
      ? (item.signers as Record<string, unknown>)
      : undefined;
  const signers: Record<string, string> = signersRaw
    ? Object.fromEntries(
        Object.entries(signersRaw)
          .map(([k, v]) => [k, String(v || "").trim()])
          .filter(([, v]) => Boolean(v))
      )
    : (existing?.signers ?? {});

  const generatedDocs = Array.isArray(item.generatedDocs)
    ? (item.generatedDocs as LopGeneratedDoc[])
    : (existing?.generatedDocs ?? []);

  return {
    id,
    name: String(item.name ?? existing?.name ?? "").trim(),
    area: String(item.area ?? existing?.area ?? "").trim(),
    region: String(item.region ?? existing?.region ?? "").trim(),
    idIhld: String(item.idIhld ?? existing?.idIhld ?? "").trim(),
    zrmm: String(item.zrmm ?? existing?.zrmm ?? "").trim(),
    pmPersonelId: String(item.pmPersonelId ?? existing?.pmPersonelId ?? "").trim(),
    sto: String(item.sto ?? existing?.sto ?? "").trim(),
    pid: String(item.pid ?? existing?.pid ?? "").trim(),
    wbs: String(item.wbs ?? existing?.wbs ?? "").trim(),
    pelaksana: String(item.pelaksana ?? existing?.pelaksana ?? "").trim(),
    suratPesananId: String(item.suratPesananId ?? existing?.suratPesananId ?? "").trim(),
    subcon: String(item.subcon ?? existing?.subcon ?? "").trim(),
    nilaiSp: item.nilaiSp !== undefined ? Number(item.nilaiSp || 0) : (existing?.nilaiSp ?? 0),
    docReadiness: normalizeDocReadiness(item.docReadiness, existing?.docReadiness),
    verifWaspang:
      item.verifWaspang !== undefined
        ? normalizeVerifStatus(item.verifWaspang, existing?.verifWaspang ?? "menunggu")
        : (existing?.verifWaspang ?? "menunggu"),
    verifAdmin:
      item.verifAdmin !== undefined
        ? normalizeVerifStatus(item.verifAdmin, existing?.verifAdmin ?? "menunggu")
        : (existing?.verifAdmin ?? "menunggu"),
    signers,
    generatedDocs,
  };
}

export async function GET() {
  const db = await readDb();
  return NextResponse.json({
    lops: db.lops,
    designators: db.designators,
    alatKerja: db.alatKerja,
    mandors: db.mandors,
    mandorPrices: db.mandorPrices,
    kontraks: db.kontraks,
    suratPesanans: db.suratPesanans,
    personels: db.personels,
    penandatangans: db.penandatangans,
    settings: db.settings,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      entity: MasterEntity;
      item: Record<string, unknown>;
    };
    const db = await readDb();

    if (body.entity === "settings") {
      db.settings = {
        retensiPersen: Number(body.item.retensiPersen ?? db.settings.retensiPersen),
        hdpeToleransiPersen: Number(
          body.item.hdpeToleransiPersen ?? db.settings.hdpeToleransiPersen
        ),
        hdpeHargaPerMeter: Number(body.item.hdpeHargaPerMeter ?? db.settings.hdpeHargaPerMeter),
      };
      await writeDb(db);
      return NextResponse.json({ ok: true, settings: db.settings });
    }

    const id = `${body.entity}-${Date.now()}`;
    if (body.entity === "lops") {
      const created = buildLopRecord(id, body.item);
      if (!created.name) {
        return NextResponse.json({ error: "Nama LOP wajib diisi." }, { status: 400 });
      }
      db.lops.push(created);
    } else if (body.entity === "designators") {
      const hargaMaterial = Number(body.item.hargaMaterial ?? 0);
      const hargaJasa = Number(body.item.hargaJasa ?? 0);
      const created: MasterDesignator = {
        id,
        code: String(body.item.code || "").trim(),
        jenis: String(body.item.jenis || "").trim(),
        satuan: String(body.item.satuan || "").trim(),
        hargaSatuan: Number(body.item.hargaSatuan || 0),
        hargaMaterial: Number.isFinite(hargaMaterial) ? hargaMaterial : 0,
        hargaJasa: Number.isFinite(hargaJasa) ? hargaJasa : 0,
      };
      if (!created.code || !created.jenis) {
        return NextResponse.json(
          { error: "Kode dan Jenis Designator wajib diisi." },
          { status: 400 }
        );
      }
      db.designators.push(created);
    } else if (body.entity === "alatKerja") {
      const created: MasterAlatKerja = {
        id,
        name: String(body.item.name || "").trim(),
      };
      if (!created.name) {
        return NextResponse.json({ error: "Nama Alat Kerja wajib diisi." }, { status: 400 });
      }
      db.alatKerja.push(created);
    } else if (body.entity === "mandors") {
      const created: MasterMandor = {
        id,
        name: String(body.item.name || "").trim(),
        noKtp: String(body.item.noKtp || "").trim(),
        noTelp: String(body.item.noTelp || "").trim(),
        noRek: String(body.item.noRek || "").trim(),
      };
      if (!created.name) {
        return NextResponse.json({ error: "Nama Mandor wajib diisi." }, { status: 400 });
      }
      db.mandors.push(created);
    } else if (body.entity === "mandorPrices") {
      const mandorId = String(body.item.mandorId || "").trim();
      const designatorId = String(body.item.designatorId || "").trim();
      const hargaSatuan = Number(body.item.hargaSatuan ?? 0);
      if (!mandorId || !designatorId) {
        return NextResponse.json(
          { error: "Mandor dan Designator wajib dipilih." },
          { status: 400 }
        );
      }
      const existingIdx = db.mandorPrices.findIndex(
        (mp) => mp.mandorId === mandorId && mp.designatorId === designatorId
      );
      if (existingIdx >= 0) {
        db.mandorPrices[existingIdx].hargaSatuan = hargaSatuan;
        await writeDb(db);
        return NextResponse.json({ ok: true, id: db.mandorPrices[existingIdx].id });
      }
      const created: MasterMandorPrice = {
        id,
        mandorId,
        designatorId,
        hargaSatuan,
      };
      db.mandorPrices.push(created);
    } else if (body.entity === "kontraks") {
      const created: MasterKontrak = {
        id,
        noKhs: String(body.item.noKhs || "").trim(),
        judul: String(body.item.judul || "").trim(),
        tanggal: String(body.item.tanggal || "").trim(),
      };
      if (!created.noKhs || !created.judul) {
        return NextResponse.json(
          { error: "No. KHS dan Judul Kontrak wajib diisi." },
          { status: 400 }
        );
      }
      db.kontraks.push(created);
    } else if (body.entity === "suratPesanans") {
      const created: MasterSuratPesanan = {
        id,
        noSp: String(body.item.noSp || "").trim(),
        pekerjaan: String(body.item.pekerjaan || "").trim(),
        kontrakId: String(body.item.kontrakId || "").trim(),
        tanggalSp: String(body.item.tanggalSp || "").trim(),
      };
      if (!created.noSp || !created.pekerjaan) {
        return NextResponse.json(
          { error: "No. SP dan Pekerjaan wajib diisi." },
          { status: 400 }
        );
      }
      db.suratPesanans.push(created);
    } else if (body.entity === "personels") {
      const created: MasterPersonel = {
        id,
        nama: String(body.item.nama || "").trim(),
        nik: String(body.item.nik || "").trim(),
        jabatan: String(body.item.jabatan || "").trim(),
      };
      if (!created.nama) {
        return NextResponse.json({ error: "Nama Personel wajib diisi." }, { status: 400 });
      }
      db.personels.push(created);
    } else if (body.entity === "penandatangans") {
      const slot = String(body.item.slot || "").trim();
      const tokenKey = normalizeTokenKey(body.item.tokenKey);
      if (!slot || !tokenKey) {
        return NextResponse.json(
          { error: "Nama Slot dan Kode Token wajib diisi." },
          { status: 400 }
        );
      }
      if (db.penandatangans.some((p) => p.tokenKey === tokenKey)) {
        return NextResponse.json(
          { error: `Token "${tokenKey}" sudah digunakan pada slot lain.` },
          { status: 400 }
        );
      }
      const created: MasterPenandatangan = {
        id,
        slot,
        tokenKey,
        dipakaiDi: normalizeDipakaiDi(body.item.dipakaiDi),
        defaultPersonelId: String(body.item.defaultPersonelId || "").trim(),
      };
      db.penandatangans.push(created);
    } else {
      return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });
    }

    await writeDb(db);
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan master data." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as {
      entity: Exclude<MasterEntity, "settings">;
      item: { id: string } & Record<string, unknown>;
    };
    const db = await readDb();

    if (body.entity === "lops") {
      const idx = db.lops.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const updated = buildLopRecord(body.item.id, body.item, db.lops[idx]);
      if (!updated.name) {
        return NextResponse.json({ error: "Nama LOP wajib diisi." }, { status: 400 });
      }
      db.lops[idx] = updated;
    } else if (body.entity === "designators") {
      const idx = db.designators.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const hargaMaterial = Number(
        body.item.hargaMaterial ?? db.designators[idx].hargaMaterial ?? 0
      );
      const hargaJasa = Number(body.item.hargaJasa ?? db.designators[idx].hargaJasa ?? 0);
      db.designators[idx] = {
        id: body.item.id,
        code: String(body.item.code ?? db.designators[idx].code).trim(),
        jenis: String(body.item.jenis ?? db.designators[idx].jenis).trim(),
        satuan: String(body.item.satuan ?? db.designators[idx].satuan).trim(),
        hargaSatuan: Number(body.item.hargaSatuan ?? db.designators[idx].hargaSatuan),
        hargaMaterial: Number.isFinite(hargaMaterial) ? hargaMaterial : 0,
        hargaJasa: Number.isFinite(hargaJasa) ? hargaJasa : 0,
      };
    } else if (body.entity === "alatKerja") {
      const idx = db.alatKerja.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      db.alatKerja[idx] = {
        id: body.item.id,
        name: String(body.item.name ?? db.alatKerja[idx].name).trim(),
      };
    } else if (body.entity === "mandors") {
      const idx = db.mandors.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      db.mandors[idx] = {
        id: body.item.id,
        name: String(body.item.name ?? db.mandors[idx].name).trim(),
        noKtp: String(body.item.noKtp ?? db.mandors[idx].noKtp).trim(),
        noTelp: String(body.item.noTelp ?? db.mandors[idx].noTelp).trim(),
        noRek: String(body.item.noRek ?? db.mandors[idx].noRek).trim(),
      };
    } else if (body.entity === "mandorPrices") {
      const idx = db.mandorPrices.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      db.mandorPrices[idx] = {
        id: body.item.id,
        mandorId: String(body.item.mandorId ?? db.mandorPrices[idx].mandorId).trim(),
        designatorId: String(body.item.designatorId ?? db.mandorPrices[idx].designatorId).trim(),
        hargaSatuan: Number(body.item.hargaSatuan ?? db.mandorPrices[idx].hargaSatuan),
      };
    } else if (body.entity === "kontraks") {
      const idx = db.kontraks.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const noKhs = String(body.item.noKhs ?? db.kontraks[idx].noKhs).trim();
      const judul = String(body.item.judul ?? db.kontraks[idx].judul).trim();
      if (!noKhs || !judul) {
        return NextResponse.json(
          { error: "No. KHS dan Judul Kontrak wajib diisi." },
          { status: 400 }
        );
      }
      db.kontraks[idx] = {
        id: body.item.id,
        noKhs,
        judul,
        tanggal: String(body.item.tanggal ?? db.kontraks[idx].tanggal).trim(),
      };
    } else if (body.entity === "suratPesanans") {
      const idx = db.suratPesanans.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const noSp = String(body.item.noSp ?? db.suratPesanans[idx].noSp).trim();
      const pekerjaan = String(body.item.pekerjaan ?? db.suratPesanans[idx].pekerjaan).trim();
      if (!noSp || !pekerjaan) {
        return NextResponse.json(
          { error: "No. SP dan Pekerjaan wajib diisi." },
          { status: 400 }
        );
      }
      db.suratPesanans[idx] = {
        id: body.item.id,
        noSp,
        pekerjaan,
        kontrakId: String(body.item.kontrakId ?? db.suratPesanans[idx].kontrakId).trim(),
        tanggalSp: String(body.item.tanggalSp ?? db.suratPesanans[idx].tanggalSp).trim(),
      };
    } else if (body.entity === "personels") {
      const idx = db.personels.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const nama = String(body.item.nama ?? db.personels[idx].nama).trim();
      if (!nama) {
        return NextResponse.json({ error: "Nama Personel wajib diisi." }, { status: 400 });
      }
      db.personels[idx] = {
        id: body.item.id,
        nama,
        nik: String(body.item.nik ?? db.personels[idx].nik).trim(),
        jabatan: String(body.item.jabatan ?? db.personels[idx].jabatan).trim(),
      };
    } else if (body.entity === "penandatangans") {
      const idx = db.penandatangans.findIndex((x) => x.id === body.item.id);
      if (idx === -1) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
      const slot = String(body.item.slot ?? db.penandatangans[idx].slot).trim();
      const tokenKey =
        body.item.tokenKey !== undefined
          ? normalizeTokenKey(body.item.tokenKey)
          : db.penandatangans[idx].tokenKey;
      if (!slot || !tokenKey) {
        return NextResponse.json(
          { error: "Nama Slot dan Kode Token wajib diisi." },
          { status: 400 }
        );
      }
      if (db.penandatangans.some((p) => p.id !== body.item.id && p.tokenKey === tokenKey)) {
        return NextResponse.json(
          { error: `Token "${tokenKey}" sudah digunakan pada slot lain.` },
          { status: 400 }
        );
      }
      db.penandatangans[idx] = {
        id: body.item.id,
        slot,
        tokenKey,
        dipakaiDi:
          body.item.dipakaiDi !== undefined
            ? normalizeDipakaiDi(body.item.dipakaiDi)
            : db.penandatangans[idx].dipakaiDi,
        defaultPersonelId: String(
          body.item.defaultPersonelId ?? db.penandatangans[idx].defaultPersonelId
        ).trim(),
      };
    } else {
      return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });
    }

    await writeDb(db);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui master data." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const entity = searchParams.get("entity") as Exclude<MasterEntity, "settings"> | null;
    const id = searchParams.get("id");

    if (!entity || !id) {
      return NextResponse.json({ error: "Parameter tidak valid." }, { status: 400 });
    }

    const db = await readDb();
    if (entity === "lops") db.lops = db.lops.filter((x) => x.id !== id);
    else if (entity === "designators") db.designators = db.designators.filter((x) => x.id !== id);
    else if (entity === "alatKerja") db.alatKerja = db.alatKerja.filter((x) => x.id !== id);
    else if (entity === "mandors") {
      db.mandors = db.mandors.filter((x) => x.id !== id);
      db.mandorPrices = db.mandorPrices.filter((x) => x.mandorId !== id);
    } else if (entity === "mandorPrices") {
      db.mandorPrices = db.mandorPrices.filter((x) => x.id !== id);
    } else if (entity === "kontraks") {
      db.kontraks = db.kontraks.filter((x) => x.id !== id);
      db.suratPesanans = db.suratPesanans.map((sp) =>
        sp.kontrakId === id ? { ...sp, kontrakId: "" } : sp
      );
    } else if (entity === "suratPesanans") {
      db.suratPesanans = db.suratPesanans.filter((x) => x.id !== id);
      db.lops = db.lops.map((l) => (l.suratPesananId === id ? { ...l, suratPesananId: "" } : l));
    } else if (entity === "personels") {
      db.personels = db.personels.filter((x) => x.id !== id);
      db.penandatangans = db.penandatangans.map((p) =>
        p.defaultPersonelId === id ? { ...p, defaultPersonelId: "" } : p
      );
      db.lops = db.lops.map((l) => {
        const nextSigners = l.signers
          ? Object.fromEntries(Object.entries(l.signers).filter(([, pId]) => pId !== id))
          : {};
        return {
          ...l,
          pmPersonelId: l.pmPersonelId === id ? "" : l.pmPersonelId,
          signers: nextSigners,
        };
      });
    } else if (entity === "penandatangans") {
      db.penandatangans = db.penandatangans.filter((x) => x.id !== id);
    } else return NextResponse.json({ error: "Entity tidak valid." }, { status: 400 });

    await writeDb(db);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus master data." },
      { status: 500 }
    );
  }
}
