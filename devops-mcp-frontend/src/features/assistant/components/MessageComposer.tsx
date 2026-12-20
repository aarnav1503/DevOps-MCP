import { Send } from "lucide-react";

export interface MessageComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  isConfigured: boolean;
  isSubmitting: boolean;
}

export function MessageComposer({
  value,
  onChange,
  onSubmit,
  isConfigured,
  isSubmitting,
}: MessageComposerProps) {
  const canSend = isConfigured && !isSubmitting && value.trim().length > 0;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) onSubmit();
      }}
      className="rounded-card border border-border bg-surface p-3 shadow-card"
    >
      <label htmlFor="assistant-composer" className="sr-only">
        Ask a DevOps investigation question
      </label>
      <textarea
        id="assistant-composer"
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (canSend) onSubmit();
          }
        }}
        placeholder={
          isConfigured
            ? "Ask an infrastructure question (Enter to send, Shift+Enter for newline)…"
            : "Draft a question here — sending is disabled until a backend AI orchestration endpoint is configured…"
        }
        className="w-full resize-none bg-transparent text-xs leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
        <span className="text-[11px] text-muted-foreground">
          {isConfigured
            ? "Enter to send · Shift+Enter for newline · Session-only (not persisted)"
            : "Connect an MCP client or add a backend AI endpoint to enable chat submission."}
        </span>
        <button
          type="submit"
          disabled={!canSend}
          title={
            isConfigured
              ? "Send message"
              : "Disabled: no server-side AI orchestration endpoint is configured"
          }
          className="inline-flex h-8 items-center gap-1.5 rounded-control bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          {isSubmitting ? "Investigating…" : "Send"}
        </button>
      </div>
    </form>
  );
}
