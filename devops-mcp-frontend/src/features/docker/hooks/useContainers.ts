import { useQuery } from "@tanstack/react-query";
import { apiGet, ApiError } from "@/services/api-client";
import type { RefreshIntervalOption } from "@/features/system/types/system.types";
import type {
  ContainerListResult,
  DockerEngineState,
} from "../types/docker.types";

export const DOCKER_CONTAINERS_QUERY_KEY = ["docker", "containers"] as const;

export function useContainers(refetchIntervalMs: RefreshIntervalOption) {
  const query = useQuery({
    queryKey: DOCKER_CONTAINERS_QUERY_KEY,
    queryFn: ({ signal }) =>
      apiGet<ContainerListResult>("/api/v1/docker/containers", {
        query: { status: "all", limit: 100, offset: 0 },
        signal,
      }),
    staleTime: 10_000,
    refetchInterval: refetchIntervalMs > 0 ? refetchIntervalMs : false,
    refetchOnWindowFocus: false,
    retry: (count, error) => {
      if (
        error instanceof ApiError &&
        (error.code === "DEPENDENCY_UNAVAILABLE" || error.status === 503)
      ) {
        return false;
      }
      return count < 1;
    },
  });

  let engineState: DockerEngineState = "checking";
  if (query.isSuccess) {
    engineState = "connected";
  } else if (query.isError) {
    if (
      query.error instanceof ApiError &&
      (query.error.code === "DEPENDENCY_UNAVAILABLE" || query.error.status === 503)
    ) {
      engineState = "unavailable";
    } else {
      engineState = "error";
    }
  }

  return {
    ...query,
    engineState,
    isBackendUnreachable:
      query.error instanceof ApiError && query.error.kind === "network",
  };
}
