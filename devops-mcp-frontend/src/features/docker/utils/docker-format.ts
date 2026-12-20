import type {
  ContainerPortInfo,
  ContainerSummary,
  DockerContainerCounts,
} from "../types/docker.types";

export {
  formatBytes,
  formatDateTime,
  formatPercent,
  formatTime,
} from "@/features/overview/utils/format";

const SENSITIVE_KEY_PATTERN =
  /(token|secret|password|passwd|api[-_]?key|auth|credential|cookie|private[-_]?key)/i;

export function redactLabelValue(key: string, value: string): string {
  return SENSITIVE_KEY_PATTERN.test(key) ? "[REDACTED]" : value;
}

export function formatContainerPorts(ports: ContainerPortInfo[]): string {
  if (!ports || ports.length === 0) return "—";
  const formatted = ports.slice(0, 3).map((port) => {
    const proto = port.type ? `/${port.type}` : "";
    return port.publicPort !== null
      ? `${port.publicPort}→${port.privatePort}${proto}`
      : `${port.privatePort}${proto}`;
  });
  const suffix = ports.length > 3 ? ` +${ports.length - 3}` : "";
  return `${formatted.join(", ")}${suffix}`;
}

export function computeContainerCounts(
  containers: ContainerSummary[],
  reportedTotal?: number,
): DockerContainerCounts {
  let running = 0;
  let exited = 0;
  let paused = 0;
  let other = 0;

  for (const container of containers) {
    const state = container.state.toLowerCase();
    if (state === "running") running++;
    else if (state === "exited") exited++;
    else if (state === "paused") paused++;
    else other++;
  }

  return {
    total: reportedTotal ?? containers.length,
    running,
    exited,
    paused,
    other,
  };
}

export function textOrDash(value: string | null | undefined): string {
  if (!value || value.trim().length === 0) return "—";
  return value.trim();
}
