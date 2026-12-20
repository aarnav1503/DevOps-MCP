import { ApiError } from "@/services/api-client";
import type {
  GitHubConnectionState,
  WorkflowRunSummary,
} from "../types/github.types";

export {
  formatBytes,
  formatDateTime,
  formatTime,
} from "@/features/overview/utils/format";

export function classifyGitHubError(error: unknown): {
  state: GitHubConnectionState;
  message: string;
  retryAfterSeconds: number | null;
} {
  if (!(error instanceof ApiError)) {
    return {
      state: "connection_error",
      message: "GitHub API request failed.",
      retryAfterSeconds: null,
    };
  }

  const msgLower = error.message.toLowerCase();

  if (error.kind === "network") {
    return {
      state: "backend_unreachable",
      message: error.message,
      retryAfterSeconds: null,
    };
  }

  if (error.code === "CONFIG_ERROR") {
    return {
      state: "not_configured",
      message: error.message,
      retryAfterSeconds: null,
    };
  }

  if (msgLower.includes("rate limit")) {
    const match = /retry after (\d+) seconds/i.exec(error.message);
    return {
      state: "rate_limited",
      message: error.message,
      retryAfterSeconds: match?.[1] ? Number(match[1]) : null,
    };
  }

  if (error.code === "PERMISSION_DENIED" || error.status === 401 || error.status === 403) {
    return {
      state: "unauthorized",
      message: error.message,
      retryAfterSeconds: null,
    };
  }

  return {
    state: "connection_error",
    message: error.message,
    retryAfterSeconds: null,
  };
}

export function isSafeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatDurationSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }
  const total = Math.round(seconds);
  if (total < 60) return `${total}s`;
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
}

export interface WorkflowBadgeMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
}

/**
 * Preserves the distinction between workflow `status` and `conclusion`.
 * Never treats every completed run as successful.
 */
export function getWorkflowBadgeMeta(
  status: string | null | undefined,
  conclusion: string | null | undefined,
): WorkflowBadgeMeta {
  const s = (status ?? "").toLowerCase();
  const c = (conclusion ?? "").toLowerCase();

  if (s === "queued" || s === "waiting" || s === "requested" || s === "pending") {
    return {
      label: s.replace(/_/g, " ") || "Queued",
      badgeClass: "border-border bg-background text-secondary-foreground",
      dotClass: "bg-muted-foreground",
    };
  }

  if (s === "in_progress") {
    return {
      label: "In progress",
      badgeClass: "border-primary/25 bg-primary-subtle text-primary",
      dotClass: "bg-primary",
    };
  }

  if (s === "completed") {
    if (c === "success") {
      return {
        label: "Success",
        badgeClass: "border-success/25 bg-success/10 text-success",
        dotClass: "bg-success",
      };
    }
    if (c === "failure" || c === "timed_out" || c === "action_required") {
      return {
        label: c.replace(/_/g, " "),
        badgeClass: "border-danger/25 bg-danger/10 text-danger",
        dotClass: "bg-danger",
      };
    }
    if (c === "cancelled" || c === "skipped" || c === "neutral" || c === "stale") {
      return {
        label: c.replace(/_/g, " "),
        badgeClass: "border-border bg-background text-secondary-foreground",
        dotClass: "bg-muted-foreground",
      };
    }
    return {
      label: c ? c.replace(/_/g, " ") : "Completed",
      badgeClass: "border-border bg-background text-secondary-foreground",
      dotClass: "bg-muted-foreground",
    };
  }

  return {
    label: s ? s.replace(/_/g, " ") : "Unknown",
    badgeClass: "border-border bg-background text-muted-foreground",
    dotClass: "bg-muted-foreground/60",
  };
}

export function summarizeWorkflowRuns(runs: WorkflowRunSummary[]): {
  success: number;
  failed: number;
  inProgress: number;
  queued: number;
} {
  let success = 0;
  let failed = 0;
  let inProgress = 0;
  let queued = 0;

  for (const run of runs) {
    const s = (run.status ?? "").toLowerCase();
    const c = (run.conclusion ?? "").toLowerCase();
    if (s === "in_progress") {
      inProgress++;
    } else if (s === "queued" || s === "waiting" || s === "requested" || s === "pending") {
      queued++;
    } else if (s === "completed" && c === "success") {
      success++;
    } else if (
      s === "completed" &&
      (c === "failure" || c === "timed_out" || c === "action_required")
    ) {
      failed++;
    }
  }

  return { success, failed, inProgress, queued };
}
