import { cn } from "@/lib/utils";
import type { GroupedError, NormalizedLogEntry } from "../types/logs.types";
import {
  entryKey,
  formatDateTime,
  formatSourceType,
  truncateFingerprint,
} from "../utils/logs-format";
import { LogSeverityBadge } from "./LogSeverityBadge";

export interface LogsTableProps {
  entries: NormalizedLogEntry[];
  selectedKey: string | null;
  errorGroupMap: Map<string, GroupedError>;
  onSelect: (entry: NormalizedLogEntry, key: string) => void;
}

export function LogsTable({
  entries,
  selectedKey,
  errorGroupMap,
  onSelect,
}: LogsTableProps) {
  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <th className="py-2.5 pr-3 font-medium">Timestamp</th>
              <th className="py-2.5 pr-3 font-medium">Severity</th>
              <th className="py-2.5 pr-3 font-medium">Source</th>
              <th className="py-2.5 pr-3 font-medium">Message</th>
              <th className="py-2.5 font-medium">Fingerprint</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {entries.map((entry, idx) => {
              const key = entryKey(entry, idx);
              const isSelected = selectedKey === key;
              const group = errorGroupMap.get(entry.fingerprint);

              return (
                <tr
                  key={key}
                  onClick={() => onSelect(entry, key)}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(entry, key);
                    }
                  }}
                  aria-selected={isSelected}
                  className={cn(
                    "cursor-pointer align-top transition-colors focus:outline-none focus-visible:bg-primary-subtle",
                    isSelected ? "bg-primary-subtle" : "hover:bg-background/70",
                  )}
                >
                  <td className="tabular whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] text-secondary-foreground">
                    {entry.timestamp ? formatDateTime(entry.timestamp) : "—"}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3">
                    <div className="flex items-center gap-1.5">
                      <LogSeverityBadge severity={entry.severity} />
                      {group && group.count > 1 && (
                        <span
                          title={`Seen ${group.count} times in the summary window`}
                          className="tabular rounded-[5px] bg-danger/10 px-1.5 py-0.5 text-[10px] font-medium text-danger"
                        >
                          {group.count}×
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap py-2.5 pr-3">
                    <div className="max-w-[180px] truncate font-mono text-[11px] text-foreground">
                      {entry.source}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {formatSourceType(entry.sourceType)} · {entry.stream}
                    </div>
                  </td>
                  <td className="max-w-[420px] py-2.5 pr-3">
                    <p className="truncate font-mono text-xs text-foreground">
                      {entry.message}
                    </p>
                  </td>
                  <td className="max-w-[180px] py-2.5 font-mono text-[11px] text-muted-foreground">
                    <span className="block truncate" title={entry.fingerprint}>
                      {truncateFingerprint(entry.fingerprint, 26)}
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
        {entries.map((entry, idx) => {
          const key = entryKey(entry, idx);
          const isSelected = selectedKey === key;
          const group = errorGroupMap.get(entry.fingerprint);

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(entry, key)}
              className={cn(
                "flex w-full flex-col gap-1.5 py-3 text-left transition-colors",
                isSelected && "bg-primary-subtle px-2 -mx-2 rounded-control",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <LogSeverityBadge severity={entry.severity} />
                  {group && group.count > 1 && (
                    <span className="tabular rounded-[5px] bg-danger/10 px-1.5 py-0.5 text-[10px] font-medium text-danger">
                      {group.count}×
                    </span>
                  )}
                </div>
                <span className="tabular font-mono text-[11px] text-muted-foreground">
                  {entry.timestamp ? formatDateTime(entry.timestamp) : "—"}
                </span>
              </div>
              <p className="line-clamp-2 break-words font-mono text-xs text-foreground">
                {entry.message}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="truncate font-mono">{entry.source}</span>
                <span>{formatSourceType(entry.sourceType)}</span>
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}
