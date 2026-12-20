import { ArrowUpRight } from "lucide-react";
import type { SuggestedPromptItem } from "../types/assistant.types";

export interface SuggestedPromptsProps {
  items: readonly SuggestedPromptItem[];
  onSelect: (text: string) => void;
}

export function SuggestedPrompts({ items, onSelect }: SuggestedPromptsProps) {
  return (
    <section aria-label="Suggested investigation prompts" className="space-y-2.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-secondary-foreground">
        Suggested Investigations
      </h3>
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => (
          <button
            key={item.text}
            type="button"
            onClick={() => onSelect(item.text)}
            className="group flex flex-col justify-between gap-2 rounded-control border border-border bg-surface p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-primary-subtle/40"
          >
            <div className="flex w-full items-center justify-between gap-2">
              <span className="rounded-[5px] border border-border bg-background px-1.5 py-0.5 text-[10px] font-medium text-secondary-foreground">
                {item.category}
              </span>
              <ArrowUpRight
                className="h-3.5 w-3.5 text-muted-foreground transition-colors group-hover:text-primary"
                aria-hidden="true"
              />
            </div>
            <p className="text-xs leading-relaxed text-foreground">{item.text}</p>
          </button>
        ))}
      </div>
    </section>
  );
}
