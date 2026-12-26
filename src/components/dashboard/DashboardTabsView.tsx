"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, LayoutGrid } from "lucide-react";
import { NAV_GROUPS } from "@/config/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DashboardAnalyticsView } from "@/components/dashboard/DashboardAnalyticsView";

export function DashboardTabsView() {
  const modules = NAV_GROUPS.filter((group) => group.label !== "Utama");

  return (
    <Tabs defaultValue="highlight" className="gap-4">
      <TabsList>
        <TabsTrigger value="highlight" className="gap-1.5">
          <BarChart3 className="h-3.5 w-3.5" />
          Highlight
        </TabsTrigger>
        <TabsTrigger value="fitur" className="gap-1.5">
          <LayoutGrid className="h-3.5 w-3.5" />
          Fitur
        </TabsTrigger>
      </TabsList>

      <TabsContent value="highlight" keepMounted>
        <DashboardAnalyticsView />
      </TabsContent>

      <TabsContent value="fitur" className="space-y-6">
        {modules.map((group) => (
          <section key={group.label} className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">{group.label}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="group block rounded-xl outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.99]"
                  >
                    <Card className="h-full transition-all duration-200 group-hover:-translate-y-1 group-hover:bg-muted/40 group-hover:shadow-md group-hover:ring-primary/50 group-focus-visible:-translate-y-1 group-focus-visible:ring-primary/60">
                      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted text-foreground transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
                          <Icon className="h-4 w-4" />
                        </div>
                        <ArrowRight className="h-4 w-4 text-muted-foreground transition-all duration-200 group-hover:translate-x-1 group-hover:text-primary" />
                      </CardHeader>
                      <CardContent className="space-y-1">
                        <CardTitle className="text-base">{item.title}</CardTitle>
                        <CardDescription>{item.description}</CardDescription>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </TabsContent>
    </Tabs>
  );
}
