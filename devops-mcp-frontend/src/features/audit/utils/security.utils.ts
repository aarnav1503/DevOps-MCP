import type { AuditRecord, AuditTimePreset } from "../types/security.types";

export { formatDateTime, formatTime } from "@/features/overview/utils/format";

export interface OutcomeBadgeMeta {
  label: string;
  badgeClass: string;
  dotClass: string;
}

/**
 * Centralized mapping for audit outcome values.
 * Unknown outcomes fall back cleanly to a neutral style.
 */
export function getOutcomeMeta(outcome: string | null | undefined): OutcomeBadgeMeta {
  switch ((outcome ?? "").toLowerCase()) {
    case "success":
      return {
        label: "Success",
        badgeClass: "border-success/25 bg-success/10 text-success",
        dotClass: "bg-success",
      };
    case "denied":
      return {
        label: "Denied",
        badgeClass: "border-danger/30 bg-danger/10 text-danger",
        dotClass: "bg-danger",
      };
    case "error":
      return {
        label: "Error",
        badgeClass: "border-warning/30 bg-warning/10 text-warning",
        dotClass: "bg-warning",
      };
    default:
      return {
        label: outcome && outcome.trim().length > 0 ? outcome : "Unknown",
        badgeClass: "border-border bg-background text-secondary-foreground",
        dotClass: "bg-muted-foreground",
      };
  }
}

const CATEGORY_LABELS: Record<string, string> = {
  status: "Status & Audit",
  system: "System",
  docker: "Docker",
  logs: "Logs",
  health: "Health",
  github: "GitHub",
  unknown: "Unknown",
};

export function formatCategoryLabel(category: string | null | undefined): string {
  if (!category || category.trim().length === 0) return "Unknown";
  return CATEGORY_LABELS[category.toLowerCase()] ?? category;
}

export function resolveAuditSinceIso(
  preset: AuditTimePreset,
  anchorMs: number,
): string | undefined {
  switch (preset) {
    case "15m":
      return new Date(anchorMs - 15 * 60_000).toISOString();
    case "1h":
      return new Date(anchorMs - 60 * 60_000).toISOString();
    case "24h":
      return new Date(anchorMs - 24 * 60 * 60_000).toISOString();
    case "all":
      return undefined;
  }
}

export function summarizeAuditRecords(records: AuditRecord[]): {
  success: number;
  denied: number;
  error: number;
  other: number;
  byCategory: Array<{ category: string; count: number }>;
  byTransport: Array<{ transport: string; count: number }>;
} {
  let success = 0;
  let denied = 0;
  let error = 0;
  let other = 0;
  const catMap = new Map<string, number>();
  const transportMap = new Map<string, number>();

  for (const record of records) {
    const out = (record.outcome ?? "").toLowerCase();
    if (out === "success") success++;
    else if (out === "denied") denied++;
    else if (out === "error") error++;
    else other++;

    const cat = record.category || "unknown";
    catMap.set(cat, (catMap.get(cat) ?? 0) + 1);

    const transport = record.transport || "unknown";
    transportMap.set(transport, (transportMap.get(transport) ?? 0) + 1);
  }

  return {
    success,
    denied,
    error,
    other,
    byCategory: [...catMap.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    byTransport: [...transportMap.entries()]
      .map(([transport, count]) => ({ transport, count }))
      .sort((a, b) => b.count - a.count),
  };
}

export function safeFormatJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? {}, null, 2);
  } catch {
    return "[Unable to format metadata]";
  }
}
