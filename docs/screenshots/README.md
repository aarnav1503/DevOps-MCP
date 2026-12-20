# Application Screenshots

Genuine screenshots captured from the locally running DevOps MCP frontend (`http://127.0.0.1:5173`) at desktop viewport (`1440×1000`, light theme) via headless Chrome. Integrations without local daemons or tokens reflect their honest runtime states.

## Captured Screenshots

| Status | Filename | Route | Captured State |
| --- | --- | --- | --- |
| Complete | `overview.png` | `/` | Live host metrics loaded, backend badge **Connected**, honest partial-data notice for Docker/GitHub |
| Complete | `system-monitoring.png` | `/system` | System information, CPU & memory monitoring, and disk utilization summary |
| Complete | `docker.png` | `/docker` | Honest **Unavailable** state (`503 DEPENDENCY_UNAVAILABLE` — Docker daemon stopped locally) |
| Complete | `logs-explorer.png` | `/logs` | Severity cards, filter toolbar, and honest partial log source availability banner |
| Complete | `service-health.png` | `/health` | Overall health banner, clickable state cards, and empty configured-services state |
| Complete | `github-cicd.png` | `/github` | Honest **Not configured** state (`503 CONFIG_ERROR` — `GITHUB_TOKEN` unset) |
| Complete | `security-audit.png` | `/audit` | Live read-only policy, Authentication vs Authorization cards, category permissions, and 50 real audit events |
| Complete | `ai-assistant.png` | `/assistant` | Honest **AI orchestration not configured** banner, tabs (Resources, Prompts, Tools), suggested investigations, disabled composer |
| Complete | `settings.png` | `/settings` | API URL configuration, default auto-refresh interval, and application info (`Read-only mode`) |

## Optional Extra Captures (Not Yet Captured)

- `mobile-overview.png` — `390×844` mobile viewport with navigation drawer closed or open.
- `audit-detail-drawer.png` — Audit event detail drawer showing redacted `args` JSON and copyable Request ID.
- Populated `docker.png`, `github-cicd.png`, `service-health.png`, and `logs-explorer.png` captures once Docker Desktop, a read-only `GITHUB_TOKEN`, `HEALTH_SERVICES_JSON`, and host log directories are configured.

Do **not** commit screenshots containing real tokens, private URLs, or sensitive log entries.
