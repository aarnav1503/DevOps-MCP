import { cn } from "@/lib/utils";
import type { ServiceHealthState } from "../types/health.types";
import { HEALTH_STATE_META } from "../utils/health-format";

export interface ServiceStatusBadgeProps {
  state: ServiceHealthState;
  enabled?: boolean;
  className?: string;
}

export function ServiceStatusBadge({
  state,
  enabled = true,
  className,
}: ServiceStatusBadgeProps) {
  if (!enabled) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground",
          className,
        )}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60" aria-hidden="true" />
        Disabled
      </span>
    );
  }

  const meta = HEALTH_STATE_META[state];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
        meta.badgeClass,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dotClass)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}
