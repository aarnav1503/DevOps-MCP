import { AlertTriangle, Check, Copy, Database, RefreshCw } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { formatTime } from "@/features/overview/utils/format";
import { useResourceSnapshot } from "../hooks/useAssistant";
import type { McpResourceDefinition } from "../types/assistant.types";

export interface ResourceInspectorProps {
  resources: readonly McpResourceDefinition[];
}

export function ResourceInspector({ resources }: ResourceInspectorProps) {
  const [selected, setSelected] = useState<McpResourceDefinition | null>(resources[0] ?? null);
  const [copied, setCopied] = useState(false);
  const snapshotMutation = useResourceSnapshot();

  const handleSelect = (resource: McpResourceDefinition) => {
    setSelected(resource);
    setCopied(false);
    snapshotMutation.reset();
  };

  const handleFetchSnapshot = () => {
    if (!selected) return;
    snapshotMutation.mutate(selected);
  };

  const snapshotJson = snapshotMutation.data
    ? JSON.stringify(snapshotMutation.data.data, null, 2)
    : null;

  const handleCopyJson = () => {
    if (!snapshotJson) return;
    void navigator.clipboard?.writeText(snapshotJson);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Resource list */}
      <div className="space-y-2 rounded-card border border-border bg-surface p-4 shadow-card lg:col-span-5">
        <div className="mb-2">
          <h3 className="text-sm font-semibold text-foreground">Registered MCP Resources</h3>
          <p className="mt-0.5 text-[11px] text-secondary-foreground">
            Exact URIs from <code className="font-mono">infrastructure.resources.ts</code>.
          </p>
        </div>

        <div className="divide-y divide-border rounded-control border border-border">
          {resources.map((resource) => {
            const active = selected?.id === resource.id;
            return (
              <button
                key={resource.id}
                type="button"
                onClick={() => handleSelect(resource)}
                className={cn(
                  "flex w-full flex-col gap-1 px-3 py-2.5 text-left transition-colors",
                  active ? "bg-primary-subtle" : "hover:bg-background/70",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground">{resource.title}</span>
                  <span className="rounded-[5px] border border-border bg-background px-1.5 py-0.5 text-[10px] uppercase text-secondary-foreground">
                    {resource.category}
                  </span>
                </div>
                <code className="font-mono text-[11px] text-primary">{resource.uri}</code>
                <p className="text-[11px] text-muted-foreground">{resource.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Snapshot panel */}
      <div className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card lg:col-span-7">
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-semibold text-foreground">{selected.title}</h3>
                <code className="block truncate font-mono text-xs text-primary">
                  {selected.uri}
                </code>
                <p className="text-[11px] text-muted-foreground">
                  Mirrored REST endpoint:{" "}
                  <code className="font-mono text-secondary-foreground">
                    GET {selected.restEndpoint}
                  </code>
                </p>
              </div>
              <button
                type="button"
                onClick={handleFetchSnapshot}
                disabled={snapshotMutation.isPending}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-control bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
              >
                <RefreshCw
                  className={cn("h-3.5 w-3.5", snapshotMutation.isPending && "animate-spin")}
                  aria-hidden="true"
                />
                {snapshotMutation.isPending ? "Loading…" : "Load REST snapshot"}
              </button>
            </div>

            {snapshotMutation.isError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-control border border-danger/25 bg-danger/5 px-3 py-2.5 text-xs text-danger"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {snapshotMutation.error instanceof Error
                    ? snapshotMutation.error.message
                    : "Failed to load resource snapshot."}
                </span>
              </div>
            ) : snapshotJson ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span className="tabular">
                    Fetched {formatTime(snapshotMutation.data?.timestamp)} · Request ID:{" "}
                    <code className="font-mono">{snapshotMutation.data?.requestId.slice(0, 8)}</code>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2 py-1 font-medium text-foreground hover:bg-background"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-success" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy JSON
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words rounded-control border border-border bg-foreground p-3.5 font-mono text-[11px] leading-relaxed text-white">
                  {snapshotJson}
                </pre>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-control border border-dashed border-border bg-background/40 py-14 text-center">
                <Database className="mb-2 h-6 w-6 text-muted-foreground" aria-hidden="true" />
                <p className="text-xs font-medium text-foreground">No snapshot loaded yet</p>
                <p className="mt-1 max-w-sm text-[11px] text-secondary-foreground">
                  Click &ldquo;Load REST snapshot&rdquo; to retrieve live read-only data from the
                  mirrored backend endpoint (direct MCP protocol reads require an MCP client).
                </p>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
