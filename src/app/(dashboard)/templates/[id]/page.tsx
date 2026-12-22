import { TemplateCanvasPageClient } from "@/components/templates/TemplateCanvasPageClient";

export default async function TemplateCanvasEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TemplateCanvasPageClient templateId={decodeURIComponent(id)} />;
}
