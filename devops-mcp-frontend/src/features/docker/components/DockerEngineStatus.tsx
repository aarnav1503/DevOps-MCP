import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DockerEngineState } from "../types/docker.types";

export interface DockerEngineStatusProps {
  state: DockerEngineState;
  isBackendUnreachable: boolean;
  message?: string;
}

const ENGINE_META: Record<
  DockerEngineState,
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
    description: "Docker Engine is reachable through the DevOps MCP backend API.",
    icon: CheckCircle2,
    badgeClass: "border-success/20 bg-success/10 text-success",
    iconClass: "text-success",
    borderClass: "border-border",
  },
  unavailable: {
    label: "Unavailable",
    description:
      "The DevOps MCP backend is running, but Docker Engine could not be reached. Ensure Docker Desktop or the Docker daemon is running.",
    icon: AlertTriangle,
    badgeClass: "border-warning/25 bg-warning/10 text-warning",
    iconClass: "text-warning",
    borderClass: "border-warning/30",
  },
  error: {
    label: "Error",
    description: "Failed to query Docker container status from the backend API.",
    icon: XCircle,
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
    iconClass: "text-danger",
    borderClass: "border-danger/30",
  },
  checking: {
    label: "Checking",
    description: "Checking Docker Engine connectivity…",
    icon: HelpCircle,
    badgeClass: "border-border bg-background text-secondary-foreground",
    iconClass: "text-muted-foreground",
    borderClass: "border-border",
  },
};

export function DockerEngineStatus({
  state,
  isBackendUnreachable,
  message,
}: DockerEngineStatusProps) {
  const meta = ENGINE_META[state];
  const Icon = meta.icon;

  return (
    <section
      aria-label="Docker Engine status"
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
              <h2 className="text-sm font-semibold text-foreground">Docker Engine</h2>
              <span
                className={cn(
                  "inline-flex items-center rounded-[6px] border px-2 py-0.5 text-xs font-medium",
                  meta.badgeClass,
                )}
              >
                {isBackendUnreachable ? "Backend Unreachable" : meta.label}
              </span>
            </div>
            <p className="mt-1 text-xs text-secondary-foreground">
              {message ?? meta.description}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          Read-only access · Engine version & daemon metadata are not exposed by the API
        </p>
      </div>
    </section>
  );
}
