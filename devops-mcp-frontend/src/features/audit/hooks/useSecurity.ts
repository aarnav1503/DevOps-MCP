import { useQuery } from "@tanstack/react-query";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import { apiGet, ApiError } from "@/services/api-client";
import type {
  AuditEventsResult,
  AuditLimitOption,
  AuditOutcome,
  AuditPolicyResult,
} from "../types/security.types";

export interface AuditEventsParams {
  limit: AuditLimitOption;
  tool?: string;
  outcome?: AuditOutcome;
  since?: string;
}

function shouldRetry(count: number, error: unknown): boolean {
  if (error instanceof ApiError && (error.status === 400 || error.status === 401 || error.status === 403)) {
    return false;
  }
  return count < 1;
}

export function useAuditPolicy(refetchIntervalMs: RefreshIntervalOption) {
  return useQuery({
    queryKey: ["audit", "policy"],
    queryFn: ({ signal }) =>
      apiGet<AuditPolicyResult>("/api/v1/audit/policy", { signal }),
    staleTime: 30_000,
    refetchInterval: refetchIntervalMs > 0 ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });
}

export function useAuditEvents(
  params: AuditEventsParams,
  refetchIntervalMs: RefreshIntervalOption,
) {
  return useQuery({
    queryKey: ["audit", "events", params],
    queryFn: ({ signal }) =>
      apiGet<AuditEventsResult>("/api/v1/audit/events", {
        query: {
          limit: params.limit,
          tool: params.tool || undefined,
          outcome: params.outcome || undefined,
          since: params.since,
        },
        signal,
      }),
    staleTime: 15_000,
    refetchInterval: refetchIntervalMs > 0 ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
    retry: shouldRetry,
  });
}
