import { useQuery } from "@tanstack/react-query";
import { apiGet, ApiError } from "@/services/api-client";
import type {
  ContainerInspection,
  ContainerLogsResult,
  ContainerStatsResult,
  LogStreamFilter,
} from "../types/docker.types";

export function useContainerInspection(containerId: string | null) {
  return useQuery({
    queryKey: ["docker", "container", containerId, "inspect"],
    queryFn: ({ signal }) =>
      apiGet<ContainerInspection>(
        `/api/v1/docker/containers/${encodeURIComponent(containerId!)}`,
        { signal },
      ),
    enabled: containerId !== null,
    staleTime: 10_000,
    retry: (count, error) =>
      !(error instanceof ApiError && (error.status === 404 || error.status === 503)) &&
      count < 1,
  });
}

export function useContainerStats(containerId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["docker", "container", containerId, "stats"],
    queryFn: ({ signal }) =>
      apiGet<ContainerStatsResult>(
        `/api/v1/docker/containers/${encodeURIComponent(containerId!)}/stats`,
        { signal },
      ),
    enabled: containerId !== null && enabled,
    staleTime: 5_000,
    retry: false,
  });
}

export function useContainerLogs(
  containerId: string | null,
  options: {
    enabled: boolean;
    stream: LogStreamFilter;
    tail: number;
    timestamps: boolean;
  },
) {
  return useQuery({
    queryKey: [
      "docker",
      "container",
      containerId,
      "logs",
      options.stream,
      options.tail,
      options.timestamps,
    ],
    queryFn: ({ signal }) =>
      apiGet<ContainerLogsResult>(
        `/api/v1/docker/containers/${encodeURIComponent(containerId!)}/logs`,
        {
          query: {
            stream: options.stream,
            tail: options.tail,
            timestamps: options.timestamps,
            maxBytes: 32_768,
          },
          signal,
        },
      ),
    enabled: containerId !== null && options.enabled,
    staleTime: 5_000,
    retry: false,
  });
}
