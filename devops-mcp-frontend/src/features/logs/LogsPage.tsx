import { AlertTriangle, ScrollText, X } from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { getDefaultRefreshInterval } from "@/utils/settings";
import { InvestigationPanel } from "./components/InvestigationPanel";
import { LogDetails } from "./components/LogDetails";
import { LogPagination } from "./components/LogPagination";
import { LogsFilterBar } from "./components/LogsFilterBar";
import { LogsPageHeader } from "./components/LogsPageHeader";
import { LogSummary } from "./components/LogSummary";
import { LogsTable } from "./components/LogsTable";
import {
  useDebouncedValue,
  useLogSearch,
  useLogSummary,
  useRecentErrors,
} from "./hooks/useLogs";
import type {
  GroupedError,
  LogPageSize,
  LogSeverity,
  LogTimeRange,
  NormalizedLogEntry,
} from "./types/logs.types";
import {
  entryKey,
  formatBytes,
  isValidSourceAlias,
  resolveTimeRangeIso,
} from "./utils/logs-format";

const DEFAULT_TIME_RANGE: LogTimeRange = {
  preset: "all",
  customSince: "",
  customUntil: "",
};

function LogsSkeleton() {
  return (
    <div aria-label="Loading logs" className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-card border border-border bg-surface"
          />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-card border border-border bg-surface" />
    </div>
  );
}

export default function LogsPage() {
  const [refreshInterval, setRefreshInterval] = useState<RefreshIntervalOption>(() =>
    getDefaultRefreshInterval(),
  );
  const [searchInput, setSearchInput] = useState("");
  const [severity, setSeverity] = useState<LogSeverity | "all">("all");
  const [isolateErrorFatal, setIsolateErrorFatal] = useState(false);
  const [source, setSource] = useState("");
  const [timeRange, setTimeRange] = useState<LogTimeRange>(DEFAULT_TIME_RANGE);
  const [timeAnchorMs, setTimeAnchorMs] = useState(() => Date.now());
  const [pageSize, setPageSize] = useState<LogPageSize>(50);
  const [offset, setOffset] = useState(0);
  const [fingerprintFilter, setFingerprintFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<{
    entry: NormalizedLogEntry;
    key: string;
  } | null>(null);

  const debouncedQuery = useDebouncedValue(searchInput.trim(), 300);

  const resolvedTime = useMemo(
    () => resolveTimeRangeIso(timeRange, timeAnchorMs),
    [timeRange, timeAnchorMs],
  );

  const validSource = source && isValidSourceAlias(source) ? source : undefined;
  const queriesEnabled = !resolvedTime.error;

  const severityParam: LogSeverity[] | undefined = isolateErrorFatal
    ? ["ERROR", "FATAL"]
    : severity === "all"
      ? undefined
      : [severity];

  const searchParams = useMemo(
    () => ({
      query: debouncedQuery || undefined,
      severity: severityParam,
      source: validSource,
      since: resolvedTime.since,
      until: resolvedTime.until,
      limit: pageSize,
      offset,
      maxBytes: 65_536,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      debouncedQuery,
      isolateErrorFatal,
      severity,
      validSource,
      resolvedTime.since,
      resolvedTime.until,
      pageSize,
      offset,
    ],
  );

  const summaryParams = useMemo(
    () => ({
      source: validSource,
      since: resolvedTime.since,
      until: resolvedTime.until,
    }),
    [validSource, resolvedTime.since, resolvedTime.until],
  );

  const searchQuery = useLogSearch(searchParams, refreshInterval, queriesEnabled);
  const summaryQuery = useLogSummary(summaryParams, refreshInterval, queriesEnabled);
  const errorsQuery = useRecentErrors(summaryParams, refreshInterval, queriesEnabled);

  const searchResult = searchQuery.data?.data ?? null;
  const summaryResult = summaryQuery.data?.data ?? null;
  const errorsResult = errorsQuery.data?.data ?? null;

  const availableSources = useMemo(() => {
    const set = new Set<string>();
    for (const s of summaryResult?.sourcesQueried ?? []) set.add(s);
    for (const s of searchResult?.sourcesQueried ?? []) set.add(s);
    for (const dist of summaryResult?.sourceDistribution ?? []) set.add(dist.source);
    return [...set].sort();
  }, [summaryResult, searchResult]);

  const warnings = useMemo(() => {
    const seen = new Set<string>();
    for (const warning of searchResult?.sourceWarnings ?? []) seen.add(warning);
    for (const warning of summaryResult?.sourceWarnings ?? []) seen.add(warning);
    return [...seen];
  }, [searchResult, summaryResult]);

  const errorGroupMap = useMemo(() => {
    const map = new Map<string, GroupedError>();
    for (const group of summaryResult?.topErrors ?? []) {
      map.set(group.fingerprint, group);
    }
    for (const group of errorsResult?.groupedErrors ?? []) {
      if (!map.has(group.fingerprint)) map.set(group.fingerprint, group);
    }
    return map;
  }, [summaryResult, errorsResult]);

  const visibleEntries = useMemo(() => {
    const raw = searchResult?.entries ?? [];
    if (!fingerprintFilter) return raw;
    return raw.filter((entry) => entry.fingerprint === fingerprintFilter);
  }, [searchResult, fingerprintFilter]);

  const relatedEntries = useMemo(() => {
    if (!selected) return [];
    const targetFp = selected.entry.fingerprint;
    return (searchResult?.entries ?? []).filter(
      (entry, idx) =>
        entry.fingerprint === targetFp && entryKey(entry, idx) !== selected.key,
    );
  }, [selected, searchResult]);

  const handleChangeSearch = (value: string) => {
    setSearchInput(value);
    setOffset(0);
  };

  const handleChangeSeverity = (next: LogSeverity | "all") => {
    setIsolateErrorFatal(false);
    setSeverity(next);
    setOffset(0);
  };

  const handleIsolateErrors = () => {
    setSeverity("all");
    setIsolateErrorFatal(true);
    setFingerprintFilter(null);
    setOffset(0);
  };

  const handleChangeSource = (next: string) => {
    setSource(next);
    setOffset(0);
  };

  const handleChangeTimeRange = (next: LogTimeRange) => {
    setTimeRange(next);
    setTimeAnchorMs(Date.now());
    setOffset(0);
  };

  const handleChangePageSize = (next: LogPageSize) => {
    setPageSize(next);
    setOffset(0);
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setSeverity("all");
    setIsolateErrorFatal(false);
    setSource("");
    setTimeRange(DEFAULT_TIME_RANGE);
    setFingerprintFilter(null);
    setOffset(0);
  };

  const handleRefresh = () => {
    if (timeRange.preset !== "all" && timeRange.preset !== "custom") {
      setTimeAnchorMs(Date.now());
    }
    void Promise.all([
      searchQuery.refetch(),
      summaryQuery.refetch(),
      errorsQuery.refetch(),
    ]);
  };

  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    severity !== "all" ||
    isolateErrorFatal ||
    source.length > 0 ||
    timeRange.preset !== "all" ||
    fingerprintFilter !== null;

  const isFetchingAny =
    searchQuery.isFetching || summaryQuery.isFetching || errorsQuery.isFetching;

  const latestUpdatedAt = Math.max(
    searchQuery.dataUpdatedAt,
    summaryQuery.dataUpdatedAt,
    errorsQuery.dataUpdatedAt,
  );
  const lastUpdatedIso =
    latestUpdatedAt > 0 ? new Date(latestUpdatedAt).toISOString() : null;

  const isInitialLoading =
    queriesEnabled && searchQuery.isPending && summaryQuery.isPending;

  return (
    <div className="space-y-5">
      <LogsPageHeader
        lastUpdatedIso={lastUpdatedIso}
        isFetching={isFetchingAny}
        refreshInterval={refreshInterval}
        onChangeRefreshInterval={setRefreshInterval}
        onRefresh={handleRefresh}
      />

      {isInitialLoading ? (
        <LogsSkeleton />
      ) : (
        <>
          <LogSummary
            summary={summaryResult}
            isLoading={summaryQuery.isPending}
            isError={summaryQuery.isError}
            activeSeverity={severity}
            hasTextFilter={debouncedQuery.length > 0 || fingerprintFilter !== null}
            onSelectSeverity={handleChangeSeverity}
          />

          {warnings.length > 0 && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-card border border-warning/30 bg-warning/5 px-4 py-3 text-xs text-secondary-foreground"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-medium text-foreground">Partial log source availability</p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <InvestigationPanel
            topErrors={errorsResult?.groupedErrors ?? summaryResult?.topErrors ?? []}
            spikeFindings={errorsResult?.spikeFindings ?? summaryResult?.spikeFindings ?? []}
            correlatedEvents={errorsResult?.correlatedEvents ?? []}
            activeFingerprint={fingerprintFilter}
            onSelectFingerprint={(fp) =>
              setFingerprintFilter((prev) => (prev === fp ? null : fp))
            }
            onIsolateErrors={handleIsolateErrors}
          />

          <section
            aria-label="Log entries explorer"
            className="rounded-card border border-border bg-surface p-5 shadow-card"
          >
            <LogsFilterBar
              searchInput={searchInput}
              onChangeSearch={handleChangeSearch}
              severity={severity}
              onChangeSeverity={handleChangeSeverity}
              source={source}
              availableSources={availableSources}
              onChangeSource={handleChangeSource}
              timeRange={timeRange}
              timeError={resolvedTime.error}
              onChangeTimeRange={handleChangeTimeRange}
              fingerprintFilter={fingerprintFilter}
              onClearFingerprint={() => setFingerprintFilter(null)}
              hasActiveFilters={hasActiveFilters}
              onReset={handleResetFilters}
            />

            {isolateErrorFatal && (
              <div className="mt-3 flex items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-danger/25 bg-danger/10 px-2.5 py-1 font-medium text-danger">
                  Severity: ERROR & FATAL
                  <button
                    type="button"
                    onClick={() => {
                      setIsolateErrorFatal(false);
                      setOffset(0);
                    }}
                    aria-label="Clear error and fatal isolation filter"
                    className="rounded p-0.5 hover:bg-danger/10"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              </div>
            )}

            {searchResult?.truncated && (
              <div
                role="status"
                className="mt-3 flex items-start gap-2 rounded-control border border-warning/25 bg-warning/5 px-3 py-2 text-[11px] text-secondary-foreground"
              >
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <span>
                  Page output truncated at {formatBytes(searchResult.bytesReturned)} (limit{" "}
                  {formatBytes(searchResult.maxBytes)}). Narrow filters or reduce entries per page
                  to inspect remaining records.
                </span>
              </div>
            )}

            <div className="mt-3">
              {searchQuery.isError && !searchResult ? (
                <ErrorState
                  error={searchQuery.error}
                  onRetry={() => {
                    void searchQuery.refetch();
                  }}
                />
              ) : searchQuery.isPending ? (
                <div className="h-64 animate-pulse rounded-control border border-border bg-background" />
              ) : visibleEntries.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <ScrollText
                    className="mb-2 h-6 w-6 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium text-foreground">
                    {hasActiveFilters ? "No matching log entries" : "No log entries available"}
                  </p>
                  <p className="mt-1 max-w-md text-xs text-secondary-foreground">
                    {hasActiveFilters
                      ? "Try adjusting your search query, severity, source, time range, or fingerprint filter."
                      : warnings.length > 0
                        ? "Log sources reported warnings above. Configure host log directories or start Docker Engine, then refresh."
                        : "No logs were returned from configured sources."}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="mt-3 text-xs font-medium text-primary hover:text-primary-hover"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <LogsTable
                    entries={visibleEntries}
                    selectedKey={selected?.key ?? null}
                    errorGroupMap={errorGroupMap}
                    onSelect={(entry, key) => setSelected({ entry, key })}
                  />

                  {searchResult && (
                    <LogPagination
                      total={searchResult.pagination.total}
                      limit={pageSize}
                      offset={offset}
                      returned={searchResult.pagination.returned}
                      hasMore={searchResult.pagination.hasMore}
                      onChangeOffset={setOffset}
                      onChangeLimit={handleChangePageSize}
                    />
                  )}
                </>
              )}
            </div>
          </section>
        </>
      )}

      <LogDetails
        entry={selected?.entry ?? null}
        errorGroup={
          selected ? (errorGroupMap.get(selected.entry.fingerprint) ?? null) : null
        }
        relatedEntries={relatedEntries}
        onFilterByFingerprint={(fp) => setFingerprintFilter(fp)}
        onFilterBySource={(src) => {
          setSource(src);
          setOffset(0);
        }}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
