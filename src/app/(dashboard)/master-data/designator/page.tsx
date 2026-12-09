import { Suspense } from "react";
import { DesignatorKhsManager } from "@/components/master-data/DesignatorKhsManager";

export default function MasterDataDesignatorPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-muted-foreground">Memuat Master Designator KHS...</div>}>
      <DesignatorKhsManager />
    </Suspense>
  );
}
