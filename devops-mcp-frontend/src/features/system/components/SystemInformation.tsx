import { Server } from "lucide-react";
import type { CpuInfo, SystemInfo } from "../types/system.types";
import {
  formatGhz,
  formatLongUptime,
  textOrDash,
} from "../utils/system-format";

export interface SystemInformationProps {
  system: SystemInfo | null;
  cpu: CpuInfo | null;
  errorMessage?: string;
}

interface InfoRow {
  label: string;
  value: string;
  tabular?: boolean;
}

export function SystemInformation({
  system,
  cpu,
  errorMessage,
}: SystemInformationProps) {
  const osSummary =
    system?.os.distro || system?.os.release
      ? [system.os.distro, system.os.release].filter(Boolean).join(" ")
      : "—";

  const rows: InfoRow[] = [
    { label: "Hostname", value: textOrDash(system?.hostname) },
    { label: "Operating System", value: osSummary },
    { label: "OS Codename / Kernel", value: [system?.os.codename, system?.os.kernel].filter(Boolean).join(" · ") || "—" },
    { label: "Platform", value: textOrDash(system?.platform) },
    { label: "Architecture", value: textOrDash(system?.architecture) },
    { label: "System Uptime", value: formatLongUptime(system?.uptimeSeconds), tabular: true },
    { label: "Timezone", value: textOrDash(system?.timezone), tabular: true },
    { label: "CPU Manufacturer", value: textOrDash(cpu?.manufacturer) },
    { label: "CPU Model", value: textOrDash(cpu?.model) },
    {
      label: "CPU Cores",
      value:
        cpu && (cpu.cores.logical !== null || cpu.cores.physical !== null)
          ? `${cpu.cores.logical ?? "—"} logical / ${cpu.cores.physical ?? "—"} physical`
          : "—",
      tabular: true,
    },
    {
      label: "Current Frequency",
      value: formatGhz(cpu?.speedGhz.current),
      tabular: true,
    },
    {
      label: "Base / Max Frequency",
      value:
        cpu && (cpu.speedGhz.base !== null || cpu.speedGhz.max !== null)
          ? `${formatGhz(cpu.speedGhz.base)} / ${formatGhz(cpu.speedGhz.max)}`
          : "—",
      tabular: true,
    },
  ];

  return (
    <section
      aria-label="System information"
      className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="mb-4 flex items-center gap-2 border-b border-border pb-3.5">
        <Server className="h-4 w-4 text-secondary-foreground" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-foreground">System Information</h2>
      </div>

      {system === null && cpu === null ? (
        <p className="text-xs text-secondary-foreground">
          {errorMessage ?? "Host system information is currently unavailable."}
        </p>
      ) : (
        <>
          {system === null && errorMessage && (
            <p className="mb-3 rounded-control border border-warning/25 bg-warning/5 px-3 py-2 text-xs text-secondary-foreground">
              <strong className="font-medium text-warning">Partial data:</strong> {errorMessage}
            </p>
          )}
          <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            {rows.map((row) => (
              <div key={row.label} className="min-w-0">
                <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  {row.label}
                </dt>
                <dd
                  className={`mt-1 break-words text-sm font-medium text-foreground ${
                    row.tabular ? "tabular" : ""
                  }`}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
