"use client";

import { useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import {
  Check,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { useColorTheme } from "@/components/ThemeProvider";
import { ProfileSettingsPanel } from "@/components/settings/ProfileSettingsPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { APP_COLOR_THEMES, type AppColorThemeId } from "@/lib/theme-config";

const emptySubscribe = () => () => {};

function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

const MODE_OPTIONS = [
  {
    id: "light",
    label: "Terang (Light)",
    description: "Latar cerah untuk ruang kerja berintensitas cahaya tinggi.",
    icon: Sun,
  },
  {
    id: "dark",
    label: "Gelap (Dark)",
    description: "Kontras rendah silau untuk penggunaan malam atau waktu lama.",
    icon: Moon,
  },
  {
    id: "system",
    label: "Ikuti Sistem",
    description: "Otomatis menyesuaikan tema terang/gelap perangkat Anda.",
    icon: Monitor,
  },
] as const;

export function SettingsView({
  initialTab = "theme",
}: {
  initialTab?: "theme" | "profile";
}) {
  const hydrated = useIsHydrated();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { colorTheme, setColorTheme } = useColorTheme();
  const [activeTab, setActiveTab] = useState<"theme" | "profile">(initialTab);
  const [previewStatus, setPreviewStatus] = useState("n8n-sample");

  const activeMode = hydrated ? (theme ?? "system") : "system";
  const isDarkResolved = hydrated && resolvedTheme === "dark";

  function handleSelectThemePreset(id: AppColorThemeId, label: string) {
    setColorTheme(id);
    toast.success(`Tema warna "${label}" diterapkan.`);
  }

  function handleReset() {
    setColorTheme("default");
    setTheme("system");
    toast.success("Pengaturan tema dikembalikan ke bawaan.");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pengaturan</h1>
          <p className="text-sm text-muted-foreground">
            Kelola profil akun Anda, mode tampilan, dan palet warna antarmuka aplikasi.
          </p>
        </div>
        {activeTab === "theme" && (
          <Button type="button" variant="outline" onClick={handleReset}>
            <RotateCcw />
            Reset ke Bawaan
          </Button>
        )}
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(val) =>
          setActiveTab((val === "profile" ? "profile" : "theme"))
        }
        className="space-y-6"
      >
        <TabsList>
          <TabsTrigger value="theme">Tampilan &amp; Tema</TabsTrigger>
          <TabsTrigger value="profile">Profil Saya</TabsTrigger>
        </TabsList>

        <TabsContent value="theme" className="space-y-6">

      {/* Mode Tampilan (Light / Dark / System) */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-medium">Mode Tampilan</h2>
          <p className="text-sm text-muted-foreground">
            Pilih apakah aplikasi tampil dalam mode terang, gelap, atau mengikuti sistem.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = activeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-all ${
                  isSelected
                    ? "border-primary bg-accent/60 ring-2 ring-primary/25"
                    : "border-border bg-card hover:bg-muted/50"
                }`}
              >
                <div className="flex w-full items-center justify-between">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                      isSelected
                        ? "border-primary/30 bg-primary text-primary-foreground"
                        : "bg-muted text-foreground"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  {isSelected && (
                    <Badge variant="default" className="gap-1 text-xs">
                      <Check className="h-3 w-3" />
                      Aktif
                    </Badge>
                  )}
                </div>
                <div>
                  <div className="text-sm font-semibold">{opt.label}</div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {opt.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <Separator />

      {/* Pilihan Tema Warna Aplikasi */}
      <section className="space-y-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-medium">
            <Palette className="h-4 w-4 text-primary" />
            Tema Warna Aplikasi
          </h2>
          <p className="text-sm text-muted-foreground">
            Hanya mengubah palet warna antarmuka tanpa mengubah tata letak atau ukuran komponen.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {APP_COLOR_THEMES.map((preset) => {
            const isSelected = colorTheme === preset.id;
            const swBg = isDarkResolved ? preset.preview.darkBg : preset.preview.lightBg;
            const swCard = isDarkResolved ? preset.preview.darkCard : preset.preview.lightCard;
            const swSidebar = isDarkResolved
              ? preset.preview.darkSidebar
              : preset.preview.lightSidebar;

            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectThemePreset(preset.id, preset.name)}
                className={`group flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-all ${
                  isSelected
                    ? "border-primary bg-accent/50 ring-2 ring-primary/25"
                    : "border-border bg-card hover:bg-muted/40"
                }`}
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{preset.name}</span>
                      {preset.badge && (
                        <Badge
                          variant={isSelected ? "default" : "secondary"}
                          className="text-[11px]"
                        >
                          {preset.badge}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {preset.description}
                    </p>
                  </div>
                  {isSelected && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>

                {/* Mini UI Swatch Preview */}
                <div
                  className="flex h-20 w-full overflow-hidden rounded-lg border shadow-2xs"
                  style={{ backgroundColor: swBg }}
                >
                  <div
                    className="flex w-14 shrink-0 flex-col gap-1.5 border-r p-2"
                    style={{
                      backgroundColor: swSidebar,
                      borderColor: "rgba(128,128,128,0.2)",
                    }}
                  >
                    <span
                      className="h-2.5 w-full rounded-sm"
                      style={{ backgroundColor: preset.preview.primary }}
                    />
                    <span
                      className="h-2 w-4/5 rounded-sm opacity-30"
                      style={{ backgroundColor: preset.preview.accent }}
                    />
                    <span
                      className="h-2 w-3/5 rounded-sm opacity-25"
                      style={{ backgroundColor: preset.preview.accent }}
                    />
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-2.5">
                    <div
                      className="flex items-center justify-between rounded border px-2 py-1.5"
                      style={{
                        backgroundColor: swCard,
                        borderColor: "rgba(128,128,128,0.2)",
                      }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: preset.preview.primary }}
                        />
                        <span
                          className="h-2 w-16 rounded-sm opacity-35"
                          style={{ backgroundColor: preset.preview.primary }}
                        />
                      </div>
                      <span
                        className="h-4 w-10 rounded"
                        style={{ backgroundColor: preset.preview.primary }}
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.preview.primary }}
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: preset.preview.accent }}
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: swSidebar }}
                      />
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: swCard }}
                      />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <Separator />

      {/* Pratinjau Kontrol & Keseragaman Ukuran */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-medium">Pratinjau Warna &amp; Keseragaman Kontrol</h2>
          <p className="text-sm text-muted-foreground">
            Seluruh input teks, dropdown pilih, dan tombol standar memakai tinggi seragam (36 px).
          </p>
        </div>
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Contoh Field Input</Label>
            <Input placeholder="Nama proyek / LOP..." defaultValue="New Infra - LBP494" />
          </div>
          <div className="space-y-1.5">
            <Label>Contoh Dropdown</Label>
            <Select
              value={previewStatus}
              onValueChange={(val) => setPreviewStatus(String(val || "n8n-sample"))}
            >
              <SelectTrigger>
                <SelectValue>
                  {previewStatus === "n8n-sample" ? "Status Terverifikasi" : "Dalam Proses"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="n8n-sample">Status Terverifikasi</SelectItem>
                <SelectItem value="pending">Dalam Proses</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:col-span-2">
            <Button type="button">Tombol Utama</Button>
            <Button type="button" variant="secondary">
              Sekunder
            </Button>
            <Button type="button" variant="outline">
              Outline
            </Button>
          </div>
        </div>
      </section>
        </TabsContent>

        <TabsContent value="profile">
          <ProfileSettingsPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
