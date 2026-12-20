import { cn } from "@/lib/utils";
import type { PermissionPolicy } from "../types/security.types";

export interface SecurityOverviewProps {
  policy: PermissionPolicy | null;
  returnedCount: number | null;
  summary: {
    success: number;
    denied: number;
    error: number;
  } | null;
  requestedLimit: number;
}

interface MetricCardItem {
  label: string;
  value: string;
  hint: string;
  valueClass?: string;
}

export function SecurityOverview({
  policy,
  returnedCount,
  summary,
  requestedLimit,
}: SecurityOverviewProps) {
  const scopeHint =
    returnedCount !== null
      ? returnedCount >= requestedLimit
        ? `From returned ${returnedCount} (limit reached)`
        : `From returned ${returnedCount} events`
      : "Unavailable";

  const cards: MetricCardItem[] = [
    {
      label: "Operation mode",
      value: policy
        ? policy.enableMutations
          ? "Mutations on"
          : "Read-only"
        : "Not exposed",
      hint: "PermissionService policy",
      valueClass: policy
        ? policy.enableMutations
          ? "text-warning"
          : "text-success"
        : "text-muted-foreground",
    },
    {
      label: "Allowed categories",
      value: policy ? String(policy.allowedCategories.length) : "—",
      hint: policy ? "Active category allowlist" : "Policy unavailable",
    },
    {
      label: "Events returned",
      value: returnedCount !== null ? returnedCount.toLocaleString() : "—",
      hint: scopeHint,
    },
    {
      label: "Succeeded",
      value: summary ? summary.success.toLocaleString() : "—",
      hint: scopeHint,
      valueClass: summary && summary.success > 0 ? "text-success" : "text-foreground",
    },
    {
      label: "Denied",
      value: summary ? summary.denied.toLocaleString() : "—",
      hint: scopeHint,
      valueClass: summary && summary.denied > 0 ? "text-danger" : "text-foreground",
    },
    {
      label: "Errors",
      value: summary ? summary.error.toLocaleString() : "—",
      hint: scopeHint,
      valueClass: summary && summary.error > 0 ? "text-warning" : "text-foreground",
    },
  ];

  return (
    <section
      aria-label="Security overview metrics"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="flex flex-col rounded-card border border-border bg-surface p-4 shadow-card"
        >
          <span className="text-xs font-medium text-secondary-foreground">{card.label}</span>
          <span
            className={cn(
              "tabular mt-2 text-xl font-semibold tracking-tight",
              card.valueClass ?? "text-foreground",
            )}
          >
            {card.value}
          </span>
          <span className="mt-1 truncate text-[11px] text-muted-foreground" title={card.hint}>
            {card.hint}
          </span>
        </div>
      ))}
    </section>
  );
}
