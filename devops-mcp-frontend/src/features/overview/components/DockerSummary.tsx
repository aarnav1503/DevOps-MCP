import { ArrowRight, Container } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import type { DashboardDockerSection } from "../types/dashboard.types";

export interface DockerSummaryProps {
  docker: DashboardDockerSection | null;
  errorMessage?: string;
}

function stateBadgeClass(state: string): string {
  const lower = state.toLowerCase();
  if (lower === "running") return "border-success/20 bg-success/10 text-success";
  if (lower === "paused" || lower === "restarting") {
    return "border-warning/25 bg-warning/10 text-warning";
  }
  return "border-border bg-background text-secondary-foreground";
}

export function DockerSummary({ docker, errorMessage }: DockerSummaryProps) {
  return (
    <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex items-center gap-2">
          <Container className="h-4 w-4 text-secondary-foreground" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-foreground">Docker Containers</h3>
        </div>
        <Link
          to="/docker"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
        >
          View Docker
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {docker === null ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <Container className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-medium text-foreground">Docker unavailable</p>
          <p className="mt-1 max-w-xs text-xs text-secondary-foreground">
            {errorMessage ?? "Docker container information is currently unavailable."}
          </p>
        </div>
      ) : (
        <div className="mt-4 flex flex-1 flex-col">
          <dl className="grid grid-cols-4 gap-3">
            <div className="rounded-control border border-border bg-background/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Total</dt>
              <dd className="tabular mt-0.5 text-lg font-semibold text-foreground">
                {docker.counts.total}
              </dd>
            </div>
            <div className="rounded-control border border-border bg-background/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Running</dt>
              <dd className="tabular mt-0.5 text-lg font-semibold text-success">
                {docker.counts.running}
              </dd>
            </div>
            <div className="rounded-control border border-border bg-background/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Exited</dt>
              <dd className="tabular mt-0.5 text-lg font-semibold text-foreground">
                {docker.counts.exited}
              </dd>
            </div>
            <div className="rounded-control border border-border bg-background/60 px-3 py-2.5">
              <dt className="text-[11px] font-medium text-muted-foreground">Paused</dt>
              <dd className="tabular mt-0.5 text-lg font-semibold text-warning">
                {docker.counts.paused}
              </dd>
            </div>
          </dl>

          {docker.containers.length === 0 ? (
            <p className="mt-4 text-xs text-secondary-foreground">
              No Docker containers were reported.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {docker.containers.slice(0, 5).map((container) => (
                <li
                  key={container.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">{container.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {container.image}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium capitalize",
                      stateBadgeClass(container.state),
                    )}
                  >
                    {container.state}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
