import {
  Activity,
  Bot,
  Container,
  GitBranch,
  HeartPulse,
  LayoutDashboard,
  ScrollText,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export interface NavItemConfig {
  id: string;
  label: string;
  path: string;
  description: string;
  phase: string;
  icon: LucideIcon;
}

export interface NavGroupConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}

export const NAV_GROUPS: readonly NavGroupConfig[] = [
  {
    id: "main",
    label: "Main",
    items: [
      {
        id: "overview",
        label: "Overview",
        path: "/",
        description: "Unified health, resource, container, and activity summary.",
        phase: "F2",
        icon: LayoutDashboard,
      },
      {
        id: "system",
        label: "System Monitoring",
        path: "/system",
        description: "Host CPU, memory, disk usage, uptime, and running processes.",
        phase: "F3",
        icon: Activity,
      },
      {
        id: "docker",
        label: "Docker",
        path: "/docker",
        description: "Container inventory, inspection, resource stats, and logs.",
        phase: "F4",
        icon: Container,
      },
      {
        id: "logs",
        label: "Logs Explorer",
        path: "/logs",
        description: "Searchable host and container logs, error groups, and spikes.",
        phase: "F5",
        icon: ScrollText,
      },
      {
        id: "health",
        label: "Service Health",
        path: "/health",
        description: "Monitored HTTP/HTTPS endpoint status, latency, and failures.",
        phase: "F6",
        icon: HeartPulse,
      },
    ],
  },
  {
    id: "integrations",
    label: "Integrations",
    items: [
      {
        id: "github",
        label: "GitHub & CI/CD",
        path: "/github",
        description: "Repositories, commits, pull requests, and Actions workflows.",
        phase: "F7",
        icon: GitBranch,
      },
    ],
  },
  {
    id: "management",
    label: "Management",
    items: [
      {
        id: "audit",
        label: "Security & Audit",
        path: "/audit",
        description: "Permission policy overview and redacted MCP/API audit trail.",
        phase: "F8",
        icon: ShieldCheck,
      },
      {
        id: "assistant",
        label: "AI Assistant",
        path: "/assistant",
        description: "MCP tool catalogue, resources, and incident investigation prompts.",
        phase: "F8",
        icon: Bot,
      },
    ],
  },
  {
    id: "preferences",
    label: "Preferences",
    items: [
      {
        id: "settings",
        label: "Settings",
        path: "/settings",
        description: "Dashboard connection preferences, polling, and display options.",
        phase: "F9",
        icon: Settings,
      },
    ],
  },
];

export const ALL_NAV_ITEMS: readonly NavItemConfig[] = NAV_GROUPS.flatMap((group) => group.items);

export function findNavItemByPath(pathname: string): NavItemConfig | undefined {
  if (pathname === "/") {
    return ALL_NAV_ITEMS.find((item) => item.path === "/");
  }
  return ALL_NAV_ITEMS.find(
    (item) => item.path !== "/" && (pathname === item.path || pathname.startsWith(`${item.path}/`)),
  );
}
