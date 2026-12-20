import { ArrowDown, ArrowUp, ArrowUpDown, Check, Copy } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type {
  ContainerSortField,
  ContainerSummary,
  SortDirection,
} from "../types/docker.types";
import {
  formatContainerPorts,
  formatDateTime,
} from "../utils/docker-format";
import { ContainerStatusBadge } from "./ContainerStatusBadge";

export interface ContainerTableProps {
  containers: ContainerSummary[];
  selectedId: string | null;
  sortField: ContainerSortField;
  sortDirection: SortDirection;
  onSort: (field: ContainerSortField) => void;
  onSelect: (container: ContainerSummary) => void;
}

function SortIcon({
  field,
  activeField,
  direction,
}: {
  field: ContainerSortField;
  activeField: ContainerSortField;
  direction: SortDirection;
}) {
  if (field !== activeField) {
    return <ArrowUpDown className="h-3 w-3 text-muted-foreground/70" aria-hidden="true" />;
  }
  return direction === "asc" ? (
    <ArrowUp className="h-3 w-3 text-primary" aria-hidden="true" />
  ) : (
    <ArrowDown className="h-3 w-3 text-primary" aria-hidden="true" />
  );
}

export function ContainerTable({
  containers,
  selectedId,
  sortField,
  sortDirection,
  onSort,
  onSelect,
}: ContainerTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (id: string) => {
    void navigator.clipboard?.writeText(id);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1_500);
  };

  const sortButton = (label: string, field: ContainerSortField) => (
    <button
      type="button"
      onClick={() => onSort(field)}
      className="inline-flex items-center gap-1 font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
    >
      {label}
      <SortIcon field={field} activeField={sortField} direction={sortDirection} />
    </button>
  );

  return (
    <>
      {/* Desktop / tablet table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px]">
              <th className="py-2.5 pr-4">{sortButton("Name", "name")}</th>
              <th className="py-2.5 pr-4 font-semibold uppercase tracking-wide text-muted-foreground">
                ID
              </th>
              <th className="py-2.5 pr-4">{sortButton("Image", "image")}</th>
              <th className="py-2.5 pr-4">{sortButton("State", "state")}</th>
              <th className="py-2.5 pr-4 font-semibold uppercase tracking-wide text-muted-foreground">
                Status
              </th>
              <th className="py-2.5 pr-4 font-semibold uppercase tracking-wide text-muted-foreground">
                Ports
              </th>
              <th className="py-2.5 text-right">{sortButton("Created", "createdAt")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {containers.map((container) => {
              const selected = selectedId === container.id;
              return (
                <tr
                  key={container.id}
                  onClick={() => onSelect(container)}
                  className={cn(
                    "cursor-pointer transition-colors",
                    selected ? "bg-primary-subtle/60" : "hover:bg-background/70",
                  )}
                >
                  <td className="max-w-[200px] truncate py-3 pr-4 font-semibold text-foreground">
                    {container.name}
                  </td>
                  <td
                    className="py-3 pr-4"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      <code
                        className="tabular rounded bg-background px-1.5 py-0.5 text-[11px] text-secondary-foreground"
                        title={container.id}
                      >
                        {container.shortId}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(container.id)}
                        aria-label={`Copy full ID for ${container.name}`}
                        title="Copy full container ID"
                        className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
                      >
                        {copiedId === container.id ? (
                          <Check className="h-3 w-3 text-success" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3 w-3" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </td>
                  <td
                    className="max-w-[200px] truncate py-3 pr-4 text-secondary-foreground"
                    title={container.image}
                  >
                    {container.image}
                  </td>
                  <td className="py-3 pr-4">
                    <ContainerStatusBadge state={container.state} />
                  </td>
                  <td className="max-w-[160px] truncate py-3 pr-4 text-secondary-foreground">
                    {container.status}
                  </td>
                  <td className="tabular max-w-[150px] truncate py-3 pr-4 text-secondary-foreground">
                    {formatContainerPorts(container.ports)}
                  </td>
                  <td className="tabular whitespace-nowrap py-3 text-right text-secondary-foreground">
                    {formatDateTime(container.createdAt)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked cards */}
      <ul className="space-y-3 md:hidden">
        {containers.map((container) => {
          const selected = selectedId === container.id;
          return (
            <li key={`m-${container.id}`}>
              <button
                type="button"
                onClick={() => onSelect(container)}
                className={cn(
                  "w-full rounded-control border p-3.5 text-left text-xs transition-colors",
                  selected
                    ? "border-primary bg-primary-subtle/50"
                    : "border-border bg-background/40 hover:border-primary/40",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">{container.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{container.image}</p>
                  </div>
                  <ContainerStatusBadge state={container.state} />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-[11px] text-secondary-foreground">
                  <code className="tabular">{container.shortId}</code>
                  <span>{formatContainerPorts(container.ports)}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {container.status} · {formatDateTime(container.createdAt)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
