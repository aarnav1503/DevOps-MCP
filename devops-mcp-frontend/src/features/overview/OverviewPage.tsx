import { useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import { DashboardHeader } from "./components/DashboardHeader";
import { DockerSummary } from "./components/DockerSummary";
import { GitHubSummary } from "./components/GitHubSummary";
import { InfrastructureStatus } from "./components/InfrastructureStatus";
import { RecentActivity } from "./components/RecentActivity";
import { ResourceOverview } from "./components/ResourceOverview";
import { ResourceUsageChart } from "./components/ResourceUsageChart";
import { ServiceHealthSummary } from "./components/ServiceHealthSummary";
import { useDashboardOverview } from "./hooks/useDashboardOverview";

function DashboardSkeleton() {
  return (
    <div aria-label="Loading dashboard overview" className="space-y-4">
      <div className="h-28 animate-pulse rounded-card border border-border bg-surface" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="h-44 animate-pulse rounded-card border border-border bg-surface" />
        <div className="h-44 animate-pulse rounded-card border border-border bg-surface" />
        <div className="h-44 animate-pulse rounded-card border border-border bg-surface" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-card border border-border bg-surface" />
        <div className="h-64 animate-pulse rounded-card border border-border bg-surface" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-60 animate-pulse rounded-card border border-border bg-surface" />
        <div className="h-60 animate-pulse rounded-card border border-border bg-surface" />
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const [autoRefresh, setAutoRefresh] = useState(true);
  const query = useDashboardOverview({ autoRefresh });

  const overview = query.data?.data;
  const lastUpdatedIso =
    query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt).toISOString() : null;

  return (
    <div className="space-y-5">
      <DashboardHeader
        lastUpdatedIso={lastUpdatedIso}
        isFetching={query.isFetching}
        autoRefresh={autoRefresh}
        onToggleAutoRefresh={() => setAutoRefresh((prev) => !prev)}
        onRefresh={() => {
          void query.refetch();
        }}
      />

      {query.isPending ? (
        <DashboardSkeleton />
      ) : query.isError && !overview ? (
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : overview ? (
        <div className="space-y-5">
          <InfrastructureStatus overview={overview} />

          <ResourceOverview
            system={overview.system}
            sectionError={overview.errors["system"]}
          />

          <section
            aria-label="Resource usage trends"
            className="grid gap-4 lg:grid-cols-2"
          >
            <ResourceUsageChart
              title="CPU Usage"
              currentValue={overview.system?.cpu?.usagePercent ?? null}
              strokeColor="#2563EB"
            />
            <ResourceUsageChart
              title="Memory Usage"
              currentValue={overview.system?.memory?.usagePercent ?? null}
              strokeColor="#16A34A"
            />
          </section>

          <section
            aria-label="Containers and service health"
            className="grid gap-4 lg:grid-cols-2"
          >
            <DockerSummary
              docker={overview.docker}
              errorMessage={overview.errors["docker"]}
            />
            <ServiceHealthSummary
              health={overview.health}
              errorMessage={overview.errors["health"]}
            />
          </section>

          <section
            aria-label="Recent logs and GitHub activity"
            className="grid gap-4 lg:grid-cols-2"
          >
            <RecentActivity
              logs={overview.logs}
              errorMessage={overview.errors["logs"]}
            />
            <GitHubSummary
              github={overview.github}
              errorMessage={overview.errors["github"]}
            />
          </section>
        </div>
      ) : null}
    </div>
  );
}
