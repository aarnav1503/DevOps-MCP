import { RotateCcw, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AUDIT_LIMIT_OPTIONS,
  type AuditLimitOption,
  type AuditOutcome,
  type AuditTimePreset,
} from "../types/security.types";

export interface AuditFiltersProps {
  searchQuery: string;
  onChangeSearch: (value: string) => void;
  outcome: AuditOutcome | "";
  onChangeOutcome: (value: AuditOutcome | "") => void;
  toolFilter: string;
  availableTools: string[];
  onChangeTool: (value: string) => void;
  timePreset: AuditTimePreset;
  onChangeTimePreset: (value: AuditTimePreset) => void;
  limit: AuditLimitOption;
  onChangeLimit: (value: AuditLimitOption) => void;
  hasActiveFilters: boolean;
  onReset: () => void;
}

const TIME_PRESETS: ReadonlyArray<{ value: AuditTimePreset; label: string }> = [
  { value: "all", label: "All time" },
  { value: "15m", label: "15m" },
  { value: "1h", label: "1h" },
  { value: "24h", label: "24h" },
];

export function AuditFilters({
  searchQuery,
  onChangeSearch,
  outcome,
  onChangeOutcome,
  toolFilter,
  availableTools,
  onChangeTool,
  timePreset,
  onChangeTimePreset,
  limit,
  onChangeLimit,
  hasActiveFilters,
  onReset,
}: AuditFiltersProps) {
  const toolOptions =
    toolFilter && !availableTools.includes(toolFilter)
      ? [toolFilter, ...availableTools]
      : availableTools;

  return (
    <div className="mb-4 space-y-3 border-b border-border pb-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Filter returned audit events client-side"
            title="Searches operation, target, request ID, error code, and category on returned events"
            value={searchQuery}
            onChange={(event) => onChangeSearch(event.target.value)}
            placeholder="Filter loaded events (operation, target, request ID)…"
            className="h-8 w-full rounded-control border border-border bg-surface pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeSearch("")}
              aria-label="Clear search filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by outcome (server-side)"
            value={outcome}
            onChange={(event) => onChangeOutcome(event.target.value as AuditOutcome | "")}
            className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          >
            <option value="">All outcomes</option>
            <option value="success">Success</option>
            <option value="denied">Denied</option>
            <option value="error">Error</option>
          </select>

          <select
            aria-label="Filter by exact tool name (server-side)"
            value={toolFilter}
            onChange={(event) => onChangeTool(event.target.value)}
            disabled={toolOptions.length === 0}
            className="h-8 max-w-[220px] rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-background disabled:text-muted-foreground"
          >
            <option value="">All tools</option>
            {toolOptions.map((tool) => (
              <option key={tool} value={tool}>
                {tool}
              </option>
            ))}
          </select>

          <select
            aria-label="Maximum events to fetch"
            value={limit}
            onChange={(event) => onChangeLimit(Number(event.target.value) as AuditLimitOption)}
            className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          >
            {AUDIT_LIMIT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                Latest {opt}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-8 items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-secondary-foreground hover:bg-background hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter by time window (server-side)"
          className="inline-flex flex-wrap items-center gap-1 rounded-control border border-border bg-background p-0.5"
        >
          {TIME_PRESETS.map((preset) => {
            const active = timePreset === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => onChangeTimePreset(preset.value)}
                aria-pressed={active}
                className={cn(
                  "rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-surface text-primary shadow-sm"
                    : "text-secondary-foreground hover:text-foreground",
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-muted-foreground">
          Outcome, tool, time &amp; limit filter server-side · Text search filters loaded records
        </span>
      </div>
    </div>
  );
}
