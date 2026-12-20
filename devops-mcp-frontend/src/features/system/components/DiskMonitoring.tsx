import { HardDrive } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DiskInfo } from "../types/system.types";
import {
  classifyResourceUsage,
  formatBytes,
  formatPercent,
} from "../utils/system-format";
import { FilesystemTable } from "./FilesystemTable";

export interface DiskMonitoringProps {
  disk: DiskInfo | null;
  errorMessage?: string;
}

export function DiskMonitoring({ disk, errorMessage }: DiskMonitoringProps) {
  const status = classifyResourceUsage(disk?.totals.usagePercent);
  const clamped =
    disk?.totals.usagePercent !== null &&
    disk?.totals.usagePercent !== undefined &&
    Number.isFinite(disk.totals.usagePercent)
      ? Math.min(100, Math.max(0, disk.totals.usagePercent))
      : 0;

  return (
    <section
      aria-label="Disk and filesystem monitoring"
      className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="mb-5 flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-border bg-background text-secondary-foreground">
            <HardDrive className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Disk & Filesystem Monitoring
            </h2>
            <p className="text-xs text-muted-foreground">
              {disk
                ? `${disk.filesystems.length} mounted filesystem${disk.filesystems.length === 1 ? "" : "s"} reported`
                : "Aggregate storage capacity"}
            </p>
          </div>
        </div>

        {disk && (
          <span
            className={cn(
              "inline-flex w-fit items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
              status.badgeClass,
            )}
          >
            {status.label} · {formatPercent(disk.totals.usagePercent)}
          </span>
        )}
      </div>

      {disk === null ? (
        <div className="rounded-control border border-dashed border-border bg-background/60 px-4 py-8 text-center text-xs text-secondary-foreground">
          {errorMessage ?? "Disk and filesystem metrics are currently unavailable."}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 rounded-control border border-border bg-background/50 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
            <div>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-secondary-foreground">
                  Aggregate storage utilization
                </span>
                <span className="tabular font-semibold text-foreground">
                  {formatPercent(disk.totals.usagePercent)}
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface">
                <div
                  className={cn("h-full rounded-full transition-[width] duration-300", status.barClass)}
                  style={{ width: `${clamped}%` }}
                />
              </div>
            </div>

            <dl className="grid grid-cols-3 gap-5 sm:border-l sm:border-border sm:pl-5">
              <div>
                <dt className="text-[11px] font-medium text-muted-foreground">Used</dt>
                <dd className="tabular text-xs font-semibold text-foreground">
                  {formatBytes(disk.totals.usedBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-muted-foreground">Available</dt>
                <dd className="tabular text-xs font-semibold text-foreground">
                  {formatBytes(disk.totals.availableBytes)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-muted-foreground">Total</dt>
                <dd className="tabular text-xs font-semibold text-foreground">
                  {formatBytes(disk.totals.totalBytes)}
                </dd>
              </div>
            </dl>
          </div>

          <FilesystemTable filesystems={disk.filesystems} />
        </div>
      )}
    </section>
  );
}
