import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/services/api-client";
import type {
  RefreshIntervalOption,
  SystemMetricsSnapshot,
} from "../types/system.types";

export const SYSTEM_METRICS_QUERY_KEY = ["system", "metrics"] as const;

/**
 * Fetches host diagnostics from the verified backend endpoint
 * `GET /api/v1/system/metrics` (note: `GET /api/v1/system` does not exist).
 * TanStack Query cancels in-flight requests on unmount via AbortSignal and
 * prevents overlapping polls automatically.
 */
export function useSystemMetrics(refetchIntervalMs: RefreshIntervalOption) {
  return useQuery({
    queryKey: SYSTEM_METRICS_QUERY_KEY,
    queryFn: ({ signal }) =>
      apiGet<SystemMetricsSnapshot>("/api/v1/system/metrics", { signal }),
    staleTime: 8_000,
    refetchInterval: refetchIntervalMs > 0 ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
  });
}
