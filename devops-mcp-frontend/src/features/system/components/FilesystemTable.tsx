import { cn } from "@/lib/utils";
import type { DiskFilesystemInfo } from "../types/system.types";
import {
  classifyResourceUsage,
  formatBytes,
  formatPercent,
  textOrDash,
} from "../utils/system-format";

export interface FilesystemTableProps {
  filesystems: DiskFilesystemInfo[];
}

export function FilesystemTable({ filesystems }: FilesystemTableProps) {
  if (filesystems.length === 0) {
    return (
      <div className="rounded-control border border-dashed border-border bg-background/60 px-4 py-8 text-center text-xs text-secondary-foreground">
        No mounted filesystems were reported by the backend.
      </div>
    );
  }

  return (
    <>
      {/* Desktop / tablet table */}
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              <th className="py-2.5 pr-4">Mount</th>
              <th className="py-2.5 pr-4">Device</th>
              <th className="py-2.5 pr-4">Type</th>
              <th className="py-2.5 pr-4 text-right">Used</th>
              <th className="py-2.5 pr-4 text-right">Available</th>
              <th className="py-2.5 pr-4 text-right">Total</th>
              <th className="w-40 py-2.5 pr-4">Utilization</th>
              <th className="py-2.5 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filesystems.map((disk) => {
              const status = classifyResourceUsage(disk.usagePercent);
              const clamped =
                disk.usagePercent !== null && Number.isFinite(disk.usagePercent)
                  ? Math.min(100, Math.max(0, disk.usagePercent))
                  : 0;
              return (
                <tr key={`${disk.mount}-${disk.fs}`} className="hover:bg-background/60">
                  <td
                    className="max-w-[180px] truncate py-3 pr-4 font-semibold text-foreground"
                    title={disk.mount}
                  >
                    {disk.mount}
                  </td>
                  <td
                    className="max-w-[180px] truncate py-3 pr-4 text-secondary-foreground"
                    title={disk.fs}
                  >
                    {disk.fs}
                  </td>
                  <td className="py-3 pr-4 text-secondary-foreground">
                    {textOrDash(disk.type)}
                  </td>
                  <td className="tabular py-3 pr-4 text-right font-medium text-foreground">
                    {formatBytes(disk.usedBytes)}
                  </td>
                  <td className="tabular py-3 pr-4 text-right text-secondary-foreground">
                    {formatBytes(disk.availableBytes)}
                  </td>
                  <td className="tabular py-3 pr-4 text-right text-secondary-foreground">
                    {formatBytes(disk.totalBytes)}
                  </td>
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-background">
                        <div
                          className={cn("h-full rounded-full", status.barClass)}
                          style={{ width: `${clamped}%` }}
                        />
                      </div>
                      <span className="tabular w-11 text-right font-medium text-foreground">
                        {formatPercent(disk.usagePercent)}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 text-right">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
                        status.badgeClass,
                      )}
                    >
                      {status.label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked cards */}
      <ul className="space-y-3 sm:hidden">
        {filesystems.map((disk) => {
          const status = classifyResourceUsage(disk.usagePercent);
          const clamped =
            disk.usagePercent !== null && Number.isFinite(disk.usagePercent)
              ? Math.min(100, Math.max(0, disk.usagePercent))
              : 0;
          return (
            <li
              key={`m-${disk.mount}-${disk.fs}`}
              className="rounded-control border border-border bg-background/50 p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-all font-semibold text-foreground">{disk.mount}</p>
                  <p className="break-all text-[11px] text-muted-foreground">
                    {disk.fs} · {textOrDash(disk.type)}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
                    status.badgeClass,
                  )}
                >
                  {status.label}
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface">
                  <div
                    className={cn("h-full rounded-full", status.barClass)}
                    style={{ width: `${clamped}%` }}
                  />
                </div>
                <span className="tabular font-semibold text-foreground">
                  {formatPercent(disk.usagePercent)}
                </span>
              </div>

              <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-2.5 text-[11px]">
                <div>
                  <dt className="text-muted-foreground">Used</dt>
                  <dd className="tabular font-semibold text-foreground">
                    {formatBytes(disk.usedBytes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Free</dt>
                  <dd className="tabular font-semibold text-foreground">
                    {formatBytes(disk.availableBytes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Total</dt>
                  <dd className="tabular font-semibold text-foreground">
                    {formatBytes(disk.totalBytes)}
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
    </>
  );
}
