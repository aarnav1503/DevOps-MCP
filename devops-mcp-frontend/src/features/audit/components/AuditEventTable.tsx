import { cn } from "@/lib/utils";
import type { AuditRecord } from "../types/security.types";
import {
  formatCategoryLabel,
  formatDateTime,
  getOutcomeMeta,
} from "../utils/security.utils";

export interface AuditEventTableProps {
  records: AuditRecord[];
  selectedId: string | null;
  onSelect: (record: AuditRecord) => void;
}

export function AuditEventTable({
  records,
  selectedId,
  onSelect,
}: AuditEventTableProps) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <th className="py-2.5 pr-3 font-medium">Timestamp</th>
              <th className="py-2.5 pr-3 font-medium">Tool / Operation</th>
              <th className="py-2.5 pr-3 font-medium">Category</th>
              <th className="py-2.5 pr-3 font-medium">Outcome</th>
              <th className="py-2.5 pr-3 font-medium">Target</th>
              <th className="py-2.5 pr-3 font-medium">Transport</th>
              <th className="py-2.5 pr-3 font-medium">Duration</th>
              <th className="py-2.5 font-medium">Request ID</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {records.map((record) => {
              const badge = getOutcomeMeta(record.outcome);
              const isSelected = selectedId === record.id;

              return (
                <tr
                  key={record.id}
                  onClick={() => onSelect(record)}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(record);
                    }
                  }}
                  aria-selected={isSelected}
                  className={cn(
                    "cursor-pointer align-top transition-colors focus:outline-none focus-visible:bg-primary-subtle",
                    isSelected ? "bg-primary-subtle" : "hover:bg-background/70",
                  )}
                >
                  <td className="tabular whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] text-secondary-foreground">
                    {formatDateTime(record.timestamp)}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-mono text-xs font-medium text-foreground">
                      {record.tool}
                    </div>
                    {record.errorCode && (
                      <div className="font-mono text-[10px] text-danger">
                        {record.errorCode}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3 text-secondary-foreground">
                    {formatCategoryLabel(record.category)}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium",
                        badge.badgeClass,
                      )}
                    >
                      <span
                        className={cn("h-1.5 w-1.5 rounded-full", badge.dotClass)}
                        aria-hidden="true"
                      />
                      {badge.label}
                    </span>
                  </td>
                  <td className="max-w-[160px] py-2.5 pr-3">
                    <span
                      className="block truncate font-mono text-[11px] text-secondary-foreground"
                      title={record.target ?? undefined}
                    >
                      {record.target ?? "—"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] uppercase text-muted-foreground">
                    {record.transport}
                  </td>
                  <td className="tabular whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] text-secondary-foreground">
                    {record.durationMs} ms
                  </td>
                  <td className="max-w-[120px] py-2.5 font-mono text-[11px] text-muted-foreground">
                    <span
                      className="block truncate"
                      title={record.requestId ?? undefined}
                    >
                      {record.requestId ? record.requestId.slice(0, 8) : "—"}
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
        {records.map((record) => {
          const badge = getOutcomeMeta(record.outcome);
          const isSelected = selectedId === record.id;

          return (
            <button
              key={record.id}
              type="button"
              onClick={() => onSelect(record)}
              className={cn(
                "flex w-full flex-col gap-1.5 py-3 text-left transition-colors",
                isSelected && "-mx-2 rounded-control bg-primary-subtle px-2",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="truncate font-mono text-xs font-medium text-foreground">
                  {record.tool}
                </span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[10px] font-medium",
                    badge.badgeClass,
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", badge.dotClass)} aria-hidden="true" />
                  {badge.label}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>
                  {formatCategoryLabel(record.category)} · {record.transport.toUpperCase()} ·{" "}
                  <span className="tabular">{record.durationMs} ms</span>
                </span>
                <span className="tabular">{formatDateTime(record.timestamp)}</span>
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
