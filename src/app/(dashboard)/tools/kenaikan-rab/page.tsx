import { KenaikanRabCalculatorView } from "@/components/tools/KenaikanRabCalculatorView";

export default function KenaikanRabPage() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Kalkulator Kenaikan RAB
        </h1>
        <p className="text-sm text-muted-foreground">
          Hitung BoQ Total Survey, nominal kenaikan, dan persentase kenaikan RAB (MBB / FBB), lalu salin hasil atau simpan ke log.
        </p>
      </div>

      <KenaikanRabCalculatorView />
    </div>
  );
}
