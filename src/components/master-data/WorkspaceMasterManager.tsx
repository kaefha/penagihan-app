"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Check,
  FolderKanban,
  Loader2,
  Plus,
  ShieldAlert,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { RowActionMenu } from "@/components/shared/RowActionMenu";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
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
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { NOTIFICATIONS_UPDATED_EVENT } from "@/types/notification";
import {
  getUserInitials,
  USER_ROLE_LABELS,
  type PublicUser,
} from "@/types/user";
import type { WorkspaceProject } from "@/types/workspace";

type SortKey = "code" | "name" | "memberCount" | "updatedAt";

const WORKSPACE_ICONS = ["📁", "🏗️", "📡", "🛠️", "🛰️", "🗺️", "⚡", "🏢"];

export function WorkspaceMasterManager() {
  const {
    workspaces,
    activeWorkspaceId,
    isAdmin,
    loading,
    switchWorkspace,
    refreshWorkspaces,
  } = useWorkspace();

  const [users, setUsers] = useState<PublicUser[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingWs, setEditingWs] = useState<WorkspaceProject | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [icon, setIcon] = useState("📁");
  const [description, setDescription] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [switchToNew, setSwitchToNew] = useState(true);
  const [saving, setSaving] = useState(false);

  const [detailWs, setDetailWs] = useState<WorkspaceProject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceProject | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let mounted = true;
    fetch("/api/users", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { users?: PublicUser[] };
      })
      .then((json) => {
        if (mounted && json?.users) {
          setUsers(json.users);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const userMap = useMemo(
    () => new Map(users.map((u) => [u.id, u])),
    [users]
  );

  const enriched = useMemo(
    () =>
      workspaces.map((w) => ({
        ...w,
        memberCount: w.memberIds.length,
      })),
    [workspaces]
  );

  const table = useTableSortFilter<WorkspaceProject & { memberCount: number }, SortKey>(
    enriched,
    useCallback((r) => `${r.code} ${r.name} ${r.description}`, []),
    useCallback((r, k) => r[k] ?? "", [])
  );

  function openCreateDialog() {
    setEditingWs(null);
    setName("");
    setCode(`PRJ-${String(workspaces.length + 1).padStart(2, "0")}`);
    setIcon("📁");
    setDescription("");
    setMemberIds([]);
    setSwitchToNew(true);
    setFormOpen(true);
  }

  function openEditDialog(ws: WorkspaceProject) {
    setEditingWs(ws);
    setName(ws.name);
    setCode(ws.code);
    setIcon(ws.icon || "📁");
    setDescription(ws.description);
    setMemberIds(ws.memberIds);
    setFormOpen(true);
  }

  function toggleMember(userId: string) {
    setMemberIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  async function handleSave(e: React.FormEvent) {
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
      setFormOpen(false);
      await refreshWorkspaces();
      if (!editingWs && switchToNew) {
        await switchWorkspace(json.workspace.id);
      }
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    } catch {
      toast.error("Gagal menghubungi server.");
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
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">
              Master Data Project &amp; Workspace
            </h1>
            {loading && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Kelola workspace project, atur anggota tim yang ditugaskan, dan berpindah konteks project.
          </p>
        </div>

        <TableFilterBar
          value={table.search}
          onChange={table.setSearch}
          placeholder="Cari kode atau nama project..."
          sort={table.sort}
          onSortChange={table.setSort}
          sortOptions={[
            { key: "code", label: "Kode" },
            { key: "name", label: "Nama Project" },
            { key: "memberCount", label: "Jumlah Anggota" },
            { key: "updatedAt", label: "Diperbarui" },
          ]}
          actions={
            isAdmin ? (
              <Button type="button" onClick={openCreateDialog}>
                <Plus />
                Tambah Project
              </Button>
            ) : null
          }
        />
      </div>

      {!loading && !isAdmin && (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            Hanya Administrator yang dapat membuat, mengubah, menghapus, atau meng-assign anggota project.
          </span>
        </div>
      )}

      <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead
                label="Project"
                sortKey="name"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Kode"
                sortKey="code"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Anggota Tim"
                sortKey="memberCount"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Diperbarui"
                sortKey="updatedAt"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <th className="h-10 px-3 text-right font-semibold text-muted-foreground">
                Aksi
              </th>
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.pagedRows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  {loading ? "Memuat project..." : "Belum ada project."}
                </TableCell>
              </TableRow>
            ) : (
              table.pagedRows.map((ws) => {
                const isActive = ws.id === activeWorkspaceId;
                return (
                  <TableRow key={ws.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setDetailWs(ws)}
                        className="group flex items-center gap-2.5 text-left"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-muted/40 text-base">
                          {ws.icon || "📁"}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-medium">
                            <span className="truncate group-hover:text-primary group-hover:underline">
                              {ws.name}
                            </span>
                            {isActive && (
                              <Badge variant="default" className="text-[10px]">
                                Aktif
                              </Badge>
                            )}
                          </div>
                          {ws.description && (
                            <p className="max-w-md truncate text-xs text-muted-foreground">
                              {ws.description}
                            </p>
                          )}
                        </div>
                      </button>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{ws.code}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary">
                          {ws.memberIds.length} anggota
                        </Badge>
                        <span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:inline">
                          {ws.memberIds
                            .map((id) => userMap.get(id)?.name ?? id)
                            .slice(0, 3)
                            .join(", ")}
                          {ws.memberIds.length > 3 ? ", ..." : ""}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(ws.updatedAt).toLocaleDateString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant={isActive ? "secondary" : "outline"}
                          disabled={isActive}
                          onClick={() => void switchWorkspace(ws.id)}
                        >
                          {isActive ? <Check /> : <ArrowRightLeft />}
                          {isActive ? "Aktif" : "Buka"}
                        </Button>
                        {isAdmin && (
                          <RowActionMenu
                            ariaLabel={`Aksi project ${ws.name}`}
                            onDetail={() => setDetailWs(ws)}
                            onEdit={() => openEditDialog(ws)}
                            onDelete={() => {
                              if (workspaces.length <= 1) {
                                toast.error(
                                  "Minimal harus ada satu workspace project yang tersisa."
                                );
                                return;
                              }
                              setDeleteTarget(ws);
                            }}
                          />
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

      <TablePagination {...table.paginationProps} />

      {/* Dialog Tambah / Edit Project */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-primary" />
              {editingWs ? `Edit Project: ${editingWs.name}` : "Tambah Project Baru"}
            </DialogTitle>
            <DialogDescription>
              Atur identitas project dan pilih anggota tim yang dapat mengaksesnya.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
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
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border p-2">
                {users.map((u) => (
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
                        <div className="truncate text-xs font-medium">{u.name}</div>
                        <div className="truncate text-[10px] text-muted-foreground">
                          @{u.username}
                        </div>
                      </div>
                    </div>
                    <Badge variant="secondary" className="shrink-0 text-[10px]">
                      {USER_ROLE_LABELS[u.role]}
                    </Badge>
                  </label>
                ))}
              </div>
            </div>

            {!editingWs && (
              <label className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={switchToNew}
                  onCheckedChange={(v) => setSwitchToNew(v)}
                />
                <span>Langsung aktifkan project ini setelah dibuat</span>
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

      {/* Dialog Detail Project */}
      <Dialog
        open={Boolean(detailWs)}
        onOpenChange={(open) => {
          if (!open) setDetailWs(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span>{detailWs?.icon || "📁"}</span>
              <span>{detailWs?.name}</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                {detailWs?.code}
              </Badge>
            </DialogTitle>
            <DialogDescription>
              {detailWs?.description || "Tidak ada deskripsi tambahan."}
            </DialogDescription>
          </DialogHeader>

          {detailWs && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-muted-foreground">
                Anggota Ditugaskan ({detailWs.memberIds.length})
              </div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border p-2">
                {detailWs.memberIds.length === 0 ? (
                  <p className="py-2 text-center text-xs text-muted-foreground">
                    Belum ada anggota ditugaskan.
                  </p>
                ) : (
                  detailWs.memberIds.map((id) => {
                    const u = userMap.get(id);
                    return (
                      <div
                        key={id}
                        className="flex items-center justify-between gap-2 px-1 py-1 text-xs"
                      >
                        <span className="font-medium">
                          {u ? `${u.name} (@${u.username})` : id}
                        </span>
                        {u && (
                          <Badge variant="secondary" className="text-[10px]">
                            {USER_ROLE_LABELS[u.role]}
                          </Badge>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDetailWs(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog Konfirmasi Hapus */}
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
    </div>
  );
}
