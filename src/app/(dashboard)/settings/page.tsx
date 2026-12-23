import { SettingsView } from "@/components/settings/SettingsView";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const initialTab = params.tab === "profile" ? "profile" : "theme";
  return <SettingsView key={initialTab} initialTab={initialTab} />;
}
