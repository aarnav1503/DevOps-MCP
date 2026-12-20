import { cn } from "@/lib/utils";

export interface LogSourceFilterProps {
  sources: string[];
  value: string;
  onChange: (value: string) => void;
}

export function LogSourceFilter({ sources, value, onChange }: LogSourceFilterProps) {
  const options = value && !sources.includes(value) ? [value, ...sources] : sources;

  return (
    <label className="inline-flex items-center gap-1.5 text-xs text-secondary-foreground">
      <span className="sr-only">Filter by source</span>
      <select
        aria-label="Filter by source"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={options.length === 0}
        className={cn(
          "h-8 max-w-[220px] rounded-control border border-border bg-surface px-2.5 text-xs text-foreground transition-colors",
          "focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15",
          "disabled:cursor-not-allowed disabled:bg-background disabled:text-muted-foreground",
        )}
      >
        <option value="">
          {options.length === 0 ? "All sources (none reported)" : "All sources"}
        </option>
        {options.map((source) => (
          <option key={source} value={source}>
            {source}
          </option>
        ))}
      </select>
    </label>
  );
}
