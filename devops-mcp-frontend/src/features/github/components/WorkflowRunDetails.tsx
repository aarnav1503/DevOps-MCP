import { AlertTriangle, ExternalLink, ScrollText, X } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useGitHubWorkflowDetails, useGitHubWorkflowLogs } from "../hooks/useGitHub";
import type { WorkflowRunSummary } from "../types/github.types";
import {
  formatBytes,
  formatDateTime,
  formatDurationSeconds,
  getWorkflowBadgeMeta,
  isSafeExternalUrl,
} from "../utils/github.utils";

export interface WorkflowRunDetailsProps {
  owner: string | null;
  repo: string | null;
  run: WorkflowRunSummary | null;
  onClose: () => void;
}

export function WorkflowRunDetails({
  owner,
  repo,
  run,
  onClose,
}: WorkflowRunDetailsProps) {
  const [loadLogs, setLoadLogs] = useState(false);

  const detailsQuery = useGitHubWorkflowDetails(owner, repo, run?.id ?? null);
  const logsQuery = useGitHubWorkflowLogs(owner, repo, run?.id ?? null, loadLogs);

  useEffect(() => {
    setLoadLogs(false);
  }, [run?.id]);

  useEffect(() => {
    if (!run) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [run, onClose]);

  if (!run || !owner || !repo) return null;

  const details = detailsQuery.data?.data ?? null;
  const displayRun = details?.run ?? run;
  const badge = getWorkflowBadgeMeta(displayRun.status, displayRun.conclusion);
  const safeRunUrl = isSafeExternalUrl(displayRun.url);
  const logsData = logsQuery.data?.data ?? null;

  const hasFailedJob = (details?.jobs ?? []).some(
    (job) =>
      job.conclusion === "failure" ||
      job.conclusion === "timed_out" ||
      job.conclusion === "cancelled",
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Workflow run details for ${displayRun.name}`}
    >
      <div
        className="fixed inset-0 bg-foreground/25 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-foreground">
                {displayRun.name}
                {displayRun.runNumber !== null ? ` #${displayRun.runNumber}` : ""}
              </h2>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium capitalize",
                  badge.badgeClass,
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", badge.dotClass)} aria-hidden="true" />
                {badge.label}
              </span>
            </div>
            <p className="font-mono text-xs text-muted-foreground">
              {owner}/{repo}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workflow run details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-secondary-foreground hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
          {/* Metadata */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                Run Metadata
              </h3>
              {safeRunUrl && (
                <a
                  href={safeRunUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
                >
                  Open on GitHub
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>

            <dl className="divide-y divide-border rounded-control border border-border">
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Status / Conclusion</dt>
                <dd className="font-mono text-foreground">
                  {displayRun.status ?? "unknown"} / {displayRun.conclusion ?? "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Branch</dt>
                <dd className="font-mono text-foreground">{displayRun.headBranch ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Commit SHA</dt>
                <dd className="font-mono text-foreground">{displayRun.headSha ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Trigger Event</dt>
                <dd className="text-foreground">{displayRun.event ?? "—"}</dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Started / Created</dt>
                <dd className="tabular text-foreground">
                  {details?.run.startedAt
                    ? formatDateTime(details.run.startedAt)
                    : displayRun.createdAt
                      ? formatDateTime(displayRun.createdAt)
                      : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Updated</dt>
                <dd className="tabular text-foreground">
                  {displayRun.updatedAt ? formatDateTime(displayRun.updatedAt) : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <dt className="text-muted-foreground">Duration</dt>
                <dd className="tabular text-foreground">
                  {formatDurationSeconds(details?.run.durationSeconds)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Jobs */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
              Jobs
            </h3>
            {detailsQuery.isPending ? (
              <div className="h-24 animate-pulse rounded-control border border-border bg-background" />
            ) : detailsQuery.isError ? (
              <div className="flex items-start gap-2 rounded-control border border-danger/25 bg-danger/5 px-3 py-2.5 text-danger">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {detailsQuery.error instanceof Error
                    ? detailsQuery.error.message
                    : "Failed to load workflow job details."}
                </span>
              </div>
            ) : details && details.jobs.length > 0 ? (
              <div className="divide-y divide-border rounded-control border border-border">
                {details.jobs.map((job) => {
                  const jobBadge = getWorkflowBadgeMeta(job.status, job.conclusion);
                  const safeJobUrl = isSafeExternalUrl(job.url);

                  return (
                    <div key={job.id} className="space-y-1.5 px-3 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{job.name}</span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[10px] font-medium capitalize",
                              jobBadge.badgeClass,
                            )}
                          >
                            {jobBadge.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="tabular">
                            {formatDurationSeconds(job.durationSeconds)}
                          </span>
                          {safeJobUrl && (
                            <a
                              href={safeJobUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline"
                            >
                              View
                            </a>
                          )}
                        </div>
                      </div>
                      {job.failedSteps.length > 0 && (
                        <p className="text-[11px] text-danger">
                          Failed steps: {job.failedSteps.join(", ")}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-control border border-dashed border-border bg-background/50 px-3 py-3 text-secondary-foreground">
                No jobs were returned for this workflow run.
              </p>
            )}
          </section>

          {/* Redacted failed job logs */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                Failed Job Logs (Redacted)
              </h3>
              {hasFailedJob && !loadLogs && (
                <button
                  type="button"
                  onClick={() => setLoadLogs(true)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 text-[11px] font-medium text-foreground hover:bg-background"
                >
                  <ScrollText className="h-3 w-3" aria-hidden="true" />
                  Load logs
                </button>
              )}
            </div>

            {!loadLogs ? (
              <p className="rounded-control border border-dashed border-border bg-background/50 px-3 py-3 text-[11px] text-secondary-foreground">
                {hasFailedJob
                  ? "Click \"Load logs\" to retrieve bounded, redacted output for failed, timed-out, or cancelled jobs."
                  : "No failed jobs detected for this run."}
              </p>
            ) : logsQuery.isPending ? (
              <div className="h-32 animate-pulse rounded-control border border-border bg-background" />
            ) : logsQuery.isError ? (
              <div className="flex items-start gap-2 rounded-control border border-danger/25 bg-danger/5 px-3 py-2.5 text-danger">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {logsQuery.error instanceof Error
                    ? logsQuery.error.message
                    : "Failed to load workflow logs."}
                </span>
              </div>
            ) : logsData && logsData.jobs.length > 0 ? (
              <div className="space-y-3">
                {logsData.truncated && (
                  <p className="rounded-control border border-warning/25 bg-warning/5 px-3 py-1.5 text-[11px] text-secondary-foreground">
                    Output truncated to {formatBytes(logsData.totalBytesReturned)} (limit{" "}
                    {formatBytes(logsData.maxBytes)}).
                  </p>
                )}
                {logsData.jobs.map((jobLog) => (
                  <div key={jobLog.jobId} className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-foreground">{jobLog.name}</span>
                      <span className="tabular text-muted-foreground">
                        {formatBytes(jobLog.bytesReturned)}
                        {jobLog.truncated ? " (truncated)" : ""}
                      </span>
                    </div>
                    {jobLog.warning && (
                      <p className="text-[11px] text-warning">{jobLog.warning}</p>
                    )}
                    {jobLog.logs !== null && (
                      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-control border border-border bg-foreground px-3 py-2.5 font-mono text-[11px] leading-relaxed text-white">
                        {jobLog.logs}
                      </pre>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-control border border-dashed border-border bg-background/50 px-3 py-3 text-[11px] text-secondary-foreground">
                No downloadable failed job logs were returned.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
