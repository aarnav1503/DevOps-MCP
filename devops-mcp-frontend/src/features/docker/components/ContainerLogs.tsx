import { RefreshCw, ScrollText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useContainerLogs } from "../hooks/useContainerDetails";
import type { LogStreamFilter } from "../types/docker.types";
import { formatBytes, formatTime } from "../utils/docker-format";

export interface ContainerLogsProps {
  containerId: string;
}

const TAIL_OPTIONS = [50, 100, 250, 500] as const;

export function ContainerLogs({ containerId }: ContainerLogsProps) {
  const [stream, setStream] = useState<LogStreamFilter>("both");
  const [tail, setTail] = useState<number>(100);
  const [timestamps, setTimestamps] = useState<boolean>(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef<boolean>(true);

  const logsQuery = useContainerLogs(containerId, {
    enabled: true,
    stream,
    tail,
    timestamps,
  });

  const logs = logsQuery.data?.data;

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [logs?.entries]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickToBottomRef.current = distanceFromBottom < 40;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Log stream filter"
            className="inline-flex rounded-control border border-border bg-background p-0.5 text-xs"
          >
            {(["both", "stdout", "stderr"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setStream(option)}
                aria-pressed={stream === option}
                className={cn(
                  "rounded-[6px] px-2 py-0.5 font-medium capitalize transition-colors",
                  stream === option
                    ? "bg-surface text-primary shadow-sm"
                    : "text-secondary-foreground hover:text-foreground",
                )}
              >
                {option}
              </button>
            ))}
          </div>

          <select
            aria-label="Tail lines"
            value={tail}
            onChange={(event) => setTail(Number(event.target.value))}
            className="h-7 rounded-control border border-border bg-surface px-2 text-xs text-foreground"
          >
            {TAIL_OPTIONS.map((count) => (
              <option key={count} value={count}>
                Last {count} lines
              </option>
            ))}
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-secondary-foreground">
            <input
              type="checkbox"
              checked={timestamps}
              onChange={(event) => setTimestamps(event.target.checked)}
              className="h-3.5 w-3.5 rounded border-border text-primary"
            />
            Timestamps
          </label>
        </div>

        <button
          type="button"
          onClick={() => {
            void logsQuery.refetch();
          }}
          disabled={logsQuery.isFetching}
          className="inline-flex h-7 items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-background disabled:opacity-60"
        >
          <RefreshCw
            className={cn("h-3 w-3", logsQuery.isFetching && "animate-spin")}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {logs?.truncated && (
        <p className="rounded-control border border-warning/25 bg-warning/5 px-3 py-1.5 text-[11px] text-secondary-foreground">
          Output truncated to the newest {formatBytes(logs.bytesReturned)} (limit{" "}
          {formatBytes(logs.maxBytes)}).
        </p>
      )}

      {logsQuery.isPending ? (
        <div className="h-64 animate-pulse rounded-control border border-border bg-background" />
      ) : logsQuery.isError ? (
        <div className="rounded-control border border-danger/25 bg-danger/5 p-4 text-xs text-danger">
          {logsQuery.error instanceof Error
            ? logsQuery.error.message
            : "Failed to load container logs."}
        </div>
      ) : !logs || logs.entries.length === 0 ? (
        <div className="flex h-48 flex-col items-center justify-center rounded-control border border-dashed border-border bg-background/60 px-4 text-center">
          <ScrollText className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-xs font-medium text-foreground">No logs returned</p>
          <p className="mt-1 text-[11px] text-secondary-foreground">
            This container has no matching log output for the selected stream and tail range.
          </p>
        </div>
      ) : (
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="max-h-[420px] overflow-auto rounded-control border border-border bg-[#0F172A] p-3 font-mono text-[11px] leading-5 text-slate-100"
        >
          {logs.entries.map((entry, idx) => (
            <div key={idx} className="whitespace-pre-wrap break-words">
              {entry.timestamp && (
                <span className="mr-2 select-none text-slate-400">
                  {formatTime(entry.timestamp)}
                </span>
              )}
              <span
                className={cn(
                  "mr-2 select-none text-[10px] uppercase",
                  entry.stream === "stderr" ? "text-amber-400" : "text-sky-400",
                )}
              >
                {entry.stream}
              </span>
              <span>{entry.message}</span>
            </div>
          ))}
        </div>
      )}

      {logs && (
        <p className="tabular text-[11px] text-muted-foreground">
          {logs.lineCount} line{logs.lineCount === 1 ? "" : "s"} · {formatBytes(logs.bytesReturned)}
        </p>
      )}
    </div>
  );
}
