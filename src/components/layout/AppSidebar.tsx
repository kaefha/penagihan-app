"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { isNavHrefActive, NAV_GROUPS, type NavItem } from "@/config/navigation";
import { WorkspaceSwitcher } from "@/components/workspace/WorkspaceSwitcher";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";

function CollapsibleNavItem({ item, pathname }: { item: NavItem; pathname: string }) {
  const Icon = item.icon;
  const isAnyChildActive = Boolean(
    item.children?.some((c) => isNavHrefActive(pathname, c.href))
  );
  const [open, setOpen] = useState(isAnyChildActive);
  const [prevAnyChildActive, setPrevAnyChildActive] = useState(isAnyChildActive);
  if (isAnyChildActive !== prevAnyChildActive) {
    setPrevAnyChildActive(isAnyChildActive);
    if (isAnyChildActive) {
      setOpen(true);
    }
  }

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="group/collapsible">
      <SidebarMenuItem>
        <CollapsibleTrigger
          render={<SidebarMenuButton isActive={isAnyChildActive} tooltip={item.title} />}
        >
          <Icon />
          <span>{item.title}</span>
          <ChevronRight className="ml-auto transition-transform duration-150 group-data-[open]/collapsible:rotate-90" />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub>
            {item.children?.map((sub) => (
              <SidebarMenuSubItem key={sub.href}>
                <SidebarMenuSubButton
                  isActive={isNavHrefActive(pathname, sub.href)}
                  render={<Link href={sub.href} />}
                >
                  <span>{sub.title}</span>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
}

export function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="offcanvas">
      <SidebarHeader className="h-[64px] justify-center border-b px-4">
        <Link href="/" className="flex items-center gap-3 font-semibold tracking-tight">
          <div className="flex h-[36px] w-[36px] shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-white p-0.5 shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-mai.png"
              alt="Logo MAI"
              className="h-full w-full object-contain"
            />
          </div>
          <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-[16px] font-semibold leading-tight tracking-tight">
              Aplikasi Penagihan
            </span>
            <span className="mt-0.5 truncate text-[12px] font-normal leading-tight text-muted-foreground">
              Dokumen &amp; Kontrak
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <div className="border-b px-3 py-2.5 group-data-[collapsible=icon]:hidden">
        <WorkspaceSwitcher />
      </div>

      <SidebarContent>
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  if (item.children && item.children.length > 0) {
                    return <CollapsibleNavItem key={item.href} item={item} pathname={pathname} />;
                  }

                  const isActive = isNavHrefActive(pathname, item.href);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={isActive}
                        tooltip={item.title}
                        render={<Link href={item.href} />}
                      >
                        <Icon />
                        <span>{item.title}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
