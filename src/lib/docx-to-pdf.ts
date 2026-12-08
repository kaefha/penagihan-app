import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const PDF_CACHE_DIR = path.join(process.cwd(), "data", "cache", "pdf-preview");

let wordComQueue: Promise<void> = Promise.resolve();

function enqueueWordTask<T>(task: () => Promise<T>): Promise<T> {
  const next = wordComQueue.then(task, task);
  wordComQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/**
 * Konversi buffer `.docx` menjadi `.pdf` via Microsoft Word COM (Windows) dengan cache SHA-256
 * agar pratinjau dokumen persis dengan hasil buka Microsoft Word.
 */
export async function convertDocxBufferToPdf(docxBuf: Buffer): Promise<Buffer | null> {
  if (process.platform !== "win32") return null;

  const hash = crypto.createHash("sha256").update(docxBuf).digest("hex").slice(0, 24);
  const cachedPdfPath = path.join(PDF_CACHE_DIR, `${hash}.pdf`);

  try {
    return await fs.readFile(cachedPdfPath);
  } catch {
    // Belum ada di cache
  }

  return enqueueWordTask(async () => {
    try {
      return await fs.readFile(cachedPdfPath);
    } catch {
      // Lanjutkan render baru
    }

    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tmpDocx = path.join(os.tmpdir(), `agy-docx-${nonce}.docx`);
    const tmpPdf = path.join(os.tmpdir(), `agy-docx-${nonce}.pdf`);

    try {
      await fs.writeFile(tmpDocx, docxBuf);

      const escapedIn = tmpDocx.replace(/'/g, "''");
      const escapedOut = tmpPdf.replace(/'/g, "''");

      const psScript = [
        "$ErrorActionPreference = 'Stop'",
        `$inPath = '${escapedIn}'`,
        `$outPath = '${escapedOut}'`,
        "Unblock-File -LiteralPath $inPath -ErrorAction SilentlyContinue",
        "$word = $null",
        "$doc = $null",
        "try {",
        "  $word = New-Object -ComObject Word.Application",
        "  $word.Visible = $false",
        "  $word.DisplayAlerts = 0",
        "  $word.AutomationSecurity = 3",
        "  $doc = $word.Documents.Open($inPath, $false, $true, $false, '', '', $true, '', '', 0, $false, $false, $true)",
        "  $doc.ExportAsFixedFormat($outPath, 17)",
        "} finally {",
        "  if ($doc -ne $null) { try { $doc.Close(0) } catch {} }",
        "  if ($word -ne $null) {",
        "    try { $word.Quit() } catch {}",
        "    try { [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) } catch {}",
        "  }",
        "}",
      ].join("\n");

      const encoded = Buffer.from(psScript, "utf16le").toString("base64");
      await execFileAsync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
        { timeout: 25000, windowsHide: true }
      );

      const pdfBuf = await fs.readFile(tmpPdf);
      await fs.mkdir(PDF_CACHE_DIR, { recursive: true });
      await fs.writeFile(cachedPdfPath, pdfBuf).catch(() => {});
      return pdfBuf;
    } catch {
      return null;
    } finally {
      await fs.unlink(tmpDocx).catch(() => {});
      await fs.unlink(tmpPdf).catch(() => {});
    }
  });
}
