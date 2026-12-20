import { cn } from "@/lib/utils";
import { LOG_SEVERITIES, type LogSeverity } from "../types/logs.types";
import { SEVERITY_META } from "../utils/logs-format";

export interface LogSeverityFilterProps {
  value: LogSeverity | "all";
  onChange: (value: LogSeverity | "all") => void;
}

export function LogSeverityFilter({ value, onChange }: LogSeverityFilterProps) {
  const options: Array<{ value: LogSeverity | "all"; label: string }> = [
    { value: "all", label: "All" },
    ...LOG_SEVERITIES.map((severity) => ({
      value: severity,
      label: SEVERITY_META[severity].label,
    })),
  ];

  return (
    <div
      role="group"
      aria-label="Filter by severity"
      className="inline-flex flex-wrap items-center gap-1 rounded-control border border-border bg-background p-0.5"
    >
      {options.map((option) => {
        const active = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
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
  );
}
