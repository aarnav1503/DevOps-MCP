import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import {
  ASSISTANT_INTEGRATION_STATE,
  fetchResourceRestSnapshot,
  sendAssistantMessage,
} from "../services/assistant.service";
import type {
  AssistantMessage,
  McpResourceDefinition,
} from "../types/assistant.types";

/**
 * Session-only conversation state.
 * Because the backend does not persist chat conversations, messages are kept
 * strictly in React memory (never persisted to localStorage/sessionStorage).
 */
export function useAssistant() {
  const [conversationId, setConversationId] = useState(() => crypto.randomUUID());
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isConfigured = ASSISTANT_INTEGRATION_STATE === "ready";

  const startNewConversation = () => {
    setConversationId(crypto.randomUUID());
    setMessages([]);
    setDraft("");
    setError(null);
  };

  const submitMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (text.length === 0 || isSubmitting) return;

    setError(null);
    if (!isConfigured) {
      setError(
        "AI orchestration is not configured on the backend. Use the Resources or Prompts tabs below, or connect an MCP-compatible AI client.",
      );
      return;
    }

    const userMsg: AssistantMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setDraft("");
    setIsSubmitting(true);

    try {
      const response = await sendAssistantMessage({
        conversationId,
        message: text,
        history: messages.map((m) => ({ role: m.role, content: m.content })),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: response.reply,
          timestamp: response.timestamp,
          toolEvents: response.toolEvents,
          citations: response.citations,
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to obtain an assistant response.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    integrationState: ASSISTANT_INTEGRATION_STATE,
    isConfigured,
    conversationId,
    messages,
    draft,
    setDraft,
    isSubmitting,
    error,
    startNewConversation,
    submitMessage,
  };
}

export function useResourceSnapshot() {
  return useMutation({
    mutationFn: (resource: McpResourceDefinition) =>
      fetchResourceRestSnapshot(resource),
  });
}
