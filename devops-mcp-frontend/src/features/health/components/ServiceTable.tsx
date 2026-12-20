import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NormalizedServiceListing } from "../types/health.types";
import { formatDateTime } from "../utils/health-format";
import { ServiceLatency } from "./ServiceLatency";
import { ServiceStatusBadge } from "./ServiceStatusBadge";

export interface ServiceTableProps {
  services: NormalizedServiceListing[];
  selectedName: string | null;
  onSelect: (service: NormalizedServiceListing) => void;
}

export function ServiceTable({ services, selectedName, onSelect }: ServiceTableProps) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <th className="py-2.5 pr-3 font-medium">Service</th>
              <th className="py-2.5 pr-3 font-medium">Endpoint</th>
              <th className="py-2.5 pr-3 font-medium">Status</th>
              <th className="py-2.5 pr-3 font-medium">HTTP</th>
              <th className="py-2.5 pr-3 font-medium">Latency</th>
              <th className="py-2.5 pr-3 font-medium">Last checked</th>
              <th className="py-2.5 text-right font-medium">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {services.map((service) => {
              const isSelected = selectedName === service.name;
              return (
                <tr
                  key={service.name}
                  onClick={() => onSelect(service)}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(service);
                    }
                  }}
                  aria-selected={isSelected}
                  className={cn(
                    "cursor-pointer transition-colors focus:outline-none focus-visible:bg-primary-subtle",
                    isSelected ? "bg-primary-subtle" : "hover:bg-background/70",
                  )}
                >
                  <td className="py-3 pr-3">
                    <div className="font-medium text-foreground">{service.name}</div>
                    {service.consecutiveFailures > 0 && (
                      <div className="tabular text-[11px] text-danger">
                        {service.consecutiveFailures} consecutive failure
                        {service.consecutiveFailures === 1 ? "" : "s"}
                      </div>
                    )}
                  </td>
                  <td className="max-w-[260px] py-3 pr-3">
                    <span
                      className="block truncate font-mono text-[11px] text-secondary-foreground"
                      title={service.urlAlias}
                    >
                      {service.urlAlias}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3">
                    <ServiceStatusBadge state={service.latestState} enabled={service.enabled} />
                  </td>
                  <td className="tabular whitespace-nowrap py-3 pr-3 font-mono text-xs text-foreground">
                    {service.lastStatusCode !== null ? service.lastStatusCode : "—"}
                  </td>
                  <td className="whitespace-nowrap py-3 pr-3">
                    <ServiceLatency
                      responseTimeMs={service.lastResponseTimeMs}
                      degradedThresholdMs={service.degradedThresholdMs}
                    />
                  </td>
                  <td className="tabular whitespace-nowrap py-3 pr-3 text-secondary-foreground">
                    {service.lastCheckedAt ? formatDateTime(service.lastCheckedAt) : "Never"}
                  </td>
                  <td className="py-3 text-right">
                    <span className="inline-flex items-center gap-0.5 text-xs font-medium text-primary">
                      Inspect
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked cards */}
      <div className="divide-y divide-border md:hidden">
        {services.map((service) => {
          const isSelected = selectedName === service.name;
          return (
            <button
              key={service.name}
              type="button"
              onClick={() => onSelect(service)}
              className={cn(
                "flex w-full flex-col gap-1.5 py-3 text-left transition-colors",
                isSelected && "-mx-2 rounded-control bg-primary-subtle px-2",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-foreground">{service.name}</span>
                <ServiceStatusBadge state={service.latestState} enabled={service.enabled} />
              </div>
              <p className="truncate font-mono text-[11px] text-secondary-foreground">
                {service.urlAlias}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <div className="flex items-center gap-3">
                  <span className="tabular font-mono">
                    HTTP {service.lastStatusCode ?? "—"}
                  </span>
                  <ServiceLatency
                    responseTimeMs={service.lastResponseTimeMs}
                    degradedThresholdMs={service.degradedThresholdMs}
                    className="text-[11px]"
                  />
                </div>
                <span className="tabular">
                  {service.lastCheckedAt ? formatDateTime(service.lastCheckedAt) : "Never"}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
