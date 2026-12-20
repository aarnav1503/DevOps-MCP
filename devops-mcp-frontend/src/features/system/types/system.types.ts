/**
 * Re-exported exact types matching GET /api/v1/system/metrics
 * (verified against src/api/routes/system.routes.ts and src/services/system.service.ts).
 * Also reuses centralized F2 resource threshold defaults so thresholds stay consistent.
 */
export {
  DEFAULT_RESOURCE_THRESHOLDS,
  type CpuInfo,
  type DiskFilesystemInfo,
  type DiskInfo,
  type MemoryInfo,
  type ResourceThresholdConfig,
  type SystemInfo,
  type SystemMetricsSnapshot,
} from "@/features/overview/types/dashboard.types";

export type RefreshIntervalOption = 0 | 10_000 | 30_000 | 60_000;

export const REFRESH_INTERVAL_OPTIONS: ReadonlyArray<{
  value: RefreshIntervalOption;
  label: string;
}> = [
  { value: 10_000, label: "10s" },
  { value: 30_000, label: "30s" },
  { value: 60_000, label: "60s" },
  { value: 0, label: "Off" },
];
