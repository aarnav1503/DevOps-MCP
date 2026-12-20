import { Info, Shield } from "lucide-react";

export function IntegrationStatusBanner() {
  return (
    <section
      aria-label="AI orchestration integration status"
      className="rounded-card border border-warning/30 bg-surface p-5 shadow-card"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-warning/30 bg-warning/10">
            <Info className="h-4 w-4 text-warning" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground">
              Server-side AI orchestration is not configured
            </h2>
            <p className="max-w-3xl text-xs leading-relaxed text-secondary-foreground">
              The DevOps MCP server exposes <strong className="font-medium text-foreground">24 read-only tools</strong>,{" "}
              <strong className="font-medium text-foreground">7 resources</strong>, and{" "}
              <strong className="font-medium text-foreground">6 investigation prompts</strong> over{" "}
              <code className="font-mono">STDIO</code> and <code className="font-mono">Streamable HTTP</code>{" "}
              transports, plus the live REST API. No LLM provider SDK or chat orchestration endpoint
              exists on the backend yet, so chat submission is intentionally disabled rather than
              simulating responses.
            </p>
            <p className="text-[11px] text-muted-foreground">
              You can inspect live REST-backed resource snapshots in <strong>Resources</strong>,
              prepare argument-validated prompts for MCP clients in <strong>Prompts</strong>, or
              browse all registered tools in <strong>Tools</strong>.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 rounded-control border border-border bg-background px-3 py-1.5 text-[11px] text-secondary-foreground">
          <Shield className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>No API keys in browser · Read-only policy</span>
        </div>
      </div>
    </section>
  );
}
