import { DashboardTabsView } from "@/components/dashboard/DashboardTabsView";

export default function DashboardHomePage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Ringkasan progres milestone, nilai BOQ, kendala aktif, dan akses cepat modul aplikasi.
        </p>
      </div>

      <DashboardTabsView />
    </div>
  );
}
