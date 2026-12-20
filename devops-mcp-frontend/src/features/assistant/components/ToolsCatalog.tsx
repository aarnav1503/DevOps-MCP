import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { McpToolDefinition } from "../types/assistant.types";

export interface ToolsCatalogProps {
  tools: readonly McpToolDefinition[];
}

export function ToolsCatalog({ tools }: ToolsCatalogProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return tools.filter((tool) => {
      if (category !== "all" && tool.category !== category) return false;
      if (term.length === 0) return true;
      return (
        tool.name.toLowerCase().includes(term) ||
        tool.operation.toLowerCase().includes(term) ||
        tool.description.toLowerCase().includes(term)
      );
    });
  }, [tools, query, category]);

  return (
    <section
      aria-label="Registered read-only MCP tools"
      className="rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <div className="mb-4 flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search MCP tools"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search tool name or description…"
            className="h-8 w-full rounded-control border border-border bg-surface pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear tool search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <select
          aria-label="Filter tools by category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="h-8 rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
        >
          <option value="all">All categories ({tools.length})</option>
          <option value="status">Status</option>
          <option value="system">System</option>
          <option value="docker">Docker</option>
          <option value="logs">Logs</option>
          <option value="health">Health</option>
          <option value="github">GitHub</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Tool Name</th>
              <th className="py-2 pr-3 font-medium">Category</th>
              <th className="py-2 pr-3 font-medium">Mode</th>
              <th className="py-2 pr-3 font-medium">Operation</th>
              <th className="py-2 font-medium">Description</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtered.map((tool) => (
              <tr key={tool.name} className="hover:bg-background/60">
                <td className="whitespace-nowrap py-2.5 pr-3 font-mono font-medium text-foreground">
                  {tool.name}
                </td>
                <td className="whitespace-nowrap py-2.5 pr-3 capitalize text-secondary-foreground">
                  {tool.category}
                </td>
                <td className="whitespace-nowrap py-2.5 pr-3">
                  <span className="rounded-[5px] border border-success/25 bg-success/10 px-1.5 py-0.5 text-[10px] font-medium uppercase text-success">
                    {tool.mode}
                  </span>
                </td>
                <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[11px] text-muted-foreground">
                  {tool.operation}
                </td>
                <td className="py-2.5 text-secondary-foreground">{tool.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
