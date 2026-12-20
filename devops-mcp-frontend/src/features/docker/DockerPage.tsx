import { Container } from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { ContainerDetails } from "./components/ContainerDetails";
import { ContainerFilters } from "./components/ContainerFilters";
import { ContainerSearch } from "./components/ContainerSearch";
import { ContainerTable } from "./components/ContainerTable";
import { DockerEngineStatus } from "./components/DockerEngineStatus";
import { DockerPageHeader } from "./components/DockerPageHeader";
import { DockerSummary } from "./components/DockerSummary";
import { getDefaultRefreshInterval } from "@/utils/settings";
import { useContainers } from "./hooks/useContainers";
import type {
  ContainerSortField,
  ContainerStateFilter,
  ContainerSummary,
  SortDirection,
} from "./types/docker.types";
import { computeContainerCounts } from "./utils/docker-format";

function matchesStateFilter(state: string, filter: ContainerStateFilter): boolean {
  if (filter === "all") return true;
  const lower = state.toLowerCase();
  if (filter === "other") {
    return lower !== "running" && lower !== "exited" && lower !== "paused";
  }
  return lower === filter;
}

function DockerSkeleton() {
  return (
    <div aria-label="Loading Docker containers" className="space-y-5">
      <div className="h-20 animate-pulse rounded-card border border-border bg-surface" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-24 animate-pulse rounded-card border border-border bg-surface" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-card border border-border bg-surface" />
    </div>
  );
}

export default function DockerPage() {
  const [refreshInterval, setRefreshInterval] = useState<RefreshIntervalOption>(() =>
    getDefaultRefreshInterval(),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<ContainerStateFilter>("all");
  const [sortField, setSortField] = useState<ContainerSortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");
  const [selectedContainer, setSelectedContainer] = useState<ContainerSummary | null>(null);

  const query = useContainers(refreshInterval);
  const allContainers = query.data?.data.containers ?? null;
  const counts = allContainers
    ? computeContainerCounts(allContainers, query.data?.data.pagination.total)
    : null;

  const filteredContainers = useMemo(() => {
    if (!allContainers) return [];
    const term = searchQuery.trim().toLowerCase();

    const filtered = allContainers.filter((container) => {
      if (!matchesStateFilter(container.state, stateFilter)) return false;
      if (term.length === 0) return true;
      return (
        container.name.toLowerCase().includes(term) ||
        container.id.toLowerCase().includes(term) ||
        container.image.toLowerCase().includes(term)
      );
    });

    const dir = sortDirection === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let comparison = 0;
      if (sortField === "createdAt") {
        const aMs = a.createdAt ? Date.parse(a.createdAt) : 0;
        const bMs = b.createdAt ? Date.parse(b.createdAt) : 0;
        comparison = aMs - bMs;
      } else {
        comparison = a[sortField].localeCompare(b[sortField]);
      }
      return comparison * dir;
    });
  }, [allContainers, searchQuery, stateFilter, sortField, sortDirection]);

  const handleSort = (field: ContainerSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(field === "createdAt" ? "desc" : "asc");
    }
  };

  const hasActiveFilters = searchQuery.trim().length > 0 || stateFilter !== "all";
  const lastUpdatedIso =
    query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt).toISOString() : null;

  return (
    <div className="space-y-5">
      <DockerPageHeader
        lastUpdatedIso={lastUpdatedIso}
        isFetching={query.isFetching}
        refreshInterval={refreshInterval}
        onChangeRefreshInterval={setRefreshInterval}
        onRefresh={() => {
          void query.refetch();
        }}
      />

      {query.isPending ? (
        <DockerSkeleton />
      ) : (
        <>
          <DockerEngineStatus
            state={query.engineState}
            isBackendUnreachable={query.isBackendUnreachable}
            message={query.error instanceof Error ? query.error.message : undefined}
          />

          <DockerSummary
            counts={counts}
            activeFilter={stateFilter}
            onSelectFilter={setStateFilter}
          />

          {query.isError && !allContainers ? (
            query.engineState === "unavailable" ? (
              <section className="rounded-card border border-dashed border-border bg-surface p-8 text-center shadow-card">
                <Container
                  className="mx-auto mb-2 h-6 w-6 text-muted-foreground"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-foreground">
                  Docker Engine is unavailable
                </h2>
                <p className="mx-auto mt-1 max-w-md text-xs text-secondary-foreground">
                  Start Docker Desktop or the local Docker Engine daemon, then click Refresh to
                  load container inventory.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void query.refetch();
                  }}
                  className="mt-4 inline-flex h-8 items-center rounded-control border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-background"
                >
                  Retry connection
                </button>
              </section>
            ) : (
              <ErrorState
                error={query.error}
                onRetry={() => {
                  void query.refetch();
                }}
              />
            )
          ) : (
            <section
              aria-label="Container explorer"
              className="rounded-card border border-border bg-surface p-5 shadow-card"
            >
              <div className="mb-4 flex flex-col gap-3 border-b border-border pb-4 lg:flex-row lg:items-center lg:justify-between">
                <ContainerSearch value={searchQuery} onChange={setSearchQuery} />
                <ContainerFilters
                  activeFilter={stateFilter}
                  onChangeFilter={setStateFilter}
                  hasActiveFilters={hasActiveFilters}
                  onReset={() => {
                    setSearchQuery("");
                    setStateFilter("all");
                  }}
                />
              </div>

              {allContainers && allContainers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Container className="mb-2 h-6 w-6 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm font-medium text-foreground">No containers found</p>
                  <p className="mt-1 text-xs text-secondary-foreground">
                    Docker Engine reported zero running or stopped containers.
                  </p>
                </div>
              ) : filteredContainers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <p className="text-sm font-medium text-foreground">No matching containers</p>
                  <p className="mt-1 text-xs text-secondary-foreground">
                    Try adjusting your search query or state filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setStateFilter("all");
                    }}
                    className="mt-3 text-xs font-medium text-primary hover:text-primary-hover"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <>
                  <ContainerTable
                    containers={filteredContainers}
                    selectedId={selectedContainer?.id ?? null}
                    sortField={sortField}
                    sortDirection={sortDirection}
                    onSort={handleSort}
                    onSelect={setSelectedContainer}
                  />
                  {query.data?.data.pagination.hasMore && (
                    <p className="mt-3 text-[11px] text-muted-foreground">
                      Showing first {allContainers?.length ?? 0} of{" "}
                      {query.data.data.pagination.total} containers.
                    </p>
                  )}
                </>
              )}
            </section>
          )}
        </>
      )}

      <ContainerDetails
        container={selectedContainer}
        onClose={() => setSelectedContainer(null)}
      />
    </div>
  );
}
