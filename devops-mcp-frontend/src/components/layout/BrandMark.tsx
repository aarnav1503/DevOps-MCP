import { cn } from "@/lib/utils";

export function BrandMark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5",
        collapsed ? "justify-center" : "min-w-0",
      )}
    >
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground"
        aria-hidden="true"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="4" width="18" height="6" rx="1.5" />
          <rect x="3" y="14" width="18" height="6" rx="1.5" />
          <path d="M7 7h.01" />
          <path d="M7 17h.01" />
        </svg>
      </div>
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold tracking-tight text-foreground">
            DevOps MCP
          </div>
          <div className="truncate text-[11px] font-medium text-muted-foreground">
            Infrastructure Observability
          </div>
        </div>
      )}
    </div>
  );
}
