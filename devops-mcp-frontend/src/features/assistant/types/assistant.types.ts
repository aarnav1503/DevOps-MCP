/**
 * Provider-agnostic AI Assistant contracts for future server-side orchestration,
 * paired with exact MCP catalog definitions registered by the DevOps MCP backend.
 */

export type AssistantIntegrationState =
  | "not_configured"
  | "ready"
  | "provider_unavailable"
  | "unauthorized"
  | "mcp_unavailable";

export type ToolExecutionStatus = "waiting" | "running" | "completed" | "failed";

export interface ToolExecutionEvent {
  id: string;
  toolName: string;
  purpose: string;
  status: ToolExecutionStatus;
  durationMs: number | null;
  resultSummary: string | null;
  errorMessage: string | null;
}

export interface AssistantCitation {
  label: string;
  source: string;
}

export interface AssistantMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolEvents?: ToolExecutionEvent[];
  citations?: AssistantCitation[];
  error?: string | null;
}

export interface AssistantRequestPayload {
  conversationId: string;
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}

export interface AssistantResponsePayload {
  reply: string;
  toolEvents: ToolExecutionEvent[];
  citations: AssistantCitation[];
  timestamp: string;
}

export type McpCategory =
  | "status"
  | "system"
  | "docker"
  | "logs"
  | "health"
  | "github";

export interface McpToolDefinition {
  name: string;
  category: McpCategory;
  mode: "read";
  operation: string;
  description: string;
}

export interface McpResourceDefinition {
  id: string;
  uri: string;
  title: string;
  category: McpCategory;
  description: string;
  /** Verified read-only REST endpoint(s) mirroring this resource's backing service. */
  restEndpoint: string;
  /** Optional multi-request aggregation strategy for composite MCP resources. */
  restStrategy?: "single" | "github-workflows-aggregate";
}

export interface McpPromptArgument {
  name: string;
  required: boolean;
  description: string;
  placeholder?: string;
  options?: readonly string[];
}

export interface McpPromptDefinition {
  name: string;
  title: string;
  category: McpCategory;
  description: string;
  args: McpPromptArgument[];
}

export interface SuggestedPromptItem {
  category: string;
  text: string;
}
