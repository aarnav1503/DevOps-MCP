import { cn } from "@/lib/utils";
import type { LogSeverity } from "../types/logs.types";
import { SEVERITY_META } from "../utils/logs-format";

export interface LogSeverityBadgeProps {
  severity: LogSeverity;
  className?: string;
}

export function LogSeverityBadge({ severity, className }: LogSeverityBadgeProps) {
  const meta = SEVERITY_META[severity];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide",
        meta.badgeClass,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} aria-hidden="true" />
      {severity}
    </span>
  );
}
