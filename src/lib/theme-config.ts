export type AppColorThemeId = "default" | "n8n" | "cobalt" | "emerald";

export const COLOR_THEME_STORAGE_KEY = "app-color-theme";
export const COLOR_THEME_EVENT = "app-color-theme-change";

export interface AppColorThemePreset {
  id: AppColorThemeId;
  name: string;
  badge?: string;
  description: string;
  preview: {
    lightBg: string;
    lightCard: string;
    lightSidebar: string;
    darkBg: string;
    darkCard: string;
    darkSidebar: string;
    primary: string;
    accent: string;
  };
}

export const APP_COLOR_THEMES: AppColorThemePreset[] = [
  {
    id: "default",
    name: "Default Netral",
    description:
      "Palet warna netral standar aplikasi dengan kontras monokrom bersih.",
    preview: {
      lightBg: "#ffffff",
      lightCard: "#ffffff",
      lightSidebar: "#fafafa",
      darkBg: "#171717",
      darkCard: "#262626",
      darkSidebar: "#262626",
      primary: "#171717",
      accent: "#f5f5f5",
    },
  },
  {
    id: "n8n",
    name: "n8n Coral",
    badge: "n8n",
    description:
      "Tema warna khas aplikasi n8n (hanya warna): aksen coral-orange #FF6D5A, kanvas hangat di mode terang, dan charcoal slate di mode gelap.",
    preview: {
      lightBg: "#fbfaf9",
      lightCard: "#ffffff",
      lightSidebar: "#f7f4f0",
      darkBg: "#19191f",
      darkCard: "#24232a",
      darkSidebar: "#201f26",
      primary: "#ff6d5a",
      accent: "#7c5cff",
    },
  },
  {
    id: "cobalt",
    name: "Biru Kobalt MAI",
    description:
      "Aksen biru kobalt elektrik yang selaras dengan identitas halaman login aplikasi.",
    preview: {
      lightBg: "#f8faff",
      lightCard: "#ffffff",
      lightSidebar: "#f1f5fe",
      darkBg: "#0f1424",
      darkCard: "#171e34",
      darkSidebar: "#13192b",
      primary: "#292eeb",
      accent: "#3b82f6",
    },
  },
  {
    id: "emerald",
    name: "Emerald Teal",
    description:
      "Nuansa hijau zamrud modern untuk kenyamanan kerja berdurasi panjang.",
    preview: {
      lightBg: "#f8fcfa",
      lightCard: "#ffffff",
      lightSidebar: "#f0f9f5",
      darkBg: "#101a17",
      darkCard: "#182621",
      darkSidebar: "#13201b",
      primary: "#059669",
      accent: "#14b8a6",
    },
  },
];

export function normalizeColorTheme(raw?: string | null): AppColorThemeId {
  if (raw === "n8n" || raw === "cobalt" || raw === "emerald" || raw === "default") {
    return raw;
  }
  return "default";
}
