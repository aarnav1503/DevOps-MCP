import { cn } from "@/lib/utils";

export interface HealthSummaryCardProps {
  label: string;
  count: number | null;
  active: boolean;
  dotClass?: string;
  countClass?: string;
  activeClass?: string;
  disabled?: boolean;
  onClick: () => void;
}

export function HealthSummaryCard({
  label,
  count,
  active,
  dotClass,
  countClass = "text-foreground",
  activeClass = "border-primary ring-1 ring-primary/20 bg-primary-subtle",
  disabled = false,
  onClick,
}: HealthSummaryCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "flex flex-col items-start rounded-card border bg-surface p-4 text-left shadow-card transition-colors",
        active
          ? activeClass
          : "border-border hover:border-foreground/20 hover:bg-background/50",
        disabled && "cursor-default opacity-75",
      )}
    >
      <div className="flex w-full items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-secondary-foreground">
          {dotClass && <span className={cn("h-2 w-2 rounded-full", dotClass)} aria-hidden="true" />}
          {label}
        </span>
        {active && (
          <span className="text-[10px] font-medium uppercase tracking-wider text-primary">
            Filtered
          </span>
        )}
      </div>

      <span className={cn("tabular mt-2 text-2xl font-semibold tracking-tight", countClass)}>
        {count !== null ? count.toLocaleString() : "—"}
      </span>
    </button>
  );
}
