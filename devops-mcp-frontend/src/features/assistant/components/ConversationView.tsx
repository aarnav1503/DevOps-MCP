import { Bot, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatTime } from "@/features/overview/utils/format";
import type { AssistantMessage, SuggestedPromptItem } from "../types/assistant.types";
import { SuggestedPrompts } from "./SuggestedPrompts";
import { ToolExecutionTimeline } from "./ToolExecutionTimeline";

export interface ConversationViewProps {
  messages: AssistantMessage[];
  suggestedPrompts: readonly SuggestedPromptItem[];
  onSelectPrompt: (text: string) => void;
  error: string | null;
}

export function ConversationView({
  messages,
  suggestedPrompts,
  onSelectPrompt,
  error,
}: ConversationViewProps) {
  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-control border border-danger/25 bg-danger/5 px-4 py-3 text-xs text-danger"
        >
          {error}
        </div>
      )}

      {messages.length === 0 ? (
        <div className="space-y-5 rounded-card border border-border bg-surface p-5 shadow-card">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              Session-only Investigation Workspace
            </h3>
            <p className="text-xs text-secondary-foreground">
              Conversations are not persisted on the backend or in browser storage. Select a
              suggested prompt below to populate the composer.
            </p>
          </div>
          <SuggestedPrompts items={suggestedPrompts} onSelect={onSelectPrompt} />
        </div>
      ) : (
        <div className="space-y-3 rounded-card border border-border bg-surface p-5 shadow-card">
          {messages.map((message) => {
            const isUser = message.role === "user";
            return (
              <article
                key={message.id}
                className={cn(
                  "rounded-control border p-4 text-xs",
                  isUser
                    ? "border-primary/20 bg-primary-subtle/50"
                    : "border-border bg-background/40",
                )}
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                    {isUser ? (
                      <User className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    ) : (
                      <Bot className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    )}
                    {isUser ? "You" : "Assistant"}
                  </span>
                  <span className="tabular text-[11px] text-muted-foreground">
                    {formatTime(message.timestamp)}
                  </span>
                </div>

                {/* Safe plain-text rendering only (never HTML injection). */}
                <p className="whitespace-pre-wrap break-words leading-relaxed text-foreground">
                  {message.content}
                </p>

                {!isUser && message.toolEvents && message.toolEvents.length > 0 && (
                  <ToolExecutionTimeline events={message.toolEvents} />
                )}

                {!isUser && message.citations && message.citations.length > 0 && (
                  <div className="mt-3 border-t border-border pt-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Evidence Sources
                    </p>
                    <ul className="mt-1 space-y-0.5 text-[11px] text-secondary-foreground">
                      {message.citations.map((citation, idx) => (
                        <li key={`${citation.source}-${idx}`}>
                          <span className="font-medium text-foreground">{citation.label}</span>:{" "}
                          <code className="font-mono text-[10px]">{citation.source}</code>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
