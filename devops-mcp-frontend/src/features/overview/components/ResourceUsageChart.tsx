import { LineChart as LineChartIcon } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HistoricalMetricPoint } from "../types/dashboard.types";
import { formatPercent, formatTime } from "../utils/format";

export interface ResourceUsageChartProps {
  title: string;
  currentValue: number | null;
  history?: HistoricalMetricPoint[];
  strokeColor?: string;
}

export function ResourceUsageChart({
  title,
  currentValue,
  history,
  strokeColor = "#2563EB",
}: ResourceUsageChartProps) {
  const hasHistory = Array.isArray(history) && history.length >= 2;

  return (
    <article className="flex flex-col rounded-card border border-border bg-surface p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">Historical trend</p>
        </div>
        <span className="tabular text-sm font-semibold text-foreground">
          {formatPercent(currentValue)}
        </span>
      </div>

      {hasHistory ? (
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={history} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF1" vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={(value: string) => formatTime(value)}
                tick={{ fontSize: 11, fill: "#94A3B8" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tickFormatter={(v: number) => `${v}%`}
                tick={{ fontSize: 11, fill: "#94A3B8" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(value: number) => [formatPercent(value), title]}
                labelFormatter={(label: string) => formatTime(label)}
                contentStyle={{
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #E5EAF1",
                  borderRadius: "8px",
                  fontSize: "12px",
                  color: "#17243B",
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={strokeColor}
                strokeWidth={2}
                fill={strokeColor}
                fillOpacity={0.08}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="flex h-52 flex-col items-center justify-center rounded-control border border-dashed border-border bg-background/60 px-4 text-center">
          <LineChartIcon className="mb-2 h-5 w-5 text-muted-foreground" aria-hidden="true" />
          <p className="text-xs font-medium text-foreground">
            Historical monitoring data is not currently available
          </p>
          <p className="mt-1 max-w-xs text-[11px] text-secondary-foreground">
            The backend currently reports point-in-time snapshots only. This chart will populate
            once time-series history is exposed.
          </p>
        </div>
      )}
    </article>
  );
}
