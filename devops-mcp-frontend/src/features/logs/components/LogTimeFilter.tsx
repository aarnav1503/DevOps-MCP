import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LogTimePreset, LogTimeRange } from "../types/logs.types";

export interface LogTimeFilterProps {
  value: LogTimeRange;
  error?: string;
  onChange: (next: LogTimeRange) => void;
}

const PRESETS: ReadonlyArray<{ value: LogTimePreset; label: string }> = [
  { value: "all", label: "All time" },
  { value: "15m", label: "15m" },
  { value: "1h", label: "1h" },
  { value: "24h", label: "24h" },
  { value: "custom", label: "Custom" },
];

export function LogTimeFilter({ value, error, onChange }: LogTimeFilterProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Filter by time range"
          className="inline-flex flex-wrap items-center gap-1 rounded-control border border-border bg-background p-0.5"
        >
          <span className="inline-flex items-center px-1.5 text-muted-foreground" aria-hidden="true">
            <Calendar className="h-3.5 w-3.5" />
          </span>
          {PRESETS.map((preset) => {
            const active = value.preset === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => onChange({ ...value, preset: preset.value })}
                aria-pressed={active}
                className={cn(
                  "rounded-[6px] px-2 py-1 text-xs font-medium transition-colors",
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

        {value.preset === "custom" && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex items-center gap-1.5 text-secondary-foreground">
              <span>From</span>
              <input
                type="datetime-local"
                aria-label="Start date and time"
                value={value.customSince}
                onChange={(event) =>
                  onChange({ ...value, customSince: event.target.value })
                }
                className="h-8 rounded-control border border-border bg-surface px-2 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-secondary-foreground">
              <span>To</span>
              <input
                type="datetime-local"
                aria-label="End date and time"
                value={value.customUntil}
                onChange={(event) =>
                  onChange({ ...value, customUntil: event.target.value })
                }
                className="h-8 rounded-control border border-border bg-surface px-2 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
            </label>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
