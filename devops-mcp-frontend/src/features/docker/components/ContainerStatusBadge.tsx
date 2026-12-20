import { cn } from "@/lib/utils";

export function ContainerStatusBadge({ state }: { state: string }) {
  const lower = state.toLowerCase();

  let badgeClass = "border-border bg-background text-secondary-foreground";
  let dotClass = "bg-muted-foreground";

  if (lower === "running") {
    badgeClass = "border-success/20 bg-success/10 text-success";
    dotClass = "bg-success";
  } else if (lower === "paused" || lower === "restarting" || lower === "created") {
    badgeClass = "border-warning/25 bg-warning/10 text-warning";
    dotClass = "bg-warning";
  } else if (lower === "dead") {
    badgeClass = "border-danger/25 bg-danger/10 text-danger";
    dotClass = "bg-danger";
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-medium capitalize",
        badgeClass,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dotClass)} aria-hidden="true" />
      {state || "unknown"}
    </span>
  );
}
