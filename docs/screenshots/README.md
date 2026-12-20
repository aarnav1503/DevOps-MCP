# Application Screenshots

Capture real screenshots from the running frontend (`http://127.0.0.1:5173`) at desktop width (`1440×900`, light theme, 100% zoom) and save them in this directory using the filenames referenced in the root [README.md](../../README.md).

## Recommended Captures

| Filename | Route | Recommended State to Capture |
| --- | --- | --- |
| `overview.png` | `/` | Live host metrics loaded, backend badge **Connected**, partial/honest integration cards visible |
| `system.png` | `/system` | CPU, memory, disk overview, filesystem table, and resource visualization |
| `docker.png` | `/docker` | Either populated container table + details drawer (with Docker running) or clean **Unavailable** state |
| `logs.png` | `/logs` | Filter toolbar, severity summary cards, and log entries (or source warning state if unconfigured) |
| `health.png` | `/health` | Overall health banner, summary cards, and monitored services (or unconfigured empty state) |
| `github.png` | `/github` | Repositories + Actions workflow runs (with read-only `GITHUB_TOKEN`) or clean **Not configured** state |
| `audit.png` | `/audit` | Live read-only policy, Authentication vs Authorization cards, activity summary, and audit events table |
| `assistant.png` | `/assistant` | Honest unconfigured workspace banner + tabs (Resources, Prompts, Tools) |
| `settings.png` | `/settings` | API URL connection test result (**Connected**), refresh preferences, and application info |

## Optional Extra Captures
- `mobile-overview.png` — `390×844` mobile viewport with navigation drawer closed or open.
- `audit-detail-drawer.png` — Audit event detail drawer showing redacted `args` JSON and copyable Request ID.

Do **not** commit screenshots containing real tokens, private hostnames, internal URLs, or sensitive log entries.
