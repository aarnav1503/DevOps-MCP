import type {
  McpPromptDefinition,
  McpResourceDefinition,
  McpToolDefinition,
  SuggestedPromptItem,
} from "../types/assistant.types";

/**
 * Authoritative catalogue mirroring:
 *   - src/security/permissions.ts (24 registered read-only MCP tools)
 *   - src/mcp/resources/infrastructure.resources.ts (7 registered MCP resources)
 *   - src/mcp/prompts/devops.prompts.ts (6 registered MCP prompts)
 */

export const MCP_TOOLS: readonly McpToolDefinition[] = [
  { name: "get_server_status", category: "status", mode: "read", operation: "server.status", description: "Return server metadata, version, transport, and uptime." },

  { name: "get_system_metrics", category: "system", mode: "read", operation: "system.metrics", description: "Return combined CPU, memory, disk, and OS snapshot." },
  { name: "get_cpu_info", category: "system", mode: "read", operation: "system.cpu", description: "Return CPU usage, cores, manufacturer, model, and speed." },
  { name: "get_memory_info", category: "system", mode: "read", operation: "system.memory", description: "Return total, used, available RAM, and usage percentage." },
  { name: "get_disk_info", category: "system", mode: "read", operation: "system.disk", description: "Return disk capacity and usage per filesystem." },
  { name: "get_system_info", category: "system", mode: "read", operation: "system.info", description: "Return OS, hostname, platform, architecture, and uptime." },
  { name: "list_processes", category: "system", mode: "read", operation: "system.processes", description: "List running processes with CPU/memory usage and pagination." },

  { name: "list_containers", category: "docker", mode: "read", operation: "docker.list", description: "List running and stopped Docker containers with filters." },
  { name: "inspect_container", category: "docker", mode: "read", operation: "docker.inspect", description: "Inspect container state, network, mounts, and redacted config." },
  { name: "get_container_logs", category: "docker", mode: "read", operation: "docker.logs", description: "Retrieve bounded stdout/stderr logs for a container." },
  { name: "get_container_stats", category: "docker", mode: "read", operation: "docker.stats", description: "Return container CPU, memory, network, and block I/O stats." },

  { name: "search_logs", category: "logs", mode: "read", operation: "logs.search", description: "Search redacted host and container logs with filters." },
  { name: "get_recent_errors", category: "logs", mode: "read", operation: "logs.errors", description: "Retrieve recent ERROR/FATAL logs, groups, spikes, and clusters." },
  { name: "get_log_summary", category: "logs", mode: "read", operation: "logs.summary", description: "Return severity counts, top errors, and source distribution." },

  { name: "check_service_health", category: "health", mode: "read", operation: "health.check", description: "Run an SSRF-safe health check for a configured service." },
  { name: "list_monitored_services", category: "health", mode: "read", operation: "health.list", description: "List configured monitored HTTP/HTTPS services." },
  { name: "get_service_health_summary", category: "health", mode: "read", operation: "health.summary", description: "Return overall health counts and recent failures." },

  { name: "list_repositories", category: "github", mode: "read", operation: "github.repos.list", description: "List accessible GitHub repositories with pagination." },
  { name: "get_repository_details", category: "github", mode: "read", operation: "github.repos.get", description: "Retrieve metadata for a GitHub repository." },
  { name: "list_commits", category: "github", mode: "read", operation: "github.commits.list", description: "List recent commits for a repository/branch." },
  { name: "list_pull_requests", category: "github", mode: "read", operation: "github.prs.list", description: "List open, closed, or all pull requests." },
  { name: "get_workflow_runs", category: "github", mode: "read", operation: "github.workflows.list", description: "List GitHub Actions workflow runs with filters." },
  { name: "get_workflow_details", category: "github", mode: "read", operation: "github.workflows.get", description: "Retrieve workflow run details, jobs, and failed steps." },
  { name: "get_workflow_logs", category: "github", mode: "read", operation: "github.workflows.logs", description: "Retrieve bounded, redacted failed workflow job logs." },
];

export const MCP_RESOURCES: readonly McpResourceDefinition[] = [
  {
    id: "system-overview",
    uri: "system://overview",
    title: "System Overview",
    category: "system",
    description: "Host CPU, memory, disk, and operating system metrics snapshot.",
    restEndpoint: "/api/v1/system/metrics",
  },
  {
    id: "docker-containers",
    uri: "docker://containers",
    title: "Docker Containers",
    category: "docker",
    description: "Summary of up to 25 running and stopped Docker containers without sensitive config.",
    restEndpoint: "/api/v1/docker/containers?status=all&limit=25&offset=0",
  },
  {
    id: "health-services",
    uri: "health://services",
    title: "Monitored Service Health",
    category: "health",
    description: "Configured monitored HTTP/HTTPS services, latest states, and recent failures.",
    restEndpoint: "/api/v1/health/summary?checkNow=false",
  },
  {
    id: "logs-recent-errors",
    uri: "logs://recent-errors",
    title: "Recent Log Errors",
    category: "logs",
    description: "Redacted ERROR/FATAL logs, repeated error groups, spike findings, and clusters.",
    restEndpoint: "/api/v1/logs/errors?limit=15&groupLimit=10",
  },
  {
    id: "github-repositories",
    uri: "github://repositories",
    title: "GitHub Repositories",
    category: "github",
    description: "Up to 20 accessible GitHub repositories for the configured owner or token.",
    restEndpoint: "/api/v1/github/repositories?page=1&perPage=20",
  },
  {
    id: "github-workflows",
    uri: "github://workflows",
    title: "GitHub Actions Workflows",
    category: "github",
    description: "Recent workflow runs across up to 3 accessible repositories (max 5 runs per repo).",
    restEndpoint: "/api/v1/github/repositories?page=1&perPage=3 → .../workflows?page=1&perPage=5",
    restStrategy: "github-workflows-aggregate",
  },
  {
    id: "audit-recent",
    uri: "audit://recent",
    title: "Recent Audit Events",
    category: "status",
    description: "Up to 25 recent redacted audit records alongside the permission policy summary.",
    restEndpoint: "/api/v1/audit/events?limit=25",
  },
];

export const MCP_PROMPTS: readonly McpPromptDefinition[] = [
  {
    name: "investigate_incident",
    title: "Investigate Incident",
    category: "logs",
    description:
      "Structured, read-only incident investigation across host metrics, containers, health checks, logs, and CI/CD activity.",
    args: [
      { name: "symptom", required: true, description: "Observed incident symptom or alert description", placeholder: "e.g., API returning 503 timeouts" },
      { name: "service", required: false, description: "Impacted service or container name", placeholder: "e.g., payments-api" },
      { name: "timeRange", required: false, description: "Investigation window", placeholder: "e.g., last 30 minutes" },
    ],
  },
  {
    name: "analyze_system_health",
    title: "Analyze System Health",
    category: "system",
    description:
      "Evaluates host CPU, memory, disk, OS uptime, and process usage using read-only system monitoring tools.",
    args: [
      { name: "focusArea", required: false, description: "Host subsystem to focus on", options: ["all", "cpu", "memory", "disk", "processes"] },
      { name: "thresholdNote", required: false, description: "Target SLO or threshold context", placeholder: "e.g., Keep CPU below 75%" },
    ],
  },
  {
    name: "debug_container",
    title: "Debug Docker Container",
    category: "docker",
    description:
      "Troubleshooting workflow for a specific Docker container using inspection, stats, and bounded logs.",
    args: [
      { name: "containerId", required: true, description: "Target Docker container ID or name", placeholder: "e.g., web-app" },
      { name: "symptom", required: false, description: "Observed container problem", placeholder: "e.g., Crash loop after startup" },
      { name: "logTail", required: false, description: "Number of recent log lines (1–1000)", placeholder: "100" },
    ],
  },
  {
    name: "analyze_ci_failure",
    title: "Analyze CI/CD Failure",
    category: "github",
    description:
      "Investigation of GitHub Actions workflow failures, failed steps, redacted job logs, and recent commits.",
    args: [
      { name: "repo", required: true, description: "GitHub repository name", placeholder: "e.g., devops-mcp" },
      { name: "owner", required: false, description: "GitHub owner or organization", placeholder: "e.g., acme" },
      { name: "runId", required: false, description: "Specific numeric workflow run ID", placeholder: "e.g., 123456789" },
    ],
  },
  {
    name: "summarize_logs",
    title: "Summarize Logs",
    category: "logs",
    description:
      "Concise summarization of centralized log entries, repeated errors, spikes, and source distribution.",
    args: [
      { name: "source", required: false, description: "Logical source alias (e.g., docker:api)", placeholder: "docker:api" },
      { name: "severity", required: false, description: "Severity filter", options: ["DEBUG", "INFO", "WARN", "ERROR", "FATAL"] },
      { name: "timeRange", required: false, description: "Time window to summarize", placeholder: "e.g., last 1 hour" },
    ],
  },
  {
    name: "generate_incident_report",
    title: "Generate Incident Report",
    category: "status",
    description:
      "Drafts an evidence-backed post-incident report strictly grounded in verified read-only MCP evidence.",
    args: [
      { name: "incidentTitle", required: true, description: "Short title for the incident report", placeholder: "e.g., Checkout latency spike" },
      { name: "severity", required: false, description: "Incident severity level", options: ["SEV1", "SEV2", "SEV3", "SEV4"] },
      { name: "affectedServices", required: false, description: "Comma-separated impacted services", placeholder: "e.g., api, worker" },
      { name: "timeWindow", required: false, description: "Incident start/end window", placeholder: "e.g., 10:00–10:45 UTC" },
    ],
  },
];

export const SUGGESTED_PROMPTS: readonly SuggestedPromptItem[] = [
  { category: "Infrastructure", text: "Summarize current system health and highlight any CPU, memory, or disk pressure." },
  { category: "Docker", text: "List running and stopped Docker containers and highlight exited or restarting ones." },
  { category: "Logs", text: "Investigate recent ERROR and FATAL logs and identify recurring error patterns." },
  { category: "Service Health", text: "Are any monitored HTTP/HTTPS services degraded or unhealthy?" },
  { category: "GitHub & CI/CD", text: "Summarize recent failed GitHub Actions workflow runs and their failed steps." },
  { category: "Infrastructure", text: "Check recent security audit events and confirm read-only policy enforcement." },
];
