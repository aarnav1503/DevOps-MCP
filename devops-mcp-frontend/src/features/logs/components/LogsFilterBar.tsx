import { RotateCcw, Search, X } from "lucide-react";
import type { LogSeverity, LogTimeRange } from "../types/logs.types";
import { LogSeverityFilter } from "./LogSeverityFilter";
import { LogSourceFilter } from "./LogSourceFilter";
import { LogTimeFilter } from "./LogTimeFilter";

export interface LogsFilterBarProps {
  searchInput: string;
  onChangeSearch: (value: string) => void;
  severity: LogSeverity | "all";
  onChangeSeverity: (value: LogSeverity | "all") => void;
  source: string;
  availableSources: string[];
  onChangeSource: (value: string) => void;
  timeRange: LogTimeRange;
  timeError?: string;
  onChangeTimeRange: (next: LogTimeRange) => void;
  fingerprintFilter: string | null;
  onClearFingerprint: () => void;
  hasActiveFilters: boolean;
  onReset: () => void;
}

export function LogsFilterBar({
  searchInput,
  onChangeSearch,
  severity,
  onChangeSeverity,
  source,
  availableSources,
  onChangeSource,
  timeRange,
  timeError,
  onChangeTimeRange,
  fingerprintFilter,
  onClearFingerprint,
  hasActiveFilters,
  onReset,
}: LogsFilterBarProps) {
  return (
    <div className="space-y-3 border-b border-border pb-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-md">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search log messages or sources"
            value={searchInput}
            onChange={(event) => onChangeSearch(event.target.value)}
            maxLength={200}
            placeholder="Search message or source…"
            className="h-8 w-full rounded-control border border-border bg-surface pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeSearch("")}
              aria-label="Clear search query"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LogSourceFilter
            sources={availableSources}
            value={source}
            onChange={onChangeSource}
          />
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
      </div>

      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
        <LogSeverityFilter value={severity} onChange={onChangeSeverity} />
        <LogTimeFilter
          value={timeRange}
          error={timeError}
          onChange={onChangeTimeRange}
        />
      </div>

      {fingerprintFilter && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex max-w-full items-center gap-1.5 rounded-[6px] border border-primary/25 bg-primary-subtle px-2.5 py-1 text-primary">
            <span className="shrink-0 font-medium">Fingerprint (page filter):</span>
            <code className="truncate font-mono text-[11px]">{fingerprintFilter}</code>
            <button
              type="button"
              onClick={onClearFingerprint}
              aria-label="Clear fingerprint filter"
              className="shrink-0 rounded p-0.5 hover:bg-primary/10"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </span>
          <span className="text-[11px] text-muted-foreground">
            Fingerprint matching applies client-side to the currently loaded page.
          </span>
        </div>
      )}
    </div>
  );
}
