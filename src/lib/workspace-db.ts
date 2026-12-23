import fs from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import { getAuthenticatedSessionUser } from "@/lib/auth-server";
import { readUsersDb } from "@/lib/users-db";
import type { StoredUser } from "@/types/user";
import {
  DEFAULT_WORKSPACE_ID,
  WORKSPACE_COOKIE_NAME,
  type WorkspaceProject,
} from "@/types/workspace";

const DATA_DIR = path.join(process.cwd(), "data");
const WORKSPACES_DB_PATH = path.join(DATA_DIR, "workspaces-db.json");

export interface WorkspacesDb {
  workspaces: WorkspaceProject[];
}

export async function readWorkspacesDb(): Promise<WorkspacesDb> {
  try {
    const raw = await fs.readFile(WORKSPACES_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<WorkspacesDb>;
    const list = Array.isArray(parsed.workspaces) ? parsed.workspaces : [];
    if (list.length > 0) {
      return {
        workspaces: list.map((w) => ({
          id: String(w.id || DEFAULT_WORKSPACE_ID),
          name: String(w.name || "Workspace Utama"),
          code: String(w.code || "PRJ-01"),
          description: String(w.description || ""),
          icon: String(w.icon || "📁"),
          memberIds: Array.isArray(w.memberIds)
            ? Array.from(new Set(w.memberIds.map((m) => String(m))))
            : [],
          createdBy: String(w.createdBy || ""),
          createdAt: String(w.createdAt || new Date().toISOString()),
          updatedAt: String(w.updatedAt || new Date().toISOString()),
        })),
      };
    }
  } catch {
    // Auto-seed default workspace below
  }

  const usersDb = await readUsersDb();
  const now = new Date().toISOString();
  const seeded: WorkspacesDb = {
    workspaces: [
      {
        id: DEFAULT_WORKSPACE_ID,
        name: "Project Utama",
        code: "PRJ-01",
        description: "Workspace project bawaan yang menampung data awal aplikasi.",
        icon: "📁",
        memberIds: usersDb.users.map((u) => u.id),
        createdBy: usersDb.users[0]?.id ?? "",
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
  await writeWorkspacesDb(seeded);
  return seeded;
}

export async function writeWorkspacesDb(db: WorkspacesDb): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(WORKSPACES_DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

export function getUserAccessibleWorkspaces(
  user: StoredUser,
  allWorkspaces: WorkspaceProject[]
): WorkspaceProject[] {
  if (user.role === "admin") {
    return allWorkspaces;
  }
  return allWorkspaces.filter((w) => w.memberIds.includes(user.id));
}

export function belongsToWorkspace(
  itemWorkspaceId: string | undefined,
  activeWorkspaceId: string | null
): boolean {
  if (!activeWorkspaceId) return false;
  return (itemWorkspaceId || DEFAULT_WORKSPACE_ID) === activeWorkspaceId;
}

export async function getActiveWorkspaceContext() {
  const auth = await getAuthenticatedSessionUser();
  if (!auth) return null;

  const db = await readWorkspacesDb();
  const accessible = getUserAccessibleWorkspaces(auth.user, db.workspaces);

  const cookieStore = await cookies();
  const requestedId = cookieStore.get(WORKSPACE_COOKIE_NAME)?.value?.trim();

  const activeWorkspace =
    accessible.find((w) => w.id === requestedId) ?? accessible[0] ?? null;

  return {
    auth,
    allWorkspaces: db.workspaces,
    accessibleWorkspaces: accessible,
    activeWorkspace,
    activeWorkspaceId: activeWorkspace?.id ?? null,
    isAdmin: auth.user.role === "admin",
  };
}
