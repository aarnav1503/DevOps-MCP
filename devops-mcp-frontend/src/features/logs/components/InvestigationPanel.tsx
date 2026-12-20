import { Activity, AlertTriangle, ChevronDown, ChevronRight, Layers } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type {
  CorrelatedEventCluster,
  ErrorSpikeFinding,
  GroupedError,
} from "../types/logs.types";
import { formatDateTime, formatTime, truncateFingerprint } from "../utils/logs-format";
import { LogSeverityBadge } from "./LogSeverityBadge";

export interface InvestigationPanelProps {
  topErrors: GroupedError[];
  spikeFindings: ErrorSpikeFinding[];
  correlatedEvents: CorrelatedEventCluster[];
  activeFingerprint: string | null;
  onSelectFingerprint: (fingerprint: string) => void;
  onIsolateErrors: () => void;
}

export function InvestigationPanel({
  topErrors,
  spikeFindings,
  correlatedEvents,
  activeFingerprint,
  onSelectFingerprint,
  onIsolateErrors,
}: InvestigationPanelProps) {
  const totalFindings = topErrors.length + spikeFindings.length + correlatedEvents.length;
  const [expanded, setExpanded] = useState(true);

  if (totalFindings === 0) return null;

  return (
    <section
      aria-label="Incident investigation insights"
      className="rounded-card border border-border bg-surface shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex items-center gap-2 text-left text-sm font-semibold text-foreground hover:text-primary"
        >
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          )}
          <span>Investigation Insights</span>
          <span className="tabular rounded-[6px] border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium text-secondary-foreground">
            {topErrors.length} grouped · {spikeFindings.length} spikes · {correlatedEvents.length} clusters
          </span>
        </button>

        {topErrors.length > 0 && (
          <button
            type="button"
            onClick={onIsolateErrors}
            className="text-xs font-medium text-danger hover:underline"
          >
            Isolate error events
          </button>
        )}
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-border px-5 py-4">
          {spikeFindings.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                <Activity className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                Error Spikes
              </h3>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {spikeFindings.map((spike) => (
                  <div
                    key={`${spike.windowStart}-${spike.windowEnd}`}
                    className="rounded-control border border-warning/25 bg-warning/5 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="tabular font-medium text-foreground">
                        {formatTime(spike.windowStart)} – {formatTime(spike.windowEnd)} ({spike.bucketMinutes}m)
                      </span>
                      <span className="tabular rounded-[6px] bg-warning/15 px-1.5 py-0.5 text-[11px] font-medium text-warning">
                        {spike.ratio.toFixed(1)}× baseline
                      </span>
                    </div>
                    <p className="tabular mt-1 text-[11px] text-secondary-foreground">
                      {spike.errorCount} errors vs {spike.baselineAverage.toFixed(1)} avg
                      {spike.topSources.length > 0 ? ` · Sources: ${spike.topSources.join(", ")}` : ""}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {topErrors.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                <AlertTriangle className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                Repeated Error Patterns
              </h3>
              <div className="divide-y divide-border rounded-control border border-border">
                {topErrors.slice(0, 6).map((group) => {
                  const isActive = activeFingerprint === group.fingerprint;
                  return (
                    <button
                      key={group.fingerprint}
                      type="button"
                      onClick={() => onSelectFingerprint(group.fingerprint)}
                      className={cn(
                        "flex w-full flex-col gap-1.5 px-3 py-2.5 text-left transition-colors sm:flex-row sm:items-center sm:justify-between",
                        isActive ? "bg-primary-subtle" : "hover:bg-background/70",
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <LogSeverityBadge severity={group.severity} />
                          <span className="tabular text-xs font-semibold text-foreground">
                            {group.count}×
                          </span>
                          <span className="truncate font-mono text-[11px] text-muted-foreground">
                            {truncateFingerprint(group.fingerprint, 42)}
                          </span>
                        </div>
                        <p className="truncate font-mono text-xs text-foreground">
                          {group.sampleMessage}
                        </p>
                      </div>
                      <div className="shrink-0 text-[11px] text-muted-foreground sm:text-right">
                        <div className="tabular">
                          {group.lastSeen ? `Last: ${formatDateTime(group.lastSeen)}` : "Timestamp unavailable"}
                        </div>
                        <div className="truncate max-w-[200px]">
                          {group.sources.join(", ")}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {correlatedEvents.length > 0 && (
            <div className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Correlated Event Clusters
              </h3>
              <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {correlatedEvents.slice(0, 4).map((cluster) => (
                  <div
                    key={`${cluster.startTime}-${cluster.endTime}`}
                    className="rounded-control border border-border bg-background/50 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="tabular font-medium text-foreground">
                        {formatTime(cluster.startTime)} – {formatTime(cluster.endTime)}
                      </span>
                      <span className="tabular text-[11px] text-secondary-foreground">
                        {cluster.eventCount} events ({cluster.errorCount} errors)
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-muted-foreground">
                      Sources: {cluster.sources.join(", ")}
                    </p>
                    {cluster.sampleMessages[0] && (
                      <p className="mt-1 truncate font-mono text-[11px] text-foreground">
                        {cluster.sampleMessages[0]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
