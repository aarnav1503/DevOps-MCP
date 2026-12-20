import { LineChart as LineChartIcon } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  DEFAULT_RESOURCE_THRESHOLDS,
  type SystemMetricsSnapshot,
} from "../types/system.types";
import { formatPercent } from "../utils/system-format";

export interface ResourceVisualizationProps {
  snapshot: SystemMetricsSnapshot;
}

function barColor(value: number): string {
  if (value >= DEFAULT_RESOURCE_THRESHOLDS.critical) return "#DC2626";
  if (value >= DEFAULT_RESOURCE_THRESHOLDS.warning) return "#D97706";
  return "#2563EB";
}

export function ResourceVisualization({ snapshot }: ResourceVisualizationProps) {
  const summaryData: Array<{ name: string; usage: number }> = [];
  if (snapshot.cpu?.usagePercent !== null && snapshot.cpu?.usagePercent !== undefined) {
    summaryData.push({ name: "CPU", usage: snapshot.cpu.usagePercent });
  }
  if (snapshot.memory?.usagePercent !== null && snapshot.memory?.usagePercent !== undefined) {
    summaryData.push({ name: "Memory", usage: snapshot.memory.usagePercent });
  }
  if (
    snapshot.disk?.totals.usagePercent !== null &&
    snapshot.disk?.totals.usagePercent !== undefined
  ) {
    summaryData.push({ name: "Disk", usage: snapshot.disk.totals.usagePercent });
  }

  return (
    <section
      aria-label="Resource visualization"
      className="grid gap-4 lg:grid-cols-2"
    >
      <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-foreground">
            Current Resource Utilization
          </h2>
          <p className="text-xs text-muted-foreground">
            Point-in-time snapshot comparison (%)
          </p>
        </div>

        {summaryData.length === 0 ? (
          <div className="flex h-52 items-center justify-center rounded-control border border-dashed border-border bg-background/60 text-xs text-secondary-foreground">
            No current utilization percentages are available to chart.
          </div>
        ) : (
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summaryData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tickFormatter={(val: number) => `${val}%`}
                  tick={{ fontSize: 11, fill: "#94A3B8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={60}
                  tick={{ fontSize: 12, fill: "#17243B", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(value: number) => [formatPercent(value), "Utilization"]}
                  cursor={{ fill: "#EFF6FF" }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E5EAF1",
                    borderRadius: "8px",
                    fontSize: "12px",
                    color: "#17243B",
                  }}
                />
                <Bar dataKey="usage" radius={[0, 6, 6, 0]} barSize={24} isAnimationActive={false}>
                  {summaryData.map((entry) => (
                    <Cell key={entry.name} fill={barColor(entry.usage)} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </article>

      <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-foreground">
            Historical Time-Series Trends
          </h2>
          <p className="text-xs text-muted-foreground">
            CPU, memory, and disk history
          </p>
        </div>

        <div className="flex h-52 flex-col items-center justify-center rounded-control border border-dashed border-border bg-background/60 px-6 text-center">
          <LineChartIcon className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-xs font-medium text-foreground">
            Historical metrics are not exposed by the backend
          </p>
          <p className="mt-1 max-w-sm text-[11px] text-secondary-foreground">
            <code className="text-[11px]">GET /api/v1/system/metrics</code> returns live
            point-in-time snapshots only. Time-series charts are intentionally omitted until
            persistent metric history is available.
          </p>
        </div>
      </article>
    </section>
  );
}
