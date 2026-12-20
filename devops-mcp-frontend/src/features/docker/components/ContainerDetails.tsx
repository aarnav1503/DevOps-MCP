import { Check, Copy, Shield, X } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  useContainerInspection,
  useContainerStats,
} from "../hooks/useContainerDetails";
import type { ContainerSummary } from "../types/docker.types";
import {
  formatBytes,
  formatDateTime,
  formatPercent,
  redactLabelValue,
  textOrDash,
} from "../utils/docker-format";
import { ContainerLogs } from "./ContainerLogs";
import { ContainerStatusBadge } from "./ContainerStatusBadge";

export interface ContainerDetailsProps {
  container: ContainerSummary | null;
  onClose: () => void;
}

type DetailTab = "general" | "networking" | "config" | "resources" | "logs";

const TABS: ReadonlyArray<{ id: DetailTab; label: string }> = [
  { id: "general", label: "General" },
  { id: "networking", label: "Networking" },
  { id: "config", label: "Config & Mounts" },
  { id: "resources", label: "Resources" },
  { id: "logs", label: "Logs" },
];

export function ContainerDetails({ container, onClose }: ContainerDetailsProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("general");
  const [copied, setCopied] = useState(false);

  const inspectQuery = useContainerInspection(container?.id ?? null);
  const statsQuery = useContainerStats(
    container?.id ?? null,
    activeTab === "resources",
  );

  useEffect(() => {
    setActiveTab("general");
  }, [container?.id]);

  useEffect(() => {
    if (!container) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [container, onClose]);

  if (!container) return null;

  const inspection = inspectQuery.data?.data;
  const stats = statsQuery.data?.data;

  const handleCopyId = () => {
    void navigator.clipboard?.writeText(inspection?.id ?? container.id);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Container details for ${container.name}`}
    >
      <div
        className="fixed inset-0 bg-foreground/25 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-border bg-surface shadow-xl">
        {/* Drawer header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-semibold text-foreground">
                {container.name}
              </h2>
              <ContainerStatusBadge state={inspection?.state.status ?? container.state} />
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <code className="tabular truncate">{container.id}</code>
              <button
                type="button"
                onClick={handleCopyId}
                aria-label="Copy full container ID"
                className="shrink-0 rounded p-0.5 hover:bg-background hover:text-foreground"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close container details"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control text-secondary-foreground hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Container detail sections"
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-border px-5 pt-2"
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition-colors",
                activeTab === tab.id
                  ? "border-primary text-primary"
                  : "border-transparent text-secondary-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === "logs" ? (
            <ContainerLogs containerId={container.id} />
          ) : inspectQuery.isPending ? (
            <div className="space-y-3">
              <div className="h-20 animate-pulse rounded-control bg-background" />
              <div className="h-32 animate-pulse rounded-control bg-background" />
            </div>
          ) : inspectQuery.isError ? (
            <div className="rounded-control border border-danger/25 bg-danger/5 p-4 text-xs text-danger">
              {inspectQuery.error instanceof Error
                ? inspectQuery.error.message
                : "Failed to inspect container details."}
            </div>
          ) : inspection ? (
            <>
              {activeTab === "general" && (
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                      Image
                    </dt>
                    <dd className="mt-0.5 break-all text-xs font-medium text-foreground">
                      {inspection.image}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                      Platform
                    </dt>
                    <dd className="mt-0.5 text-xs font-medium text-foreground">
                      {textOrDash(inspection.platform)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                      Created
                    </dt>
                    <dd className="tabular mt-0.5 text-xs font-medium text-foreground">
                      {formatDateTime(inspection.createdAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                      Started
                    </dt>
                    <dd className="tabular mt-0.5 text-xs font-medium text-foreground">
                      {formatDateTime(inspection.state.startedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                      Finished
                    </dt>
                    <dd className="tabular mt-0.5 text-xs font-medium text-foreground">
                      {formatDateTime(inspection.state.finishedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                      Exit Code / Restarts
                    </dt>
                    <dd className="tabular mt-0.5 text-xs font-medium text-foreground">
                      {inspection.state.exitCode ?? "—"} · {inspection.state.restartCount} restart
                      {inspection.state.restartCount === 1 ? "" : "s"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                      Health Status
                    </dt>
                    <dd className="mt-0.5 text-xs font-medium capitalize text-foreground">
                      {textOrDash(inspection.state.healthStatus)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                      OOM Killed
                    </dt>
                    <dd className="mt-0.5 text-xs font-medium text-foreground">
                      {inspection.state.oomKilled ? "Yes" : "No"}
                    </dd>
                  </div>
                </dl>
              )}

              {activeTab === "networking" && (
                <div className="space-y-5 text-xs">
                  <div>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Network Mode
                    </h3>
                    <p className="mt-1 font-medium text-foreground">
                      {textOrDash(inspection.network.networkMode)}
                    </p>
                  </div>

                  <div>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Published Ports
                    </h3>
                    {Object.keys(inspection.network.ports).length === 0 ? (
                      <p className="text-secondary-foreground">No ports exposed.</p>
                    ) : (
                      <ul className="divide-y divide-border rounded-control border border-border">
                        {Object.entries(inspection.network.ports).map(([port, bindings]) => (
                          <li
                            key={port}
                            className="flex items-center justify-between gap-3 px-3 py-2"
                          >
                            <code className="tabular font-medium text-foreground">{port}</code>
                            <span className="tabular text-secondary-foreground">
                              {bindings.length > 0
                                ? bindings.map((b) => b.hostPort || "unmapped").join(", ")
                                : "not published"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Networks
                    </h3>
                    {Object.keys(inspection.network.networks).length === 0 ? (
                      <p className="text-secondary-foreground">Not attached to any networks.</p>
                    ) : (
                      <div className="space-y-2">
                        {Object.entries(inspection.network.networks).map(([name, net]) => (
                          <div
                            key={name}
                            className="rounded-control border border-border bg-background/50 p-3"
                          >
                            <p className="font-semibold text-foreground">{name}</p>
                            <dl className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                              <div>
                                <dt className="text-muted-foreground">IP Address</dt>
                                <dd className="tabular text-foreground">
                                  {textOrDash(net.ipAddress)}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-muted-foreground">Gateway</dt>
                                <dd className="tabular text-foreground">
                                  {textOrDash(net.gateway)}
                                </dd>
                              </div>
                            </dl>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === "config" && (
                <div className="space-y-5 text-xs">
                  <div className="flex items-start gap-2.5 rounded-control border border-primary/20 bg-primary-subtle/60 p-3 text-foreground">
                    <Shield className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <p>
                      Sensitive fields (
                      {inspection.config.sensitiveFieldsOmitted.join(", ")}) are omitted by the
                      backend to prevent exposing secrets or host paths.
                    </p>
                  </div>

                  <dl className="grid grid-cols-2 gap-4">
                    <div>
                      <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                        Hostname
                      </dt>
                      <dd className="mt-0.5 text-foreground">
                        {textOrDash(inspection.config.hostname)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                        User
                      </dt>
                      <dd className="mt-0.5 text-foreground">
                        {textOrDash(inspection.config.user)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                        Restart Policy
                      </dt>
                      <dd className="mt-0.5 text-foreground">
                        {textOrDash(inspection.config.restartPolicy.name)}
                        {inspection.config.restartPolicy.maximumRetryCount
                          ? ` (max ${inspection.config.restartPolicy.maximumRetryCount})`
                          : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-medium uppercase text-muted-foreground">
                        TTY
                      </dt>
                      <dd className="mt-0.5 text-foreground">
                        {inspection.config.tty ? "Enabled" : "Disabled"}
                      </dd>
                    </div>
                  </dl>

                  <div>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Mounts (source paths omitted)
                    </h3>
                    {inspection.mounts.length === 0 ? (
                      <p className="text-secondary-foreground">No mounts configured.</p>
                    ) : (
                      <ul className="divide-y divide-border rounded-control border border-border">
                        {inspection.mounts.map((mount, idx) => (
                          <li
                            key={`${mount.destination}-${idx}`}
                            className="flex items-center justify-between gap-3 px-3 py-2"
                          >
                            <code className="break-all text-foreground">{mount.destination}</code>
                            <span className="shrink-0 text-[11px] text-secondary-foreground">
                              {textOrDash(mount.type)} · {mount.readOnly ? "read-only" : "rw"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Labels
                    </h3>
                    {Object.keys(inspection.config.labels).length === 0 ? (
                      <p className="text-secondary-foreground">No labels configured.</p>
                    ) : (
                      <ul className="divide-y divide-border rounded-control border border-border">
                        {Object.entries(inspection.config.labels).map(([key, value]) => (
                          <li key={key} className="px-3 py-2">
                            <p className="break-all font-medium text-secondary-foreground">{key}</p>
                            <p className="mt-0.5 break-all text-foreground">
                              {redactLabelValue(key, value)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {activeTab === "resources" && (
                <div className="space-y-5 text-xs">
                  {statsQuery.isPending ? (
                    <div className="h-32 animate-pulse rounded-control bg-background" />
                  ) : statsQuery.isError ? (
                    <div className="rounded-control border border-warning/25 bg-warning/5 p-3 text-secondary-foreground">
                      Live resource statistics are currently unavailable for this container.
                    </div>
                  ) : stats ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div className="rounded-control border border-border bg-background/50 p-3">
                        <p className="text-[11px] text-muted-foreground">CPU Usage</p>
                        <p className="tabular mt-1 text-lg font-semibold text-foreground">
                          {formatPercent(stats.cpu.usagePercent)}
                        </p>
                      </div>
                      <div className="rounded-control border border-border bg-background/50 p-3">
                        <p className="text-[11px] text-muted-foreground">Memory Usage</p>
                        <p className="tabular mt-1 text-lg font-semibold text-foreground">
                          {formatPercent(stats.memory.usagePercent)}
                        </p>
                        <p className="tabular text-[11px] text-muted-foreground">
                          {formatBytes(stats.memory.usageBytes)} /{" "}
                          {formatBytes(stats.memory.limitBytes)}
                        </p>
                      </div>
                      <div className="rounded-control border border-border bg-background/50 p-3">
                        <p className="text-[11px] text-muted-foreground">PIDs</p>
                        <p className="tabular mt-1 text-lg font-semibold text-foreground">
                          {stats.pids.current ?? "—"}
                        </p>
                        {stats.pids.limit !== null && (
                          <p className="tabular text-[11px] text-muted-foreground">
                            Limit {stats.pids.limit}
                          </p>
                        )}
                      </div>
                      <div className="rounded-control border border-border bg-background/50 p-3">
                        <p className="text-[11px] text-muted-foreground">Network RX / TX</p>
                        <p className="tabular mt-1 font-semibold text-foreground">
                          {formatBytes(stats.network.rxBytes)} /{" "}
                          {formatBytes(stats.network.txBytes)}
                        </p>
                      </div>
                      <div className="rounded-control border border-border bg-background/50 p-3">
                        <p className="text-[11px] text-muted-foreground">Block Read / Write</p>
                        <p className="tabular mt-1 font-semibold text-foreground">
                          {formatBytes(stats.blockIo.readBytes)} /{" "}
                          {formatBytes(stats.blockIo.writeBytes)}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Configured Resource Limits
                    </h3>
                    <dl className="grid grid-cols-2 gap-3 rounded-control border border-border bg-background/40 p-3.5">
                      <div>
                        <dt className="text-[11px] text-muted-foreground">Memory Limit</dt>
                        <dd className="tabular font-medium text-foreground">
                          {formatBytes(inspection.resources.memoryLimitBytes)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-muted-foreground">Memory Reservation</dt>
                        <dd className="tabular font-medium text-foreground">
                          {formatBytes(inspection.resources.memoryReservationBytes)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-muted-foreground">CPU Shares</dt>
                        <dd className="tabular font-medium text-foreground">
                          {inspection.resources.cpuShares ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-muted-foreground">PIDs Limit</dt>
                        <dd className="tabular font-medium text-foreground">
                          {inspection.resources.pidsLimit ?? "—"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
