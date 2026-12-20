import { Check, Copy, Shield, X } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { AuditRecord } from "../types/security.types";
import {
  formatCategoryLabel,
  formatDateTime,
  getOutcomeMeta,
  safeFormatJson,
} from "../utils/security.utils";

export interface AuditEventDetailsProps {
  record: AuditRecord | null;
  onClose: () => void;
}

export function AuditEventDetails({ record, onClose }: AuditEventDetailsProps) {
  const [copiedField, setCopiedField] = useState<"id" | "requestId" | null>(null);

  useEffect(() => {
    setCopiedField(null);
  }, [record?.id]);

  useEffect(() => {
    if (!record) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [record, onClose]);

  if (!record) return null;

  const badge = getOutcomeMeta(record.outcome);

  const handleCopy = (field: "id" | "requestId", value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1_500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Audit event details for ${record.tool}`}
    >
      <div
        className="fixed inset-0 bg-foreground/25 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-border bg-surface shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-mono text-sm font-semibold text-foreground">
                {record.tool}
              </h2>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
                  badge.badgeClass,
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", badge.dotClass)} aria-hidden="true" />
                {badge.label}
              </span>
            </div>
            <p className="tabular text-xs text-muted-foreground">
              {formatDateTime(record.timestamp)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit event details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-secondary-foreground hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
          <div className="flex items-start gap-2 rounded-control border border-border bg-background/70 px-3 py-2 text-[11px] text-secondary-foreground">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Arguments and values are redacted server-side and rendered safely as plain text.
            </span>
          </div>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
              Event Fields
            </h3>
            <dl className="divide-y divide-border rounded-control border border-border">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Event ID</dt>
                <dd className="flex items-center gap-1.5">
                  <code className="break-all font-mono text-[11px] text-foreground">
                    {record.id}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy("id", record.id)}
                    aria-label="Copy event ID"
                    className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    {copiedField === "id" ? (
                      <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Timestamp (ISO)</dt>
                <dd className="tabular font-mono text-[11px] text-foreground">
                  {record.timestamp}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Operation</dt>
                <dd className="font-mono text-foreground">{record.operation}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Category</dt>
                <dd className="text-foreground">{formatCategoryLabel(record.category)}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Access Mode</dt>
                <dd className="font-mono text-foreground">{record.mode}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Target</dt>
                <dd className="break-all font-mono text-foreground">{record.target ?? "—"}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Transport</dt>
                <dd className="font-mono uppercase text-foreground">{record.transport}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Duration</dt>
                <dd className="tabular font-mono text-foreground">{record.durationMs} ms</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Error Code</dt>
                <dd
                  className={
                    record.errorCode
                      ? "font-mono font-medium text-danger"
                      : "text-muted-foreground"
                  }
                >
                  {record.errorCode ?? "—"}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Session ID</dt>
                <dd className="break-all font-mono text-[11px] text-foreground">
                  {record.sessionId ?? "—"}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Request ID</dt>
                <dd className="flex items-center gap-1.5">
                  <code className="break-all font-mono text-[11px] text-foreground">
                    {record.requestId ?? "—"}
                  </code>
                  {record.requestId && (
                    <button
                      type="button"
                      onClick={() => handleCopy("requestId", record.requestId!)}
                      aria-label="Copy request ID"
                      className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                    >
                      {copiedField === "requestId" ? (
                        <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
              Redacted Arguments
            </h3>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-control border border-border bg-foreground px-3.5 py-3 font-mono text-[11px] leading-relaxed text-white">
              {safeFormatJson(record.args)}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
