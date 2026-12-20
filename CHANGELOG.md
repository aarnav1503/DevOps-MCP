# Changelog

All notable changes to **DevOps MCP** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] — 2026-12-20

First official release of DevOps MCP: a read-only infrastructure observability backend using the official MCP TypeScript SDK v2, a shared Fastify REST API, and a React 18 monitoring dashboard.

### Added
- **Official MCP TypeScript SDK v2 integration** (`@modelcontextprotocol/server`, `@modelcontextprotocol/fastify`, `@modelcontextprotocol/node`) supporting both `STDIO` and `Streamable HTTP` transports, with structured JSON logs written strictly to stderr.
- **24 read-only MCP tools** across `status` (1), `system` (6), `docker` (4), `logs` (3), `health` (3), and `github` (7).
- **7 read-only MCP resources** (`system://overview`, `docker://containers`, `health://services`, `logs://recent-errors`, `github://repositories`, `github://workflows`, `audit://recent`), capped at `32 KiB` and secret-redacted.
- **6 structured investigation prompts** (`investigate_incident`, `analyze_system_health`, `debug_container`, `analyze_ci_failure`, `summarize_logs`, `generate_incident_report`).
- **Fastify v5 REST API** under `/api/v1/*` reusing the shared domain service layer (`GET`-only endpoints, consistent response envelopes, request IDs, CORS allowlisting, optional Bearer auth, and aggregated `/api/v1/dashboard/overview`).
- **React 18 monitoring dashboard** (`devops-mcp-frontend/`) with 9 lazy-loaded, code-split sections: Overview, System Monitoring, Docker, Logs Explorer, Service Health, GitHub & CI/CD, Security & Audit, AI Assistant, and Settings.
- **System metrics monitoring** via `systeminformation` with `node:os` fallback for OS info/uptime, TTL caching, and paginated process listing (CLI arguments omitted).
- **Docker container exploration** via `dockerode` supporting Windows named pipe and Linux Unix socket, redacted inspection, bounded stdout/stderr logs, and single-shot stats.
- **Log search and analysis** across allowlisted host log files and Docker container logs with severity classification, error fingerprinting, spike detection, and cross-source event correlation.
- **HTTP/HTTPS service health checks** for configured endpoints with latency degradation thresholds, consecutive failure tracking, and recent failure history.
- **GitHub repositories and Actions monitoring** via read-only `@octokit/rest` client (repositories, commits, pull requests, workflow runs, job details, failed steps, and bounded redacted job logs).
- **Security and audit interface** displaying the live read-only `PermissionService` policy, Authentication vs Authorization separation, category permissions, activity breakdown, and redacted audit event explorer.
- **Configurable API connection and refresh settings** in `/settings` (validated runtime API base URL override, live `/api/v1/health` connection test, persisted default auto-refresh interval).
- **GitHub Actions CI workflow** (`.github/workflows/ci.yml`) with separate Node.js 24 backend and frontend verification jobs.
- **Documentation & portfolio assets** (`README.md`, `docs/architecture.md`, `docs/setup.md`, `docs/mcp-integration.md`, 9 privacy-masked screenshots under `docs/screenshots/`, social preview asset, and MIT `LICENSE`).

### Security
- **Read-only infrastructure operations:** All 24 MCP tools and all `/api/v1/*` endpoints are strictly read-only (`ENABLE_MUTATIONS=false` by default; no arbitrary shell execution).
- **Permission and audit services:** Fail-closed centralized authorization (`PermissionService`), constant-time confirmation gate helper (`confirmation.ts`) prepared for future controlled mutations, and bounded secret-redacting audit logging (`AuditService`).
- **HTTP security protections:** Non-loopback bindings require API key authentication by default, constant-time Bearer token checks, security headers (`nosniff`, `DENY`, `no-referrer`, `no-store`), no wildcard CORS default, and Host/Origin checks on loopback MCP HTTP.
- **SSRF & DNS rebinding protection:** Health checks reject arbitrary URLs, block private/loopback/metadata IP ranges by default, pin resolved IPs to sockets, and validate redirect hops.
- **Secret redaction:** Redacts tokens, passwords, Bearer/Basic headers, API keys, URL credentials, and PEM private keys across logs, container inspection, GitHub payloads, audit args, and Pino output.
- **Request validation and rate limiting:** Strict Zod validation on environment variables, MCP tool inputs, and REST query/path params; fixed-window per-IP rate limiting.

### Known Limitations
- **No built-in dashboard LLM orchestration:** Natural-language AI investigations require an external MCP-compatible client (`STDIO` or `Streamable HTTP`) or adding a server-side orchestration endpoint.
- **No frontend automated test suite:** Backend includes 19 Vitest suites (`143` tests); the frontend relies on TypeScript checking and Vite production builds.
- **Optional integrations require configuration:** Docker Engine, `GITHUB_TOKEN`, `HEALTH_SERVICES_JSON`, and `LOG_ALLOWED_DIRS`/`LOG_ALLOWED_FILES` are required for populated views in those respective modules.
- **Audit persistence & rate-limiting scope:** In-memory audit history is bounded (`AUDIT_MAX_RECORDS`, resets on restart); optional JSONL logging stops appending at `AUDIT_MAX_FILE_BYTES` without auto-rotation; per-IP rate limiting is process-local.
- **No historical time-series storage:** System metrics, health latency, and overview charts reflect point-in-time snapshots only.
- **Unexposed security metadata on REST API:** Bearer auth status, JSONL persistence state, individual allow/deny tool lists, and principal identity are not returned by `/api/v1/audit/policy`.
