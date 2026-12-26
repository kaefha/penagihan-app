"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Check,
  Loader2,
  Plus,
  ShieldAlert,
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
import { WorkspaceProjectDialog } from "@/components/workspace/WorkspaceProjectDialog";
import { Badge } from "@/components/ui/badge";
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
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  USER_ROLE_LABELS,
  type PublicUser,
} from "@/types/user";
import type { WorkspaceProject } from "@/types/workspace";

type SortKey = "code" | "name" | "memberCount" | "updatedAt";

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
    setFormOpen(true);
  }

  function openEditDialog(ws: WorkspaceProject) {
    setEditingWs(ws);
    setFormOpen(true);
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
                            <Badge variant="outline" className="text-[10px]">
                              {ws.projectType === "MBB" ? "MBB" : "FBB"}
                            </Badge>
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
      <WorkspaceProjectDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editingWs={editingWs}
        nextCode={`PRJ-${String(workspaces.length + 1).padStart(2, "0")}`}
        users={users}
        onSaved={async (workspace, isEdit, switchAfterCreate) => {
          await refreshWorkspaces();
          if (!isEdit && switchAfterCreate) {
            await switchWorkspace(workspace.id);
          }
        }}
      />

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
