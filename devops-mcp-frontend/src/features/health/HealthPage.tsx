import { AlertTriangle, HeartPulse } from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { getDefaultRefreshInterval } from "@/utils/settings";
import { HealthOverview } from "./components/HealthOverview";
import { HealthPageHeader } from "./components/HealthPageHeader";
import { RecentFailuresPanel } from "./components/RecentFailuresPanel";
import { ServiceDetails } from "./components/ServiceDetails";
import { ServiceFilters } from "./components/ServiceFilters";
import { ServiceSearch } from "./components/ServiceSearch";
import { ServiceTable } from "./components/ServiceTable";
import {
  useRunAllHealthChecks,
  useServiceHealthSummary,
  useServiceList,
} from "./hooks/useServiceHealth";
import type {
  NormalizedServiceListing,
  ServiceEnabledFilter,
  ServiceHealthState,
  ServiceStatusFilter,
} from "./types/health.types";

function HealthSkeleton() {
  return (
    <div aria-label="Loading service health" className="space-y-4">
      <div className="h-20 animate-pulse rounded-card border border-border bg-surface" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-card border border-border bg-surface"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-card border border-border bg-surface" />
    </div>
  );
}

export default function HealthPage() {
  const [refreshInterval, setRefreshInterval] = useState<RefreshIntervalOption>(() =>
    getDefaultRefreshInterval(),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ServiceStatusFilter>("all");
  const [enabledFilter, setEnabledFilter] = useState<ServiceEnabledFilter>("all");
  const [selectedServiceName, setSelectedServiceName] = useState<string | null>(null);

  const listQuery = useServiceList(refreshInterval);
  const summaryQuery = useServiceHealthSummary(refreshInterval);
  const runAllMutation = useRunAllHealthChecks();

  const allServices = listQuery.data?.data.services ?? null;
  const summary = summaryQuery.data?.data ?? null;
  const recentFailures = summary?.recentFailures ?? [];

  const filteredServices = useMemo(() => {
    if (!allServices) return [];
    const term = searchQuery.trim().toLowerCase();

    return allServices.filter((service) => {
      if (enabledFilter === "enabled" && !service.enabled) return false;
      if (enabledFilter === "disabled" && service.enabled) return false;

      if (statusFilter !== "all") {
        // Mirror backend summary logic: disabled services are not classified into health state counts.
        if (!service.enabled || service.latestState !== statusFilter) return false;
      }

      if (term.length === 0) return true;
      return (
        service.name.toLowerCase().includes(term) ||
        service.urlAlias.toLowerCase().includes(term)
      );
    });
  }, [allServices, searchQuery, statusFilter, enabledFilter]);

  const selectedService: NormalizedServiceListing | null = useMemo(() => {
    if (!selectedServiceName || !allServices) return null;
    return allServices.find((service) => service.name === selectedServiceName) ?? null;
  }, [selectedServiceName, allServices]);

  const handleSelectTotal = () => {
    setStatusFilter("all");
    setEnabledFilter("all");
  };

  const handleSelectState = (state: ServiceHealthState) => {
    if (statusFilter === state && enabledFilter === "enabled") {
      setStatusFilter("all");
      setEnabledFilter("all");
    } else {
      setStatusFilter(state);
      setEnabledFilter("enabled");
    }
  };

  const handleSelectDisabled = () => {
    if (enabledFilter === "disabled") {
      setEnabledFilter("all");
    } else {
      setStatusFilter("all");
      setEnabledFilter("disabled");
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setEnabledFilter("all");
  };

  const handleRefresh = () => {
    void Promise.all([listQuery.refetch(), summaryQuery.refetch()]);
  };

  const handleRunAllChecks = () => {
    runAllMutation.mutate();
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 || statusFilter !== "all" || enabledFilter !== "all";

  const hasEnabledServices = (allServices ?? []).some((service) => service.enabled);
  const isFetchingAny = listQuery.isFetching || summaryQuery.isFetching;
  const latestUpdatedAt = Math.max(listQuery.dataUpdatedAt, summaryQuery.dataUpdatedAt);
  const lastUpdatedIso =
    latestUpdatedAt > 0 ? new Date(latestUpdatedAt).toISOString() : null;

  const isInitialLoading = listQuery.isPending && summaryQuery.isPending;

  return (
    <div className="space-y-5">
      <HealthPageHeader
        lastUpdatedIso={lastUpdatedIso}
        isFetching={isFetchingAny}
        isRunningChecks={runAllMutation.isPending}
        hasEnabledServices={hasEnabledServices}
        refreshInterval={refreshInterval}
        onChangeRefreshInterval={setRefreshInterval}
        onRefresh={handleRefresh}
        onRunAllChecks={handleRunAllChecks}
      />

      {runAllMutation.isError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-card border border-danger/25 bg-danger/5 px-4 py-3 text-xs text-danger"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {runAllMutation.error instanceof Error
              ? runAllMutation.error.message
              : "Failed to run active health checks."}
          </span>
        </div>
      )}

      {isInitialLoading ? (
        <HealthSkeleton />
      ) : listQuery.isError && !allServices && summaryQuery.isError && !summary ? (
        <ErrorState error={listQuery.error} onRetry={handleRefresh} />
      ) : (
        <>
          <HealthOverview
            summary={summary}
            statusFilter={statusFilter}
            enabledFilter={enabledFilter}
            onSelectTotal={handleSelectTotal}
            onSelectState={handleSelectState}
            onSelectDisabled={handleSelectDisabled}
          />

          {summaryQuery.isError && !summary && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-card border border-warning/30 bg-warning/5 px-4 py-3 text-xs text-secondary-foreground"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <span>
                Health summary could not be loaded. Individual configured services remain visible
                below.
              </span>
            </div>
          )}

          <RecentFailuresPanel
            failures={recentFailures}
            onSelectServiceName={setSelectedServiceName}
          />

          <section
            aria-label="Monitored services"
            className="rounded-card border border-border bg-surface p-5 shadow-card"
          >
            <div className="mb-4 flex flex-col gap-3 border-b border-border pb-4 xl:flex-row xl:items-center xl:justify-between">
              <ServiceSearch value={searchQuery} onChange={setSearchQuery} />
              <ServiceFilters
                statusFilter={statusFilter}
                enabledFilter={enabledFilter}
                hasActiveFilters={hasActiveFilters}
                onChangeStatus={(next) => {
                  setStatusFilter(next);
                  if (next !== "all" && enabledFilter === "disabled") {
                    setEnabledFilter("enabled");
                  }
                }}
                onChangeEnabled={(next) => {
                  setEnabledFilter(next);
                  if (next === "disabled") setStatusFilter("all");
                }}
                onReset={handleResetFilters}
              />
            </div>

            {listQuery.isError && !allServices ? (
              <ErrorState
                error={listQuery.error}
                onRetry={() => {
                  void listQuery.refetch();
                }}
              />
            ) : allServices && allServices.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <HeartPulse
                  className="mb-2 h-6 w-6 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-foreground">
                  No monitored services configured
                </p>
                <p className="mt-1 max-w-md text-xs text-secondary-foreground">
                  Configure endpoints via <code className="font-mono">HEALTH_SERVICES_JSON</code>{" "}
                  in the backend environment and restart the API server to monitor service
                  availability and latency.
                </p>
              </div>
            ) : filteredServices.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-foreground">No matching services</p>
                <p className="mt-1 text-xs text-secondary-foreground">
                  Try adjusting your search query, status filter, or enabled filter.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-3 text-xs font-medium text-primary hover:text-primary-hover"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <ServiceTable
                services={filteredServices}
                selectedName={selectedServiceName}
                onSelect={(service) => setSelectedServiceName(service.name)}
              />
            )}
          </section>
        </>
      )}

      <ServiceDetails
        service={selectedService}
        recentFailures={recentFailures}
        onClose={() => setSelectedServiceName(null)}
      />
    </div>
  );
}
