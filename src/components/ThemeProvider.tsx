"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import {
  COLOR_THEME_EVENT,
  COLOR_THEME_STORAGE_KEY,
  normalizeColorTheme,
  type AppColorThemeId,
} from "@/lib/theme-config"

interface ColorThemeContextValue {
  colorTheme: AppColorThemeId
  setColorTheme: (theme: AppColorThemeId) => void
}

const ColorThemeContext = React.createContext<ColorThemeContextValue>({
  colorTheme: "default",
  setColorTheme: () => {},
})

function subscribeColorTheme(callback: () => void) {
  if (typeof window === "undefined") return () => {}
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === COLOR_THEME_STORAGE_KEY) {
      callback()
    }
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(COLOR_THEME_EVENT, callback)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(COLOR_THEME_EVENT, callback)
  }
}

function getColorThemeSnapshot(): AppColorThemeId {
  if (typeof window === "undefined") return "default"
  const attr = document.documentElement.dataset.colorTheme
  if (attr) return normalizeColorTheme(attr)
  try {
    return normalizeColorTheme(window.localStorage.getItem(COLOR_THEME_STORAGE_KEY))
  } catch {
    return "default"
  }
}

function getColorThemeServerSnapshot(): AppColorThemeId {
  return "default"
}

export function applyColorThemeToDocument(theme: AppColorThemeId) {
  if (typeof document === "undefined") return
  if (theme === "default") {
    delete document.documentElement.dataset.colorTheme
  } else {
    document.documentElement.dataset.colorTheme = theme
  }
}

export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  const colorTheme = React.useSyncExternalStore(
    subscribeColorTheme,
    getColorThemeSnapshot,
    getColorThemeServerSnapshot
  )

  React.useEffect(() => {
    applyColorThemeToDocument(colorTheme)
  }, [colorTheme])

  const setColorTheme = React.useCallback((next: AppColorThemeId) => {
    const clean = normalizeColorTheme(next)
    applyColorThemeToDocument(clean)
    try {
      window.localStorage.setItem(COLOR_THEME_STORAGE_KEY, clean)
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    window.dispatchEvent(new Event(COLOR_THEME_EVENT))
  }, [])

  const contextValue = React.useMemo(
    () => ({ colorTheme, setColorTheme }),
    [colorTheme, setColorTheme]
  )

  return (
    <ColorThemeContext.Provider value={contextValue}>
      <NextThemesProvider {...props}>{children}</NextThemesProvider>
    </ColorThemeContext.Provider>
  )
}

export function useColorTheme() {
  return React.useContext(ColorThemeContext)
}
