import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { NAV_GROUPS } from "@/config/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardHomePage() {
  const modules = NAV_GROUPS.filter((group) => group.label !== "Utama");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Selamat datang di Aplikasi Penagihan. Pilih modul dokumen atau utilitas di bawah ini.
        </p>
      </div>

      <div className="space-y-6">
        {modules.map((group) => (
          <section key={group.label} className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">{group.label}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.href} href={item.href} className="group block">
                    <Card className="h-full transition-colors hover:border-primary/50">
                      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted">
                          <Icon className="h-4 w-4 text-foreground" />
                        </div>
                        <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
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
      </div>
    </div>
  );
}
