import { AlertTriangle, Check, Copy, History, Play, Shield, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useCheckServiceHealth } from "../hooks/useServiceDetails";
import type {
  HealthCheckResult,
  HealthFailureRecord,
  NormalizedServiceListing,
} from "../types/health.types";
import {
  formatDateTime,
  formatExpectedStatuses,
  formatFailureReason,
  formatLatencyMs,
  formatTimeoutMs,
} from "../utils/health-format";
import { ServiceLatency } from "./ServiceLatency";
import { ServiceStatusBadge } from "./ServiceStatusBadge";

export interface ServiceDetailsProps {
  service: NormalizedServiceListing | null;
  recentFailures: HealthFailureRecord[];
  onClose: () => void;
}

export function ServiceDetails({
  service,
  recentFailures,
  onClose,
}: ServiceDetailsProps) {
  const [copiedField, setCopiedField] = useState<"endpoint" | "error" | null>(null);
  const [lastProbeResult, setLastProbeResult] = useState<HealthCheckResult | null>(null);
  const checkMutation = useCheckServiceHealth();

  useEffect(() => {
    setLastProbeResult(null);
    checkMutation.reset();
    setCopiedField(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service?.name]);

  useEffect(() => {
    if (!service) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [service, onClose]);

  if (!service) return null;

  const serviceFailures = recentFailures.filter(
    (record) => record.service === service.name,
  );

  const displayState = lastProbeResult?.state ?? service.latestState;
  const displayStatus = lastProbeResult?.statusCode ?? service.lastStatusCode;
  const displayLatency = lastProbeResult?.responseTimeMs ?? service.lastResponseTimeMs;
  const displayCheckedAt = lastProbeResult?.checkedAt ?? service.lastCheckedAt;
  const displayConsecutiveFailures =
    lastProbeResult?.consecutiveFailures ?? service.consecutiveFailures;

  const latestErrorText =
    lastProbeResult && !lastProbeResult.available
      ? lastProbeResult.message
      : checkMutation.error instanceof Error
        ? checkMutation.error.message
        : serviceFailures[0]?.message ?? null;

  const handleCopy = (field: "endpoint" | "error", text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1_500);
  };

  const handleRunCheck = () => {
    checkMutation.mutate(service.name, {
      onSuccess: (res) => {
        setLastProbeResult(res.data);
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Service health details for ${service.name}`}
    >
      <div
        className="fixed inset-0 bg-foreground/25 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border bg-surface shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-foreground">
                {service.name}
              </h2>
              <ServiceStatusBadge state={displayState} enabled={service.enabled} />
            </div>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <code className="truncate font-mono">{service.urlAlias}</code>
              <button
                type="button"
                onClick={() => handleCopy("endpoint", service.urlAlias)}
                aria-label="Copy endpoint URL alias"
                className="shrink-0 rounded p-0.5 hover:bg-background hover:text-foreground"
              >
                {copiedField === "endpoint" ? (
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close service details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-secondary-foreground hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
          {/* Action bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-border bg-background/60 px-3 py-2.5">
            <div className="flex items-center gap-2 text-[11px] text-secondary-foreground">
              <Shield className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>SSRF-protected check · Auth headers & credentials are never exposed.</span>
            </div>
            <button
              type="button"
              onClick={handleRunCheck}
              disabled={!service.enabled || checkMutation.isPending}
              className="inline-flex h-7 items-center gap-1.5 rounded-control bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              {checkMutation.isPending ? "Checking…" : "Check now"}
            </button>
          </div>

          {checkMutation.isError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-control border border-danger/25 bg-danger/5 px-3 py-2.5 text-danger"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {checkMutation.error instanceof Error
                  ? checkMutation.error.message
                  : "Health check request failed."}
              </span>
            </div>
          )}

          {lastProbeResult && (
            <div
              className={
                lastProbeResult.available
                  ? "rounded-control border border-success/25 bg-success/5 px-3 py-2.5"
                  : "rounded-control border border-danger/25 bg-danger/5 px-3 py-2.5"
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-foreground">On-demand check result</span>
                <ServiceStatusBadge state={lastProbeResult.state} />
              </div>
              <p className="mt-1 text-secondary-foreground">{lastProbeResult.message}</p>
              <p className="tabular mt-1 text-[11px] text-muted-foreground">
                Redirects followed: {lastProbeResult.redirectCount} · Checked{" "}
                {formatDateTime(lastProbeResult.checkedAt)}
              </p>
            </div>
          )}

          {/* Latest response details */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
              Response Information
            </h3>
            <dl className="divide-y divide-border rounded-control border border-border">
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Enabled</dt>
                <dd className="text-foreground">{service.enabled ? "Yes" : "No (disabled)"}</dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">HTTP Status Code</dt>
                <dd className="tabular font-mono text-foreground">
                  {displayStatus !== null ? displayStatus : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Response Latency</dt>
                <dd>
                  <ServiceLatency
                    responseTimeMs={displayLatency}
                    degradedThresholdMs={service.degradedThresholdMs}
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Consecutive Failures</dt>
                <dd
                  className={
                    displayConsecutiveFailures > 0
                      ? "tabular font-semibold text-danger"
                      : "tabular text-foreground"
                  }
                >
                  {displayConsecutiveFailures}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Last Checked</dt>
                <dd className="tabular text-foreground">
                  {displayCheckedAt ? formatDateTime(displayCheckedAt) : "Never"}
                </dd>
              </div>
              {lastProbeResult?.failureReason && (
                <div className="flex items-center justify-between px-3 py-2">
                  <dt className="text-muted-foreground">Failure Reason</dt>
                  <dd className="font-medium text-danger">
                    {formatFailureReason(lastProbeResult.failureReason)}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/* Latest error copy block */}
          {latestErrorText && (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                  Latest Error Details
                </h3>
                <button
                  type="button"
                  onClick={() => handleCopy("error", latestErrorText)}
                  className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2 py-1 text-[11px] font-medium text-foreground hover:bg-background"
                >
                  {copiedField === "error" ? (
                    <>
                      <Check className="h-3 w-3 text-success" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <p className="break-words rounded-control border border-danger/25 bg-danger/5 px-3 py-2 font-mono text-[11px] text-danger">
                {latestErrorText}
              </p>
            </section>
          )}

          {/* Check configuration */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
              Check Configuration
            </h3>
            <dl className="divide-y divide-border rounded-control border border-border">
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Expected HTTP Statuses</dt>
                <dd className="tabular font-mono text-foreground">
                  {formatExpectedStatuses(service.expectedStatuses)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Request Timeout</dt>
                <dd className="tabular font-mono text-foreground">
                  {formatTimeoutMs(service.timeoutMs)}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Degraded Latency Threshold</dt>
                <dd className="tabular font-mono text-foreground">
                  {formatLatencyMs(service.degradedThresholdMs)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Recent failures for this service */}
          {serviceFailures.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                Recent Failures ({serviceFailures.length})
              </h3>
              <div className="divide-y divide-border rounded-control border border-border">
                {serviceFailures.map((failure, idx) => (
                  <div key={`${failure.checkedAt}-${idx}`} className="space-y-1 px-3 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-danger">
                        {formatFailureReason(failure.failureReason)}
                      </span>
                      <span className="tabular text-muted-foreground">
                        {formatDateTime(failure.checkedAt)}
                      </span>
                    </div>
                    <p className="break-words text-[11px] text-secondary-foreground">
                      {failure.message}
                    </p>
                    <p className="tabular text-[11px] text-muted-foreground">
                      HTTP {failure.statusCode ?? "—"} · {formatLatencyMs(failure.responseTimeMs)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Honest historical data note */}
          <section className="rounded-control border border-dashed border-border bg-background/50 p-3 text-[11px] text-secondary-foreground">
            <div className="flex items-start gap-2">
              <History className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <p>
                Historical latency and availability time-series data are not currently exposed by
                the backend API. Only the latest snapshot and recent failure records are shown.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
