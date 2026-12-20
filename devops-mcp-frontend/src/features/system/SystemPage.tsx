import { useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import { CpuMonitoring } from "./components/CpuMonitoring";
import { DiskMonitoring } from "./components/DiskMonitoring";
import { MemoryMonitoring } from "./components/MemoryMonitoring";
import { ResourceVisualization } from "./components/ResourceVisualization";
import { SystemInformation } from "./components/SystemInformation";
import { SystemPageHeader } from "./components/SystemPageHeader";
import { getDefaultRefreshInterval } from "@/utils/settings";
import { useSystemMetrics } from "./hooks/useSystemMetrics";
import type { RefreshIntervalOption } from "./types/system.types";

function SystemSkeleton() {
  return (
    <div aria-label="Loading system metrics" className="space-y-5">
      <div className="h-44 animate-pulse rounded-card border border-border bg-surface" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-60 animate-pulse rounded-card border border-border bg-surface" />
        <div className="h-60 animate-pulse rounded-card border border-border bg-surface" />
      </div>
      <div className="h-56 animate-pulse rounded-card border border-border bg-surface" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-card border border-border bg-surface" />
        <div className="h-64 animate-pulse rounded-card border border-border bg-surface" />
      </div>
    </div>
  );
}

export default function SystemPage() {
  const [refreshInterval, setRefreshInterval] = useState<RefreshIntervalOption>(() =>
    getDefaultRefreshInterval(),
  );
  const query = useSystemMetrics(refreshInterval);

  const snapshot = query.data?.data;
  const lastUpdatedIso =
    query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt).toISOString() : null;

  return (
    <div className="space-y-5">
      <SystemPageHeader
        lastUpdatedIso={lastUpdatedIso}
        isFetching={query.isFetching}
        refreshInterval={refreshInterval}
        onChangeRefreshInterval={setRefreshInterval}
        onRefresh={() => {
          void query.refetch();
        }}
      />

      {query.isPending ? (
        <SystemSkeleton />
      ) : query.isError && !snapshot ? (
        <ErrorState
          error={query.error}
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : snapshot ? (
        <div className="space-y-5">
          {snapshot.partial && Object.keys(snapshot.errors).length > 0 && (
            <div
              role="status"
              className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-warning/25 bg-warning/5 px-3.5 py-2.5 text-xs text-foreground"
            >
              <span className="font-medium text-warning">Partial system data:</span>
              {Object.entries(snapshot.errors).map(([section, msg]) => (
                <span key={section} className="text-secondary-foreground">
                  <strong className="font-medium capitalize text-foreground">{section}:</strong>{" "}
                  {msg}
                </span>
              ))}
            </div>
          )}

          <SystemInformation
            system={snapshot.system}
            cpu={snapshot.cpu}
            errorMessage={snapshot.errors["system"]}
          />

          <section
            aria-label="CPU and memory monitoring"
            className="grid gap-4 lg:grid-cols-2"
          >
            <CpuMonitoring cpu={snapshot.cpu} errorMessage={snapshot.errors["cpu"]} />
            <MemoryMonitoring
              memory={snapshot.memory}
              errorMessage={snapshot.errors["memory"]}
            />
          </section>

          <DiskMonitoring disk={snapshot.disk} errorMessage={snapshot.errors["disk"]} />

          <ResourceVisualization snapshot={snapshot} />
        </div>
      ) : null}
    </div>
  );
}
