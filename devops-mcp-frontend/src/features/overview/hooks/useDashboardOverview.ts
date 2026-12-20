import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/services/api-client";
import type { DashboardOverview } from "../types/dashboard.types";

export const DASHBOARD_OVERVIEW_QUERY_KEY = ["dashboard", "overview"] as const;
export const DEFAULT_AUTO_REFRESH_MS = 30_000;

export interface UseDashboardOverviewOptions {
  autoRefresh: boolean;
}

export function useDashboardOverview({ autoRefresh }: UseDashboardOverviewOptions) {
  return useQuery({
    queryKey: DASHBOARD_OVERVIEW_QUERY_KEY,
    queryFn: ({ signal }) =>
      apiGet<DashboardOverview>("/api/v1/dashboard/overview", { signal }),
    staleTime: 15_000,
    refetchInterval: autoRefresh ? DEFAULT_AUTO_REFRESH_MS : false,
    refetchOnWindowFocus: false,
  });
}
