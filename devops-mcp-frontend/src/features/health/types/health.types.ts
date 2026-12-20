/**
 * Exact TypeScript types mirroring the verified backend Health REST API:
 *   GET /api/v1/health/services?includeDisabled=true|false
 *   GET /api/v1/health/services/:service (active on-demand probe)
 *   GET /api/v1/health/summary?checkNow=true|false
 */

export type ServiceHealthState = "healthy" | "degraded" | "unhealthy" | "unknown";

export type HealthFailureReason =
  | "timeout"
  | "connection_failed"
  | "dns_failed"
  | "unexpected_status"
  | "ssrf_blocked"
  | "invalid_url"
  | "too_many_redirects"
  | "invalid_redirect"
  | "disabled";

export interface NormalizedServiceListing {
  name: string;
  urlAlias: string;
  enabled: boolean;
  expectedStatuses: number[];
  timeoutMs: number;
  degradedThresholdMs: number;
  latestState: ServiceHealthState;
  lastCheckedAt: string | null;
  lastStatusCode: number | null;
  lastResponseTimeMs: number | null;
  consecutiveFailures: number;
}

export interface ListServicesResult {
  services: NormalizedServiceListing[];
  timestamp: string;
}

export interface HealthCheckResult {
  service: string;
  urlAlias: string;
  available: boolean;
  state: Exclude<ServiceHealthState, "unknown">;
  statusCode: number | null;
  responseTimeMs: number;
  expectedStatuses: number[];
  redirectCount: number;
  consecutiveFailures: number;
  failureReason: HealthFailureReason | null;
  message: string;
  checkedAt: string;
}

export interface HealthFailureRecord {
  service: string;
  urlAlias: string;
  state: "unhealthy";
  statusCode: number | null;
  responseTimeMs: number;
  failureReason: HealthFailureReason;
  message: string;
  consecutiveFailures: number;
  checkedAt: string;
}

export interface ServiceHealthSummary {
  total: number;
  enabled: number;
  disabled: number;
  healthy: number;
  degraded: number;
  unhealthy: number;
  unknown: number;
  overallState: ServiceHealthState;
  recentFailures: HealthFailureRecord[];
  timestamp: string;
}

export type ServiceStatusFilter = "all" | ServiceHealthState;
export type ServiceEnabledFilter = "all" | "enabled" | "disabled";
