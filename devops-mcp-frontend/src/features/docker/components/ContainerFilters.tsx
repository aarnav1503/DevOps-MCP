import { cn } from "@/lib/utils";
import type { ContainerStateFilter } from "../types/docker.types";

const FILTER_OPTIONS: ReadonlyArray<{
  value: ContainerStateFilter;
  label: string;
}> = [
  { value: "all", label: "All" },
  { value: "running", label: "Running" },
  { value: "exited", label: "Exited" },
  { value: "paused", label: "Paused" },
  { value: "other", label: "Other" },
];

export interface ContainerFiltersProps {
  activeFilter: ContainerStateFilter;
  onChangeFilter: (filter: ContainerStateFilter) => void;
  hasActiveFilters: boolean;
  onReset: () => void;
}

export function ContainerFilters({
  activeFilter,
  onChangeFilter,
  hasActiveFilters,
  onReset,
}: ContainerFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Filter containers by state"
        className="inline-flex flex-wrap items-center rounded-control border border-border bg-background p-0.5"
      >
        {FILTER_OPTIONS.map((option) => {
          const active = activeFilter === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChangeFilter(option.value)}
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

      {hasActiveFilters && (
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-medium text-primary hover:text-primary-hover"
        >
          Reset filters
        </button>
      )}
    </div>
  );
}
