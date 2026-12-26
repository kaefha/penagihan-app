import { execFile } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

const SCRIPT_PATH = path.join(process.cwd(), "scripts", "cad_engine.py");

export async function createTempWorkDir(prefix: string): Promise<string> {
  return fs.mkdtemp(path.join(os.tmpdir(), `${prefix}-`));
}

export async function removeTempWorkDir(dir: string): Promise<void> {
  try {
    await fs.rm(dir, { recursive: true, force: true });
  } catch {
    // Best-effort cleanup
  }
}

export async function runCadEngine<T>(args: string[]): Promise<T> {
  try {
    const { stdout } = await execFileAsync("python", [SCRIPT_PATH, ...args], {
      maxBuffer: 50 * 1024 * 1024,
      timeout: 180000,
    });
    const parsed = JSON.parse(stdout) as T & { ok?: boolean; error?: string };
    if (parsed && typeof parsed === "object" && parsed.ok === false && parsed.error) {
      throw new Error(parsed.error);
    }
    return parsed;
  } catch (err: unknown) {
    let parsedError: string | null = null;
    if (err && typeof err === "object" && "stdout" in err && typeof err.stdout === "string") {
      try {
        const parsed = JSON.parse(err.stdout) as { error?: string };
        if (parsed.error) {
          parsedError = parsed.error;
        }
      } catch {
        // Ignore JSON parse fallback
      }
    }
    if (parsedError) {
      throw new Error(parsedError);
    }
    if (err && typeof err === "object" && "killed" in err && err.killed) {
      throw new Error(
        "Proses CAD/Overpass melebihi batas waktu (timeout). Silakan coba lagi atau perkecil area/buffer."
      );
    }
    throw err instanceof Error ? err : new Error("Gagal menjalankan engine CAD.");
  }
}
