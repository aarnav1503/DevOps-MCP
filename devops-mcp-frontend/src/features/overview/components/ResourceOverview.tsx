import { Cpu, HardDrive, MemoryStick } from "lucide-react";
import type { SystemMetricsSnapshot } from "../types/dashboard.types";
import { formatBytes } from "../utils/format";
import { MetricCard } from "./MetricCard";

export interface ResourceOverviewProps {
  system: SystemMetricsSnapshot | null;
  sectionError?: string;
}

export function ResourceOverview({ system, sectionError }: ResourceOverviewProps) {
  const cpu = system?.cpu ?? null;
  const memory = system?.memory ?? null;
  const disk = system?.disk ?? null;

  const cpuSubtitle =
    cpu?.model ?? (cpu?.manufacturer ? `${cpu.manufacturer} CPU` : "Host processor");

  return (
    <section aria-label="System resource utilization" className="grid gap-4 md:grid-cols-3">
      <MetricCard
        title="CPU Utilization"
        icon={Cpu}
        usagePercent={cpu?.usagePercent ?? null}
        subtitle={cpuSubtitle}
        unavailableReason={
          cpu === null
            ? sectionError ?? system?.errors["cpu"] ?? "CPU metrics are currently unavailable."
            : null
        }
        details={[
          {
            label: "Logical Cores",
            value: cpu?.cores.logical !== null && cpu?.cores.logical !== undefined
              ? String(cpu.cores.logical)
              : "—",
          },
          {
            label: "Physical Cores",
            value: cpu?.cores.physical !== null && cpu?.cores.physical !== undefined
              ? String(cpu.cores.physical)
              : "—",
          },
          {
            label: "Clock Speed",
            value:
              cpu?.speedGhz.current !== null && cpu?.speedGhz.current !== undefined
                ? `${cpu.speedGhz.current.toFixed(2)} GHz`
                : "—",
          },
        ]}
      />

      <MetricCard
        title="Memory Utilization"
        icon={MemoryStick}
        usagePercent={memory?.usagePercent ?? null}
        subtitle="System RAM"
        unavailableReason={
          memory === null
            ? sectionError ??
              system?.errors["memory"] ??
              "Memory metrics are currently unavailable."
            : null
        }
        details={[
          { label: "Used", value: formatBytes(memory?.usedBytes) },
          { label: "Available", value: formatBytes(memory?.availableBytes) },
          { label: "Total", value: formatBytes(memory?.totalBytes) },
        ]}
      />

      <MetricCard
        title="Disk Utilization"
        icon={HardDrive}
        usagePercent={disk?.totals.usagePercent ?? null}
        subtitle={
          disk
            ? `${disk.filesystems.length} mounted filesystem${disk.filesystems.length === 1 ? "" : "s"}`
            : "Aggregate storage"
        }
        unavailableReason={
          disk === null
            ? sectionError ?? system?.errors["disk"] ?? "Disk metrics are currently unavailable."
            : null
        }
        details={[
          { label: "Used", value: formatBytes(disk?.totals.usedBytes) },
          { label: "Available", value: formatBytes(disk?.totals.availableBytes) },
          { label: "Total", value: formatBytes(disk?.totals.totalBytes) },
        ]}
      />
    </section>
  );
}
