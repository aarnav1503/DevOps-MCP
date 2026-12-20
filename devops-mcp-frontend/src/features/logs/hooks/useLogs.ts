import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { apiGet, ApiError } from "@/services/api-client";
import type {
  LogPageSize,
  LogSeverity,
  LogSummaryResult,
  RecentErrorsResult,
  SearchLogsResult,
} from "../types/logs.types";

export const LOGS_QUERY_KEYS = {
  search: (params: SearchLogsParams) => ["logs", "search", params] as const,
  summary: (params: SummaryLogsParams) => ["logs", "summary", params] as const,
  errors: (params: SummaryLogsParams) => ["logs", "errors", params] as const,
};

export interface SearchLogsParams {
  query?: string;
  severity?: LogSeverity[];
  source?: string;
  since?: string;
  until?: string;
  limit: LogPageSize;
  offset: number;
  maxBytes?: number;
}

export interface SummaryLogsParams {
  source?: string;
  since?: string;
  until?: string;
}

function shouldRetry(count: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status === 400) return false;
  return count < 1;
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function useLogSearch(
  params: SearchLogsParams,
  refetchIntervalMs: RefreshIntervalOption,
  enabled = true,
) {
  return useQuery({
    queryKey: LOGS_QUERY_KEYS.search(params),
    queryFn: ({ signal }) =>
      apiGet<SearchLogsResult>("/api/v1/logs/search", {
        query: {
          query: params.query || undefined,
          severity:
            params.severity && params.severity.length > 0
              ? params.severity.join(",")
              : undefined,
          source: params.source || undefined,
          since: params.since,
          until: params.until,
          limit: params.limit,
          offset: params.offset,
          maxBytes: params.maxBytes ?? 65_536,
        },
        signal,
      }),
    enabled,
    staleTime: 10_000,
    refetchInterval: refetchIntervalMs > 0 && enabled ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });
}

export function useLogSummary(
  params: SummaryLogsParams,
  refetchIntervalMs: RefreshIntervalOption,
  enabled = true,
) {
  return useQuery({
    queryKey: LOGS_QUERY_KEYS.summary(params),
    queryFn: ({ signal }) =>
      apiGet<LogSummaryResult>("/api/v1/logs/summary", {
        query: {
          source: params.source || undefined,
          since: params.since,
          until: params.until,
          topErrorsLimit: 10,
          bucketMinutes: 5,
        },
        signal,
      }),
    enabled,
    staleTime: 10_000,
    refetchInterval: refetchIntervalMs > 0 && enabled ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });
}

export function useRecentErrors(
  params: SummaryLogsParams,
  refetchIntervalMs: RefreshIntervalOption,
  enabled = true,
) {
  return useQuery({
    queryKey: LOGS_QUERY_KEYS.errors(params),
    queryFn: ({ signal }) =>
      apiGet<RecentErrorsResult>("/api/v1/logs/errors", {
        query: {
          source: params.source || undefined,
          since: params.since,
          until: params.until,
          limit: 25,
          groupLimit: 10,
          bucketMinutes: 5,
          correlationWindowSeconds: 60,
        },
        signal,
      }),
    enabled,
    staleTime: 10_000,
    refetchInterval: refetchIntervalMs > 0 && enabled ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });
}
