"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronsUpDown,
  ExternalLink,
  FolderKanban,
  Loader2,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/workspace/WorkspaceProvider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { NOTIFICATIONS_UPDATED_EVENT } from "@/types/notification";
import {
  getUserInitials,
  USER_ROLE_LABELS,
  type PublicUser,
} from "@/types/user";
import type { WorkspaceProject } from "@/types/workspace";

const WORKSPACE_ICONS = ["📁", "🏗️", "📡", "🛠️", "🛰️", "🗺️", "⚡", "🏢"];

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
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [icon, setIcon] = useState("📁");
  const [description, setDescription] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [switchToNew, setSwitchToNew] = useState(true);
  const [saving, setSaving] = useState(false);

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
    setName("");
    setCode(`PRJ-${String(workspaces.length + 1).padStart(2, "0")}`);
    setIcon("📁");
    setDescription("");
    setMemberIds([]);
    setSwitchToNew(true);
    setFormOpen(true);
    void loadAllUsers();
  }

  function openEditDialog(ws: WorkspaceProject) {
    setPopoverOpen(false);
    setEditingWs(ws);
    setName(ws.name);
    setCode(ws.code);
    setIcon(ws.icon || "📁");
    setDescription(ws.description);
    setMemberIds(ws.memberIds);
    setFormOpen(true);
    void loadAllUsers();
  }

  function toggleMember(userId: string) {
    setMemberIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  async function handleSaveWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Nama project / workspace wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/workspaces", {
        method: editingWs ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingWs ? { id: editingWs.id } : { switchToNew }),
          name: name.trim(),
          code: code.trim(),
          icon,
          description: description.trim(),
          memberIds,
        }),
      });
      const json = (await res.json()) as {
        workspace?: WorkspaceProject;
        error?: string;
      };
      if (!res.ok || !json.workspace) {
        toast.error(json.error ?? "Gagal menyimpan workspace project.");
        return;
      }

      toast.success(
        editingWs
          ? `Project "${json.workspace.name}" diperbarui.`
          : `Project "${json.workspace.name}" berhasil dibuat.`
      );
      setFormOpen(false);
      await refreshWorkspaces();
      if (!editingWs && switchToNew) {
        await switchWorkspace(json.workspace.id);
      }
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    } catch {
      toast.error("Gagal menghubungi server saat menyimpan project.");
    } finally {
      setSaving(false);
    }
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
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-primary" />
              {editingWs
                ? `Edit Project: ${editingWs.name}`
                : "Buat Project Workspace Baru"}
            </DialogTitle>
            <DialogDescription>
              Setiap project memiliki data LOP, mandor, kontrak, dan dokumen tersendiri.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveWorkspace} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Ikon Project</Label>
              <div className="flex flex-wrap gap-1.5">
                {WORKSPACE_ICONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setIcon(emoji)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border text-base transition-colors ${
                      icon === emoji
                        ? "border-primary bg-primary/10"
                        : "border-border hover:bg-muted"
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ws-name">
                  Nama Project <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="ws-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Mis. Project Sumatera Utara Q1"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-code">Kode Project</Label>
                <Input
                  id="ws-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="PRJ-02"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ws-desc">Deskripsi Singkat</Label>
              <Textarea
                id="ws-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Keterangan area, kontrak, atau lingkup project..."
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-muted-foreground" />
                  Assign Anggota Tim
                </Label>
                <span className="text-xs text-muted-foreground">
                  {memberIds.length} dipilih
                </span>
              </div>

              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border p-2">
                {loadingUsers ? (
                  <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Memuat daftar user...
                  </div>
                ) : allUsers.length === 0 ? (
                  <div className="py-3 text-center text-xs text-muted-foreground">
                    Tidak ada daftar user.
                  </div>
                ) : (
                  allUsers.map((u) => {
                    const checked = memberIds.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleMember(u.id)}
                          />
                          <Avatar size="sm">
                            {u.avatarPath ? (
                              <AvatarImage src={u.avatarPath} alt={u.name} />
                            ) : null}
                            <AvatarFallback className="text-[10px]">
                              {getUserInitials(u.name, u.username)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-medium">
                              {u.name}
                            </div>
                            <div className="truncate text-[10px] text-muted-foreground">
                              @{u.username}
                            </div>
                          </div>
                        </div>
                        <Badge variant="secondary" className="shrink-0 text-[10px]">
                          {USER_ROLE_LABELS[u.role]}
                        </Badge>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {!editingWs && (
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={switchToNew}
                  onCheckedChange={(v) => setSwitchToNew(v)}
                />
                <span>Langsung pindah ke workspace project ini setelah dibuat</span>
              </label>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                {editingWs ? "Simpan Project" : "Buat Project"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
