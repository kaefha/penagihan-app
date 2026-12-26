"use client";

import { useState } from "react";
import { FolderKanban, Loader2, Search, Users } from "lucide-react";
import { toast } from "sonner";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { NOTIFICATIONS_UPDATED_EVENT } from "@/types/notification";
import {
  getUserInitials,
  USER_ROLE_LABELS,
  type PublicUser,
} from "@/types/user";
import type { WorkspaceProject, WorkspaceProjectType } from "@/types/workspace";

const WORKSPACE_ICONS = ["📁", "🏗️", "📡", "🛠️", "🛰️", "🗺️", "⚡", "🏢"];

interface WorkspaceProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingWs: WorkspaceProject | null;
  nextCode: string;
  users: PublicUser[];
  loadingUsers?: boolean;
  onSaved: (
    workspace: WorkspaceProject,
    isEdit: boolean,
    switchToNew: boolean
  ) => Promise<void> | void;
}

export function WorkspaceProjectDialog({
  open,
  onOpenChange,
  editingWs,
  nextCode,
  users,
  loadingUsers = false,
  onSaved,
}: WorkspaceProjectDialogProps) {
  const [name, setName] = useState(editingWs?.name ?? "");
  const [code, setCode] = useState(editingWs?.code ?? nextCode);
  const [projectType, setProjectType] = useState<WorkspaceProjectType>(
    editingWs?.projectType === "MBB" ? "MBB" : "FBB"
  );
  const [icon, setIcon] = useState(editingWs?.icon || "📁");
  const [description, setDescription] = useState(editingWs?.description ?? "");
  const [memberIds, setMemberIds] = useState<string[]>(
    editingWs?.memberIds ?? []
  );
  const [memberSearch, setMemberSearch] = useState("");
  const [switchToNew, setSwitchToNew] = useState(true);
  const [saving, setSaving] = useState(false);

  const [prevSyncKey, setPrevSyncKey] = useState(
    `${open}|${editingWs?.id ?? "new"}|${nextCode}`
  );
  const nextSyncKey = `${open}|${editingWs?.id ?? "new"}|${nextCode}`;
  if (nextSyncKey !== prevSyncKey) {
    setPrevSyncKey(nextSyncKey);
    if (open) {
      setName(editingWs?.name ?? "");
      setCode(editingWs?.code ?? nextCode);
      setProjectType(editingWs?.projectType === "MBB" ? "MBB" : "FBB");
      setIcon(editingWs?.icon || "📁");
      setDescription(editingWs?.description ?? "");
      setMemberIds(editingWs?.memberIds ?? []);
      setMemberSearch("");
      setSwitchToNew(true);
    }
  }

  function toggleMember(userId: string) {
    setMemberIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Nama project wajib diisi.");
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
          projectType,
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
        toast.error(json.error ?? "Gagal menyimpan project.");
        return;
      }

      toast.success(
        editingWs
          ? `Project "${json.workspace.name}" diperbarui.`
          : `Project "${json.workspace.name}" ditambahkan.`
      );
      window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
      onOpenChange(false);
      await onSaved(json.workspace, Boolean(editingWs), switchToNew);
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan project.");
    } finally {
      setSaving(false);
    }
  }

  const filteredUsers = users.filter((u) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      USER_ROLE_LABELS[u.role].toLowerCase().includes(q)
    );
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FolderKanban className="h-4 w-4 text-primary" />
            {editingWs
              ? `Edit Project: ${editingWs.name}`
              : "Tambah Project Baru"}
          </DialogTitle>
          <DialogDescription>
            Setiap project memiliki data LOP, mandor, kontrak, dan dokumen tersendiri.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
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

          <div className="space-y-1.5">
            <Label>Tipe Project</Label>
            <Select
              value={projectType}
              onValueChange={(v) => setProjectType(v === "MBB" ? "MBB" : "FBB")}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{projectType}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="FBB">FBB</SelectItem>
                <SelectItem value="MBB">MBB</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mws-name">
              Nama Project <span className="text-destructive">*</span>
            </Label>
            <Input
              id="mws-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Mis. Project Sumatera Utara Q1"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mws-code">Kode Project</Label>
            <Input
              id="mws-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="PRJ-02"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mws-desc">Deskripsi</Label>
            <Textarea
              id="mws-desc"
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
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Cari nama, username, atau role anggota..."
                className="pl-8"
              />
            </div>
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border p-2">
              {loadingUsers ? (
                <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Memuat daftar user...
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-3 text-center text-xs text-muted-foreground">
                  Tidak ada anggota yang cocok.
                </div>
              ) : (
                filteredUsers.map((u) => (
                  <label
                    key={u.id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Checkbox
                        checked={memberIds.includes(u.id)}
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
                ))
              )}
            </div>
          </div>

          {!editingWs && (
            <label className="flex items-center gap-2 text-xs">
              <Checkbox
                checked={switchToNew}
                onCheckedChange={(v) => setSwitchToNew(v)}
              />
              <span>Langsung pindah ke project baru setelah dibuat</span>
            </label>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              {editingWs ? "Simpan Perubahan" : "Buat Project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
