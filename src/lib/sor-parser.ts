import zlib from "zlib";

export interface SorEvent {
  eventNumber: number;
  distanceKm: number;
  slopeDbPerKm: number;
  spliceLossDb: number;
  reflectanceDb: number;
  eventType: string;
}

export interface ParsedSor {
  fileName: string;
  timestampIso: string;
  supplier: string;
  otdrModel: string;
  wavelengthNm: number;
  pulseWidthNs: number;
  groupIndex: number;
  numAverages: number;
  backscatterDb: number;
  rangeKm: number;
  spacingM: number;
  endToEndLossDb: number;
  orlDb: number;
  events: SorEvent[];
  samplesDb: number[]; // relative dB values (higher = stronger signal)
}

function readCString(buf: Buffer, offset: number): { value: string; next: number } {
  let end = offset;
  while (end < buf.length && buf[end] !== 0) end += 1;
  const value = buf.subarray(offset, end).toString("latin1");
  return { value, next: Math.min(buf.length, end + 1) };
}

/**
 * Parse file biner OTDR format Telcordia SR-4731 (.sor) v1.x / v2.x.
 * Mengembalikan `null` bila buffer bukan format .sor yang valid.
 */
export function parseSorBuffer(buf: Buffer, fileName = "trace.sor"): ParsedSor | null {
  if (buf.length < 32) return null;

  let pos = 0;
  let isV2 = false;
  if (buf.subarray(0, 4).toString("latin1") === "Map\0") {
    isV2 = true;
    pos = 4;
  }

  const mapVersion = buf.readUInt16LE(pos);
  pos += 2;
  if (mapVersion < 100 || mapVersion > 300) return null;
  if (mapVersion >= 200) isV2 = true;

  const mapSize = buf.readUInt32LE(pos);
  pos += 4;
  const blockCount = buf.readUInt16LE(pos);
  pos += 2;
  if (blockCount === 0 || blockCount > 64 || mapSize > buf.length) return null;

  const blockInfos: Array<{ id: string; rev: number; size: number }> = [];
  for (let i = 0; i < blockCount; i += 1) {
    if (pos >= mapSize) break;
    const { value: id, next } = readCString(buf, pos);
    pos = next;
    if (pos + 6 > buf.length) break;
    const rev = buf.readUInt16LE(pos);
    const size = buf.readUInt32LE(pos + 2);
    pos += 6;
    blockInfos.push({ id, rev, size });
  }

  const blocks = new Map<string, Buffer>();
  let cursor = mapSize;
  for (const info of blockInfos) {
    if (cursor + info.size > buf.length) break;
    let slice = buf.subarray(cursor, cursor + info.size);
    if (isV2) {
      const prefix = `${info.id}\0`;
      if (slice.subarray(0, prefix.length).toString("latin1") === prefix) {
        slice = slice.subarray(prefix.length);
      }
    }
    blocks.set(info.id, slice);
    cursor += info.size;
  }

  const gen = blocks.get("GenParams");
  const sup = blocks.get("SupParams");
  const fxd = blocks.get("FxdParams");
  const keyEv = blocks.get("KeyEvents");
  const dataPts = blocks.get("DataPts");
  if (!fxd || !dataPts) return null;

  let wavelengthNm = 1310;
  if (gen && gen.length >= 6) {
    let gp = 2; // lang
    gp = readCString(gen, gp).next; // cableId
    gp = readCString(gen, gp).next; // fiberId
    if (isV2 && gp + 2 <= gen.length) {
      gp += 2; // fiberType
    }
    if (gp + 2 <= gen.length) {
      const wl = gen.readUInt16LE(gp);
      if (wl >= 800 && wl <= 1700) wavelengthNm = wl;
    }
  }

  let supplier = "";
  let otdrModel = "";
  if (sup) {
    const s1 = readCString(sup, 0);
    supplier = s1.value.trim();
    const s2 = readCString(sup, s1.next);
    otdrModel = s2.value.trim();
  }

  // FxdParams
  let fp = 0;
  const ts = fxd.readUInt32LE(fp);
  fp += 4;
  const timestampIso =
    ts > 0 ? new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 16) : "-";
  fp += 2; // units
  if (fp + 2 <= fxd.length) {
    const actualWl = fxd.readUInt16LE(fp);
    if (actualWl >= 8000 && actualWl <= 17000) wavelengthNm = actualWl / 10;
    fp += 2;
  }
  fp += 4; // acqOffset
  if (isV2) fp += 4; // acqOffsetDist

  let pulseWidthNs = 10;
  let dataSpacing100ps = 100;
  let totalPointsFxd = 0;
  if (fp + 2 <= fxd.length) {
    const pwCount = Math.max(1, fxd.readUInt16LE(fp));
    fp += 2;
    if (fp + 2 <= fxd.length) pulseWidthNs = fxd.readUInt16LE(fp);
    fp += pwCount * 2;
    if (fp + 4 <= fxd.length) dataSpacing100ps = fxd.readUInt32LE(fp);
    fp += pwCount * 4;
    if (fp + 4 <= fxd.length) totalPointsFxd = fxd.readUInt32LE(fp);
    fp += pwCount * 4;
  }

  let groupIndex = 1.4677;
  if (fp + 4 <= fxd.length) {
    const gi = fxd.readUInt32LE(fp);
    if (gi > 100000 && gi < 200000) groupIndex = gi / 100000;
    fp += 4;
  }

  let backscatterDb = -80;
  if (fp + 2 <= fxd.length) {
    backscatterDb = -fxd.readUInt16LE(fp) / 10;
    fp += 2;
  }

  let numAverages = 0;
  if (fp + 4 <= fxd.length) {
    numAverages = fxd.readUInt32LE(fp);
    fp += 4;
  }

  // Jarak per 100 ps (km) = 1e-10 * (299792.458 / n)
  const kmPer100ps = (299792.458 / groupIndex) * 1e-10;
  const dxKm = (dataSpacing100ps * kmPer100ps) / 10000;
  const spacingM = dxKm * 1000;

  // DataPts
  let dp = 0;
  const numPtsHeader = dataPts.readUInt32LE(dp);
  dp += 4;
  dp += 2; // numTraces
  const tracePtsCount =
    dp + 4 <= dataPts.length ? dataPts.readUInt32LE(dp) : numPtsHeader;
  dp += 4;
  const scaleFactor = dp + 2 <= dataPts.length ? dataPts.readUInt16LE(dp) || 1000 : 1000;
  dp += 2;

  const actualCount = Math.min(tracePtsCount, Math.floor((dataPts.length - dp) / 2));
  const samplesDb: number[] = [];
  for (let i = 0; i < actualCount; i += 1) {
    const raw = dataPts.readUInt16LE(dp + i * 2);
    // SR-4731: nilai lebih kecil = daya lebih tinggi (0 = 65.535 dB di atas noise)
    samplesDb.push(65.535 - raw * 0.001 * (scaleFactor / 1000));
  }

  const pointCount = totalPointsFxd || actualCount;
  const rangeKm = pointCount * dxKm;

  // KeyEvents
  const events: SorEvent[] = [];
  let endToEndLossDb = 0;
  let orlDb = 0;
  if (keyEv && keyEv.length >= 2) {
    let kp = 0;
    const evCount = keyEv.readUInt16LE(kp);
    kp += 2;
    for (let i = 0; i < evCount && kp + 22 <= keyEv.length; i += 1) {
      const eventNumber = keyEv.readUInt16LE(kp);
      kp += 2;
      const timeOfTravel = keyEv.readUInt32LE(kp);
      kp += 4;
      const slopeDbPerKm = keyEv.readInt16LE(kp) / 1000;
      kp += 2;
      const spliceLossDb = keyEv.readInt16LE(kp) / 1000;
      kp += 2;
      const reflectanceDb = keyEv.readInt32LE(kp) / 1000;
      kp += 4;
      const eventType = keyEv.subarray(kp, kp + 8).toString("latin1");
      kp += 8;
      if (isV2) kp += 20; // 5 x uint32 landmark offsets
      kp = readCString(keyEv, kp).next; // comment

      events.push({
        eventNumber,
        distanceKm: timeOfTravel * kmPer100ps,
        slopeDbPerKm,
        spliceLossDb,
        reflectanceDb,
        eventType,
      });
    }
    if (kp + 14 <= keyEv.length) {
      endToEndLossDb = keyEv.readInt32LE(kp) / 1000;
      orlDb = keyEv.readUInt16LE(kp + 12) / 1000;
    }
  }

  return {
    fileName,
    timestampIso,
    supplier,
    otdrModel,
    wavelengthNm,
    pulseWidthNs,
    groupIndex,
    numAverages,
    backscatterDb,
    rangeKm,
    spacingM,
    endToEndLossDb,
    orlDb,
    events,
    samplesDb,
  };
}

// --- Pure-JS PNG Renderer for SOR Card (tanpa dependensi native) ---

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), rowStart + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 6 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "00000", "00110", "01100"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "#": ["01010", "11111", "01010", "01010", "11111", "01010", "00000"],
  "|": ["00100", "00100", "00100", "00100", "00100", "00100", "00100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

/**
 * Render kartu hasil ukur OTDR (.sor) menjadi gambar PNG:
 * header parameter, grafik trace biru, dan tabel event.
 */
export function renderSorCardPng(sor: ParsedSor): Buffer {
  const W = 900;
  const H = 260;
  const rgba = new Uint8Array(W * H * 4);

  const fillRect = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(W, Math.round(x + w));
    const y1 = Math.min(H, Math.round(y + h));
    for (let yy = y0; yy < y1; yy += 1) {
      for (let xx = x0; xx < x1; xx += 1) {
        const idx = (yy * W + xx) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = 255;
      }
    }
  };

  const drawLine = (x0: number, y0: number, x1: number, y1: number, r: number, g: number, b: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s += 1) {
      const px = Math.round(x0 + ((x1 - x0) * s) / steps);
      const py = Math.round(y0 + ((y1 - y0) * s) / steps);
      if (px >= 0 && px < W && py >= 0 && py < H) {
        const idx = (py * W + px) * 4;
        rgba[idx] = r;
        rgba[idx + 1] = g;
        rgba[idx + 2] = b;
        rgba[idx + 3] = 255;
      }
    }
  };

  const drawText = (text: string, x: number, y: number, scale: number, r: number, g: number, b: number) => {
    const up = text.toUpperCase();
    let cx = Math.round(x);
    for (const ch of up) {
      const gMap = GLYPHS[ch] ?? GLYPHS[" "];
      for (let row = 0; row < 7; row += 1) {
        for (let col = 0; col < 5; col += 1) {
          if (gMap[row][col] === "1") {
            fillRect(cx + col * scale, y + row * scale, scale, scale, r, g, b);
          }
        }
      }
      cx += 6 * scale;
    }
  };

  // Latar putih & border kartu
  fillRect(0, 0, W, H, 255, 255, 255);
  fillRect(0, 0, W, 1, 203, 213, 225);
  fillRect(0, H - 1, W, 1, 203, 213, 225);
  fillRect(0, 0, 1, H, 203, 213, 225);
  fillRect(W - 1, 0, 1, H, 203, 213, 225);

  // Header parameter (baris 1-4)
  drawText(sor.fileName, 14, 12, 1.5, 15, 23, 42);
  drawText(`${sor.timestampIso}   ${sor.supplier} ${sor.otdrModel}`.trim(), 14, 28, 1.2, 71, 85, 105);
  drawText(
    `${sor.wavelengthNm.toFixed(1)} NM   LMAX=${sor.rangeKm.toFixed(2)} KM   TP=${sor.pulseWidthNs} NS   N=${sor.groupIndex.toFixed(4)}`,
    14,
    42,
    1.2,
    71,
    85,
    105
  );
  drawText(
    `END-TO-END LOSS: ${sor.endToEndLossDb.toFixed(3)} DB   ORL: ${sor.orlDb.toFixed(3)} DB`,
    520,
    14,
    1.2,
    15,
    23,
    42
  );

  // Plot trace kiri
  const px0 = 14;
  const py0 = 62;
  const pw = 460;
  const ph = 182;
  fillRect(px0, py0, pw, ph, 250, 251, 253);
  for (let gx = 0; gx <= 5; gx += 1) {
    const x = px0 + Math.round((pw * gx) / 5);
    drawLine(x, py0, x, py0 + ph, 226, 232, 240);
  }
  for (let gy = 0; gy <= 4; gy += 1) {
    const y = py0 + Math.round((ph * gy) / 4);
    drawLine(px0, y, px0 + pw, y, 226, 232, 240);
  }

  if (sor.samplesDb.length > 1) {
    let minDb = Infinity;
    let maxDb = -Infinity;
    for (const v of sor.samplesDb) {
      if (v < minDb) minDb = v;
      if (v > maxDb) maxDb = v;
    }
    const span = Math.max(1, maxDb - minDb);
    let prevX = px0;
    let prevY = py0 + ph - 4;
    for (let x = 0; x < pw; x += 1) {
      const sIdx = Math.min(
        sor.samplesDb.length - 1,
        Math.floor((x / (pw - 1)) * (sor.samplesDb.length - 1))
      );
      const norm = (sor.samplesDb[sIdx] - minDb) / span;
      const py = Math.round(py0 + ph - 6 - norm * (ph - 12));
      if (x > 0) drawLine(prevX, prevY, px0 + x, py, 29, 78, 216);
      prevX = px0 + x;
      prevY = py;
    }
  }

  // Tabel event kanan
  const tx = 492;
  const ty = 62;
  fillRect(tx, ty, 394, 18, 241, 245, 249);
  drawText("#   DIST, KM    SPLICE, DB   REFLECT, DB", tx + 6, ty + 5, 1.2, 30, 41, 59);
  const maxEv = Math.min(8, sor.events.length);
  for (let i = 0; i < maxEv; i += 1) {
    const ev = sor.events[i];
    const ry = ty + 24 + i * 18;
    const rowTxt = `${String(ev.eventNumber).padEnd(3, " ")} ${ev.distanceKm.toFixed(4).padEnd(10, " ")} ${ev.spliceLossDb.toFixed(3).padEnd(11, " ")} ${ev.reflectanceDb.toFixed(3)}`;
    drawText(rowTxt, tx + 6, ry, 1.2, 51, 65, 85);
  }

  return encodeRgbaPng(W, H, rgba);
}
