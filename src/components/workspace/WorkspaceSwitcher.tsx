"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronsUpDown,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/workspace/WorkspaceProvider";
import { WorkspaceProjectDialog } from "@/components/workspace/WorkspaceProjectDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import type { PublicUser } from "@/types/user";
import type { WorkspaceProject } from "@/types/workspace";

export function WorkspaceSwitcher() {
  const {
    workspaces,
    activeWorkspace,
    activeWorkspaceId,
    isAdmin,
    loading,
    switching,
    switchWorkspace,
    refreshWorkspaces,
  } = useWorkspace();

  const [popoverOpen, setPopoverOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingWs, setEditingWs] = useState<WorkspaceProject | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<WorkspaceProject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [allUsers, setAllUsers] = useState<PublicUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  async function loadAllUsers() {
    setLoadingUsers(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { users?: PublicUser[] };
      setAllUsers(json.users ?? []);
    } catch {
      // abaikan
    } finally {
      setLoadingUsers(false);
    }
  }

  function openCreateDialog() {
    setPopoverOpen(false);
    setEditingWs(null);
    setFormOpen(true);
    void loadAllUsers();
  }

  function openEditDialog(ws: WorkspaceProject) {
    setPopoverOpen(false);
    setEditingWs(ws);
    setFormOpen(true);
    void loadAllUsers();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/workspaces?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menghapus project.");
        return;
      }
      const deletedId = deleteTarget.id;
      toast.success(`Project "${deleteTarget.name}" dihapus.`);
      setDeleteTarget(null);
      await refreshWorkspaces();
      const remaining = workspaces.filter((w) => w.id !== deletedId);
      if (activeWorkspaceId === deletedId && remaining[0]) {
        await switchWorkspace(remaining[0].id);
      }
    } catch {
      toast.error("Gagal menghapus project.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              disabled={switching}
              className="flex w-full items-center justify-between gap-2 rounded-lg border bg-sidebar-accent/40 px-2.5 py-2 text-left transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          }
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border bg-background text-sm">
              {activeWorkspace?.icon ?? "📁"}
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold leading-tight">
                {loading
                  ? "Memuat project..."
                  : activeWorkspace?.name ?? "Pilih Project"}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <span className="font-mono">{activeWorkspace?.code ?? "-"}</span>
                {activeWorkspace && (
                  <span>· {activeWorkspace.memberIds.length} anggota</span>
                )}
              </div>
            </div>
          </div>
          {switching ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />
          ) : (
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )}
        </PopoverTrigger>

        <PopoverContent align="start" className="w-72 p-1.5">
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Workspace Project
          </div>

          <div className="max-h-64 space-y-0.5 overflow-y-auto py-1">
            {workspaces.length === 0 ? (
              <div className="px-2 py-3 text-xs text-muted-foreground">
                Belum ada project yang dapat diakses.
              </div>
            ) : (
              workspaces.map((ws) => {
                const isCurrent = ws.id === activeWorkspaceId;
                return (
                  <div
                    key={ws.id}
                    className={`group flex items-center justify-between gap-1 rounded-md px-2 py-1.5 transition-colors ${
                      isCurrent ? "bg-accent text-accent-foreground" : "hover:bg-muted/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPopoverOpen(false);
                        void switchWorkspace(ws.id);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <span className="text-sm">{ws.icon || "📁"}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-medium">
                          {ws.name}
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          {ws.code} · {ws.memberIds.length} anggota
                        </div>
                      </div>
                      {isCurrent && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                      )}
                    </button>

                    {isAdmin && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEditDialog(ws)}
                          className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                          title={`Edit ${ws.name}`}
                          aria-label={`Edit ${ws.name}`}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        {workspaces.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPopoverOpen(false);
                              setDeleteTarget(ws);
                            }}
                            className="rounded p-1 text-muted-foreground hover:bg-background hover:text-destructive"
                            title={`Hapus ${ws.name}`}
                            aria-label={`Hapus ${ws.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {isAdmin && (
            <>
              <Separator className="my-1" />
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={openCreateDialog}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-medium hover:bg-muted"
                >
                  <Plus className="h-3.5 w-3.5 text-primary" />
                  <span>Tambah Project Baru</span>
                </button>
                <Link
                  href="/master-data/projects"
                  onClick={() => setPopoverOpen(false)}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs font-medium hover:bg-muted"
                >
                  <span className="flex items-center gap-2">
                    <Settings2 className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Kelola Semua Project</span>
                  </span>
                  <ExternalLink className="h-3 w-3 text-muted-foreground" />
                </Link>
              </div>
            </>
          )}
        </PopoverContent>
      </Popover>

      {/* Dialog Buat / Edit Project Workspace */}
      <WorkspaceProjectDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingWs={editingWs}
        nextCode={`PRJ-${String(workspaces.length + 1).padStart(2, "0")}`}
        users={allUsers}
        loadingUsers={loadingUsers}
        onSaved={async (workspace, isEdit, switchAfterCreate) => {
          await refreshWorkspaces();
          if (!isEdit && switchAfterCreate) {
            await switchWorkspace(workspace.id);
          }
        }}
      />

      {/* Dialog Konfirmasi Hapus Project */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Hapus Project?</DialogTitle>
            <DialogDescription>
              Project <span className="font-medium text-foreground">{deleteTarget?.name}</span> (
              {deleteTarget?.code}) akan dihapus dari daftar workspace.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deleting}
            >
              {deleting && <Loader2 className="animate-spin" />}
              Hapus Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
