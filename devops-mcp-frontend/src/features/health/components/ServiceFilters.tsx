import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  ServiceEnabledFilter,
  ServiceStatusFilter,
} from "../types/health.types";

export interface ServiceFiltersProps {
  statusFilter: ServiceStatusFilter;
  enabledFilter: ServiceEnabledFilter;
  hasActiveFilters: boolean;
  onChangeStatus: (next: ServiceStatusFilter) => void;
  onChangeEnabled: (next: ServiceEnabledFilter) => void;
  onReset: () => void;
}

const STATUS_OPTIONS: ReadonlyArray<{ value: ServiceStatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "healthy", label: "Healthy" },
  { value: "degraded", label: "Degraded" },
  { value: "unhealthy", label: "Unhealthy" },
  { value: "unknown", label: "Unknown" },
];

export function ServiceFilters({
  statusFilter,
  enabledFilter,
  hasActiveFilters,
  onChangeStatus,
  onChangeEnabled,
  onReset,
}: ServiceFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Filter by health state"
        className="inline-flex flex-wrap items-center gap-1 rounded-control border border-border bg-background p-0.5"
      >
        {STATUS_OPTIONS.map((option) => {
          const active = statusFilter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChangeStatus(option.value)}
              aria-pressed={active}
              className={cn(
                "rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors",
                active
                  ? "bg-surface text-primary shadow-sm"
                  : "text-secondary-foreground hover:text-foreground",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <select
        aria-label="Filter by enabled state"
        value={enabledFilter}
        onChange={(event) => onChangeEnabled(event.target.value as ServiceEnabledFilter)}
        className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
      >
        <option value="all">Enabled & disabled</option>
        <option value="enabled">Enabled only</option>
        <option value="disabled">Disabled only</option>
      </select>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Reset filters
        </button>
      )}
    </div>
  );
}
