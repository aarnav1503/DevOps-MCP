# DevOps MCP — Architecture

This document reflects the actual implementation across the backend (`src/`) and frontend (`devops-mcp-frontend/`).

## High-Level System Architecture

```mermaid
flowchart LR
    subgraph Clients["Clients"]
        Browser["Web Browser"]
        McpClient["MCP-Compatible AI Client<br/>(Claude Desktop, Cursor, etc.)"]
    end

    subgraph Frontend["React 18 + Vite Frontend (devops-mcp-frontend/)"]
        Shell["Application Shell<br/>(Sidebar, Header, Router)"]
        Pages["9 Lazy-Loaded Sections<br/>Overview · System · Docker · Logs<br/>Health · GitHub · Audit · Assistant · Settings"]
        ApiClient["Shared apiGet Client<br/>+ TanStack Query"]
        Shell --> Pages --> ApiClient
    end

    subgraph Backend["Node.js + TypeScript Backend (src/)"]
        subgraph Transports["Entry & Transports (src/index.ts)"]
            RestApi["Fastify REST API (:3000)<br/>src/api/server.ts<br/>Read-only GET /api/v1/*"]
            McpServer["MCP Server (SDK v2)<br/>src/mcp/server.ts<br/>STDIO or Streamable HTTP (:3001/mcp)"]
        end

        subgraph McpSurface["MCP Protocol Surface"]
            Tools["24 Read-Only Tools<br/>src/mcp/tools/"]
            Resources["7 Read-Only Resources<br/>src/mcp/resources/"]
            Prompts["6 Investigation Prompts<br/>src/mcp/prompts/"]
        end

        subgraph Security["Security & Observability Layer"]
            Perms["PermissionService<br/>src/security/permissions.ts"]
            Audit["AuditService<br/>src/security/audit.ts"]
            Confirm["Confirmation Helper<br/>src/security/confirmation.ts"]
            HttpSec["HTTP Hardening<br/>src/security/validation.ts"]
        end

        subgraph Services["Shared Domain Service Layer (src/services/)"]
            SysSvc["SystemService"]
            DockerSvc["DockerService"]
            LogsSvc["LogsService"]
            HealthSvc["HealthService"]
            GitHubSvc["GitHubService"]
        end
    end

    subgraph Targets["External & Host Targets"]
        HostOS["Host OS / Processes<br/>(systeminformation + node:os)"]
        DockerDaemon["Docker Engine API<br/>(named pipe / Unix socket)"]
        LogFiles["Allowlisted Host Log Files<br/>(LOG_ALLOWED_DIRS/FILES)"]
        Endpoints["Configured HTTP/HTTPS Services<br/>(SSRF-protected)"]
        GitHubApi["GitHub REST API<br/>(@octokit/rest)"]
        AuditStore["stderr + In-Memory TTL Ring<br/>+ Optional JSONL File"]
    end

    Browser --> Shell
    ApiClient -->|"HTTP GET + CORS"| RestApi
    McpClient -->|"STDIO or Streamable HTTP"| McpServer

    McpServer --> Tools
    McpServer --> Resources
    McpServer --> Prompts

    RestApi --> HttpSec
    McpServer --> HttpSec

    RestApi --> Perms
    RestApi --> Audit
    McpServer --> Perms
    McpServer --> Audit
    Audit --> AuditStore

    RestApi --> Services
    Tools --> Services
    Resources --> Services

    SysSvc --> HostOS
    DockerSvc --> DockerDaemon
    LogsSvc --> LogFiles
    LogsSvc --> DockerSvc
    HealthSvc --> Endpoints
    GitHubSvc --> GitHubApi
```

## Key Architectural Principles

### 1. Shared Service Layer (Zero Duplicated Business Logic)
Both the MCP server (`src/mcp/`) and the Fastify REST API (`src/api/`) call the exact same service instances constructed once in `src/index.ts`. When run with `--transport http --mode both`, both interfaces share TTL caches, health-check state, `PermissionService`, and `AuditService` inside a single process.

### 2. Separation of MCP and AI Orchestration
- The MCP server exposes **tools**, **resources**, and **prompts**—it does **not** embed an LLM or provide a chat endpoint.
- Natural-language reasoning happens in an external MCP-compatible AI client (via STDIO or Streamable HTTP).
- The frontend **AI Assistant** page accurately reflects this boundary (`not_configured` mode) and provides a read-only catalogue, validated prompt payload builder, and REST-backed resource snapshot inspector without fabricating AI responses.

### 3. Defense-in-Depth Read-Only Security
- **Centralized authorization (`PermissionService`):** Every MCP tool call, resource read, prompt fetch, and REST operation passes through a fail-closed policy registry. All 24 tools are `read`-mode; `ENABLE_MUTATIONS` defaults to `false`.
- **Confirmation gate (`confirmation.ts`):** Constant-time token verification prepared for future controlled mutations; no mutations are currently exposed.
- **Audit logging (`AuditService`):** Captures timestamp, tool/operation, category, mode, logical target, outcome (`success` / `denied` / `error`), duration, request/session IDs, transport, error code, and deeply redacted `args`.
- **SSRF & DNS rebinding mitigation (`HealthService`):** Rejects arbitrary user URLs, blocks private/loopback/metadata IP ranges by default, pins resolved IPs directly to sockets, and validates every redirect hop.
- **Secret redaction (`LogsService`, `AuditService`, `logger.ts`):** Redacts tokens, API keys, passwords, Bearer/Basic headers, URL credentials, and PEM private keys before data leaves the backend.
- **Clean STDIO:** All structured Pino logs go strictly to **stderr** (fd 2), leaving **stdout** clean for MCP JSON-RPC frames.

### 4. Backend Runtime Modes

| Mode | Command | Servers Started |
| --- | --- | --- |
| `mcp` (STDIO, default) | `npm run start:stdio` | MCP over stdin/stdout |
| `mcp` (HTTP) | `npm run start:http` | MCP Streamable HTTP on `127.0.0.1:3001/mcp` |
| `api` | `npm run start:api` | Fastify REST API on `127.0.0.1:3000` |
| `both` | `node dist/index.js --transport http --mode both` | Both MCP HTTP (`:3001`) and REST API (`:3000`) sharing services |

### 5. Frontend Code-Splitting & State Architecture
- React 18 + TypeScript + Vite + Tailwind CSS + React Router + TanStack Query + Recharts.
- Every route is lazy-loaded with `React.lazy` and `Suspense`, and vendor libraries are isolated via Vite `manualChunks` (`vendor-react`, `vendor-query`, `vendor-charts`, `vendor-icons`).
- Entry chunk is **96.96 kB** (`26.28 kB` gzip) with zero chunk-size warnings; Recharts (`397.29 kB` minified) loads only on chart routes.
- All backend calls reuse `src/services/api-client.ts` (`apiGet`), reading runtime `apiBaseUrl` from `src/utils/settings.ts` (Zod-validated `localStorage` preference).
