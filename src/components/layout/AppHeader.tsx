"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useTheme } from "next-themes";
import {
  ChevronDown,
  ChevronRight,
  FolderKanban,
  LogOut,
  Moon,
  Palette,
  Settings,
  Sun,
  User,
  Users,
} from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { findNavByPath } from "@/config/navigation";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { useCurrentUser } from "@/hooks/use-current-user";
import { getUserInitials, USER_ROLE_LABELS } from "@/types/user";

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const currentUser = useCurrentUser();
  const current = findNavByPath(pathname);
  const [loggingOut, setLoggingOut] = useState(false);

  function toggleTheme() {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="flex h-[64px] shrink-0 items-center justify-between border-b bg-background px-6">
      <div className="flex items-center gap-2">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-1 data-vertical:h-4 data-vertical:self-center"
        />
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm leading-none">
          {current ? (
            <>
              <span className="text-muted-foreground">{current.group}</span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              <span className={current.subTitle ? "text-muted-foreground" : "font-medium text-foreground"}>
                {current.item.title}
              </span>
              {current.subTitle && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-medium text-foreground">{current.subTitle}</span>
                </>
              )}
            </>
          ) : (
            <span className="font-medium text-foreground">Aplikasi Penagihan</span>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-1.5">
        <NotificationBell />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label="Ubah tema terang/gelap"
          title="Ubah tema terang/gelap"
        >
          <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          render={<Link href="/settings" />}
          aria-label="Pengaturan tema & tampilan"
          title="Pengaturan tema & tampilan"
        >
          <Settings className="h-4 w-4" />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                aria-label="Menu Profil Pengguna"
                title={
                  currentUser
                    ? `${currentUser.name} (@${currentUser.username})`
                    : "Profil Pengguna"
                }
                className="gap-2 pl-1.5 pr-2"
              />
            }
          >
            <Avatar size="sm">
              {currentUser?.avatarPath ? (
                <AvatarImage src={currentUser.avatarPath} alt={currentUser.name} />
              ) : null}
              <AvatarFallback className="bg-primary/10 text-[11px] font-semibold text-primary">
                {getUserInitials(currentUser?.name, currentUser?.username)}
              </AvatarFallback>
            </Avatar>
            <div className="hidden flex-col items-start text-left leading-tight sm:flex">
              <span className="max-w-32 truncate text-xs font-medium">
                {currentUser?.name ?? "Pengguna"}
              </span>
              <span className="max-w-32 truncate text-[10px] text-muted-foreground">
                {currentUser ? `@${currentUser.username}` : "Akun"}
              </span>
            </div>
            <ChevronDown className="hidden h-3.5 w-3.5 text-muted-foreground sm:block" />
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end" className="w-60">
            <div className="px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold">
                  {currentUser?.name ?? "Pengguna"}
                </span>
                {currentUser && (
                  <Badge variant="secondary" className="shrink-0 text-[10px]">
                    {USER_ROLE_LABELS[currentUser.role]}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                @{currentUser?.username ?? "user"}
                {currentUser?.email ? ` · ${currentUser.email}` : ""}
              </p>
            </div>

            <DropdownMenuSeparator />

            <DropdownMenuGroup>
              <DropdownMenuItem render={<Link href="/settings?tab=profile" />}>
                <User />
                <span>Lihat &amp; Edit Profil</span>
              </DropdownMenuItem>
              <DropdownMenuItem render={<Link href="/settings" />}>
                <Palette />
                <span>Tampilan &amp; Tema</span>
              </DropdownMenuItem>
              {currentUser?.role === "admin" && (
                <>
                  <DropdownMenuItem render={<Link href="/master-data/projects" />}>
                    <FolderKanban />
                    <span>Kelola Project</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/master-data/users" />}>
                    <Users />
                    <span>Kelola User</span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuGroup>

            <DropdownMenuSeparator />

            <DropdownMenuItem
              variant="destructive"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
            >
              <LogOut />
              <span>{loggingOut ? "Keluar..." : "Logout"}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
