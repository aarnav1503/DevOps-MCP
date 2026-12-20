/**
 * Exact TypeScript types mirroring the verified backend Audit & Policy REST API:
 *   GET /api/v1/audit/events
 *   GET /api/v1/audit/policy
 *
 * Note: No `/api/v1/security` endpoint exists in the backend.
 */

export type AuditOutcome = "success" | "denied" | "error";
export type ToolAccessMode = "read" | "mutate";
export type ToolCategory =
  | "status"
  | "system"
  | "docker"
  | "logs"
  | "health"
  | "github";

export const KNOWN_TOOL_CATEGORIES: readonly ToolCategory[] = [
  "status",
  "system",
  "docker",
  "logs",
  "health",
  "github",
];

export interface AuditRecord {
  id: string;
  timestamp: string;
  tool: string;
  category: ToolCategory | "unknown" | string;
  mode: ToolAccessMode | string;
  operation: string;
  target: string | null;
  outcome: AuditOutcome | string;
  durationMs: number;
  requestId: string | null;
  sessionId: string | null;
  transport: "stdio" | "http" | string;
  errorCode: string | null;
  args: Record<string, unknown>;
}

export interface AuditEventsResult {
  count: number;
  records: AuditRecord[];
  timestamp: string;
}

export interface PermissionPolicy {
  enableMutations: boolean;
  allowedCategories: string[];
  allowedToolsConfigured: boolean;
  deniedToolsCount: number;
}

export interface AuditPolicyResult {
  policy: PermissionPolicy;
  timestamp: string;
}

export type AuditTimePreset = "all" | "15m" | "1h" | "24h";
export const AUDIT_LIMIT_OPTIONS = [25, 50, 100, 200] as const;
export type AuditLimitOption = (typeof AUDIT_LIMIT_OPTIONS)[number];
