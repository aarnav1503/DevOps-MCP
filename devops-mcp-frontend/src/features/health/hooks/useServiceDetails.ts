import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiGet } from "@/services/api-client";
import type { HealthCheckResult } from "../types/health.types";
import { HEALTH_QUERY_KEYS } from "./useServiceHealth";

/**
 * Explicit user-initiated active health check for a single configured service.
 * Calls GET /api/v1/health/services/:service which performs an SSRF-safe outbound probe
 * and updates the backend's cached state and consecutive failure counter.
 */
export function useCheckServiceHealth() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (serviceName: string) =>
      apiGet<HealthCheckResult>(
        `/api/v1/health/services/${encodeURIComponent(serviceName)}`,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: HEALTH_QUERY_KEYS.services });
      void queryClient.invalidateQueries({ queryKey: HEALTH_QUERY_KEYS.summary });
    },
  });
}
