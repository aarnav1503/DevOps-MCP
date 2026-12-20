import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  WifiOff,
} from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import {
  REFRESH_INTERVAL_OPTIONS,
} from "@/features/system/types/system.types";
import { useBackendStatus } from "@/hooks/useBackendStatus";
import { cn } from "@/lib/utils";
import { env } from "@/utils/env";
import {
  loadPreferences,
  resetPreferences,
  savePreferences,
  validateApiBaseUrl,
  type RefreshIntervalPref,
} from "@/utils/settings";

type TestResult =
  | {
      status: "ok";
      latencyMs: number;
      service: string | null;
      version: string | null;
      mode: string | null;
    }
  | {
      status: "error";
      message: string;
    };

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const backend = useBackendStatus();

  const initialPrefs = loadPreferences();
  const [apiUrlInput, setApiUrlInput] = useState(
    initialPrefs.apiBaseUrlOverride ?? env.apiBaseUrl,
  );
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlSaved, setUrlSaved] = useState(false);

  const [defaultRefresh, setDefaultRefresh] = useState<RefreshIntervalPref>(
    initialPrefs.defaultRefreshInterval,
  );
  const [refreshSaved, setRefreshSaved] = useState(false);

  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  const activeOverride = loadPreferences().apiBaseUrlOverride;

  const handleTestConnection = async () => {
    setUrlError(null);
    setTestResult(null);

    const validated = validateApiBaseUrl(apiUrlInput);
    if (!validated.ok) {
      setUrlError(validated.error);
      return;
    }

    setIsTesting(true);
    const started = performance.now();
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5_000);

    try {
      const res = await fetch(`${validated.value}/api/v1/health`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      const latencyMs = Math.round(performance.now() - started);

      if (!res.ok) {
        setTestResult({
          status: "error",
          message: `Endpoint returned HTTP ${res.status}.`,
        });
        return;
      }

      const data = (await res.json()) as {
        status?: unknown;
        service?: unknown;
        version?: unknown;
        mode?: unknown;
      };

      if (data.status !== "ok") {
        setTestResult({
          status: "error",
          message: "Unexpected health response payload.",
        });
        return;
      }

      setTestResult({
        status: "ok",
        latencyMs,
        service: typeof data.service === "string" ? data.service : null,
        version: typeof data.version === "string" ? data.version : null,
        mode: typeof data.mode === "string" ? data.mode : null,
      });
    } catch (err) {
      setTestResult({
        status: "error",
        message:
          err instanceof DOMException && err.name === "AbortError"
            ? "Connection timed out after 5 seconds."
            : "Could not reach /api/v1/health at the specified URL. Check server availability and CORS.",
      });
    } finally {
      window.clearTimeout(timeout);
      setIsTesting(false);
    }
  };

  const handleSaveApiUrl = (event: React.FormEvent) => {
    event.preventDefault();
    setUrlSaved(false);
    setUrlError(null);

    const validated = validateApiBaseUrl(apiUrlInput);
    if (!validated.ok) {
      setUrlError(validated.error);
      return;
    }

    const current = loadPreferences();
    savePreferences({
      ...current,
      apiBaseUrlOverride:
        validated.value === env.apiBaseUrl ? null : validated.value,
    });
    setApiUrlInput(validated.value);
    setUrlSaved(true);
    void queryClient.invalidateQueries();
    window.setTimeout(() => setUrlSaved(false), 2_500);
  };

  const handleResetApiUrl = () => {
    const current = loadPreferences();
    savePreferences({
      ...current,
      apiBaseUrlOverride: null,
    });
    setApiUrlInput(env.apiBaseUrl);
    setUrlError(null);
    setTestResult(null);
    setUrlSaved(true);
    void queryClient.invalidateQueries();
    window.setTimeout(() => setUrlSaved(false), 2_500);
  };

  const handleSaveRefresh = (value: RefreshIntervalPref) => {
    const current = loadPreferences();
    savePreferences({
      ...current,
      defaultRefreshInterval: value,
    });
    setDefaultRefresh(value);
    setRefreshSaved(true);
    window.setTimeout(() => setRefreshSaved(false), 2_000);
  };

  const handleResetAll = () => {
    resetPreferences();
    setApiUrlInput(env.apiBaseUrl);
    setDefaultRefresh(30_000);
    setUrlError(null);
    setTestResult(null);
    void queryClient.invalidateQueries();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Manage local browser preferences, API endpoint connection, and read-only application information."
        actions={
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface px-3 text-xs font-medium text-secondary-foreground hover:bg-background hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset all preferences
          </button>
        }
      />

      {/* API Configuration */}
      <section
        aria-label="API configuration"
        className="rounded-card border border-border bg-surface p-5 shadow-card"
      >
        <div className="mb-4 space-y-1">
          <h2 className="text-sm font-semibold text-foreground">API Configuration</h2>
          <p className="text-xs text-secondary-foreground">
            Configure the DevOps MCP backend REST API base URL for this browser. Credentials or
            bearer tokens are never stored here.
          </p>
        </div>

        <form onSubmit={handleSaveApiUrl} className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="settings-api-url"
              className="text-xs font-medium text-foreground"
            >
              Backend API base URL
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="settings-api-url"
                type="url"
                value={apiUrlInput}
                onChange={(event) => {
                  setApiUrlInput(event.target.value);
                  setUrlError(null);
                  setUrlSaved(false);
                }}
                placeholder="http://localhost:3000"
                className="h-9 flex-1 rounded-control border border-border bg-surface px-3 font-mono text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
              <button
                type="button"
                onClick={() => {
                  void handleTestConnection();
                }}
                disabled={isTesting}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-control border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-background disabled:opacity-60"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", isTesting && "animate-spin")}
                  aria-hidden="true"
                />
                {isTesting ? "Testing…" : "Test connection"}
              </button>
              <button
                type="submit"
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-control bg-primary px-3.5 text-xs font-medium text-primary-foreground hover:bg-primary-hover"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Save
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>
                Build-time default:{" "}
                <code className="font-mono text-secondary-foreground">{env.apiBaseUrl}</code>
                {activeOverride ? " (override active)" : ""}
              </span>
              {activeOverride && (
                <button
                  type="button"
                  onClick={handleResetApiUrl}
                  className="font-medium text-primary hover:text-primary-hover"
                >
                  Revert to build default
                </button>
              )}
            </div>
          </div>

          {urlError && (
            <p role="alert" className="flex items-center gap-1.5 text-xs text-danger">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {urlError}
            </p>
          )}

          {urlSaved && (
            <p role="status" className="flex items-center gap-1.5 text-xs text-success">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              API base URL saved. Active views have been invalidated to re-fetch from the new
              endpoint.
            </p>
          )}

          {testResult && (
            <div
              role="status"
              className={cn(
                "flex items-start gap-2 rounded-control border px-3 py-2.5 text-xs",
                testResult.status === "ok"
                  ? "border-success/25 bg-success/5 text-foreground"
                  : "border-danger/25 bg-danger/5 text-danger",
              )}
            >
              {testResult.status === "ok" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              ) : (
                <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
              )}
              <div className="space-y-0.5">
                {testResult.status === "ok" ? (
                  <>
                    <p className="font-medium text-success">
                      Connected ({testResult.latencyMs} ms)
                    </p>
                    <p className="text-[11px] text-secondary-foreground">
                      Service: <code className="font-mono">{testResult.service ?? "unknown"}</code> ·
                      Version: <code className="font-mono">{testResult.version ?? "unknown"}</code> ·
                      Mode: <code className="font-mono">{testResult.mode ?? "unknown"}</code>
                    </p>
                  </>
                ) : (
                  <p>{testResult.message}</p>
                )}
              </div>
            </div>
          )}
        </form>
      </section>

      {/* Refresh Preferences */}
      <section
        aria-label="Default refresh preferences"
        className="rounded-card border border-border bg-surface p-5 shadow-card"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground">Default Auto-Refresh Interval</h2>
            <p className="text-xs text-secondary-foreground">
              Used as the initial polling interval when opening System Monitoring, Docker, Logs
              Explorer, and Service Health.
            </p>
          </div>

          <div
            role="group"
            aria-label="Default auto-refresh interval"
            className="inline-flex h-9 shrink-0 items-center rounded-control border border-border bg-background p-0.5"
          >
            {REFRESH_INTERVAL_OPTIONS.map((option) => {
              const active = defaultRefresh === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => handleSaveRefresh(option.value as RefreshIntervalPref)}
                  aria-pressed={active}
                  className={cn(
                    "h-full rounded-[6px] px-3 text-xs font-medium transition-colors",
                    active
                      ? "bg-surface text-primary shadow-sm"
                      : "text-secondary-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            GitHub &amp; CI/CD defaults to 60s to conserve API quota; Security &amp; Audit defaults
            to Off to avoid self-auditing noise.
          </span>
          {refreshSaved && <span className="font-medium text-success">Saved</span>}
        </div>
      </section>

      {/* Application Information */}
      <section
        aria-label="Application information"
        className="rounded-card border border-border bg-surface p-5 shadow-card"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Application Information</h2>
          <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-success/25 bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success">
            <Shield className="h-3 w-3" aria-hidden="true" />
            Read-only mode
          </span>
        </div>

        <dl className="divide-y divide-border rounded-control border border-border text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-muted-foreground">Application</dt>
            <dd className="font-medium text-foreground">DevOps MCP Dashboard</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-muted-foreground">Frontend version</dt>
            <dd className="tabular font-mono text-foreground">1.0.0</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-muted-foreground">Frontend environment</dt>
            <dd className="font-mono capitalize text-foreground">{import.meta.env.MODE}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-muted-foreground">Active API base URL</dt>
            <dd className="break-all font-mono text-foreground">{backend.apiBaseUrl}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-muted-foreground">Backend connection</dt>
            <dd className="capitalize text-foreground">
              {backend.state}
              {backend.version ? ` (v${backend.version})` : ""}
            </dd>
          </div>
        </dl>

        <p className="mt-3 text-[11px] text-muted-foreground">
          This frontend performs read-only monitoring queries only (plus explicit on-demand SSRF-safe
          health checks). No Docker, GitHub, infrastructure, or security mutations are available.
        </p>
      </section>
    </div>
  );
}
