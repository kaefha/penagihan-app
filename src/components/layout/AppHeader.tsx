"use client";

import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { ChevronRight, Moon, Sun } from "lucide-react";
import { findNavByPath } from "@/config/navigation";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function AppHeader() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const current = findNavByPath(pathname);

  function toggleTheme() {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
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

      <Button
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label="Ubah tema"
      >
        <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
        <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
      </Button>
    </header>
  );
}
