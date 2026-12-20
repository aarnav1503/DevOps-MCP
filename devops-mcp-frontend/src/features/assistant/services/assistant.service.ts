import { apiGet } from "@/services/api-client";
import type {
  RepositoryListResult,
  WorkflowRunsResult,
} from "@/features/github/types/github.types";
import type {
  AssistantIntegrationState,
  AssistantRequestPayload,
  AssistantResponsePayload,
  McpResourceDefinition,
} from "../types/assistant.types";

/**
 * Current backend state verified during F9 architecture discovery:
 *   - No AI/LLM provider SDK is installed on the backend.
 *   - No `/api/v1/assistant` or `/api/v1/chat` orchestration endpoint exists.
 *   - MCP STDIO and Streamable HTTP transports expose tools/resources/prompts
 *     only — natural-language orchestration requires a server-side AI layer.
 */
export const ASSISTANT_INTEGRATION_STATE: AssistantIntegrationState = "not_configured";

export class AssistantNotConfiguredError extends Error {
  constructor() {
    super(
      "No server-side AI orchestration endpoint is configured on the DevOps MCP backend. Connect an MCP-compatible AI client (via STDIO or Streamable HTTP) or implement a backend AI orchestration route before sending chat messages.",
    );
    this.name = "AssistantNotConfiguredError";
  }
}

/**
 * Provider-agnostic submission boundary reserved for a future backend
 * orchestration endpoint (e.g., POST /api/v1/assistant/messages).
 * Never fabricates responses and never calls AI providers from the browser.
 */
export async function sendAssistantMessage(
  _payload: AssistantRequestPayload,
): Promise<AssistantResponsePayload> {
  throw new AssistantNotConfiguredError();
}

/**
 * Mirrors the exact server-side `github://workflows` MCP resource logic in
 * `src/mcp/resources/infrastructure.resources.ts`: discovers up to 3 accessible
 * repositories and fetches up to 5 workflow runs from each repository's
 * read-only `/workflows` endpoint. Never returns repository objects as workflow data.
 */
async function fetchGitHubWorkflowsSnapshot(
  signal?: AbortSignal,
): Promise<{ data: unknown; requestId: string; timestamp: string }> {
  const repoResult = await apiGet<RepositoryListResult>(
    "/api/v1/github/repositories",
    {
      query: { page: 1, perPage: 3 },
      signal,
    },
  );

  const warnings: string[] = [];
  const repositories: Array<{
    repository: string;
    totalCount: number;
    runs: WorkflowRunsResult["runs"];
  }> = [];
  let totalRuns = 0;

  for (const repo of repoResult.data.repositories) {
    try {
      const runsRes = await apiGet<WorkflowRunsResult>(
        `/api/v1/github/repositories/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/workflows`,
        {
          query: { page: 1, perPage: 5 },
          signal,
        },
      );
      repositories.push({
        repository: runsRes.data.repository,
        totalCount: runsRes.data.totalCount,
        runs: runsRes.data.runs,
      });
      totalRuns += runsRes.data.runs.length;
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Workflow runs unavailable.";
      warnings.push(`Failed to load workflows for "${repo.fullName}": ${reason}`);
    }
  }

  return {
    data: {
      repositories,
      totalRuns,
      warnings,
      timestamp: new Date().toISOString(),
    },
    requestId: repoResult.meta.requestId,
    timestamp: repoResult.meta.timestamp,
  };
}

/**
 * Reads a live read-only snapshot from the verified REST endpoint(s) mirroring
 * the selected MCP resource, reusing the shared API client (no second client).
 */
export async function fetchResourceRestSnapshot(
  resource: McpResourceDefinition,
  signal?: AbortSignal,
): Promise<{ data: unknown; requestId: string; timestamp: string }> {
  if (resource.restStrategy === "github-workflows-aggregate") {
    return fetchGitHubWorkflowsSnapshot(signal);
  }

  const result = await apiGet<unknown>(resource.restEndpoint, { signal });
  return {
    data: result.data,
    requestId: result.meta.requestId,
    timestamp: result.meta.timestamp,
  };
}
