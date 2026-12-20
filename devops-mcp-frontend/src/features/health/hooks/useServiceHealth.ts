import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { apiGet, ApiError } from "@/services/api-client";
import type {
  ListServicesResult,
  ServiceHealthSummary,
} from "../types/health.types";

export const HEALTH_QUERY_KEYS = {
  services: ["health", "services"] as const,
  summary: ["health", "summary"] as const,
};

function shouldRetry(count: number, error: unknown): boolean {
  if (error instanceof ApiError && (error.status === 400 || error.status === 403)) {
    return false;
  }
  return count < 1;
}

/**
 * Reads the cached list of configured monitored services (including disabled).
 * Does NOT trigger outbound HTTP health probes.
 */
export function useServiceList(refetchIntervalMs: RefreshIntervalOption) {
  return useQuery({
    queryKey: HEALTH_QUERY_KEYS.services,
    queryFn: ({ signal }) =>
      apiGet<ListServicesResult>("/api/v1/health/services", {
        query: { includeDisabled: true },
        signal,
      }),
    staleTime: 10_000,
    refetchInterval: refetchIntervalMs > 0 ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });
}

/**
 * Reads the cached service health summary (`checkNow=false`).
 * Auto-polling NEVER triggers active outbound HTTP probes.
 */
export function useServiceHealthSummary(refetchIntervalMs: RefreshIntervalOption) {
  return useQuery({
    queryKey: HEALTH_QUERY_KEYS.summary,
    queryFn: ({ signal }) =>
      apiGet<ServiceHealthSummary>("/api/v1/health/summary", {
        query: { checkNow: false },
        signal,
      }),
    staleTime: 10_000,
    refetchInterval: refetchIntervalMs > 0 ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });
}

/**
 * Explicit user-initiated active health check across all enabled services.
 * Calls GET /api/v1/health/summary?checkNow=true which performs outbound SSRF-safe probes.
 */
export function useRunAllHealthChecks() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiGet<ServiceHealthSummary>("/api/v1/health/summary", {
        query: { checkNow: true },
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(HEALTH_QUERY_KEYS.summary, result);
      void queryClient.invalidateQueries({ queryKey: HEALTH_QUERY_KEYS.services });
    },
  });
}
