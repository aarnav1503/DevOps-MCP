import { formatCategoryLabel } from "../utils/security.utils";

export interface SecurityActivitySummaryProps {
  total: number;
  byCategory: Array<{ category: string; count: number }>;
  byTransport: Array<{ transport: string; count: number }>;
  success: number;
  denied: number;
  error: number;
  other: number;
}

export function SecurityActivitySummary({
  total,
  byCategory,
  byTransport,
  success,
  denied,
  error,
  other,
}: SecurityActivitySummaryProps) {
  if (total === 0) return null;

  const outcomeRows = [
    { label: "Succeeded", count: success, barClass: "bg-success" },
    { label: "Denied", count: denied, barClass: "bg-danger" },
    { label: "Errors", count: error, barClass: "bg-warning" },
    ...(other > 0 ? [{ label: "Other / Unknown", count: other, barClass: "bg-muted-foreground" }] : []),
  ];

  return (
    <section
      aria-label="Returned audit activity summary"
      className="grid grid-cols-1 gap-4 lg:grid-cols-3"
    >
      {/* By Category */}
      <div className="rounded-card border border-border bg-surface p-5 shadow-card">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
          Events by Category
        </h3>
        <div className="mt-3 space-y-2.5">
          {byCategory.map((item) => {
            const pct = Math.max(2, Math.round((item.count / total) * 100));
            return (
              <div key={item.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground">{formatCategoryLabel(item.category)}</span>
                  <span className="tabular font-medium text-secondary-foreground">
                    {item.count.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* By Outcome */}
      <div className="rounded-card border border-border bg-surface p-5 shadow-card">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
          Events by Outcome
        </h3>
        <div className="mt-3 space-y-2.5">
          {outcomeRows.map((item) => {
            const pct = item.count === 0 ? 0 : Math.max(2, Math.round((item.count / total) * 100));
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground">{item.label}</span>
                  <span className="tabular font-medium text-secondary-foreground">
                    {item.count.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
                  <div
                    className={`h-full rounded-full transition-all ${item.barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* By Transport */}
      <div className="rounded-card border border-border bg-surface p-5 shadow-card">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
          Events by Transport
        </h3>
        <div className="mt-3 space-y-2.5">
          {byTransport.map((item) => {
            const pct = Math.max(2, Math.round((item.count / total) * 100));
            return (
              <div key={item.transport} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono uppercase text-foreground">{item.transport}</span>
                  <span className="tabular font-medium text-secondary-foreground">
                    {item.count.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
                  <div
                    className="h-full rounded-full bg-secondary-foreground/60 transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">
          Calculated strictly from the {total.toLocaleString()} currently returned audit records.
        </p>
      </div>
    </section>
  );
}
