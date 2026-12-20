import { Boxes, PauseCircle, PlayCircle, StopCircle, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  ContainerStateFilter,
  DockerContainerCounts,
} from "../types/docker.types";

export interface DockerSummaryProps {
  counts: DockerContainerCounts | null;
  activeFilter: ContainerStateFilter;
  onSelectFilter: (filter: ContainerStateFilter) => void;
}

const CARDS: ReadonlyArray<{
  key: keyof DockerContainerCounts;
  filter: ContainerStateFilter;
  label: string;
  icon: typeof Boxes;
  accentClass: string;
}> = [
  { key: "total", filter: "all", label: "Total", icon: Layers, accentClass: "text-foreground" },
  { key: "running", filter: "running", label: "Running", icon: PlayCircle, accentClass: "text-success" },
  { key: "exited", filter: "exited", label: "Exited", icon: StopCircle, accentClass: "text-secondary-foreground" },
  { key: "paused", filter: "paused", label: "Paused", icon: PauseCircle, accentClass: "text-warning" },
  { key: "other", filter: "other", label: "Other", icon: Boxes, accentClass: "text-primary" },
];

export function DockerSummary({
  counts,
  activeFilter,
  onSelectFilter,
}: DockerSummaryProps) {
  return (
    <section
      aria-label="Container summary"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
    >
      {CARDS.map((card) => {
        const Icon = card.icon;
        const isActive = activeFilter === card.filter;
        const value = counts !== null ? counts[card.key] : null;
        return (
          <button
            key={card.key}
            type="button"
            disabled={counts === null}
            onClick={() => onSelectFilter(card.filter)}
            aria-pressed={isActive}
            className={cn(
              "flex flex-col rounded-card border bg-surface p-4 text-left shadow-card transition-colors disabled:cursor-not-allowed disabled:opacity-70",
              isActive
                ? "border-primary bg-primary-subtle/50"
                : "border-border hover:border-primary/40 hover:bg-background/60",
            )}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs font-medium text-secondary-foreground">
                {card.label}
              </span>
              <Icon className={cn("h-4 w-4", card.accentClass)} aria-hidden="true" />
            </div>
            <span className="tabular mt-2 text-2xl font-semibold tracking-tight text-foreground">
              {value !== null ? value : "—"}
            </span>
          </button>
        );
      })}
    </section>
  );
}
