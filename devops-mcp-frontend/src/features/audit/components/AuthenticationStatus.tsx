import { KeyRound, ShieldCheck } from "lucide-react";
import type { PermissionPolicy } from "../types/security.types";

export interface AuthenticationStatusProps {
  policy: PermissionPolicy | null;
  policyError: boolean;
}

export function AuthenticationStatus({
  policy,
  policyError,
}: AuthenticationStatusProps) {
  return (
    <section
      aria-label="Authentication and authorization status"
      className="grid grid-cols-1 gap-4 lg:grid-cols-2"
    >
      {/* Authentication (who is making a request) */}
      <div className="rounded-card border border-border bg-surface p-5 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-border bg-background">
              <KeyRound className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">Authentication</h2>
                <span className="inline-flex items-center rounded-[6px] border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                  Not exposed
                </span>
              </div>
              <p className="mt-1 text-xs text-secondary-foreground">
                Whether bearer authentication is enforced, along with token/confirmation settings,
                is managed solely on the backend and is not exposed via the REST API.
              </p>
            </div>
          </div>
        </div>
        <dl className="mt-4 divide-y divide-border rounded-control border border-border text-xs">
          <div className="flex items-center justify-between px-3 py-2">
            <dt className="text-muted-foreground">Bearer auth status</dt>
            <dd className="text-secondary-foreground">Not exposed by API</dd>
          </div>
          <div className="flex items-center justify-between px-3 py-2">
            <dt className="text-muted-foreground">Audit JSONL persistence</dt>
            <dd className="text-secondary-foreground">Not exposed by API</dd>
          </div>
          <div className="flex items-center justify-between px-3 py-2">
            <dt className="text-muted-foreground">Principal identity</dt>
            <dd className="text-secondary-foreground">Not recorded on audit events</dd>
          </div>
        </dl>
      </div>

      {/* Authorization (whether the request is permitted) */}
      <div className="rounded-card border border-border bg-surface p-5 shadow-card">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-border bg-background">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">Authorization</h2>
                <span className="inline-flex items-center rounded-[6px] border border-primary/25 bg-primary-subtle px-2 py-0.5 text-[11px] font-medium text-primary">
                  {policy ? "Policy loaded" : policyError ? "Unavailable" : "Loading"}
                </span>
              </div>
              <p className="mt-1 text-xs text-secondary-foreground">
                Active policy reported by <code className="font-mono">GET /api/v1/audit/policy</code>{" "}
                (read-only inspection).
              </p>
            </div>
          </div>
        </div>
        <dl className="mt-4 divide-y divide-border rounded-control border border-border text-xs">
          <div className="flex items-center justify-between px-3 py-2">
            <dt className="text-muted-foreground">Infrastructure mutations</dt>
            <dd className={policy ? (policy.enableMutations ? "font-medium text-warning" : "font-medium text-success") : "text-muted-foreground"}>
              {policy ? (policy.enableMutations ? "Enabled" : "Disabled (read-only)") : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between px-3 py-2">
            <dt className="text-muted-foreground">Tool allowlist configured</dt>
            <dd className="text-foreground">
              {policy ? (policy.allowedToolsConfigured ? "Yes" : "No (category-based)") : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between px-3 py-2">
            <dt className="text-muted-foreground">Explicitly denied tools</dt>
            <dd className="tabular text-foreground">
              {policy ? policy.deniedToolsCount.toLocaleString() : "—"}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
