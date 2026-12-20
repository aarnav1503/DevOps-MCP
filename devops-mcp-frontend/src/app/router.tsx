import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";

const OverviewPage = lazy(() => import("@/features/overview/OverviewPage"));
const SystemPage = lazy(() => import("@/features/system/SystemPage"));
const DockerPage = lazy(() => import("@/features/docker/DockerPage"));
const LogsPage = lazy(() => import("@/features/logs/LogsPage"));
const HealthPage = lazy(() => import("@/features/health/HealthPage"));
const GitHubPage = lazy(() => import("@/features/github/GitHubPage"));
const AuditPage = lazy(() => import("@/features/audit/AuditPage"));
const AssistantPage = lazy(() => import("@/features/assistant/AssistantPage"));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage"));
const NotFoundPage = lazy(() => import("@/features/errors/NotFoundPage"));

function RouteFallback() {
  return (
    <div aria-label="Loading page" className="space-y-4">
      <div className="h-10 w-56 animate-pulse rounded-control bg-border/60" />
      <div className="h-44 animate-pulse rounded-card border border-border bg-surface" />
      <div className="h-64 animate-pulse rounded-card border border-border bg-surface" />
    </div>
  );
}

function withSuspense(element: ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { path: "/", element: withSuspense(<OverviewPage />) },
      { path: "/system", element: withSuspense(<SystemPage />) },
      { path: "/docker", element: withSuspense(<DockerPage />) },
      { path: "/logs", element: withSuspense(<LogsPage />) },
      { path: "/health", element: withSuspense(<HealthPage />) },
      { path: "/github", element: withSuspense(<GitHubPage />) },
      { path: "/audit", element: withSuspense(<AuditPage />) },
      { path: "/assistant", element: withSuspense(<AssistantPage />) },
      { path: "/settings", element: withSuspense(<SettingsPage />) },
      { path: "*", element: withSuspense(<NotFoundPage />) },
    ],
  },
]);
