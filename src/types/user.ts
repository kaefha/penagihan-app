export type AppUserRole = "admin" | "pmo" | "lapangan" | "finance" | "user";

export const APP_USER_ROLES: Array<{ value: AppUserRole; label: string }> = [
  { value: "admin", label: "Administrator" },
  { value: "pmo", label: "PMO / Koordinator" },
  { value: "lapangan", label: "Tim Lapangan / Survei" },
  { value: "finance", label: "Finance / Penagihan" },
  { value: "user", label: "User Standar" },
];

export const USER_ROLE_LABELS: Record<AppUserRole, string> = {
  admin: "Administrator",
  pmo: "PMO / Koordinator",
  lapangan: "Tim Lapangan / Survei",
  finance: "Finance / Penagihan",
  user: "User Standar",
};

export interface StoredUser {
  id: string;
  username: string;
  passwordHash: string;
  name: string;
  email: string;
  phone: string;
  role: AppUserRole;
  jabatan: string;
  divisi: string;
  bio: string;
  avatarPath: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PublicUser = Omit<StoredUser, "passwordHash">;

export const PROFILE_UPDATED_EVENT = "app-user-profile-updated";

export function normalizeUserRole(raw: unknown): AppUserRole {
  const val = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (
    val === "admin" ||
    val === "pmo" ||
    val === "lapangan" ||
    val === "finance" ||
    val === "user"
  ) {
    return val;
  }
  return "user";
}

export function getUserInitials(name?: string, username?: string): string {
  const source = (name || username || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}
