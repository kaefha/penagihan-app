"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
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
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { KenaikanRabJenis, KenaikanRabLog } from "@/lib/kenaikan-rab-db";

function parseCurrencyInput(raw: string): number {
  const cleaned = raw.replace(/[^\d]/g, "");
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatThousandsInput(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("id-ID").format(Number(digits));
}

function formatRupiah(value: number): string {
  const rounded = Math.round(value);
  const absFormatted = new Intl.NumberFormat("id-ID").format(Math.abs(rounded));
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

function formatPercent(value: number): string {
  return `${value.toFixed(2).replace(".", ",")}%`;
}

function buildCopySummary(data: {
  namaLop: string;
  nilaiAwal: number;
  nilaiHasilSurvey: number;
  nilaiPrelim: number;
  boqTotalSurvey: number;
  nominalKenaikan: number;
  persentaseKenaikan: number;
}): string {
  const arrow = data.nominalKenaikan < 0 ? "⬇️" : "⬆️";
  const title = data.namaLop.trim() || "NAMA LOP";
  return [
    title,
    `Nilai Awal (PO) :  ${formatRupiah(data.nilaiAwal)}`,
    `Nilai Hasil Survey :  ${formatRupiah(data.nilaiHasilSurvey)}`,
    `Nilai Prelim : ${formatRupiah(data.nilaiPrelim)}`,
    `BoQ Total Survey : ${formatRupiah(data.boqTotalSurvey)}`,
    `Nominal Kenaikan : ${formatRupiah(data.nominalKenaikan)}`,
    `Kenaikan RAB : ${arrow} ${formatPercent(data.persentaseKenaikan)}`,
  ].join("\n");
}

export function KenaikanRabCalculatorView() {
  const [namaLop, setNamaLop] = useState("");
  const [jenis, setJenis] = useState<KenaikanRabJenis>("MBB");
  const [nilaiAwalInput, setNilaiAwalInput] = useState("");
  const [nilaiSurveyInput, setNilaiSurveyInput] = useState("");
  const [nilaiPrelimInput, setNilaiPrelimInput] = useState("");

  const [logs, setLogs] = useState<KenaikanRabLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copiedForm, setCopiedForm] = useState(false);
  const [copiedLogId, setCopiedLogId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterJenis, setFilterJenis] = useState<"ALL" | KenaikanRabJenis>("ALL");

  useEffect(() => {
    let active = true;
    fetch("/api/tools/kenaikan-rab")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Fetch error"))))
      .then((data) => {
        if (!active) return;
        setLogs(Array.isArray(data?.logs) ? data.logs : []);
      })
      .catch(() => {
        if (!active) return;
        setLogs([]);
      })
      .finally(() => {
        if (!active) return;
        setLoadingLogs(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const computed = useMemo(() => {
    const nilaiAwal = parseCurrencyInput(nilaiAwalInput);
    const nilaiHasilSurvey = parseCurrencyInput(nilaiSurveyInput);
    const nilaiPrelim = parseCurrencyInput(nilaiPrelimInput);
    const boqTotalSurvey = nilaiHasilSurvey + nilaiPrelim;
    const nominalKenaikan = boqTotalSurvey - nilaiAwal;
    const persentaseKenaikan =
      nilaiAwal > 0 ? (nominalKenaikan / nilaiAwal) * 100 : 0;

    return {
      nilaiAwal,
      nilaiHasilSurvey,
      nilaiPrelim,
      boqTotalSurvey,
      nominalKenaikan,
      persentaseKenaikan,
    };
  }, [nilaiAwalInput, nilaiSurveyInput, nilaiPrelimInput]);

  const copyText = useMemo(
    () =>
      buildCopySummary({
        namaLop,
        ...computed,
      }),
    [namaLop, computed]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (filterJenis !== "ALL" && log.jenis !== filterJenis) return false;
      if (q && !log.namaLop.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [logs, filterJenis, searchQuery]);

  async function handleCopyForm() {
    await navigator.clipboard.writeText(copyText);
    setCopiedForm(true);
    setTimeout(() => setCopiedForm(false), 1800);
  }

  async function handleCopyLog(log: KenaikanRabLog) {
    const text = buildCopySummary(log);
    await navigator.clipboard.writeText(text);
    setCopiedLogId(log.id);
    setTimeout(() => setCopiedLogId((prev) => (prev === log.id ? null : prev)), 1800);
  }

  async function handleSaveLog() {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!namaLop.trim()) {
      setErrorMsg("Nama LOP wajib diisi sebelum menyimpan log.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/tools/kenaikan-rab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          namaLop: namaLop.trim(),
          jenis,
          nilaiAwal: computed.nilaiAwal,
          nilaiHasilSurvey: computed.nilaiHasilSurvey,
          nilaiPrelim: computed.nilaiPrelim,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error || "Gagal menyimpan log kenaikan RAB.");
        return;
      }
      if (data?.log) {
        setLogs((prev) => [data.log, ...prev]);
        setSuccessMsg("Log kenaikan RAB berhasil disimpan.");
      }
    } catch {
      setErrorMsg("Terjadi kesalahan jaringan saat menyimpan log.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteLog(id: string) {
    const res = await fetch(`/api/tools/kenaikan-rab?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setLogs((prev) => prev.filter((item) => item.id !== id));
    }
  }

  function handleLoadLogToForm(log: KenaikanRabLog) {
    setNamaLop(log.namaLop);
    setJenis(log.jenis);
    setNilaiAwalInput(formatThousandsInput(String(Math.round(log.nilaiAwal))));
    setNilaiSurveyInput(formatThousandsInput(String(Math.round(log.nilaiHasilSurvey))));
    setNilaiPrelimInput(formatThousandsInput(String(Math.round(log.nilaiPrelim))));
    setErrorMsg(null);
    setSuccessMsg(null);
  }

  function handleResetForm() {
    setNamaLop("");
    setJenis("MBB");
    setNilaiAwalInput("");
    setNilaiSurveyInput("");
    setNilaiPrelimInput("");
    setErrorMsg(null);
    setSuccessMsg(null);
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Form Kalkulator */}
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Input Data Perhitungan</CardTitle>
            <CardDescription>
              Masukkan nilai PO, hasil survey, dan prelim/commcase untuk menghitung total BoQ &amp; persentase kenaikan secara otomatis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="space-y-1.5 sm:col-span-8">
                <Label htmlFor="nama-lop">Nama LOP</Label>
                <Input
                  id="nama-lop"
                  placeholder="Contoh: SMU JPP PT3 PRA-FAA CLUST RAKYAT TUA"
                  value={namaLop}
                  onChange={(e) => setNamaLop(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-4">
                <Label>Jenis Proyek</Label>
                <Select
                  value={jenis}
                  onValueChange={(v) => setJenis(v === "FBB" ? "FBB" : "MBB")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>{jenis}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MBB">MBB</SelectItem>
                    <SelectItem value="FBB">FBB</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="nilai-awal">Nilai Awal (PO)</Label>
                <Input
                  id="nilai-awal"
                  inputMode="numeric"
                  placeholder="137.061.682"
                  value={nilaiAwalInput}
                  onChange={(e) => setNilaiAwalInput(formatThousandsInput(e.target.value))}
                />
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {formatRupiah(computed.nilaiAwal)}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nilai-survey">Nilai Hasil Survey</Label>
                <Input
                  id="nilai-survey"
                  inputMode="numeric"
                  placeholder="138.965.685"
                  value={nilaiSurveyInput}
                  onChange={(e) => setNilaiSurveyInput(formatThousandsInput(e.target.value))}
                />
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {formatRupiah(computed.nilaiHasilSurvey)}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="nilai-prelim">Nilai Prelim / Commcase</Label>
                <Input
                  id="nilai-prelim"
                  inputMode="numeric"
                  placeholder="6.000.000"
                  value={nilaiPrelimInput}
                  onChange={(e) => setNilaiPrelimInput(formatThousandsInput(e.target.value))}
                />
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {formatRupiah(computed.nilaiPrelim)}
                </p>
              </div>
            </div>

            {/* Hasil Otomatis */}
            <div className="grid gap-3 pt-1 sm:grid-cols-3">
              <div className="rounded-xl border bg-muted/30 p-3">
                <div className="text-[11px] font-medium text-muted-foreground uppercase">
                  BoQ Total Survey
                </div>
                <div className="mt-1 text-base font-bold tabular-nums">
                  {formatRupiah(computed.boqTotalSurvey)}
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  Hasil Survey + Prelim
                </div>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  computed.nominalKenaikan > 0
                    ? "border-amber-500/25 bg-amber-500/10"
                    : computed.nominalKenaikan < 0
                    ? "border-emerald-500/25 bg-emerald-500/10"
                    : "bg-muted/30"
                }`}
              >
                <div className="text-[11px] font-medium text-muted-foreground uppercase">
                  Nominal Kenaikan
                </div>
                <div className="mt-1 text-base font-bold tabular-nums">
                  {formatRupiah(computed.nominalKenaikan)}
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  BoQ Total − Nilai Awal
                </div>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  computed.persentaseKenaikan > 0
                    ? "border-rose-500/25 bg-rose-500/10"
                    : computed.persentaseKenaikan < 0
                    ? "border-emerald-500/25 bg-emerald-500/10"
                    : "bg-muted/30"
                }`}
              >
                <div className="text-[11px] font-medium text-muted-foreground uppercase">
                  Persentase Kenaikan
                </div>
                <div className="mt-1 text-base font-bold tabular-nums">
                  {computed.nominalKenaikan < 0 ? "⬇️" : "⬆️"}{" "}
                  {formatPercent(computed.persentaseKenaikan)}
                </div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">
                  (Kenaikan ÷ Nilai Awal) × 100
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {successMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                className="h-9"
                disabled={saving}
                onClick={handleSaveLog}
              >
                {saving ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Simpan Log
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-9"
                onClick={handleCopyForm}
              >
                {copiedForm ? (
                  <Check className="mr-1.5 h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="mr-1.5 h-4 w-4" />
                )}
                {copiedForm ? "Tersalin!" : "Salin Hasil"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-9"
                onClick={handleResetForm}
              >
                <RotateCcw className="mr-1.5 h-4 w-4" />
                Reset
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Preview Format Salin */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-base">Format Siap Salin</CardTitle>
              <CardDescription>
                Pratinjau teks laporan kenaikan RAB ({jenis}).
              </CardDescription>
            </div>
            <Badge variant="secondary">{jenis}</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <pre className="overflow-x-auto rounded-xl border bg-muted/40 p-4 font-sans text-xs leading-relaxed whitespace-pre-wrap text-foreground">
              {copyText}
            </pre>
            <Button
              type="button"
              variant="outline"
              className="h-9 w-full"
              onClick={handleCopyForm}
            >
              {copiedForm ? (
                <Check className="mr-1.5 h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="mr-1.5 h-4 w-4" />
              )}
              {copiedForm ? "Berhasil Disalin ke Clipboard" : "Salin Teks ke Clipboard"}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Riwayat Log */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
          <div>
            <CardTitle className="text-base">
              Riwayat Log Kenaikan RAB ({logs.length})
            </CardTitle>
            <CardDescription>
              Daftar perhitungan kenaikan yang sudah disimpan pada workspace aktif.
            </CardDescription>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="relative h-9 w-9"
                    title="Cari nama LOP"
                    aria-label="Cari nama LOP"
                  >
                    <Search className="h-4 w-4" />
                    {searchQuery.trim() !== "" && (
                      <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                    )}
                  </Button>
                }
              />
              <PopoverContent align="end" className="w-60 gap-1.5 p-2.5">
                <div className="text-xs font-medium">Pencarian LOP</div>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Cari nama LOP..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                {searchQuery.trim() !== "" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-full text-xs"
                    onClick={() => setSearchQuery("")}
                  >
                    Hapus Pencarian
                  </Button>
                )}
              </PopoverContent>
            </Popover>

            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="relative h-9 w-9"
                    title="Filter Tipe Proyek"
                    aria-label="Filter Tipe Proyek"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    {filterJenis !== "ALL" && (
                      <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
                    )}
                  </Button>
                }
              />
              <PopoverContent align="end" className="w-56 gap-1.5 p-2.5">
                <div className="text-xs font-medium">Filter Tipe</div>
                <Select
                  value={filterJenis}
                  onValueChange={(v) =>
                    setFilterJenis(v === "MBB" || v === "FBB" ? v : "ALL")
                  }
                >
                  <SelectTrigger className="h-9 w-full text-xs">
                    <SelectValue>
                      {filterJenis === "ALL" ? "Semua Tipe" : filterJenis}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">Semua Tipe</SelectItem>
                    <SelectItem value="MBB">MBB</SelectItem>
                    <SelectItem value="FBB">FBB</SelectItem>
                  </SelectContent>
                </Select>
                {filterJenis !== "ALL" && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-full text-xs"
                    onClick={() => setFilterJenis("ALL")}
                  >
                    Reset Filter
                  </Button>
                )}
              </PopoverContent>
            </Popover>
          </div>
        </CardHeader>

        <CardContent>
          {loadingLogs ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Memuat log kenaikan RAB...
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed py-10 text-center text-xs text-muted-foreground">
              Belum ada log kenaikan RAB yang tersimpan.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tanggal</TableHead>
                  <TableHead>Nama LOP</TableHead>
                  <TableHead>Tipe</TableHead>
                  <TableHead className="text-right">Nilai Awal (PO)</TableHead>
                  <TableHead className="text-right">Hasil Survey</TableHead>
                  <TableHead className="text-right">Prelim</TableHead>
                  <TableHead className="text-right">BoQ Total Survey</TableHead>
                  <TableHead className="text-right">Nominal Kenaikan</TableHead>
                  <TableHead className="text-right">Kenaikan RAB</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {new Intl.DateTimeFormat("id-ID", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(new Date(log.createdAt))}
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate font-medium">
                      {log.namaLop}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{log.jenis}</Badge>
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {formatRupiah(log.nilaiAwal)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {formatRupiah(log.nilaiHasilSurvey)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap tabular-nums">
                      {formatRupiah(log.nilaiPrelim)}
                    </TableCell>
                    <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                      {formatRupiah(log.boqTotalSurvey)}
                    </TableCell>
                    <TableCell className="text-right font-medium whitespace-nowrap tabular-nums">
                      {formatRupiah(log.nominalKenaikan)}
                    </TableCell>
                    <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">
                      {log.nominalKenaikan < 0 ? "⬇️" : "⬆️"}{" "}
                      {formatPercent(log.persentaseKenaikan)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs"
                          onClick={() => handleCopyLog(log)}
                          title="Salin format teks"
                        >
                          {copiedLogId === log.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs"
                          onClick={() => handleLoadLogToForm(log)}
                          title="Muat ke kalkulator"
                        >
                          <Upload className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-xs text-destructive hover:text-destructive"
                          onClick={() => handleDeleteLog(log.id)}
                          title="Hapus log"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
