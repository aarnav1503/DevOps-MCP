import { Check, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { McpPromptDefinition } from "../types/assistant.types";

export interface PromptLibraryProps {
  prompts: readonly McpPromptDefinition[];
}

export function PromptLibrary({ prompts }: PromptLibraryProps) {
  const [selected, setSelected] = useState<McpPromptDefinition>(prompts[0]!);
  const [argValues, setArgValues] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);

  const handleSelectPrompt = (prompt: McpPromptDefinition) => {
    setSelected(prompt);
    setArgValues({});
    setCopied(false);
  };

  const missingRequired = useMemo(
    () =>
      selected.args.filter(
        (arg) => arg.required && !(argValues[arg.name] ?? "").trim(),
      ),
    [selected, argValues],
  );

  const invocationPayload = useMemo(() => {
    const provided: Record<string, string> = {};
    for (const arg of selected.args) {
      const val = (argValues[arg.name] ?? "").trim();
      if (val.length > 0) provided[arg.name] = val;
    }
    return JSON.stringify(
      {
        prompt: selected.name,
        arguments: provided,
      },
      null,
      2,
    );
  }, [selected, argValues]);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(invocationPayload);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Prompt list */}
      <div className="space-y-2 rounded-card border border-border bg-surface p-4 shadow-card lg:col-span-5">
        <div className="mb-2">
          <h3 className="text-sm font-semibold text-foreground">Registered MCP Prompts</h3>
          <p className="mt-0.5 text-[11px] text-secondary-foreground">
            Exact prompt templates from <code className="font-mono">devops.prompts.ts</code>.
          </p>
        </div>
        <div className="divide-y divide-border rounded-control border border-border">
          {prompts.map((prompt) => {
            const active = selected.name === prompt.name;
            return (
              <button
                key={prompt.name}
                type="button"
                onClick={() => handleSelectPrompt(prompt)}
                className={cn(
                  "flex w-full flex-col gap-1 px-3 py-2.5 text-left transition-colors",
                  active ? "bg-primary-subtle" : "hover:bg-background/70",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-foreground">{prompt.title}</span>
                  <span className="rounded-[5px] border border-border bg-background px-1.5 py-0.5 text-[10px] uppercase text-secondary-foreground">
                    {prompt.category}
                  </span>
                </div>
                <code className="font-mono text-[11px] text-primary">{prompt.name}</code>
                <p className="text-[11px] text-muted-foreground">{prompt.description}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Prompt arguments builder */}
      <div className="space-y-4 rounded-card border border-border bg-surface p-5 shadow-card lg:col-span-7">
        <div className="border-b border-border pb-3">
          <h3 className="text-sm font-semibold text-foreground">{selected.title}</h3>
          <p className="mt-1 text-xs text-secondary-foreground">{selected.description}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Prompts execute inside an MCP-compatible AI client (Claude Desktop, Cursor, etc.). Fill
            the validated arguments below and copy the invocation payload.
          </p>
        </div>

        <div className="space-y-3">
          {selected.args.map((arg) => (
            <div key={arg.name} className="space-y-1">
              <label
                htmlFor={`prompt-arg-${arg.name}`}
                className="flex items-center gap-1.5 text-xs font-medium text-foreground"
              >
                <code className="font-mono">{arg.name}</code>
                {arg.required ? (
                  <span className="text-[10px] font-medium text-danger">required</span>
                ) : (
                  <span className="text-[10px] font-normal text-muted-foreground">optional</span>
                )}
              </label>
              <p className="text-[11px] text-muted-foreground">{arg.description}</p>
              {arg.options ? (
                <select
                  id={`prompt-arg-${arg.name}`}
                  value={argValues[arg.name] ?? ""}
                  onChange={(event) =>
                    setArgValues((prev) => ({ ...prev, [arg.name]: event.target.value }))
                  }
                  className="h-8 w-full rounded-control border border-border bg-surface px-2.5 text-xs text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                >
                  <option value="">Default / omit</option>
                  {arg.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id={`prompt-arg-${arg.name}`}
                  type="text"
                  value={argValues[arg.name] ?? ""}
                  onChange={(event) =>
                    setArgValues((prev) => ({ ...prev, [arg.name]: event.target.value }))
                  }
                  placeholder={arg.placeholder}
                  className="h-8 w-full rounded-control border border-border bg-surface px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              )}
            </div>
          ))}
        </div>

        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
              MCP Invocation Payload
            </span>
            <button
              type="button"
              onClick={handleCopy}
              disabled={missingRequired.length > 0}
              title={
                missingRequired.length > 0
                  ? `Fill required fields: ${missingRequired.map((a) => a.name).join(", ")}`
                  : "Copy MCP prompt payload"
              }
              className="inline-flex h-7 items-center gap-1.5 rounded-control border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-background disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-success" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  Copy payload
                </>
              )}
            </button>
          </div>
          {missingRequired.length > 0 && (
            <p className="text-[11px] text-warning">
              Required arguments missing:{" "}
              {missingRequired.map((arg) => arg.name).join(", ")}
            </p>
          )}
          <pre className="overflow-auto whitespace-pre-wrap break-words rounded-control border border-border bg-foreground p-3 font-mono text-[11px] text-white">
            {invocationPayload}
          </pre>
        </div>
      </div>
    </div>
  );
}
