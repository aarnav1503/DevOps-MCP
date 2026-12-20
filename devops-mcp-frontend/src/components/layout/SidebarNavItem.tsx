import { NavLink } from "react-router-dom";
import type { NavItemConfig } from "@/config/navigation";
import { cn } from "@/lib/utils";

export interface SidebarNavItemProps {
  item: NavItemConfig;
  collapsed?: boolean;
  onSelect?: () => void;
}

export function SidebarNavItem({
  item,
  collapsed = false,
  onSelect,
}: SidebarNavItemProps) {
  const Icon = item.icon;

  return (
    <div className="group relative">
      <NavLink
        to={item.path}
        end={item.path === "/"}
        onClick={onSelect}
        aria-label={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          cn(
            "flex h-9 items-center rounded-control text-[13px] font-medium transition-colors",
            collapsed ? "justify-center px-0" : "gap-2.5 px-2.5",
            isActive
              ? "bg-primary-subtle text-primary"
              : "text-secondary-foreground hover:bg-background hover:text-foreground",
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon
              className={cn(
                "h-4 w-4 shrink-0 transition-colors",
                isActive
                  ? "text-primary"
                  : "text-muted-foreground group-hover:text-foreground",
              )}
              aria-hidden="true"
            />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </>
        )}
      </NavLink>

      {collapsed && (
        <span
          role="tooltip"
          className="pointer-events-none absolute left-full top-1/2 z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-control border border-border bg-foreground px-2.5 py-1 text-xs font-medium text-surface opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
        >
          {item.label}
        </span>
      )}
    </div>
  );
}
