import { Check, Copy, Filter, Shield, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { GroupedError, NormalizedLogEntry } from "../types/logs.types";
import { formatDateTime, formatSourceType } from "../utils/logs-format";
import { LogSeverityBadge } from "./LogSeverityBadge";

export interface LogDetailsProps {
  entry: NormalizedLogEntry | null;
  errorGroup: GroupedError | null;
  relatedEntries: NormalizedLogEntry[];
  onFilterByFingerprint: (fingerprint: string) => void;
  onFilterBySource: (source: string) => void;
  onClose: () => void;
}

export function LogDetails({
  entry,
  errorGroup,
  relatedEntries,
  onFilterByFingerprint,
  onFilterBySource,
  onClose,
}: LogDetailsProps) {
  const [copiedField, setCopiedField] = useState<"message" | "fingerprint" | null>(null);

  useEffect(() => {
    if (!entry) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [entry, onClose]);

  useEffect(() => {
    setCopiedField(null);
  }, [entry]);

  if (!entry) return null;

  const handleCopy = (field: "message" | "fingerprint", text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1_500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Log entry details"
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
              <LogSeverityBadge severity={entry.severity} />
              <span className="tabular font-mono text-xs text-secondary-foreground">
                {entry.timestamp ? formatDateTime(entry.timestamp) : "Timestamp unavailable"}
              </span>
            </div>
            <p className="truncate font-mono text-xs text-muted-foreground">{entry.source}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close log details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-secondary-foreground hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 text-xs">
          {/* Security notice */}
          <div className="flex items-start gap-2 rounded-control border border-border bg-background/70 px-3 py-2 text-[11px] text-secondary-foreground">
            <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Log content is rendered as plain text and redacted server-side before leaving the
              API.
            </span>
          </div>

          {/* Full message */}
          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                Message
              </h3>
              <button
                type="button"
                onClick={() => handleCopy("message", entry.message)}
                className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2 py-1 text-[11px] font-medium text-foreground hover:bg-background"
              >
                {copiedField === "message" ? (
                  <>
                    <Check className="h-3 w-3 text-success" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-control border border-border bg-foreground px-3.5 py-3 font-mono text-xs leading-relaxed text-white">
              {entry.message}
            </pre>
          </section>

          {/* Metadata */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
              Event Details
            </h3>
            <dl className="divide-y divide-border rounded-control border border-border">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Timestamp (ISO)</dt>
                <dd className="tabular break-all font-mono text-foreground">
                  {entry.timestamp ?? "Unavailable"}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Source</dt>
                <dd className="flex items-center gap-2">
                  <code className="break-all font-mono text-foreground">{entry.source}</code>
                  <button
                    type="button"
                    onClick={() => {
                      onFilterBySource(entry.source);
                      onClose();
                    }}
                    title="Filter logs by this source"
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-primary hover:bg-primary-subtle"
                  >
                    <Filter className="h-2.5 w-2.5" aria-hidden="true" />
                    Filter
                  </button>
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Source Type</dt>
                <dd className="text-foreground">{formatSourceType(entry.sourceType)}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Stream</dt>
                <dd className="font-mono text-foreground">{entry.stream}</dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <dt className="text-muted-foreground">Severity</dt>
                <dd>
                  <LogSeverityBadge severity={entry.severity} />
                </dd>
              </div>
            </dl>
          </section>

          {/* Fingerprint */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                Fingerprint
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onFilterByFingerprint(entry.fingerprint);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary-subtle"
                >
                  <Filter className="h-3 w-3" aria-hidden="true" />
                  Filter page
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy("fingerprint", entry.fingerprint)}
                  className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2 py-1 text-[11px] font-medium text-foreground hover:bg-background"
                >
                  {copiedField === "fingerprint" ? (
                    <>
                      <Check className="h-3 w-3 text-success" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="break-all rounded-control border border-border bg-background px-3 py-2 font-mono text-[11px] text-foreground">
              {entry.fingerprint}
            </div>
          </section>

          {/* Error group metadata if matched */}
          {errorGroup && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                Repeated Error Group
              </h3>
              <dl className="divide-y divide-border rounded-control border border-danger/25 bg-danger/5">
                <div className="flex items-center justify-between px-3 py-2">
                  <dt className="text-secondary-foreground">Occurrences (window)</dt>
                  <dd className="tabular font-semibold text-danger">{errorGroup.count}</dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <dt className="text-secondary-foreground">First Seen</dt>
                  <dd className="tabular font-mono text-foreground">
                    {errorGroup.firstSeen ? formatDateTime(errorGroup.firstSeen) : "—"}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <dt className="text-secondary-foreground">Last Seen</dt>
                  <dd className="tabular font-mono text-foreground">
                    {errorGroup.lastSeen ? formatDateTime(errorGroup.lastSeen) : "—"}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <dt className="text-secondary-foreground">Sources</dt>
                  <dd className="font-mono text-foreground">{errorGroup.sources.join(", ")}</dd>
                </div>
              </dl>
            </section>
          )}

          {/* Related entries sharing the same fingerprint on loaded page */}
          {relatedEntries.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
                Matching Entries on This Page ({relatedEntries.length})
              </h3>
              <div className="divide-y divide-border rounded-control border border-border">
                {relatedEntries.slice(0, 8).map((related, idx) => (
                  <div
                    key={`${related.source}-${related.timestamp ?? "na"}-${idx}`}
                    className="space-y-1 px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="truncate font-mono">{related.source}</span>
                      <span className="tabular shrink-0">
                        {related.timestamp ? formatDateTime(related.timestamp) : "—"}
                      </span>
                    </div>
                    <p className="line-clamp-2 break-words font-mono text-[11px] text-foreground">
                      {related.message}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
