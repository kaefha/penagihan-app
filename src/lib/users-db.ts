import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import type { SessionPayload } from "@/lib/session";
import { normalizeUserRole, type PublicUser, type StoredUser } from "@/types/user";

const DB_DIR = path.join(process.cwd(), "data");
const USERS_DB_PATH = path.join(DB_DIR, "users-db.json");
export const USER_AVATAR_ROOT = path.resolve(DB_DIR, "user-avatars");

interface UsersDatabaseFile {
  users: StoredUser[];
}

export function hashUserPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

export function verifyUserPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !password) return false;
  if (!storedHash.startsWith("scrypt:")) {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function sanitizeUser(user: StoredUser): PublicUser {
  const { passwordHash: _ignored, ...rest } = user;
  void _ignored;
  return rest;
}

export function normalizeUsername(raw: unknown): string {
  return String(raw ?? "")
    .trim()
    .toLowerCase();
}

export function sanitizeAvatarSegment(raw: string): string {
  return path.basename(raw).replace(/[^a-zA-Z0-9._-]/g, "_");
}

export function resolveUserAvatarPath(fileName: string): string | null {
  const safe = sanitizeAvatarSegment(fileName);
  if (!safe || safe === "." || safe === "..") return null;
  const resolved = path.resolve(USER_AVATAR_ROOT, safe);
  if (!resolved.startsWith(USER_AVATAR_ROOT + path.sep)) return null;
  return resolved;
}

function buildSeedAdmin(): StoredUser {
  const now = new Date().toISOString();
  const username = normalizeUsername(process.env.AUTH_USERNAME || "admin") || "admin";
  const password = process.env.AUTH_PASSWORD || "admin123";
  return {
    id: "usr-admin",
    username,
    passwordHash: hashUserPassword(password),
    name: "Administrator",
    email: "",
    phone: "",
    role: "admin",
    jabatan: "Administrator Sistem",
    divisi: "Manajemen & PMO",
    bio: "",
    avatarPath: "",
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeStoredUser(raw: Partial<StoredUser>, idx: number): StoredUser {
  const now = new Date().toISOString();
  const username = normalizeUsername(raw.username) || `user${idx + 1}`;
  return {
    id: String(raw.id || `usr-${idx + 1}`).trim(),
    username,
    passwordHash: String(raw.passwordHash || ""),
    name: String(raw.name || username).trim(),
    email: String(raw.email || "").trim(),
    phone: String(raw.phone || "").trim(),
    role: normalizeUserRole(raw.role),
    jabatan: String(raw.jabatan || "").trim(),
    divisi: String(raw.divisi || "").trim(),
    bio: String(raw.bio || "").trim(),
    avatarPath: String(raw.avatarPath || "").trim(),
    active: raw.active !== undefined ? Boolean(raw.active) : true,
    createdAt: String(raw.createdAt || now),
    updatedAt: String(raw.updatedAt || now),
  };
}

export async function readUsersDb(): Promise<UsersDatabaseFile> {
  try {
    const raw = await fs.readFile(USERS_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<UsersDatabaseFile>;
    const rawList = Array.isArray(parsed.users) ? parsed.users : [];
    const users = rawList.map(normalizeStoredUser).filter((u) => Boolean(u.username));
    if (users.length === 0) {
      const seeded: UsersDatabaseFile = { users: [buildSeedAdmin()] };
      await writeUsersDb(seeded);
      return seeded;
    }
    return { users };
  } catch {
    const seeded: UsersDatabaseFile = { users: [buildSeedAdmin()] };
    await writeUsersDb(seeded);
    return seeded;
  }
}

export async function writeUsersDb(db: UsersDatabaseFile): Promise<void> {
  await fs.mkdir(DB_DIR, { recursive: true });
  await fs.writeFile(USERS_DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

export async function listPublicUsers(): Promise<PublicUser[]> {
  const db = await readUsersDb();
  return db.users.map(sanitizeUser);
}

export async function findUserByLogin(identifier: string): Promise<StoredUser | null> {
  const q = normalizeUsername(identifier);
  if (!q) return null;
  const db = await readUsersDb();
  return (
    db.users.find(
      (u) => u.username.toLowerCase() === q || (u.email && u.email.toLowerCase() === q)
    ) ?? null
  );
}

export async function findUserBySession(session: SessionPayload | null): Promise<StoredUser | null> {
  if (!session) return null;
  const db = await readUsersDb();
  if (session.userId) {
    const byId = db.users.find((u) => u.id === session.userId);
    if (byId) return byId;
  }
  const uname = normalizeUsername(session.username);
  return db.users.find((u) => u.username.toLowerCase() === uname) ?? null;
}
