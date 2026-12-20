import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { z } from "zod";
import { getEffectiveApiBaseUrl, subscribePreferences } from "@/utils/settings";

const healthResponseSchema = z.object({
  status: z.string(),
  service: z.string().optional(),
  version: z.string().optional(),
  mode: z.string().optional(),
  timestamp: z.string().optional(),
});

export type BackendConnectionState = "checking" | "connected" | "disconnected";

export interface BackendHealthStatus {
  state: BackendConnectionState;
  version: string | null;
  checkedAt: string | null;
  apiBaseUrl: string;
  isFetching: boolean;
  recheck: () => void;
}

/**
 * Checks the verified backend liveness endpoint (`GET /api/v1/health`).
 * That endpoint returns raw JSON `{ status: "ok", ... }` rather than the
 * `{ ok, data, meta }` envelope used by resource endpoints.
 */
async function fetchBackendHealth(baseUrl: string, signal?: AbortSignal) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3_500);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Health endpoint returned HTTP ${res.status}`);
    }
    const raw = (await res.json()) as unknown;
    const parsed = healthResponseSchema.safeParse(raw);
    if (!parsed.success || parsed.data.status !== "ok") {
      throw new Error("Unexpected health response");
    }
    return parsed.data;
  } finally {
    window.clearTimeout(timeout);
    signal?.removeEventListener("abort", onAbort);
  }
}

export function useBackendStatus(): BackendHealthStatus {
  const [apiBaseUrl, setApiBaseUrl] = useState(() => getEffectiveApiBaseUrl());

  useEffect(() => {
    return subscribePreferences(() => {
      setApiBaseUrl(getEffectiveApiBaseUrl());
    });
  }, []);

  const query = useQuery({
    queryKey: ["backend-health", apiBaseUrl],
    queryFn: ({ signal }) => fetchBackendHealth(apiBaseUrl, signal),
    retry: false,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });

  let state: BackendConnectionState = "checking";
  if (query.isSuccess) {
    state = "connected";
  } else if (query.isError) {
    state = "disconnected";
  }

  return {
    state,
    version: query.data?.version ?? null,
    checkedAt: query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt).toISOString() : null,
    apiBaseUrl,
    isFetching: query.isFetching,
    recheck: () => {
      void query.refetch();
    },
  };
}
