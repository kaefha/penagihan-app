import { AppHeader } from "@/components/layout/AppHeader";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import {
  WorkspaceContentBoundary,
  WorkspaceProvider,
} from "@/components/workspace/WorkspaceProvider";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <WorkspaceProvider>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <AppHeader />
          <WorkspaceContentBoundary>{children}</WorkspaceContentBoundary>
        </SidebarInset>
      </SidebarProvider>
    </WorkspaceProvider>
  );
}
