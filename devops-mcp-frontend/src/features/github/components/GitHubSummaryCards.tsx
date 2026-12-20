import { cn } from "@/lib/utils";

export interface GitHubSummaryCardsProps {
  repoReturnedCount: number | null;
  repoHasMore: boolean;
  selectedRepoName: string | null;
  workflowTotalCount: number | null;
  runStats: {
    success: number;
    failed: number;
    inProgress: number;
    queued: number;
  } | null;
  loadedRunCount: number;
}

interface CardItem {
  label: string;
  value: string;
  hint: string;
  valueClass?: string;
}

export function GitHubSummaryCards({
  repoReturnedCount,
  repoHasMore,
  selectedRepoName,
  workflowTotalCount,
  runStats,
  loadedRunCount,
}: GitHubSummaryCardsProps) {
  const scopeHint =
    runStats && workflowTotalCount !== null && loadedRunCount < workflowTotalCount
      ? `From loaded ${loadedRunCount} of ${workflowTotalCount.toLocaleString()} runs`
      : selectedRepoName
        ? `For ${selectedRepoName}`
        : "Select a repository";

  const cards: CardItem[] = [
    {
      label: "Repositories",
      value: repoReturnedCount !== null ? repoReturnedCount.toLocaleString() : "—",
      hint:
        repoReturnedCount === null
          ? "Unavailable"
          : repoHasMore
            ? "Loaded page (more available)"
            : "Loaded page",
    },
    {
      label: "Workflow runs",
      value: workflowTotalCount !== null ? workflowTotalCount.toLocaleString() : "—",
      hint: selectedRepoName ? `Total for ${selectedRepoName}` : "Select a repository",
    },
    {
      label: "Successful",
      value: runStats ? runStats.success.toLocaleString() : "—",
      hint: scopeHint,
      valueClass: runStats && runStats.success > 0 ? "text-success" : "text-foreground",
    },
    {
      label: "Failed",
      value: runStats ? runStats.failed.toLocaleString() : "—",
      hint: scopeHint,
      valueClass: runStats && runStats.failed > 0 ? "text-danger" : "text-foreground",
    },
    {
      label: "In progress",
      value: runStats ? runStats.inProgress.toLocaleString() : "—",
      hint: scopeHint,
      valueClass: runStats && runStats.inProgress > 0 ? "text-primary" : "text-foreground",
    },
    {
      label: "Queued",
      value: runStats ? runStats.queued.toLocaleString() : "—",
      hint: scopeHint,
    },
  ];

  return (
    <section
      aria-label="GitHub overview metrics"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="flex flex-col rounded-card border border-border bg-surface p-4 shadow-card"
        >
          <span className="text-xs font-medium text-secondary-foreground">{card.label}</span>
          <span
            className={cn(
              "tabular mt-2 text-2xl font-semibold tracking-tight",
              card.valueClass ?? "text-foreground",
            )}
          >
            {card.value}
          </span>
          <span className="mt-1 truncate text-[11px] text-muted-foreground" title={card.hint}>
            {card.hint}
          </span>
        </div>
      ))}
    </section>
  );
}
