"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Login gagal.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-screen bg-white text-slate-900 lg:grid-cols-[44fr_56fr]">
      {/* Panel Kiri: Form Login Minimalis */}
      <section className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16 xl:px-24">
        <div className="mx-auto w-full max-w-[360px]">
          <div className="mb-10 flex items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white p-0.5 shadow-2xs">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-mai.png"
                alt="Logo MAI"
                className="h-full w-full object-contain"
              />
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-slate-900">
              Aplikasi Penagihan
            </span>
          </div>

          <h1 className="mb-7 text-[26px] font-semibold tracking-tight text-slate-900">
            Masuk ke Aplikasi
          </h1>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label
                htmlFor="username"
                className="text-[13px] font-medium text-slate-700"
              >
                Email / Username
              </Label>
              <Input
                id="username"
                type="text"
                placeholder="Masukkan email atau username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
                className="h-10 rounded-lg border-slate-200 bg-white px-3 text-sm text-slate-900 shadow-2xs placeholder:text-slate-400 focus-visible:border-[#292EEB] focus-visible:ring-[#292EEB]/20"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label
                  htmlFor="password"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Password
                </Label>
                <button
                  type="button"
                  onClick={() =>
                    toast.info(
                      "Silakan hubungi admin PT Mitra Akses Insani untuk reset password."
                    )
                  }
                  className="text-xs font-medium text-[#292EEB] hover:underline"
                >
                  Lupa password?
                </button>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Masukkan password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="h-10 rounded-lg border-slate-200 bg-white pr-10 pl-3 text-sm text-slate-900 shadow-2xs placeholder:text-slate-400 focus-visible:border-[#292EEB] focus-visible:ring-[#292EEB]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "Sembunyikan password" : "Tampilkan password"
                  }
                  tabIndex={-1}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 transition-colors hover:text-slate-700"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="mt-1 h-10 w-full rounded-lg bg-[#292EEB] text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#1F24CC] focus-visible:ring-[#292EEB]/30"
            >
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Memproses...
                </>
              ) : (
                "Continue"
              )}
            </Button>
          </form>

          <p className="mt-6 text-xs leading-relaxed text-slate-500">
            Portal internal operasional, penagihan proyek, Berita Acara, dan
            dokumen PT Mitra Akses Insani.
          </p>
        </div>
      </section>

      {/* Panel Kanan: Visual Statis JPEG */}
      <section className="relative hidden min-h-screen overflow-hidden bg-[#0a3680] lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/login-hero.jpg"
          alt="Ilustrasi Portal Penagihan PT Mitra Akses Insani"
          className="h-full w-full object-cover object-center select-none"
        />
      </section>
    </main>
  );
}
