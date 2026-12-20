# DevOps MCP

[![CI](https://github.com/aarnav1503/DevOps-MCP/actions/workflows/ci.yml/badge.svg)](https://github.com/aarnav1503/DevOps-MCP/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**Read-only infrastructure observability platform pairing an official MCP TypeScript SDK v2 server with a Fastify REST API and a React monitoring dashboard.**

DevOps MCP exposes host system metrics, Docker containers, centralized logs, SSRF-protected HTTP/HTTPS service health checks, GitHub Actions CI/CD activity, and security audit trails through a single shared service layer—accessible both by MCP-compatible AI clients and a web dashboard.

---

## Overview

Modern infrastructure debugging often spans terminal commands, container inspectors, log files, uptime checks, CI dashboards, and security audits. DevOps MCP unifies those read-only signals behind one typed, permission-gated backend and exposes them through two first-class interfaces:

1. **Model Context Protocol (MCP) Server** (`STDIO` and `Streamable HTTP`) — 24 read-only tools, 7 JSON resources, and 6 evidence-grounded investigation prompts built with the official MCP TypeScript SDK v2.
2. **REST API + React Dashboard** — Fastify v5 read-only API (`/api/v1/*`) paired with a lazy-loaded, 9-section React 18 observability interface.

> **Read-only by design:** No shell execution, no Docker/GitHub mutations, and no embedded LLM calls exist in the backend. Mutations remain disabled by default (`ENABLE_MUTATIONS=false`).

---

## Problem Statement & Motivation

Giving AI assistants unrestricted shell access or raw cloud tokens creates unacceptable security risk. DevOps MCP solves this by:

- Replacing arbitrary shell execution with **strictly validated, read-only Zod-typed operations**.
- Enforcing **centralized authorization (`PermissionService`)** and **secret-redacting audit logging (`AuditService`)** across both MCP and REST interfaces.
- Applying **SSRF and DNS rebinding defenses** on service health probes, path-traversal guards on host log files, and field-level redaction on container inspection, logs, and GitHub payloads.
- Separating **infrastructure data collection** (MCP server + REST API) from **AI orchestration** (external MCP client), so the system stays honest about unavailable integrations instead of fabricating metrics or chat responses.

---

## Key Features

### Backend (`src/`)
- **Official MCP TypeScript SDK v2** (`@modelcontextprotocol/server`, `@modelcontextprotocol/fastify`, `@modelcontextprotocol/node`) supporting `STDIO` and `Streamable HTTP` transports.
- **24 read-only MCP tools**, **7 sanitized MCP resources** (`32 KiB` cap), and **6 structured investigation prompts**.
- **Shared domain service layer:** `SystemService`, `DockerService`, `LogsService`, `HealthService`, and `GitHubService` reused identically by MCP and Fastify REST routes (zero duplicated business logic).
- **Fastify v5 REST API** under `/api/v1/*` with consistent response envelopes, request IDs, CORS allowlisting, per-IP rate limiting, security headers, and optional Bearer token auth.
- **System monitoring:** CPU, memory, disk/filesystem metrics, host OS info (`node:os` fallback on Windows timeouts), and paginated process list (CLI arguments omitted).
- **Docker integration:** Container listing, redacted inspection, bounded stdout/stderr logs, and single-shot stats over Windows named pipe or Linux Unix socket.
- **Logs & incident signals:** Plain-text search across allowlisted host log files and Docker logs, secret redaction, repeated-error fingerprinting, spike detection, and cross-source event correlation.
- **Service health checks:** Configured HTTP/HTTPS probes with SSRF/DNS-rebinding protection, pinned sockets, redirect validation, latency degradation thresholds, and failure tracking.
- **GitHub & CI/CD integration:** Read-only `@octokit/rest` client for repositories, commits, pull requests, workflow runs, job details/failed steps, and bounded redacted job logs.
- **Security & audit:** Fail-closed policy interceptor, constant-time confirmation gate helper (prepared for future controlled mutations), structured stderr logging, bounded in-memory TTL audit ring, and optional capped JSONL persistence.

### Frontend (`devops-mcp-frontend/`)
- **9 lazy-loaded sections:** Overview, System Monitoring, Docker, Logs Explorer, Service Health, GitHub & CI/CD, Security & Audit, AI Assistant, and Settings.
- **Code-split production build:** `96.96 kB` (`26.28 kB` gzip) initial entry chunk with zero >500 kB chunk warnings and isolated vendor bundles (`vendor-react`, `vendor-query`, `vendor-charts`, `vendor-icons`).
- **Honest integration states:** Clearly distinguishes backend reachability from unavailable Docker Engine (`503`), unconfigured `GITHUB_TOKEN` (`503`), empty health configs, partial log sources, and unconfigured server-side AI orchestration.
- **Runtime Settings:** Validated API base URL override with live `/api/v1/health` connection test, persisted default auto-refresh preference, and read-only diagnostics.
- **Zero unsafe rendering or mutations:** Strictly `GET`-only requests, plain-text rendering for untrusted logs/errors/metadata, and zero token inputs or credential storage in browser storage.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Backend Runtime** | Node.js `>=22.12.0` (verified on `v24.13.1`), TypeScript `7.x` (ESM), `tsx` |
| **MCP Protocol** | `@modelcontextprotocol/server` v2, `@modelcontextprotocol/fastify` v2, `@modelcontextprotocol/node` v2 |
| **HTTP API** | Fastify v5, Zod v4, Pino v10, `dotenv` |
| **Integrations** | `systeminformation` v6, `dockerode` v5, `@octokit/rest` v22 |
| **Backend Testing** | Vitest v5 (`19` test files, `143` passing tests) |
| **Frontend** | React 18, TypeScript `5.6`, Vite 5, Tailwind CSS 3.4, React Router 6, TanStack Query 5, Recharts 2, Lucide React, Zod 3 |

---

## Architecture

```mermaid
flowchart LR
    Browser["Web Browser"] --> FE["React 18 + Vite Dashboard<br/>(9 Lazy-Loaded Sections)"]
    FE -->|"GET /api/v1/* + CORS"| API["Fastify REST API (:3000)"]
    AI["MCP-Compatible AI Client"] -->|"STDIO or HTTP (:3001/mcp)"| MCP["MCP Server (SDK v2)"]
    API --> Sec["PermissionService + AuditService"]
    MCP --> Sec
    API --> Svc["Shared Service Layer<br/>(System · Docker · Logs · Health · GitHub)"]
    MCP --> Svc
```

See the full component diagram and design principles in [docs/architecture.md](docs/architecture.md).

---

## Screenshots

Captured directly from the locally running application (`1440×1000` desktop viewport). Integrations requiring external credentials or daemons reflect their honest local states (Docker unavailable, GitHub token unset, AI orchestration not configured). See [docs/screenshots/README.md](docs/screenshots/README.md) for details and optional additional captures.

### Infrastructure & System Monitoring

| Overview Dashboard | System Monitoring |
| --- | --- |
| ![Overview Dashboard](docs/screenshots/overview.png) | ![System Monitoring](docs/screenshots/system-monitoring.png) |

### Containers & Logs

| Docker Explorer | Logs Explorer |
| --- | --- |
| ![Docker Explorer](docs/screenshots/docker.png) | ![Logs Explorer](docs/screenshots/logs-explorer.png) |

### Service Health & CI/CD

| Service Health | GitHub & CI/CD |
| --- | --- |
| ![Service Health](docs/screenshots/service-health.png) | ![GitHub & CI/CD](docs/screenshots/github-cicd.png) |

### Security, AI Assistant & Settings

| Security & Audit | AI Assistant |
| --- | --- |
| ![Security & Audit](docs/screenshots/security-audit.png) | ![AI Assistant](docs/screenshots/ai-assistant.png) |

<p align="center">
  <strong>Settings</strong><br />
  <img src="docs/screenshots/settings.png" alt="Settings" width="600" />
</p>

---

## Quick Start

For full setup, Windows PowerShell examples, and troubleshooting, see [docs/setup.md](docs/setup.md).

### 1. Backend

```bash
npm install
cp .env.example .env
npm run build
npm run start:api
```

For local frontend access, set in `.env`:

```dotenv
API_CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
```

To run **both** MCP Streamable HTTP (`:3001/mcp`) and the Fastify REST API (`:3000`) sharing services and audit state:

```bash
node dist/index.js --transport http --mode both
```

### 2. Frontend

```bash
cd devops-mcp-frontend
npm install
cp .env.example .env.local
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/` in your browser.

---

## Environment Configuration

All backend environment variables are strictly validated with Zod in [src/config/env.ts](src/config/env.ts) (never logging raw secret values on validation error). Copy `.env.example` to `.env` to customize:

| Category | Key Variables | Default |
| --- | --- | --- |
| Core | `NODE_ENV`, `LOG_LEVEL`, `MCP_TRANSPORT` | `development`, `info`, `stdio` |
| MCP HTTP | `MCP_HTTP_HOST`, `MCP_HTTP_PORT`, `MCP_HTTP_PATH`, `MCP_HTTP_API_KEY` | `127.0.0.1`, `3001`, `/mcp`, unset |
| REST API | `API_HOST`, `API_PORT`, `API_ENABLED`, `API_KEY`, `API_CORS_ORIGINS`, `API_RATE_LIMIT_PER_MIN` | `127.0.0.1`, `3000`, `false`, unset, unset, `120` |
| Docker | `DOCKER_HOST`, `DOCKER_SOCKET_PATH`, `DOCKER_TIMEOUT_MS` | OS default, `10000` |
| Logs | `LOG_ALLOWED_DIRS`, `LOG_ALLOWED_FILES`, `LOG_INCLUDE_DOCKER`, `LOG_MAX_FILE_BYTES` | unset, unset, `true`, `1048576` |
| Health | `HEALTH_SERVICES_JSON`, `HEALTH_ALLOWED_PORTS`, `HEALTH_ALLOW_PRIVATE_TARGETS`, `HEALTH_TIMEOUT_MS` | `[]`, `80,443`, `false`, `5000` |
| GitHub | `GITHUB_TOKEN`, `GITHUB_OWNER`, `GITHUB_ALLOWED_OWNERS`, `GITHUB_ALLOW_UNAUTHENTICATED` | unset, unset, unset, `true` |
| Security & Audit | `ENABLE_MUTATIONS`, `SECURITY_ALLOWED_CATEGORIES`, `SECURITY_ALLOWED_TOOLS`, `SECURITY_DENIED_TOOLS`, `AUDIT_ENABLED`, `AUDIT_MAX_RECORDS`, `AUDIT_RETENTION_HOURS`, `AUDIT_LOG_FILE` | `false`, all, unset, unset, `true`, `500`, `24`, unset |

Frontend config (`devops-mcp-frontend/.env.example`):

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:3000` | Build-time default backend REST API URL (overridable at runtime in `/settings`) |

---

## MCP Integration

See [docs/mcp-integration.md](docs/mcp-integration.md) for full client config examples and tables of all **24 tools**, **7 resources**, and **6 prompts**.

Quick STDIO client config:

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

---

## REST API Overview

All `/api/v1/*` resource routes are strictly read-only (`GET`) and return `{ ok: true, data, meta: { requestId, timestamp } }` (or `{ ok: false, error: { code, message }, meta }`). `/health` and `/api/v1/health` return raw JSON for liveness probes.

| Group | Endpoints |
| --- | --- |
| Liveness | `GET /health`, `GET /api/v1/health` |
| Dashboard | `GET /api/v1/dashboard/overview` |
| System | `GET /api/v1/system/{metrics,cpu,memory,disk,info,processes}` |
| Docker | `GET /api/v1/docker/containers`, `/containers/:id`, `/containers/:id/{logs,stats}` |
| Logs | `GET /api/v1/logs/{search,errors,summary}` |
| Health | `GET /api/v1/health/{services,services/:service,summary}` |
| GitHub | `GET /api/v1/github/repositories`, `/:owner/:repo`, `/:owner/:repo/{commits,pulls,workflows}`, `/workflows/:runId`, `/workflows/:runId/logs` |
| Audit | `GET /api/v1/audit/{events,policy}` |

---

## Security & Read-Only Design

- **Read-only by default:** Every MCP tool is registered as `read`; `ENABLE_MUTATIONS` defaults to `false`.
- **Fail-closed authorization:** Unknown tools/resources/prompts are denied by `PermissionService`; `deniedTools` takes precedence over allow rules.
- **No arbitrary shell or filesystem access:** Host log reading uses explicit allowlists (`LOG_ALLOWED_DIRS`, `LOG_ALLOWED_FILES`) and blocks escaping symlinks.
- **SSRF & DNS rebinding protection:** Health checks only target configured services, block private/loopback/metadata IPs by default, pin resolved IPs, and validate redirects.
- **Secret redaction:** Applied across logs, container inspection, GitHub commits/workflow logs, audit arguments, and Pino stderr output.
- **HTTP hardening:** Non-loopback bindings require an API key by default, constant-time Bearer token comparison, security headers (`nosniff`, `DENY`, `no-referrer`, `no-store`), CORS disabled by default, and per-IP rate limiting.

---

## Scripts

### Backend (Repository Root)
| Command | Purpose |
| --- | --- |
| `npm run dev:stdio` / `dev:http` / `dev:api` | Start individual modes in watch mode |
| `npm run build` | Compile TypeScript into `dist/` |
| `npm run start:stdio` / `start:http` / `start:api` | Run compiled backend modes |
| `npm run typecheck` | Type-check without emitting |
| `npm test` | Run Vitest unit and integration tests |

### Frontend (`devops-mcp-frontend/`)
| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite dev server (`:5173`) |
| `npm run typecheck` | Run `tsc -b --noEmit` |
| `npm run build` | Build code-split production bundle into `dist/` |
| `npm run preview` | Preview built frontend locally |

---

## Current Limitations

- **No in-backend AI orchestration:** Natural-language chat requires connecting an external MCP client or adding a server-side LLM orchestration endpoint.
- **No historical time-series storage:** System metrics, health latency, and audit history are point-in-time / bounded in-memory (`AUDIT_MAX_RECORDS`, resets on restart; optional JSONL stops appending at `AUDIT_MAX_FILE_BYTES` without auto-rotation).
- **Process-local rate limiting:** Per-IP rate limits are not shared across horizontally scaled instances.
- **Unexposed security metadata on REST API:** Bearer auth status, JSONL persistence state, individual allow/deny tool lists, and principal identity are not returned by `/api/v1/audit/policy`.
- **No frontend automated test suite:** Backend has 19 Vitest suites (`143` tests); `devops-mcp-frontend/` currently relies on TypeScript checking and Vite production builds.
- **Optional integrations require local configuration:** Docker, GitHub Actions, service health checks, and host log search require their respective daemon or environment configuration (`GITHUB_TOKEN`, `HEALTH_SERVICES_JSON`, `LOG_ALLOWED_DIRS`/`LOG_ALLOWED_FILES`).

---

## Future Enhancements

- Optional server-side AI orchestration endpoint (e.g., `POST /api/v1/assistant/messages`) with SSE tool-execution streaming reusing `PermissionService` and `AuditService`.
- Persistent PostgreSQL storage for historical metrics, health-check latency time series, and durable audit trails.
- Frontend automated test suite (Vitest + React Testing Library / Playwright).
- Human-in-the-loop controlled mutations leveraging the existing `confirmation.ts` gate.
- Multi-instance Redis-backed rate limiting and log rotation for audit JSONL persistence.

---

## Documentation

- [docs/architecture.md](docs/architecture.md) — Mermaid system diagram and design principles
- [docs/setup.md](docs/setup.md) — Step-by-step setup and troubleshooting
- [docs/mcp-integration.md](docs/mcp-integration.md) — Complete MCP tools, resources, prompts, and client setup
- [docs/screenshots/README.md](docs/screenshots/README.md) — Captured screenshot inventory and optional additional captures
- [CHANGELOG.md](CHANGELOG.md) — Release history (`v1.0.0`)
- [docs/releases/v1.0.0.md](docs/releases/v1.0.0.md) — `v1.0.0` release notes

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
