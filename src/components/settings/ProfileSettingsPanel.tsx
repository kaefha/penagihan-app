"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Save,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import {
  getUserInitials,
  PROFILE_UPDATED_EVENT,
  USER_ROLE_LABELS,
  type PublicUser,
} from "@/types/user";

function notifyProfileUpdated(user: PublicUser) {
  window.dispatchEvent(new CustomEvent(PROFILE_UPDATED_EVENT, { detail: user }));
}

export function ProfileSettingsPanel() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [jabatan, setJabatan] = useState("");
  const [divisi, setDivisi] = useState("");
  const [bio, setBio] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const res = await fetch("/api/profile", { cache: "no-store" });
        const json = (await res.json()) as { user?: PublicUser; error?: string };
        if (!active) return;
        if (!res.ok || !json.user) {
          toast.error(json.error ?? "Gagal memuat profil pengguna.");
          return;
        }
        const loaded = json.user;
        setUser(loaded);
        setName(loaded.name);
        setEmail(loaded.email);
        setPhone(loaded.phone);
        setJabatan(loaded.jabatan);
        setDivisi(loaded.divisi);
        setBio(loaded.bio);
      } catch {
        if (active) {
          toast.error("Gagal menghubungi server untuk memuat profil.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void loadProfile();
    return () => {
      active = false;
    };
  }, []);

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { user?: PublicUser; error?: string };
      if (!res.ok || !json.user) {
        toast.error(json.error ?? "Gagal mengunggah foto profil.");
        return;
      }
      setUser(json.user);
      notifyProfileUpdated(json.user);
      toast.success("Foto profil diperbarui.");
    } catch {
      toast.error("Gagal mengunggah foto profil.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    if (!user?.avatarPath) return;
    setUploadingAvatar(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatarPath: "" }),
      });
      const json = (await res.json()) as { user?: PublicUser; error?: string };
      if (!res.ok || !json.user) {
        toast.error(json.error ?? "Gagal menghapus foto profil.");
        return;
      }
      setUser(json.user);
      notifyProfileUpdated(json.user);
      toast.success("Foto profil dihapus.");
    } catch {
      toast.error("Gagal menghapus foto profil.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Nama lengkap wajib diisi.");
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          jabatan: jabatan.trim(),
          divisi: divisi.trim(),
          bio: bio.trim(),
        }),
      });
      const json = (await res.json()) as { user?: PublicUser; error?: string };
      if (!res.ok || !json.user) {
        toast.error(json.error ?? "Gagal menyimpan profil.");
        return;
      }
      setUser(json.user);
      setName(json.user.name);
      setEmail(json.user.email);
      setPhone(json.user.phone);
      setJabatan(json.user.jabatan);
      setDivisi(json.user.divisi);
      setBio(json.user.bio);
      notifyProfileUpdated(json.user);
      toast.success("Profil berhasil disimpan.");
    } catch {
      toast.error("Gagal menyimpan perubahan profil.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Password saat ini wajib diisi.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("Password baru minimal 6 karakter.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Konfirmasi password baru tidak sama.");
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const json = (await res.json()) as { user?: PublicUser; error?: string };
      if (!res.ok || !json.user) {
        toast.error(json.error ?? "Gagal memperbarui password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password berhasil diperbarui.");
    } catch {
      toast.error("Gagal memperbarui password.");
    } finally {
      setSavingPassword(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Memuat data profil...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
        Data profil tidak tersedia.
      </div>
    );
  }

  const initials = getUserInitials(user.name, user.username);

  return (
    <div className="space-y-6">
      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <UserIcon className="h-4 w-4 text-primary" />
          <h2 className="text-base font-semibold">Foto & Identitas Akun</h2>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16 shrink-0 border border-border">
              {user.avatarPath ? (
                <AvatarImage src={user.avatarPath} alt={user.name} />
              ) : null}
              <AvatarFallback className="bg-primary/10 text-base font-semibold text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-semibold">{user.name}</span>
                <Badge variant="secondary">{USER_ROLE_LABELS[user.role]}</Badge>
                <Badge variant={user.active ? "default" : "outline"}>
                  {user.active ? "Aktif" : "Nonaktif"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                @{user.username}
                {user.jabatan ? ` · ${user.jabatan}` : ""}
                {user.divisi ? ` (${user.divisi})` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                Format PNG, JPG, atau WEBP maksimal 5 MB.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarChange}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadingAvatar ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Camera />
              )}
              Upload Foto
            </Button>
            {user.avatarPath && (
              <Button
                type="button"
                variant="ghost"
                disabled={uploadingAvatar}
                onClick={handleRemoveAvatar}
                className="text-destructive hover:text-destructive"
              >
                <Trash2 />
                Hapus Foto
              </Button>
            )}
          </div>
        </div>
      </section>

      <Separator />

      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold">Informasi Profil</h2>
          <p className="text-sm text-muted-foreground">
            Perbarui nama tampilan, kontak, dan informasi jabatan untuk akun Anda.
          </p>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-username">Username</Label>
              <Input
                id="profile-username"
                value={user.username}
                disabled
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-role">Role Akses</Label>
              <Input
                id="profile-role"
                value={USER_ROLE_LABELS[user.role]}
                disabled
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-name">
                Nama Lengkap <span className="text-destructive">*</span>
              </Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama lengkap user"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Email</Label>
              <Input
                id="profile-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@perusahaan.co.id"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-phone">No. Telepon / WhatsApp</Label>
              <Input
                id="profile-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08xxxxxxxxxx"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-jabatan">Jabatan</Label>
              <Input
                id="profile-jabatan"
                value={jabatan}
                onChange={(e) => setJabatan(e.target.value)}
                placeholder="Mis. PMO Officer / Waspang"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="profile-divisi">Divisi / Unit</Label>
              <Input
                id="profile-divisi"
                value={divisi}
                onChange={(e) => setDivisi(e.target.value)}
                placeholder="Mis. Operasional / Project Management"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="profile-bio">Catatan / Bio</Label>
              <Textarea
                id="profile-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Keterangan singkat peran atau area kerja..."
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" disabled={savingProfile}>
              {savingProfile ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Save />
              )}
              Simpan Profil
            </Button>
          </div>
        </form>
      </section>

      <Separator />

      <section className="space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-primary" />
          <div>
            <h2 className="text-base font-semibold">Ubah Password</h2>
            <p className="text-sm text-muted-foreground">
              Ganti kata sandi akun Anda secara berkala untuk menjaga keamanan akses.
            </p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="profile-current-password">Password Saat Ini</Label>
              <div className="relative">
                <Input
                  id="profile-current-password"
                  type={showCurrentPwd ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPwd((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Tampilkan atau sembunyikan password saat ini"
                >
                  {showCurrentPwd ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-new-password">Password Baru</Label>
              <div className="relative">
                <Input
                  id="profile-new-password"
                  type={showNewPwd ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 6 karakter"
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPwd((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Tampilkan atau sembunyikan password baru"
                >
                  {showNewPwd ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-confirm-password">
                Konfirmasi Password Baru
              </Label>
              <div className="relative">
                <Input
                  id="profile-confirm-password"
                  type={showConfirmPwd ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPwd((prev) => !prev)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Tampilkan atau sembunyikan konfirmasi password"
                >
                  {showConfirmPwd ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="outline" disabled={savingPassword}>
              {savingPassword ? (
                <Loader2 className="animate-spin" />
              ) : (
                <KeyRound />
              )}
              Perbarui Password
            </Button>
          </div>
        </form>
      </section>
    </div>
  );
}
