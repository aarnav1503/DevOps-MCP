import { AlertTriangle, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorState } from "@/components/ui/ErrorState";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { AccessControlPanel } from "./components/AccessControlPanel";
import { AuditEventDetails } from "./components/AuditEventDetails";
import { AuditEventTable } from "./components/AuditEventTable";
import { AuditFilters } from "./components/AuditFilters";
import { AuthenticationStatus } from "./components/AuthenticationStatus";
import { SecurityActivitySummary } from "./components/SecurityActivitySummary";
import { SecurityHeader } from "./components/SecurityHeader";
import { SecurityOverview } from "./components/SecurityOverview";
import { useAuditEvents, useAuditPolicy } from "./hooks/useSecurity";
import type {
  AuditLimitOption,
  AuditOutcome,
  AuditRecord,
  AuditTimePreset,
} from "./types/security.types";
import {
  resolveAuditSinceIso,
  summarizeAuditRecords,
} from "./utils/security.utils";

function SecuritySkeleton() {
  return (
    <div aria-label="Loading security and audit data" className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-24 animate-pulse rounded-card border border-border bg-surface"
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="h-44 animate-pulse rounded-card border border-border bg-surface" />
        <div className="h-44 animate-pulse rounded-card border border-border bg-surface" />
      </div>
      <div className="h-72 animate-pulse rounded-card border border-border bg-surface" />
    </div>
  );
}

export default function AuditPage() {
  // Default auto-refresh to Off because audit reads are themselves recorded by the backend.
  const [refreshInterval, setRefreshInterval] = useState<RefreshIntervalOption>(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [outcome, setOutcome] = useState<AuditOutcome | "">("");
  const [toolFilter, setToolFilter] = useState("");
  const [timePreset, setTimePreset] = useState<AuditTimePreset>("all");
  const [timeAnchorMs, setTimeAnchorMs] = useState(() => Date.now());
  const [limit, setLimit] = useState<AuditLimitOption>(50);
  const [selectedRecord, setSelectedRecord] = useState<AuditRecord | null>(null);

  const sinceIso = useMemo(
    () => resolveAuditSinceIso(timePreset, timeAnchorMs),
    [timePreset, timeAnchorMs],
  );

  const policyQuery = useAuditPolicy(refreshInterval);
  const eventsQuery = useAuditEvents(
    {
      limit,
      tool: toolFilter || undefined,
      outcome: outcome || undefined,
      since: sinceIso,
    },
    refreshInterval,
  );

  const policy = policyQuery.data?.data.policy ?? null;
  const eventsData = eventsQuery.data?.data ?? null;
  const allRecords = eventsData?.records ?? null;

  const summary = useMemo(() => {
    if (!allRecords) return null;
    return summarizeAuditRecords(allRecords);
  }, [allRecords]);

  const availableTools = useMemo(() => {
    const set = new Set<string>();
    for (const record of allRecords ?? []) {
      if (record.tool) set.add(record.tool);
    }
    return [...set].sort();
  }, [allRecords]);

  const filteredRecords = useMemo(() => {
    if (!allRecords) return [];
    const term = searchQuery.trim().toLowerCase();
    if (term.length === 0) return allRecords;
    return allRecords.filter(
      (record) =>
        record.tool.toLowerCase().includes(term) ||
        record.operation.toLowerCase().includes(term) ||
        (record.target ?? "").toLowerCase().includes(term) ||
        (record.requestId ?? "").toLowerCase().includes(term) ||
        (record.errorCode ?? "").toLowerCase().includes(term) ||
        record.category.toLowerCase().includes(term),
    );
  }, [allRecords, searchQuery]);

  const handleChangeTimePreset = (next: AuditTimePreset) => {
    setTimePreset(next);
    setTimeAnchorMs(Date.now());
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setOutcome("");
    setToolFilter("");
    setTimePreset("all");
    setLimit(50);
  };

  const handleRefresh = () => {
    if (timePreset !== "all") {
      setTimeAnchorMs(Date.now());
    }
    void Promise.all([policyQuery.refetch(), eventsQuery.refetch()]);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    outcome !== "" ||
    toolFilter !== "" ||
    timePreset !== "all" ||
    limit !== 50;

  const isFetchingAny = policyQuery.isFetching || eventsQuery.isFetching;
  const latestUpdatedAt = Math.max(
    policyQuery.dataUpdatedAt,
    eventsQuery.dataUpdatedAt,
  );
  const lastUpdatedIso =
    latestUpdatedAt > 0 ? new Date(latestUpdatedAt).toISOString() : null;

  const isInitialLoading = policyQuery.isPending && eventsQuery.isPending;

  return (
    <div className="space-y-5">
      <SecurityHeader
        lastUpdatedIso={lastUpdatedIso}
        isFetching={isFetchingAny}
        refreshInterval={refreshInterval}
        onChangeRefreshInterval={setRefreshInterval}
        onRefresh={handleRefresh}
      />

      {isInitialLoading ? (
        <SecuritySkeleton />
      ) : policyQuery.isError && !policy && eventsQuery.isError && !eventsData ? (
        <ErrorState error={eventsQuery.error} onRetry={handleRefresh} />
      ) : (
        <>
          <SecurityOverview
            policy={policy}
            returnedCount={eventsData ? eventsData.count : null}
            summary={summary}
            requestedLimit={limit}
          />

          <AuthenticationStatus
            policy={policy}
            policyError={policyQuery.isError}
          />

          <AccessControlPanel policy={policy} />

          {summary && eventsData && eventsData.count > 0 && (
            <SecurityActivitySummary
              total={eventsData.count}
              byCategory={summary.byCategory}
              byTransport={summary.byTransport}
              success={summary.success}
              denied={summary.denied}
              error={summary.error}
              other={summary.other}
            />
          )}

          {/* Audit Event Explorer */}
          <section
            aria-label="Audit event explorer"
            className="rounded-card border border-border bg-surface p-5 shadow-card"
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Audit Events</h2>
                <p className="mt-0.5 text-xs text-secondary-foreground">
                  Recent redacted events from the bounded in-memory audit log (max 200 per
                  request; no offset pagination exposed).
                </p>
              </div>
              {eventsData && eventsData.count >= limit && (
                <span className="inline-flex items-center gap-1 rounded-[6px] border border-warning/25 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Limit reached ({limit})
                </span>
              )}
            </div>

            <AuditFilters
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              outcome={outcome}
              onChangeOutcome={setOutcome}
              toolFilter={toolFilter}
              availableTools={availableTools}
              onChangeTool={setToolFilter}
              timePreset={timePreset}
              onChangeTimePreset={handleChangeTimePreset}
              limit={limit}
              onChangeLimit={setLimit}
              hasActiveFilters={hasActiveFilters}
              onReset={handleResetFilters}
            />

            {eventsQuery.isError && !eventsData ? (
              <ErrorState
                error={eventsQuery.error}
                onRetry={() => {
                  void eventsQuery.refetch();
                }}
              />
            ) : eventsQuery.isPending ? (
              <div className="h-48 animate-pulse rounded-control border border-border bg-background" />
            ) : allRecords && allRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <ShieldCheck
                  className="mb-2 h-6 w-6 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-foreground">
                  {hasActiveFilters ? "No matching audit events" : "No audit events recorded"}
                </p>
                <p className="mt-1 text-xs text-secondary-foreground">
                  {hasActiveFilters
                    ? "Try broadening your outcome, tool, or time filters."
                    : "Audit events appear here as MCP tools and REST API endpoints are invoked."}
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
            ) : filteredRecords.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm font-medium text-foreground">
                  No loaded events match &ldquo;{searchQuery.trim()}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="mt-2 text-xs font-medium text-primary hover:text-primary-hover"
                >
                  Clear search filter
                </button>
              </div>
            ) : (
              <AuditEventTable
                records={filteredRecords}
                selectedId={selectedRecord?.id ?? null}
                onSelect={setSelectedRecord}
              />
            )}
          </section>
        </>
      )}

      <AuditEventDetails
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
      />
    </div>
  );
}
