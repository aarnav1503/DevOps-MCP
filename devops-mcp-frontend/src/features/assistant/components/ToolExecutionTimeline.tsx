import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  ToolExecutionEvent,
  ToolExecutionStatus,
} from "../types/assistant.types";

const STATUS_META: Record<
  ToolExecutionStatus,
  { icon: typeof CheckCircle2; className: string; label: string }
> = {
  waiting: { icon: Clock, className: "text-muted-foreground", label: "Waiting" },
  running: { icon: Loader2, className: "text-primary animate-spin", label: "Running" },
  completed: { icon: CheckCircle2, className: "text-success", label: "Completed" },
  failed: { icon: XCircle, className: "text-danger", label: "Failed" },
};

export interface ToolExecutionTimelineProps {
  events: ToolExecutionEvent[];
}

/**
 * Renders verified backend tool-call execution events.
 * Never fabricates intermediate steps or marks tools completed before confirmation.
 */
export function ToolExecutionTimeline({ events }: ToolExecutionTimelineProps) {
  if (events.length === 0) return null;

  return (
    <div
      aria-label="Tool execution activity"
      className="mt-3 space-y-1.5 rounded-control border border-border bg-background/60 p-3"
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Tool Execution Evidence
      </p>
      <ol className="space-y-1.5">
        {events.map((event) => {
          const meta = STATUS_META[event.status];
          const Icon = meta.icon;
          return (
            <li key={event.id} className="flex items-start gap-2 text-xs">
              <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", meta.className)} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-medium text-foreground">
                    {event.toolName}
                  </span>
                  <span className="tabular text-[10px] text-muted-foreground">
                    {meta.label}
                    {event.durationMs !== null ? ` · ${event.durationMs} ms` : ""}
                  </span>
                </div>
                {event.purpose && (
                  <p className="text-[11px] text-secondary-foreground">{event.purpose}</p>
                )}
                {event.resultSummary && (
                  <p className="mt-0.5 text-[11px] text-foreground">{event.resultSummary}</p>
                )}
                {event.errorMessage && (
                  <p className="mt-0.5 text-[11px] text-danger">{event.errorMessage}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
