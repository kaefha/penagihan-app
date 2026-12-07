import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface ModulePlaceholderProps {
  title: string;
  description: string;
}

export function ModulePlaceholder({ title, description }: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Halaman Siap Dikembangkan</CardTitle>
          <CardDescription>
            Kerangka modul {title} sudah terpasang pada layout dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Form input, tabel data, preview, serta export dokumen akan ditambahkan setelah
          spesifikasi field dan template disepakati.
        </CardContent>
      </Card>
    </div>
  );
}
