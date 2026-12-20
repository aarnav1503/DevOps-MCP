import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/lib/utils";
import type { AssistantIntegrationState } from "../types/assistant.types";

export type AssistantTab = "workspace" | "resources" | "prompts" | "tools";

export interface AssistantHeaderProps {
  integrationState: AssistantIntegrationState;
  activeTab: AssistantTab;
  onChangeTab: (tab: AssistantTab) => void;
  onNewConversation: () => void;
  toolCount: number;
  resourceCount: number;
  promptCount: number;
}

const INTEGRATION_LABELS: Record<
  AssistantIntegrationState,
  { label: string; badgeClass: string }
> = {
  not_configured: {
    label: "AI orchestration not configured",
    badgeClass: "border-warning/30 bg-warning/10 text-warning",
  },
  ready: {
    label: "Connected",
    badgeClass: "border-success/25 bg-success/10 text-success",
  },
  provider_unavailable: {
    label: "Provider unavailable",
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
  },
  unauthorized: {
    label: "Unauthorized",
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
  },
  mcp_unavailable: {
    label: "MCP unavailable",
    badgeClass: "border-danger/25 bg-danger/10 text-danger",
  },
};

export function AssistantHeader({
  integrationState,
  activeTab,
  onChangeTab,
  onNewConversation,
  toolCount,
  resourceCount,
  promptCount,
}: AssistantHeaderProps) {
  const statusMeta = INTEGRATION_LABELS[integrationState];

  const tabs: Array<{ id: AssistantTab; label: string }> = [
    { id: "workspace", label: "Workspace" },
    { id: "resources", label: `Resources (${resourceCount})` },
    { id: "prompts", label: `Prompts (${promptCount})` },
    { id: "tools", label: `Tools (${toolCount})` },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="AI Assistant"
        description="Read-only DevOps investigation workspace backed by MCP tools, resources, and prompts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex h-8 items-center rounded-[6px] border px-2.5 text-xs font-medium",
                statusMeta.badgeClass,
              )}
            >
              {statusMeta.label}
            </span>
            <button
              type="button"
              onClick={onNewConversation}
              className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border bg-surface px-3 text-xs font-medium text-foreground hover:bg-background"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New conversation
            </button>
          </div>
        }
      />

      <div
        role="tablist"
        aria-label="Assistant sections"
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeTab(tab.id)}
              className={cn(
                "whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition-colors",
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-secondary-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
