import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { NAV_GROUPS } from "@/config/navigation";
import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";
import { SidebarNavItem } from "./SidebarNavItem";

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "sticky top-0 z-40 hidden h-screen shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 md:flex",
        collapsed ? "w-[68px]" : "w-sidebar",
      )}
    >
      <div
        className={cn(
          "flex h-header shrink-0 items-center border-b border-border",
          collapsed ? "justify-center px-2" : "px-4",
        )}
      >
        <BrandMark collapsed={collapsed} />
      </div>

      <nav
        className={cn(
          "flex-1 px-3 py-4",
          collapsed ? "overflow-visible" : "overflow-y-auto",
        )}
      >
        <div className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.id}>
              {!collapsed ? (
                <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </div>
              ) : (
                <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden="true" />
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.id}>
                    <SidebarNavItem item={item} collapsed={collapsed} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <div className="shrink-0 border-t border-border p-3">
        <div className="group relative">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className={cn(
              "flex h-9 w-full items-center rounded-control text-[13px] font-medium text-secondary-foreground transition-colors hover:bg-background hover:text-foreground",
              collapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Collapse sidebar</span>
              </>
            )}
          </button>
          {collapsed && (
            <span
              role="tooltip"
              className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-control border border-border bg-foreground px-2.5 py-1 text-xs font-medium text-surface opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
            >
              Expand sidebar
            </span>
          )}
        </div>
      </div>
    </aside>
  );
}
