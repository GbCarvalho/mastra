import { Button } from '@mastra/playground-ui/components/Button';
import { useMastraClient } from '@mastra/react';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, X } from 'lucide-react';
import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { ColumnHandlers } from './compare-send-collector';
import { CompareSendCollector } from './compare-send-collector';
import { ComposerModelSwitcher } from '@/domains/agents/components/composer-model-switcher';
import { useAgentSettings } from '@/domains/agents/context/agent-context';
import { PlaygroundModelProvider, usePlaygroundModelOptional } from '@/domains/agents/context/playground-model-context';
import { useMergedRequestContext } from '@/domains/request-context/context/schema-request-context';
import { useAgentMessages } from '@/hooks/use-agent-messages';
import { ChatProvider } from '@/lib/ai-ui/chat/chat-provider';
import { Thread } from '@/lib/ai-ui/thread';
import { useLinkComponent } from '@/lib/framework';

class ColumnErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full items-center justify-center p-4">
          <div className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-center text-sm text-red-400">
            This column encountered an error.
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export interface CompareColumnProps {
  agentId: string;
  agentName?: string;
  modelVersion?: string;
  threadId: string;
  columnIndex: number;
  sessionId?: string;
  defaultProvider?: string;
  defaultModel?: string;
  supportsMemory?: boolean;
  memory?: boolean;
  onModelChange?: (index: number, provider: string, model: string) => void;
  onRegister: (columnId: string, handlers: ColumnHandlers | null) => void;
  onRunningChange?: (columnId: string, isRunning: boolean) => void;
  onRemove: () => void;
}

export function CompareColumn({
  agentId,
  agentName,
  modelVersion,
  threadId,
  columnIndex,
  sessionId,
  defaultProvider,
  defaultModel,
  supportsMemory = false,
  memory = false,
  onModelChange,
  onRegister,
  onRunningChange,
  onRemove,
}: CompareColumnProps) {
  const columnId = `column-${columnIndex}`;
  const { settings } = useAgentSettings();
  const requestContext = useMergedRequestContext();
  const client = useMastraClient();

  // Inner component that reads model state from PlaygroundModelProvider
  return (
    <ColumnErrorBoundary>
      <PlaygroundModelProvider
        key={`${columnId}-model`}
        defaultProvider={defaultProvider ?? ''}
        defaultModel={defaultModel ?? ''}
      >
        <CompareColumnInner
          agentId={agentId}
          agentName={agentName}
          modelVersion={modelVersion}
          threadId={threadId}
          columnIndex={columnIndex}
          columnId={columnId}
          sessionId={sessionId}
          supportsMemory={supportsMemory}
          memory={memory}
          settings={settings}
          requestContext={requestContext}
          client={client}
          onModelChange={onModelChange}
          onRegister={onRegister}
          onRunningChange={onRunningChange}
          onRemove={onRemove}
        />
      </PlaygroundModelProvider>
    </ColumnErrorBoundary>
  );
}

function CompareColumnInner({
  agentId,
  agentName,
  modelVersion,
  threadId,
  columnIndex,
  columnId,
  sessionId,
  supportsMemory,
  memory,
  settings,
  requestContext,
  client,
  onModelChange,
  onRegister,
  onRunningChange,
  onRemove,
}: {
  agentId: string;
  agentName?: string;
  modelVersion?: string;
  threadId: string;
  columnIndex: number;
  columnId: string;
  sessionId?: string;
  supportsMemory: boolean;
  memory: boolean;
  settings: ReturnType<typeof useAgentSettings>['settings'];
  requestContext: ReturnType<typeof useMergedRequestContext>;
  client: ReturnType<typeof useMastraClient>;
  onModelChange?: (index: number, provider: string, model: string) => void;
  onRegister: (columnId: string, handlers: ColumnHandlers | null) => void;
  onRunningChange?: (columnId: string, isRunning: boolean) => void;
  onRemove: () => void;
}) {
  const { provider, model } = usePlaygroundModelOptional() ?? { provider: '', model: '' };
  const prevModelRef = useRef({ provider: '', model: '' });
  const { paths, navigate } = useLinkComponent();
  const queryClient = useQueryClient();
  const [hasSent, setHasSent] = useState(false);
  const isGeneratedPlaceholder = Boolean(sessionId) && threadId === `${sessionId}-${columnIndex}`;

  // Load messages for this column's thread from the server
  const { data: messagesData } = useAgentMessages({
    agentId,
    threadId,
    memory,
  });
  const initialMessages = messagesData?.messages;

  const handleRunningChange = useCallback(
    (columnId: string, isRunning: boolean) => {
      if (isRunning) setHasSent(true);
      onRunningChange?.(columnId, isRunning);
    },
    [onRunningChange],
  );

  const showOpenInChat = !isGeneratedPlaceholder || hasSent;

  const handleOpenInChat = () => {
    navigate(paths.agentThreadLink(agentId, threadId));
  };

  // Build flat metadata compatible with all storage backends.
  // Nested objects are not supported by metadata filters in libsql and similar stores.
  const buildCompareMetadata = useCallback((): Record<string, unknown> => {
    const metadata: Record<string, unknown> = {
      compareSessionId: sessionId ?? threadId,
      compareColumnIndex: columnIndex,
    };
    if (provider) metadata.compareProvider = provider;
    if (model) metadata.compareModel = model;
    return metadata;
  }, [sessionId, threadId, columnIndex, provider, model]);

  const writeCompareMetadata = useCallback(() => {
    if (!supportsMemory || !threadId) return;
    if (!provider && !model) return;

    const metadata = buildCompareMetadata();
    client.createMemoryThread({ threadId, resourceId: agentId, metadata, agentId }).catch(() =>
      client
        .getMemoryThread({ threadId, agentId })
        .update({
          title: '',
          metadata,
          resourceId: agentId,
          agentId,
        })
        .catch(() => {}),
    );
  }, [supportsMemory, threadId, provider, model, agentId, client, buildCompareMetadata]);

  // Write compare session metadata to the thread when model selection changes
  useEffect(() => {
    const prev = prevModelRef.current;
    if (prev.provider === provider && prev.model === model) return;
    prevModelRef.current = { provider, model };

    // Notify parent of model change for validation tracking
    onModelChange?.(columnIndex, provider, model);

    writeCompareMetadata();
    // Invalidate compare sessions query so sidebar updates
    // ponytail: fire-and-forget, stale list on next render is fine
    void queryClient.invalidateQueries({ queryKey: ['compare-sessions'] });
  }, [provider, model, onModelChange, columnIndex, writeCompareMetadata, queryClient]);

  // Write metadata when thread is created by first send.
  // The model-change effect above may fire before the thread exists — this
  // catch-up write ensures the thread is tagged even if the model never changes again.
  useEffect(() => {
    if (!hasSent) return;
    writeCompareMetadata();
    void queryClient.invalidateQueries({ queryKey: ['compare-sessions'] });
  }, [hasSent, writeCompareMetadata, queryClient]);

  return (
    <ChatProvider
      agentId={agentId}
      agentName={agentName}
      modelVersion={modelVersion}
      supportsMemory={supportsMemory}
      threadId={threadId}
      initialMessages={initialMessages ?? []}
      settings={settings}
      requestContext={requestContext}
    >
      <CompareSendCollector columnId={columnId} onRegister={onRegister} onRunningChange={handleRunningChange} />
      <div className="flex flex-col h-full min-h-0 border-r-2 border-border4 last:border-r-0">
        {/* Header: just the remove button */}
        <div className="flex items-center justify-end shrink-0 px-1 py-1 border-b border-border1 gap-1">
          {showOpenInChat && (
            <Button variant="ghost" size="icon-sm" tooltip="Open in chat" onClick={handleOpenInChat}>
              <ExternalLink className="h-3 w-3" />
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" tooltip="Remove column" onClick={onRemove}>
            <X className="h-3 w-3" />
          </Button>
        </div>

        {/* Messages */}
        <div className="flex-1 min-h-0 overflow-hidden">
          <Thread
            agentName={agentName ?? ''}
            agentId={agentId}
            threadId={threadId}
            hasModelList={false}
            hideModelSwitcher
            composer={() => null}
          />
        </div>

        {/* Per-column model bar */}
        <div className="flex items-center shrink-0 px-2 py-1.5 border-t border-border1">
          <ComposerModelSwitcher />
        </div>
      </div>
    </ChatProvider>
  );
}
