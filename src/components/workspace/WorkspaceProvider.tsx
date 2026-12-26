"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { FolderLock } from "lucide-react";
import { toast } from "sonner";
import { PROFILE_UPDATED_EVENT } from "@/types/user";
import {
  WORKSPACE_CHANGED_EVENT,
  type WorkspaceProject,
} from "@/types/workspace";

interface WorkspacesApiResponse {
  workspaces?: WorkspaceProject[];
  activeWorkspaceId?: string | null;
  activeWorkspace?: WorkspaceProject | null;
  isAdmin?: boolean;
  error?: string;
}

interface WorkspaceContextValue {
  workspaces: WorkspaceProject[];
  activeWorkspace: WorkspaceProject | null;
  activeWorkspaceId: string | null;
  isAdmin: boolean;
  loading: boolean;
  switching: boolean;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  refreshWorkspaces: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  workspaces: [],
  activeWorkspace: null,
  activeWorkspaceId: null,
  isAdmin: false,
  loading: true,
  switching: false,
  switchWorkspace: async () => {},
  refreshWorkspaces: async () => {},
});

export function useWorkspace() {
  return useContext(WorkspaceContext);
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [workspaces, setWorkspaces] = useState<WorkspaceProject[]>([]);
  const [activeWorkspace, setActiveWorkspace] =
    useState<WorkspaceProject | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);

  const refreshWorkspaces = useCallback(async () => {
    try {
      const res = await fetch("/api/workspaces", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as WorkspacesApiResponse;
      setWorkspaces(json.workspaces ?? []);
      setActiveWorkspace(json.activeWorkspace ?? null);
      setActiveWorkspaceId(json.activeWorkspaceId ?? null);
      setIsAdmin(Boolean(json.isAdmin));
    } catch {
      // biarkan state saat ini
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    fetch("/api/workspaces", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as WorkspacesApiResponse;
      })
      .then((json) => {
        if (!mounted || !json) return;
        setWorkspaces(json.workspaces ?? []);
        setActiveWorkspace(json.activeWorkspace ?? null);
        setActiveWorkspaceId(json.activeWorkspaceId ?? null);
        setIsAdmin(Boolean(json.isAdmin));
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });

    function onExternalChange() {
      void refreshWorkspaces();
    }

    window.addEventListener(WORKSPACE_CHANGED_EVENT, onExternalChange);
    window.addEventListener(PROFILE_UPDATED_EVENT, onExternalChange);
    return () => {
      mounted = false;
      window.removeEventListener(WORKSPACE_CHANGED_EVENT, onExternalChange);
      window.removeEventListener(PROFILE_UPDATED_EVENT, onExternalChange);
    };
  }, [refreshWorkspaces]);

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      if (!workspaceId || workspaceId === activeWorkspaceId) return;
      setSwitching(true);
      try {
        const res = await fetch("/api/workspaces/switch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workspaceId }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          activeWorkspace?: WorkspaceProject;
          error?: string;
        };
        if (!res.ok || !json.activeWorkspace) {
          toast.error(json.error ?? "Gagal berpindah workspace.");
          return;
        }
        setActiveWorkspace(json.activeWorkspace);
        setActiveWorkspaceId(json.activeWorkspace.id);
        window.dispatchEvent(new CustomEvent(WORKSPACE_CHANGED_EVENT));
        router.refresh();
        toast.success(`Workspace aktif: ${json.activeWorkspace.name}`);
      } catch {
        toast.error("Gagal menghubungi server saat berpindah workspace.");
      } finally {
        setSwitching(false);
      }
    },
    [activeWorkspaceId, router]
  );

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        activeWorkspace,
        activeWorkspaceId,
        isAdmin,
        loading,
        switching,
        switchWorkspace,
        refreshWorkspaces,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function WorkspaceContentBoundary({
  children,
}: {
  children: React.ReactNode;
}) {
  const { activeWorkspaceId, workspaces, isAdmin, loading } = useWorkspace();

  if (!loading && workspaces.length === 0 && !isAdmin) {
    return (
      <div className="flex min-h-[60vh] flex-1 items-center justify-center p-6">
        <div className="max-w-md space-y-2 rounded-xl border border-dashed bg-card p-6 text-center">
          <FolderLock className="mx-auto h-8 w-8 text-muted-foreground" />
          <h2 className="text-base font-semibold">
            Belum Ada Project Ditugaskan
          </h2>
          <p className="text-sm text-muted-foreground">
            Akun Anda belum dimasukkan ke workspace project mana pun. Hubungi Administrator untuk mendapatkan akses project.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      key={activeWorkspaceId ?? "ws-loading"}
      className="min-w-0 flex-1 px-4 py-4 sm:px-6 lg:px-10 lg:py-6"
    >
      {children}
    </div>
  );
}
