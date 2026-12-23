import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME, verifySessionToken, type SessionPayload } from "@/lib/session";
import { findUserBySession } from "@/lib/users-db";
import type { StoredUser } from "@/types/user";

export async function getAuthenticatedSessionUser(): Promise<{
  session: SessionPayload;
  user: StoredUser;
} | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);
  if (!session) return null;

  const user = await findUserBySession(session);
  if (!user || !user.active) return null;

  return { session, user };
}

export function getSessionTtlSeconds(): number {
  const hours = Number(process.env.AUTH_SESSION_HOURS || "8");
  return Number.isFinite(hours) && hours > 0 ? Math.floor(hours * 3600) : 8 * 3600;
}
