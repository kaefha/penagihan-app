export type NotificationType =
  | "workspace"
  | "lop"
  | "kontrak"
  | "dokumen"
  | "user"
  | "system";

export interface AppNotification {
  id: string;
  recipientUserIds: string[];
  workspaceId?: string;
  type: NotificationType;
  title: string;
  message: string;
  href?: string;
  actorName: string;
  createdAt: string;
  readBy: string[];
  dismissedBy?: string[];
}

export interface PublicNotification {
  id: string;
  workspaceId?: string;
  type: NotificationType;
  title: string;
  message: string;
  href?: string;
  actorName: string;
  createdAt: string;
  isRead: boolean;
}

export const NOTIFICATIONS_UPDATED_EVENT = "app-notifications-updated";
