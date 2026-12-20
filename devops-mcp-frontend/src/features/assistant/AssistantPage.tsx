import { useState } from "react";
import {
  AssistantHeader,
  type AssistantTab,
} from "./components/AssistantHeader";
import { ConversationView } from "./components/ConversationView";
import { IntegrationStatusBanner } from "./components/IntegrationStatusBanner";
import { MessageComposer } from "./components/MessageComposer";
import { PromptLibrary } from "./components/PromptLibrary";
import { ResourceInspector } from "./components/ResourceInspector";
import { ToolsCatalog } from "./components/ToolsCatalog";
import {
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_TOOLS,
  SUGGESTED_PROMPTS,
} from "./data/mcp-catalog";
import { useAssistant } from "./hooks/useAssistant";

export default function AssistantPage() {
  const [activeTab, setActiveTab] = useState<AssistantTab>("workspace");
  const assistant = useAssistant();

  const handleSelectSuggested = (text: string) => {
    assistant.setDraft(text);
    setActiveTab("workspace");
  };

  return (
    <div className="space-y-5">
      <AssistantHeader
        integrationState={assistant.integrationState}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onNewConversation={() => {
          assistant.startNewConversation();
          setActiveTab("workspace");
        }}
        toolCount={MCP_TOOLS.length}
        resourceCount={MCP_RESOURCES.length}
        promptCount={MCP_PROMPTS.length}
      />

      {!assistant.isConfigured && <IntegrationStatusBanner />}

      {activeTab === "workspace" && (
        <div className="space-y-4">
          <ConversationView
            messages={assistant.messages}
            suggestedPrompts={SUGGESTED_PROMPTS}
            onSelectPrompt={handleSelectSuggested}
            error={assistant.error}
          />
          <MessageComposer
            value={assistant.draft}
            onChange={assistant.setDraft}
            onSubmit={() => {
              void assistant.submitMessage(assistant.draft);
            }}
            isConfigured={assistant.isConfigured}
            isSubmitting={assistant.isSubmitting}
          />
        </div>
      )}

      {activeTab === "resources" && <ResourceInspector resources={MCP_RESOURCES} />}

      {activeTab === "prompts" && <PromptLibrary prompts={MCP_PROMPTS} />}

      {activeTab === "tools" && <ToolsCatalog tools={MCP_TOOLS} />}
    </div>
  );
}
