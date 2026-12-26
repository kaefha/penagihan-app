import type { MasterBank } from "@/types/opname";

export function BankLogoBadge({
  bank,
  size = "sm",
}: {
  bank?: Pick<MasterBank, "code" | "name" | "color" | "logoUrl"> | null;
  size?: "sm" | "md";
}) {
  if (!bank) return null;

  const dims = size === "md" ? "h-6 min-w-10 px-1.5 text-[10px]" : "h-5 min-w-8 px-1.5 text-[9px]";

  if (bank.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={bank.logoUrl}
        alt={bank.name}
        className={`${size === "md" ? "h-6 w-10" : "h-5 w-8"} shrink-0 rounded border bg-white object-contain p-0.5`}
      />
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded font-bold tracking-tight text-white shadow-2xs ${dims}`}
      style={{ backgroundColor: bank.color || "#0f172a" }}
      title={bank.name}
    >
      {(bank.code || bank.name.slice(0, 4)).slice(0, 7).toUpperCase()}
    </span>
  );
}
