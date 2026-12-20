import {
  Bell,
  ChevronDown,
  Menu,
  RefreshCw,
  Settings,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { findNavItemByPath } from "@/config/navigation";
import { useBackendStatus } from "@/hooks/useBackendStatus";
import { cn } from "@/lib/utils";
import { env } from "@/utils/env";

export interface TopHeaderProps {
  onOpenMobileMenu: () => void;
}

type OpenMenu = "notifications" | "profile" | null;

function formatEnvironmentLabel(): string {
  const mode = import.meta.env.MODE;
  if (!mode) return "Development";
  return mode.charAt(0).toUpperCase() + mode.slice(1);
}

export function TopHeader({ onOpenMobileMenu }: TopHeaderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const backend = useBackendStatus();

  const currentItem = findNavItemByPath(location.pathname);
  const pageTitle = currentItem?.label ?? "Page Not Found";
  const pageSubtitle = currentItem?.description;

  useEffect(() => {
    setOpenMenu(null);
  }, [location.pathname]);

  useEffect(() => {
    if (openMenu === null) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (actionsRef.current && !actionsRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

  const statusMeta =
    backend.state === "connected"
      ? {
          dotClass: "bg-success",
          label: "Connected",
          title: `Backend reachable at ${env.apiBaseUrl}${backend.version ? ` (v${backend.version})` : ""}. Click to recheck.`,
        }
      : backend.state === "disconnected"
        ? {
            dotClass: "bg-danger",
            label: "Offline",
            title: `Backend unreachable at ${env.apiBaseUrl}. Click to retry.`,
          }
        : {
            dotClass: "bg-muted-foreground",
            label: "Checking",
            title: `Checking backend liveness at ${env.apiBaseUrl}/api/v1/health`,
          };

  return (
    <header className="sticky top-0 z-30 flex h-header shrink-0 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-border text-secondary-foreground transition-colors hover:bg-background hover:text-foreground md:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm">
            <span className="hidden text-muted-foreground sm:inline">DevOps MCP</span>
            <span className="hidden text-muted-foreground sm:inline" aria-hidden="true">
              /
            </span>
            <span className="truncate font-semibold text-foreground">{pageTitle}</span>
          </div>
          {pageSubtitle && (
            <p className="hidden truncate text-xs text-secondary-foreground lg:block">
              {pageSubtitle}
            </p>
          )}
        </div>
      </div>

      <div ref={actionsRef} className="relative flex shrink-0 items-center gap-2">
        {/* Informational environment indicator */}
        <span
          className="hidden items-center rounded-[6px] border border-border bg-background px-2.5 py-1 text-xs font-medium text-secondary-foreground sm:inline-flex"
          title={`Running in ${formatEnvironmentLabel()} mode`}
        >
          {formatEnvironmentLabel()}
        </span>

        {/* Live backend liveness status */}
        <button
          type="button"
          onClick={backend.recheck}
          title={statusMeta.title}
          aria-label={`Backend API status: ${statusMeta.label}. Click to recheck.`}
          className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-border bg-surface px-2.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-background hover:text-foreground"
        >
          <span
            className={cn(
              "h-2 w-2 shrink-0 rounded-full",
              statusMeta.dotClass,
              backend.isFetching && "animate-pulse",
            )}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">{statusMeta.label}</span>
          <RefreshCw
            className={cn(
              "h-3 w-3 text-muted-foreground",
              backend.isFetching && "animate-spin",
            )}
            aria-hidden="true"
          />
        </button>

        {/* Notifications popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() =>
              setOpenMenu((prev) => (prev === "notifications" ? null : "notifications"))
            }
            aria-label="Notifications"
            aria-expanded={openMenu === "notifications"}
            aria-haspopup="true"
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-control border border-transparent text-secondary-foreground transition-colors hover:bg-background hover:text-foreground",
              openMenu === "notifications" && "border-border bg-background text-foreground",
            )}
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </button>

          {openMenu === "notifications" && (
            <div
              role="region"
              aria-label="Notifications"
              className="absolute right-0 mt-2 w-72 rounded-card border border-border bg-surface p-4 shadow-md"
            >
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <h2 className="text-sm font-semibold text-foreground">Notifications</h2>
              </div>
              <div className="flex flex-col items-center py-6 text-center">
                <Bell className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">No notifications</p>
                <p className="mt-0.5 text-xs text-secondary-foreground">
                  Alerts and incident notices will appear here in a future phase.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Profile menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((prev) => (prev === "profile" ? null : "profile"))}
            aria-label="Operator menu"
            aria-expanded={openMenu === "profile"}
            aria-haspopup="menu"
            className={cn(
              "flex h-9 items-center gap-1.5 rounded-control border border-transparent px-1.5 text-secondary-foreground transition-colors hover:bg-background hover:text-foreground",
              openMenu === "profile" && "border-border bg-background text-foreground",
            )}
          >
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-background text-secondary-foreground"
              aria-hidden="true"
            >
              <User className="h-3.5 w-3.5" />
            </span>
            <ChevronDown className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
          </button>

          {openMenu === "profile" && (
            <div
              role="menu"
              aria-label="Operator menu"
              className="absolute right-0 mt-2 w-60 rounded-card border border-border bg-surface p-1.5 shadow-md"
            >
              <div className="border-b border-border px-2.5 py-2">
                <p className="text-sm font-medium text-foreground">Local Session</p>
                <p className="text-xs text-secondary-foreground">
                  Read-only mode · {formatEnvironmentLabel()}
                </p>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenu(null);
                    navigate("/settings");
                  }}
                  className="flex w-full items-center gap-2 rounded-control px-2.5 py-2 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-background"
                >
                  <Settings className="h-4 w-4 text-secondary-foreground" aria-hidden="true" />
                  Settings
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
