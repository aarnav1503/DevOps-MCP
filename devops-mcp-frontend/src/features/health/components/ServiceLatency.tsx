import { cn } from "@/lib/utils";
import { formatLatencyMs } from "../utils/health-format";

export interface ServiceLatencyProps {
  responseTimeMs: number | null;
  degradedThresholdMs?: number;
  className?: string;
}

/**
 * Displays response latency using the service's actual backend-configured
 * `degradedThresholdMs` when available. Never invents frontend latency thresholds.
 */
export function ServiceLatency({
  responseTimeMs,
  degradedThresholdMs,
  className,
}: ServiceLatencyProps) {
  if (responseTimeMs === null || responseTimeMs === undefined || !Number.isFinite(responseTimeMs)) {
    return <span className={cn("text-muted-foreground", className)}>—</span>;
  }

  const exceedsThreshold =
    degradedThresholdMs !== undefined && responseTimeMs > degradedThresholdMs;

  return (
    <span
      className={cn(
        "tabular font-mono text-xs",
        exceedsThreshold ? "font-medium text-warning" : "text-foreground",
        className,
      )}
      title={
        degradedThresholdMs !== undefined
          ? `Degraded threshold: ${degradedThresholdMs} ms`
          : undefined
      }
    >
      {formatLatencyMs(responseTimeMs)}
    </span>
  );
}
