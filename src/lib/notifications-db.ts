import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  AppNotification,
  NotificationType,
  PublicNotification,
} from "@/types/notification";

const DATA_DIR = path.join(process.cwd(), "data");
const NOTIFICATIONS_DB_PATH = path.join(DATA_DIR, "notifications-db.json");
const MAX_STORED_NOTIFICATIONS = 300;

interface NotificationsDb {
  notifications: AppNotification[];
}

export async function readNotificationsDb(): Promise<NotificationsDb> {
  try {
    const raw = await fs.readFile(NOTIFICATIONS_DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as Partial<NotificationsDb>;
    const list = Array.isArray(parsed.notifications) ? parsed.notifications : [];
    return { notifications: list };
  } catch {
    return { notifications: [] };
  }
}

export async function writeNotificationsDb(db: NotificationsDb): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const trimmed = db.notifications.slice(0, MAX_STORED_NOTIFICATIONS);
  await fs.writeFile(
    NOTIFICATIONS_DB_PATH,
    JSON.stringify({ notifications: trimmed }, null, 2),
    "utf-8"
  );
}

export async function createNotification(input: {
  recipientUserIds: string[];
  workspaceId?: string;
  type: NotificationType;
  title: string;
  message: string;
  href?: string;
  actorName: string;
}): Promise<AppNotification | null> {
  const recipients = Array.from(
    new Set(input.recipientUserIds.map((r) => r.trim()).filter(Boolean))
  );
  if (recipients.length === 0) return null;

  const db = await readNotificationsDb();
  const item: AppNotification = {
    id: `ntf_${crypto.randomUUID().slice(0, 10)}`,
    recipientUserIds: recipients,
    workspaceId: input.workspaceId,
    type: input.type,
    title: input.title,
    message: input.message,
    href: input.href,
    actorName: input.actorName || "Sistem",
    createdAt: new Date().toISOString(),
    readBy: [],
    dismissedBy: [],
  };

  db.notifications.unshift(item);
  await writeNotificationsDb(db);
  return item;
}

export async function listNotificationsForUser(userId: string): Promise<{
  notifications: PublicNotification[];
  unreadCount: number;
}> {
  const db = await readNotificationsDb();
  const relevant = db.notifications
    .filter(
      (n) =>
        (n.recipientUserIds.includes("ALL") ||
          n.recipientUserIds.includes(userId)) &&
        !(n.dismissedBy ?? []).includes(userId)
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  let unreadCount = 0;
  const mapped: PublicNotification[] = relevant.map((n) => {
    const isRead = n.readBy.includes(userId);
    if (!isRead) unreadCount += 1;
    return {
      id: n.id,
      workspaceId: n.workspaceId,
      type: n.type,
      title: n.title,
      message: n.message,
      href: n.href,
      actorName: n.actorName,
      createdAt: n.createdAt,
      isRead,
    };
  });

  return { notifications: mapped, unreadCount };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string
): Promise<void> {
  const db = await readNotificationsDb();
  let changed = false;
  for (const item of db.notifications) {
    if (item.id === notificationId && !item.readBy.includes(userId)) {
      item.readBy.push(userId);
      changed = true;
    }
  }
  if (changed) {
    await writeNotificationsDb(db);
  }
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const db = await readNotificationsDb();
  let changed = false;
  for (const item of db.notifications) {
    const isRecipient =
      item.recipientUserIds.includes("ALL") ||
      item.recipientUserIds.includes(userId);
    if (isRecipient && !item.readBy.includes(userId)) {
      item.readBy.push(userId);
      changed = true;
    }
  }
  if (changed) {
    await writeNotificationsDb(db);
  }
}

export async function dismissNotification(
  userId: string,
  notificationId: string
): Promise<void> {
  const db = await readNotificationsDb();
  let changed = false;
  for (const item of db.notifications) {
    if (item.id === notificationId) {
      const dismissed = item.dismissedBy ?? [];
      if (!dismissed.includes(userId)) {
        item.dismissedBy = [...dismissed, userId];
        changed = true;
      }
    }
  }
  if (changed) {
    await writeNotificationsDb(db);
  }
}
