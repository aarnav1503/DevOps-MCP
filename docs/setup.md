# DevOps MCP — Local Setup Guide

## Prerequisites

- **Node.js** `>=22.12.0` (verified on `v24.13.1`)
- **npm**
- **Optional integrations:**
  - Docker Desktop (Windows) or Docker Engine (Linux) for container monitoring
  - Read-only GitHub fine-grained Personal Access Token (`GITHUB_TOKEN`) for authenticated repository/Actions monitoring
  - Public HTTP/HTTPS endpoints (`HEALTH_SERVICES_JSON`) for service health monitoring
  - Host log directories/files (`LOG_ALLOWED_DIRS` / `LOG_ALLOWED_FILES`) for centralized file log search

The backend starts and runs cleanly even when optional integrations are unconfigured or offline.

---

## 1. Backend Installation

From the repository root:

```bash
npm install
cp .env.example .env
npm run build
```

On Windows PowerShell:

```powershell
npm install
Copy-Item .env.example .env
npm run build
```

Verify the backend build and test suite:

```bash
npm run typecheck
npm test
```

## 2. Frontend Installation

```bash
cd devops-mcp-frontend
npm install
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Set-Location devops-mcp-frontend
npm install
Copy-Item .env.example .env.local
```

Verify `VITE_API_BASE_URL` in `devops-mcp-frontend/.env.example`:

```dotenv
VITE_API_BASE_URL=http://localhost:3000
```

---

## 3. Environment Configuration

### Minimum Local Dashboard Setup (CORS Enabled)
To let the Vite frontend (`http://127.0.0.1:5173` / `http://localhost:5173`) call the Fastify REST API (`http://127.0.0.1:3000`), set `API_CORS_ORIGINS` in the backend `.env`:

```dotenv
API_CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
```

### Optional Backend Integrations
- **Docker:** Defaults to `//./pipe/docker_engine` on Windows and `/var/run/docker.sock` on Linux. Override with `DOCKER_SOCKET_PATH` or `DOCKER_HOST` if needed.
- **Logs:** Set `LOG_ALLOWED_DIRS` and/or `LOG_ALLOWED_FILES` (comma-separated). `LOG_INCLUDE_DOCKER=true` is enabled by default.
- **Service Health:** Set `HEALTH_SERVICES_JSON` to a JSON array of service configs (see [README.md](../README.md) for SSRF protection details).
- **GitHub:** Set a **read-only** fine-grained `GITHUB_TOKEN` (and optionally `GITHUB_OWNER` / `GITHUB_ALLOWED_OWNERS`). Never commit `.env`.
- **REST / MCP Auth:** Set `API_KEY` for `/api/v1/*` and `MCP_HTTP_API_KEY` for `/mcp`. Non-loopback bindings are rejected by default unless an API key is configured.

---

## 4. Starting Backend and Frontend

### Option A — REST API + Frontend Dashboard

Terminal 1 (backend from repo root):

```bash
npm run start:api
# or watch mode:
npm run dev:api
```

Terminal 2 (frontend):

```bash
cd devops-mcp-frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

### Option B — MCP Streamable HTTP + REST API Together

```bash
node dist/index.js --transport http --mode both
```

This serves:
- **REST API:** `http://127.0.0.1:3000`
- **MCP Streamable HTTP:** `http://127.0.0.1:3001/mcp`

### Option C — MCP STDIO Only

```bash
npm run start:stdio
# or watch mode:
npm run dev:stdio
```

---

## 5. Verifying Health & Opening the UI

Check the backend liveness probe:

```bash
curl http://127.0.0.1:3000/api/v1/health
```

Expected response:

```json
{
  "status": "ok",
  "service": "devops-mcp",
  "version": "1.0.0",
  "mode": "api",
  "timestamp": "..."
}
```

Open the dashboard in your browser:

- `http://127.0.0.1:5173/` (Overview)
- `http://127.0.0.1:5173/system` (System Monitoring)
- `http://127.0.0.1:5173/docker` (Docker)
- `http://127.0.0.1:5173/logs` (Logs Explorer)
- `http://127.0.0.1:5173/health` (Service Health)
- `http://127.0.0.1:5173/github` (GitHub & CI/CD)
- `http://127.0.0.1:5173/audit` (Security & Audit)
- `http://127.0.0.1:5173/assistant` (AI Assistant)
- `http://127.0.0.1:5173/settings` (Settings)

---

## 6. Troubleshooting

| Symptom | Likely Cause | Fix |
| --- | --- | --- |
| Browser shows **Backend unreachable** or CORS errors | `API_CORS_ORIGINS` unset or mismatched origin | Set `API_CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173` and restart the backend |
| Docker page shows **Unavailable** (`503 DEPENDENCY_UNAVAILABLE`) | Docker Desktop / daemon not running or socket inaccessible | Start Docker Desktop (Windows) or verify user membership in `docker` group (Linux) |
| GitHub page shows **Not configured** (`503 CONFIG_ERROR`) | `GITHUB_TOKEN` not set in backend `.env` | Add a read-only fine-grained PAT to `.env` or enter a public owner slug when `GITHUB_ALLOW_UNAUTHENTICATED=true` |
| Service Health shows zero services | `HEALTH_SERVICES_JSON` empty | Add valid JSON service definitions to `.env` and restart the backend |
| Logs Explorer shows Docker warning and empty entries | Docker stopped and no host log files configured | Start Docker Engine and/or configure `LOG_ALLOWED_DIRS` / `LOG_ALLOWED_FILES` |
| Backend refuses to bind to `0.0.0.0` | Non-loopback auth guard (`SECURITY_REQUIRE_HTTP_AUTH_FOR_NON_LOOPBACK=true`) | Keep loopback (`127.0.0.1`) locally or configure `API_KEY` / `MCP_HTTP_API_KEY` |
| Settings URL override won't save | URL missing `http://`/`https://`, contains credentials, or has query/hash | Use a clean base URL like `http://127.0.0.1:3000` |
| `404` on `/mcp` when calling port `3000` | Backend started in `--mode api` | Start with `--transport http --mode both` and connect MCP clients to `http://127.0.0.1:3001/mcp` |
