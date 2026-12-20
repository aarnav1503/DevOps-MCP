import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Lock,
  Settings2,
  WifiOff,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { GitHubConnectionState } from "../types/github.types";

export interface GitHubConnectionStatusProps {
  state: GitHubConnectionState;
  message?: string;
  ownerScope: string | null;
  retryAfterSeconds: number | null;
}

const STATE_META: Record<
  GitHubConnectionState,
  {
    label: string;
    description: string;
    icon: typeof CheckCircle2;
    badgeClass: string;
    iconClass: string;
    borderClass: string;
  }
> = {
  connected: {
    label: "Connected",
    description: "GitHub API is reachable through the DevOps MCP backend (read-only).",
    icon: CheckCircle2,
    badgeClass: "border-success/25 bg-success/10 text-success",
    iconClass: "text-success",
    borderClass: "border-border",
  },
  not_configured: {
    label: "Not configured",
    description:
      "GitHub credentials are not configured on the backend. Set GITHUB_TOKEN (and optionally GITHUB_OWNER) in the server environment to access private or authenticated repositories.",
    icon: Settings2,
    badgeClass: "border-warning/30 bg-warning/10 text-warning",
    iconClass: "text-warning",
    borderClass: "border-warning/30",
  },
  unauthorized: {
    label: "Unauthorized",
    description:
      "GitHub rejected authentication or denied access. Verify backend token scopes and owner allowlist.",
    icon: Lock,
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
    iconClass: "text-danger",
    borderClass: "border-danger/30",
  },
  rate_limited: {
    label: "Rate limited",
    description:
      "GitHub API rate limit has been reached. Polling is paused automatically until you manually refresh.",
    icon: Clock,
    badgeClass: "border-warning/30 bg-warning/10 text-warning",
    iconClass: "text-warning",
    borderClass: "border-warning/30",
  },
  backend_unreachable: {
    label: "Backend unreachable",
    description: "Cannot reach the DevOps MCP backend API.",
    icon: WifiOff,
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
    iconClass: "text-danger",
    borderClass: "border-danger/30",
  },
  connection_error: {
    label: "Connection error",
    description: "Failed to communicate with the GitHub API via the backend.",
    icon: XCircle,
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
    iconClass: "text-danger",
    borderClass: "border-danger/30",
  },
  checking: {
    label: "Checking",
    description: "Checking GitHub integration status…",
    icon: HelpCircle,
    badgeClass: "border-border bg-background text-secondary-foreground",
    iconClass: "text-muted-foreground",
    borderClass: "border-border",
  },
  unknown: {
    label: "Unknown",
    description: "GitHub integration status has not been determined.",
    icon: AlertTriangle,
    badgeClass: "border-border bg-background text-secondary-foreground",
    iconClass: "text-muted-foreground",
    borderClass: "border-border",
  },
};

export function GitHubConnectionStatus({
  state,
  message,
  ownerScope,
  retryAfterSeconds,
}: GitHubConnectionStatusProps) {
  const meta = STATE_META[state];
  const Icon = meta.icon;

  return (
    <section
      aria-label="GitHub connection status"
      className={cn(
        "rounded-card border bg-surface p-5 shadow-card",
        meta.borderClass,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control border bg-background",
              meta.borderClass,
            )}
          >
            <Icon className={cn("h-4 w-4", meta.iconClass)} aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">GitHub Integration</h2>
              <span
                className={cn(
                  "inline-flex items-center rounded-[6px] border px-2 py-0.5 text-xs font-medium",
                  meta.badgeClass,
                )}
              >
                {meta.label}
              </span>
              {state === "connected" && ownerScope && (
                <span className="rounded-[6px] border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-secondary-foreground">
                  owner: {ownerScope}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-secondary-foreground">
              {message ?? meta.description}
              {retryAfterSeconds !== null ? ` (Retry after ${retryAfterSeconds}s.)` : ""}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          Read-only · Tokens are managed solely on the backend
        </p>
      </div>
    </section>
  );
}
