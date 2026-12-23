"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  Building2,
  Calendar,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  ShieldAlert,
  User as UserIcon,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { RowActionMenu } from "@/components/shared/RowActionMenu";
import {
  SortableTableHead,
  TableFilterBar,
  TablePagination,
  useTableSortFilter,
} from "@/components/shared/TableSortFilter";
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
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  APP_USER_ROLES,
  getUserInitials,
  PROFILE_UPDATED_EVENT,
  USER_ROLE_LABELS,
  type AppUserRole,
  type PublicUser,
} from "@/types/user";

type SortKey = "username" | "name" | "role" | "jabatan" | "active";

interface UsersResponse {
  users: PublicUser[];
  currentUserId: string;
  canManage: boolean;
  error?: string;
}

export function UserMasterManager() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [canManage, setCanManage] = useState(false);

  const [roleFilter, setRoleFilter] = useState<"ALL" | AppUserRole>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<AppUserRole>("user");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [jabatan, setJabatan] = useState("");
  const [divisi, setDivisi] = useState("");
  const [bio, setBio] = useState("");
  const [active, setActive] = useState(true);

  const [detailUser, setDetailUser] = useState<PublicUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PublicUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      const json = (await res.json()) as UsersResponse;
      if (!res.ok) {
        toast.error(json.error ?? "Gagal memuat data user.");
        return;
      }
      setUsers(json.users ?? []);
      setCurrentUserId(json.currentUserId ?? "");
      setCanManage(Boolean(json.canManage));
    } catch {
      toast.error("Gagal menghubungi server untuk memuat data user.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    fetch("/api/users", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json()) as UsersResponse;
        if (!mounted) return;
        if (!res.ok) {
          toast.error(json.error ?? "Gagal memuat data user.");
          return;
        }
        setUsers(json.users ?? []);
        setCurrentUserId(json.currentUserId ?? "");
        setCanManage(Boolean(json.canManage));
      })
      .catch(() => {
        if (mounted) toast.error("Gagal menghubungi server untuk memuat data user.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    function handleProfileUpdated(event: Event) {
      const updated = (event as CustomEvent<PublicUser>).detail;
      if (!updated) return;
      setUsers((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setDetailUser((prev) => (prev?.id === updated.id ? updated : prev));
    }

    window.addEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
    return () => {
      mounted = false;
      window.removeEventListener(PROFILE_UPDATED_EVENT, handleProfileUpdated);
    };
  }, []);

  const preFiltered = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (statusFilter === "ACTIVE" && !u.active) return false;
      if (statusFilter === "INACTIVE" && u.active) return false;
      return true;
    });
  }, [users, roleFilter, statusFilter]);

  const table = useTableSortFilter<PublicUser, SortKey>(
    preFiltered,
    useCallback(
      (r) =>
        `${r.username} ${r.name} ${r.email} ${r.phone} ${USER_ROLE_LABELS[r.role]} ${r.jabatan} ${r.divisi}`,
      []
    ),
    useCallback((r, k) => {
      if (k === "active") return r.active ? "1" : "0";
      if (k === "role") return USER_ROLE_LABELS[r.role];
      return r[k] ?? "";
    }, [])
  );

  function openCreateDialog() {
    setEditingUser(null);
    setUsername("");
    setName("");
    setPassword("");
    setShowPassword(false);
    setRole("user");
    setEmail("");
    setPhone("");
    setJabatan("");
    setDivisi("");
    setBio("");
    setActive(true);
    setDialogOpen(true);
  }

  function openEditDialog(user: PublicUser) {
    setEditingUser(user);
    setUsername(user.username);
    setName(user.name);
    setPassword("");
    setShowPassword(false);
    setRole(user.role);
    setEmail(user.email);
    setPhone(user.phone);
    setJabatan(user.jabatan);
    setDivisi(user.divisi);
    setBio(user.bio);
    setActive(user.active);
    setDialogOpen(true);
  }

  async function handleSaveUser(e: React.FormEvent) {
    e.preventDefault();
    const trimmedUsername = username.trim().toLowerCase();
    const trimmedName = name.trim();

    if (trimmedUsername.length < 3) {
      toast.error("Username minimal 3 karakter.");
      return;
    }
    if (!trimmedName) {
      toast.error("Nama lengkap wajib diisi.");
      return;
    }
    if (!editingUser && password.length < 6) {
      toast.error("Password user baru minimal 6 karakter.");
      return;
    }
    if (editingUser && password.length > 0 && password.length < 6) {
      toast.error("Password baru minimal 6 karakter.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/users", {
        method: editingUser ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingUser ? { id: editingUser.id } : {}),
          username: trimmedUsername,
          name: trimmedName,
          ...(password ? { password } : {}),
          role,
          email: email.trim(),
          phone: phone.trim(),
          jabatan: jabatan.trim(),
          divisi: divisi.trim(),
          bio: bio.trim(),
          active,
        }),
      });
      const json = (await res.json()) as { user?: PublicUser; error?: string };
      if (!res.ok || !json.user) {
        toast.error(json.error ?? "Gagal menyimpan data user.");
        return;
      }

      if (json.user.id === currentUserId) {
        window.dispatchEvent(
          new CustomEvent(PROFILE_UPDATED_EVENT, { detail: json.user })
        );
      }

      toast.success(
        editingUser
          ? `User @${json.user.username} diperbarui.`
          : `User @${json.user.username} ditambahkan.`
      );
      setDialogOpen(false);
      await loadUsers();
    } catch {
      toast.error("Gagal menghubungi server saat menyimpan user.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/users?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        toast.error(json.error ?? "Gagal menghapus user.");
        return;
      }
      toast.success(`User @${deleteTarget.username} dihapus.`);
      setDeleteTarget(null);
      await loadUsers();
    } catch {
      toast.error("Gagal menghapus user.");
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
              Master Data User
            </h1>
            {loading && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Kelola akun pengguna aplikasi, kredensial login, role akses, dan status aktif.
          </p>
        </div>

        <TableFilterBar
          value={table.search}
          onChange={table.setSearch}
          placeholder="Cari username, nama, email..."
          sort={table.sort}
          onSortChange={table.setSort}
          sortOptions={[
            { key: "name", label: "Nama" },
            { key: "username", label: "Username" },
            { key: "role", label: "Role" },
            { key: "jabatan", label: "Jabatan" },
            { key: "active", label: "Status" },
          ]}
          actions={
            canManage ? (
              <Button type="button" onClick={openCreateDialog}>
                <Plus />
                Tambah User
              </Button>
            ) : null
          }
        >
          <Select
            value={roleFilter}
            onValueChange={(val) =>
              setRoleFilter((val as "ALL" | AppUserRole) || "ALL")
            }
          >
            <SelectTrigger className="h-9 w-[145px]" aria-label="Filter role">
              <SelectValue>
                {roleFilter === "ALL" ? "Semua Role" : USER_ROLE_LABELS[roleFilter]}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Role</SelectItem>
              {APP_USER_ROLES.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(val) =>
              setStatusFilter(
                (val as "ALL" | "ACTIVE" | "INACTIVE") || "ALL"
              )
            }
          >
            <SelectTrigger className="h-9 w-[135px]" aria-label="Filter status">
              <SelectValue>
                {statusFilter === "ALL"
                  ? "Semua Status"
                  : statusFilter === "ACTIVE"
                    ? "Aktif"
                    : "Nonaktif"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Status</SelectItem>
              <SelectItem value="ACTIVE">Aktif</SelectItem>
              <SelectItem value="INACTIVE">Nonaktif</SelectItem>
            </SelectContent>
          </Select>
        </TableFilterBar>
      </div>

      {!loading && !canManage && (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            Anda masuk dengan akses non-Admin. Daftar user bersifat hanya-baca; hanya Admin yang dapat menambah, mengubah, atau menghapus akun.
          </span>
        </div>
      )}

      <Table>
          <TableHeader>
            <TableRow>
              <SortableTableHead
                label="Pengguna"
                sortKey="name"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Username"
                sortKey="username"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Role"
                sortKey="role"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Jabatan & Divisi"
                sortKey="jabatan"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <SortableTableHead
                label="Status"
                sortKey="active"
                sort={table.sort}
                onSort={table.toggleSort}
              />
              <th className="h-10 w-16 px-3 text-right font-semibold text-muted-foreground">
                Aksi
              </th>
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.pagedRows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-sm text-muted-foreground"
                >
                  {loading ? "Memuat data user..." : "Belum ada data user yang sesuai."}
                </TableCell>
              </TableRow>
            ) : (
              table.pagedRows.map((user) => {
                const isSelf = user.id === currentUserId;
                return (
                  <TableRow key={user.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => setDetailUser(user)}
                        className="group flex items-center gap-2.5 text-left"
                        title="Lihat detail profil user"
                      >
                        <Avatar size="sm">
                          {user.avatarPath ? (
                            <AvatarImage src={user.avatarPath} alt={user.name} />
                          ) : null}
                          <AvatarFallback className="text-[11px] font-semibold">
                            {getUserInitials(user.name, user.username)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-medium">
                            <span className="truncate group-hover:text-primary group-hover:underline">
                              {user.name}
                            </span>
                            {isSelf && (
                              <Badge variant="outline" className="text-[10px]">
                                Anda
                              </Badge>
                            )}
                          </div>
                          {(user.email || user.phone) && (
                            <div className="truncate text-xs text-muted-foreground">
                              {[user.email, user.phone].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </div>
                      </button>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      @{user.username}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                        {USER_ROLE_LABELS[user.role]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">{user.jabatan || "-"}</div>
                      {user.divisi && (
                        <div className="text-xs text-muted-foreground">
                          {user.divisi}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.active ? "secondary" : "outline"}>
                        {user.active ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {canManage ? (
                        <RowActionMenu
                          ariaLabel={`Aksi user ${user.username}`}
                          onDetail={() => setDetailUser(user)}
                          onEdit={() => openEditDialog(user)}
                          onDelete={() => {
                            if (isSelf) {
                              toast.error(
                                "Tidak dapat menghapus akun yang sedang digunakan login."
                              );
                              return;
                            }
                            setDeleteTarget(user);
                          }}
                        />
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setDetailUser(user)}
                          aria-label={`Lihat profil ${user.username}`}
                          title="Lihat Profil"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>

      <TablePagination {...table.paginationProps} />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-primary" />
              {editingUser ? `Edit User @${editingUser.username}` : "Tambah User Baru"}
            </DialogTitle>
            <DialogDescription>
              {editingUser
                ? "Perbarui informasi akun atau isi password baru jika ingin melakukan reset."
                : "Buat kredensial user baru untuk mengakses aplikasi."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveUser} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="user-username">
                  Username <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="user-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="mis. budi.santoso"
                  autoComplete="off"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-role">
                  Role <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={role}
                  onValueChange={(val) => setRole((val as AppUserRole) || "user")}
                >
                  <SelectTrigger id="user-role" className="w-full">
                    <SelectValue>{USER_ROLE_LABELS[role]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {APP_USER_ROLES.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="user-name">
                  Nama Lengkap <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="user-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap user"
                  required
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="user-password">
                  {editingUser ? "Reset Password (Opsional)" : "Password *"}
                </Label>
                <div className="relative">
                  <Input
                    id="user-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      editingUser
                        ? "Kosongkan jika tidak mengubah password"
                        : "Minimal 6 karakter"
                    }
                    autoComplete="new-password"
                    required={!editingUser}
                    className="pr-9"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    aria-label="Tampilkan atau sembunyikan password"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-email">Email</Label>
                <Input
                  id="user-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@perusahaan.co.id"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-phone">No. Telepon</Label>
                <Input
                  id="user-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08xxxxxxxxxx"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-jabatan">Jabatan</Label>
                <Input
                  id="user-jabatan"
                  value={jabatan}
                  onChange={(e) => setJabatan(e.target.value)}
                  placeholder="Mis. Waspang / Finance"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="user-divisi">Divisi</Label>
                <Input
                  id="user-divisi"
                  value={divisi}
                  onChange={(e) => setDivisi(e.target.value)}
                  placeholder="Mis. Operasional"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="user-bio">Catatan / Bio</Label>
                <Textarea
                  id="user-bio"
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Keterangan singkat peran atau area kerja user..."
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={active}
                onCheckedChange={(checked) => setActive(checked)}
              />
              <span>User aktif (dapat login ke aplikasi)</span>
            </label>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
              >
                Batal
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                {editingUser ? "Simpan Perubahan" : "Tambah User"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(detailUser)}
        onOpenChange={(open) => {
          if (!open) setDetailUser(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserIcon className="h-4 w-4 text-primary" />
              Detail Profil User
            </DialogTitle>
            <DialogDescription>
              Informasi lengkap akun dan profil pengguna.
            </DialogDescription>
          </DialogHeader>

          {detailUser && (
            <div className="space-y-4">
              <div className="flex items-center gap-4">
                <Avatar className="h-14 w-14 shrink-0 border border-border">
                  {detailUser.avatarPath ? (
                    <AvatarImage
                      src={detailUser.avatarPath}
                      alt={detailUser.name}
                    />
                  ) : null}
                  <AvatarFallback className="bg-primary/10 text-base font-semibold text-primary">
                    {getUserInitials(detailUser.name, detailUser.username)}
                  </AvatarFallback>
                </Avatar>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-base font-semibold">
                      {detailUser.name}
                    </span>
                    {detailUser.id === currentUserId && (
                      <Badge variant="outline" className="text-[10px]">
                        Anda
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs text-muted-foreground">
                      @{detailUser.username}
                    </span>
                    <Badge
                      variant={detailUser.role === "admin" ? "default" : "secondary"}
                    >
                      {USER_ROLE_LABELS[detailUser.role]}
                    </Badge>
                    <Badge variant={detailUser.active ? "secondary" : "outline"}>
                      {detailUser.active ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                </div>
              </div>

              <Separator />

              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="flex items-start gap-2">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">Email</div>
                    <div className="truncate font-medium">
                      {detailUser.email || "-"}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">No. Telepon</div>
                    <div className="truncate font-medium">
                      {detailUser.phone || "-"}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">Jabatan</div>
                    <div className="truncate font-medium">
                      {detailUser.jabatan || "-"}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">Divisi / Unit</div>
                    <div className="truncate font-medium">
                      {detailUser.divisi || "-"}
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1 rounded-lg border bg-muted/30 p-3">
                <div className="text-xs font-medium text-muted-foreground">
                  Catatan / Bio
                </div>
                <p className="text-sm whitespace-pre-wrap">
                  {detailUser.bio || "Belum ada catatan profil."}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Dibuat:{" "}
                  {new Date(detailUser.createdAt).toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
                <span>
                  Diperbarui:{" "}
                  {new Date(detailUser.updatedAt).toLocaleDateString("id-ID", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
            </div>
          )}

          <DialogFooter>
            {detailUser?.id === currentUserId && (
              <Button
                type="button"
                variant="outline"
                nativeButton={false}
                render={<Link href="/settings?tab=profile" />}
              >
                Edit Profil Saya
              </Button>
            )}
            {canManage && detailUser && (
              <Button
                type="button"
                onClick={() => {
                  const target = detailUser;
                  setDetailUser(null);
                  openEditDialog(target);
                }}
              >
                <Pencil />
                Edit User
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => setDetailUser(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Hapus User?</DialogTitle>
            <DialogDescription>
              Akun <span className="font-medium text-foreground">{deleteTarget?.name}</span> (@
              {deleteTarget?.username}) akan dihapus permanen dan tidak bisa digunakan login lagi.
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
              Hapus User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
