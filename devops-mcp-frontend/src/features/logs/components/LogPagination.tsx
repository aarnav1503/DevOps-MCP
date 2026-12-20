import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  LOG_PAGE_SIZE_OPTIONS,
  type LogPageSize,
} from "../types/logs.types";

export interface LogPaginationProps {
  total: number;
  limit: LogPageSize;
  offset: number;
  returned: number;
  hasMore: boolean;
  onChangeOffset: (nextOffset: number) => void;
  onChangeLimit: (nextLimit: LogPageSize) => void;
}

export function LogPagination({
  total,
  limit,
  offset,
  returned,
  hasMore,
  onChangeOffset,
  onChangeLimit,
}: LogPaginationProps) {
  const start = total === 0 || returned === 0 ? 0 : offset + 1;
  const end = total === 0 || returned === 0 ? 0 : offset + returned;
  const canPrev = offset > 0;
  const canNext = hasMore && offset + limit <= 10_000;

  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-xs text-secondary-foreground">
        <span className="tabular">
          Showing <strong className="font-medium text-foreground">{start.toLocaleString()}</strong>–
          <strong className="font-medium text-foreground">{end.toLocaleString()}</strong> of{" "}
          <strong className="font-medium text-foreground">{total.toLocaleString()}</strong>
        </span>

        <label className="inline-flex items-center gap-1.5">
          <span className="text-muted-foreground">Per page</span>
          <select
            aria-label="Entries per page"
            value={limit}
            onChange={(event) => onChangeLimit(Number(event.target.value) as LogPageSize)}
            className="h-7 rounded-control border border-border bg-surface px-2 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          >
            {LOG_PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChangeOffset(Math.max(0, offset - limit))}
          disabled={!canPrev}
          className="inline-flex h-8 items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-background disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Previous
        </button>
        <button
          type="button"
          onClick={() => onChangeOffset(offset + limit)}
          disabled={!canNext}
          className="inline-flex h-8 items-center gap-1 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-background disabled:cursor-not-allowed disabled:opacity-50"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
