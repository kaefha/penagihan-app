"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  FileSignature,
  FileText,
  FolderKanban,
  MapPin,
  UserPlus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  NOTIFICATIONS_UPDATED_EVENT,
  type NotificationType,
  type PublicNotification,
} from "@/types/notification";
import { WORKSPACE_CHANGED_EVENT } from "@/types/workspace";

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return "Baru saja";
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins} mnt lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
  });
}

function NotificationTypeIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case "workspace":
      return <FolderKanban className="h-4 w-4 text-primary" />;
    case "lop":
      return <MapPin className="h-4 w-4 text-emerald-500" />;
    case "kontrak":
      return <FileSignature className="h-4 w-4 text-amber-500" />;
    case "dokumen":
      return <FileText className="h-4 w-4 text-sky-500" />;
    case "user":
      return <UserPlus className="h-4 w-4 text-violet-500" />;
    default:
      return <Bell className="h-4 w-4 text-muted-foreground" />;
  }
}

export function NotificationBell() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<PublicNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        notifications?: PublicNotification[];
        unreadCount?: number;
      };
      setNotifications(json.notifications ?? []);
      setUnreadCount(json.unreadCount ?? 0);
    } catch {
      // abaikan error jaringan ringan
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    fetch("/api/notifications", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          notifications?: PublicNotification[];
          unreadCount?: number;
        };
      })
      .then((json) => {
        if (!mounted || !json) return;
        setNotifications(json.notifications ?? []);
        setUnreadCount(json.unreadCount ?? 0);
      })
      .catch(() => {});

    const timer = window.setInterval(() => {
      void loadNotifications();
    }, 30_000);

    function handleRefresh() {
      void loadNotifications();
    }

    window.addEventListener("focus", handleRefresh);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleRefresh);
    window.addEventListener(WORKSPACE_CHANGED_EVENT, handleRefresh);

    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", handleRefresh);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleRefresh);
      window.removeEventListener(WORKSPACE_CHANGED_EVENT, handleRefresh);
    };
  }, [loadNotifications]);

  async function handleMarkAllRead() {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        notifications?: PublicNotification[];
        unreadCount?: number;
      };
      setNotifications(json.notifications ?? []);
      setUnreadCount(json.unreadCount ?? 0);
    } catch {
      // abaikan
    }
  }

  async function handleClickNotification(item: PublicNotification) {
    if (!item.isRead) {
      try {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            notifications?: PublicNotification[];
            unreadCount?: number;
          };
          setNotifications(json.notifications ?? []);
          setUnreadCount(json.unreadCount ?? 0);
        }
      } catch {
        // abaikan
      }
    }
    if (item.href) {
      setOpen(false);
      router.push(item.href);
    }
  }

  async function handleDismiss(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    try {
      const res = await fetch(
        `/api/notifications?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        notifications?: PublicNotification[];
        unreadCount?: number;
      };
      setNotifications(json.notifications ?? []);
      setUnreadCount(json.unreadCount ?? 0);
    } catch {
      // abaikan
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          void loadNotifications();
        }
      }}
    >
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Notifikasi"
            title="Notifikasi"
            className="relative"
          />
        }
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </PopoverTrigger>

      <PopoverContent align="end" className="w-80 p-0 sm:w-96">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Notifikasi</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                {unreadCount} baru
              </span>
            )}
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Tandai dibaca
            </button>
          )}
        </div>

        <div className="max-h-80 divide-y overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-muted-foreground">
              Belum ada notifikasi saat ini.
            </div>
          ) : (
            notifications.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => void handleClickNotification(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void handleClickNotification(item);
                  }
                }}
                className={`group flex cursor-pointer items-start gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-muted/50 ${
                  !item.isRead ? "bg-primary/5" : ""
                }`}
              >
                <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-background">
                  <NotificationTypeIcon type={item.type} />
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold leading-snug">
                      {item.title}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {!item.isRead && (
                        <span className="h-2 w-2 rounded-full bg-primary" />
                      )}
                      <button
                        type="button"
                        onClick={(e) => void handleDismiss(e, item.id)}
                        className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover:opacity-100"
                        aria-label="Hapus notifikasi"
                        title="Hapus notifikasi"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {item.message}
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <span>{item.actorName}</span>
                    <span>·</span>
                    <span>{formatRelativeTime(item.createdAt)}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
