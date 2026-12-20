# DevOps MCP — MCP Integration Guide

DevOps MCP implements the **official Model Context Protocol (MCP) TypeScript SDK v2** (`@modelcontextprotocol/server`, `@modelcontextprotocol/fastify`, `@modelcontextprotocol/node`).

> **Important architectural note:** DevOps MCP is an **MCP server**, not an embedded LLM or chat API. It exposes **24 read-only tools**, **7 read-only resources**, and **6 investigation prompts**. No in-backend AI orchestration endpoint exists—connect an MCP-compatible AI host (Claude Desktop, Cursor, or any SDK v2 client) to perform natural-language investigations.

---

## 1. Available Transports

### STDIO Transport (Default)
Best for local desktop AI clients that spawn the MCP server as a child process.

```bash
npm run build
npm run start:stdio
# or watch mode:
npm run dev:stdio
```

- **stdout** carries MCP protocol messages strictly.
- **stderr** (fd 2) receives all structured JSON logs (Pino).

### Streamable HTTP Transport
Best for local/networked MCP clients connecting over HTTP.

```bash
npm run build
npm run start:http
# or with the Fastify REST API sharing services:
node dist/index.js --transport http --mode both
```

- **MCP endpoint:** `http://127.0.0.1:3001/mcp`
- **Liveness probe:** `http://127.0.0.1:3001/health`
- Automatic `Host` (DNS rebinding) and `Origin` validation applies when bound to loopback.
- Set `MCP_HTTP_API_KEY` to require `Authorization: Bearer <token>` on `MCP_HTTP_PATH`.

---

## 2. Connecting an MCP Client

### STDIO Configuration Example

```json
{
  "mcpServers": {
    "devops-mcp": {
      "command": "node",
      "args": ["dist/index.js", "--transport", "stdio"],
      "env": {
        "LOG_LEVEL": "info",
        "ENABLE_MUTATIONS": "false"
      }
    }
  }
}
```

### Environment Variables for Integrations
- `ENABLE_MUTATIONS=false` (default read-only enforcement)
- `SECURITY_ALLOWED_CATEGORIES`, `SECURITY_ALLOWED_TOOLS`, `SECURITY_DENIED_TOOLS`
- `AUDIT_ENABLED=true`, `AUDIT_MAX_RECORDS=500`, `AUDIT_RETENTION_HOURS=24`, optional `AUDIT_LOG_FILE`
- `DOCKER_HOST` / `DOCKER_SOCKET_PATH`
- `LOG_ALLOWED_DIRS` / `LOG_ALLOWED_FILES` / `LOG_INCLUDE_DOCKER`
- `HEALTH_SERVICES_JSON` / `HEALTH_ALLOW_PRIVATE_TARGETS=false`
- `GITHUB_TOKEN` / `GITHUB_OWNER` / `GITHUB_ALLOWED_OWNERS`

---

## 3. Registered Read-Only Tools (24)

Every tool has `readOnlyHint: true` and `destructiveHint: false`, is gated by `PermissionService`, and is recorded by `AuditService`.

| Category | Tool | Operation | Purpose |
| --- | --- | --- | --- |
| `status` | `get_server_status` | `server.status` | Server metadata, version, transport, uptime, safe flags |
| `system` | `get_system_metrics` | `system.metrics` | Combined CPU, memory, disk, and OS snapshot |
| `system` | `get_cpu_info` | `system.cpu` | CPU usage, cores, manufacturer, model, speed |
| `system` | `get_memory_info` | `system.memory` | Total, used, available RAM and usage percentage |
| `system` | `get_disk_info` | `system.disk` | Filesystem disk capacity, used/available, totals |
| `system` | `get_system_info` | `system.info` | OS, hostname, platform, architecture, uptime, timezone |
| `system` | `list_processes` | `system.processes` | Paginated running process list (CLI args omitted) |
| `docker` | `list_containers` | `docker.list` | List containers with state/name filters & pagination |
| `docker` | `inspect_container` | `docker.inspect` | Container state, network, mounts, redacted config |
| `docker` | `get_container_logs` | `docker.logs` | Bounded, demuxed stdout/stderr container logs |
| `docker` | `get_container_stats` | `docker.stats` | Single-shot CPU, memory, network, block I/O, PIDs |
| `logs` | `search_logs` | `logs.search` | Plain-text search across redacted file & Docker logs |
| `logs` | `get_recent_errors` | `logs.errors` | Recent `ERROR`/`FATAL` logs, groups, spikes, correlations |
| `logs` | `get_log_summary` | `logs.summary` | Severity counts, top error groups, source distribution |
| `health` | `check_service_health` | `health.check` | SSRF-protected check on a configured service name |
| `health` | `list_monitored_services` | `health.list` | Configured service aliases, enabled flags, latest state |
| `health` | `get_service_health_summary` | `health.summary` | Aggregate health counts and recent failures |
| `github` | `list_repositories` | `github.repos.list` | Accessible GitHub repositories with pagination |
| `github` | `get_repository_details` | `github.repos.get` | Repository stars, forks, issues, branch, timestamps |
| `github` | `list_commits` | `github.commits.list` | Recent commits with redacted, truncated messages |
| `github` | `list_pull_requests` | `github.prs.list` | Open, closed, or all pull requests |
| `github` | `get_workflow_runs` | `github.workflows.list` | GitHub Actions workflow runs with filters |
| `github` | `get_workflow_details` | `github.workflows.get` | Workflow run metadata, jobs, and failed steps |
| `github` | `get_workflow_logs` | `github.workflows.logs` | Bounded, redacted failed workflow job logs |

---

## 4. Registered Read-Only Resources (7)

All resources return sanitized JSON capped at `32 KiB` and degrade gracefully with `{ available: false, reason, timestamp }` when backing services are unavailable.

| URI | Description |
| --- | --- |
| `system://overview` | Host CPU, memory, disk, and OS metrics snapshot |
| `docker://containers` | Summary of up to 25 running and stopped Docker containers |
| `health://services` | Configured service aliases, states, summary, and recent failures |
| `logs://recent-errors` | Recent redacted `ERROR`/`FATAL` logs, grouped patterns, spikes, and correlations |
| `github://repositories` | Up to 20 accessible GitHub repositories |
| `github://workflows` | Recent workflow runs across up to 3 accessible repositories (max 5 runs/repo) |
| `audit://recent` | Up to 25 recent redacted audit records plus non-secret permission policy summary |

---

## 5. Registered Investigation Prompts (6)

All prompts instruct the connected AI client to perform read-only investigation, gather concrete evidence first, and explicitly separate **Confirmed Facts** from **Hypotheses**.

| Prompt | Required Args | Optional Args |
| --- | --- | --- |
| `investigate_incident` | `symptom` | `service`, `timeRange` |
| `analyze_system_health` | — | `focusArea`, `thresholdNote` |
| `debug_container` | `containerId` | `symptom`, `logTail` |
| `analyze_ci_failure` | `repo` | `owner`, `runId` |
| `summarize_logs` | — | `source`, `severity`, `timeRange` |
| `generate_incident_report` | `incidentTitle` | `severity`, `affectedServices`, `timeWindow` |

---

## 6. Example Read-Only Investigation Workflows

1. **High CPU/memory triage:** Read `system://overview` → call `list_processes` (`sortBy: "cpu"`) → verify top consumers without proposing destructive kills.
2. **Service outage diagnosis:** Call `get_service_health_summary` → run `check_service_health` on the failing alias → inspect `logs://recent-errors` and `search_logs` for correlated spikes.
3. **Container troubleshooting:** Read `docker://containers` → use prompt `debug_container` with `containerId` to inspect state, stats, and bounded logs (environment variables and host mount paths remain redacted).
4. **CI/CD failure review:** Use prompt `analyze_ci_failure` with `repo` (and optional `owner`/`runId`) → inspect failed steps, redacted job logs, and recent commits.
