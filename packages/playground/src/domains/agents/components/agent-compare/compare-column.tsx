import { Button } from '@mastra/playground-ui/components/Button';
import { Component, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import type { ColumnHandlers } from './compare-send-collector';
import { CompareSendCollector } from './compare-send-collector';
import { ComposerModelSwitcher } from '@/domains/agents/components/composer-model-switcher';
import { PlaygroundModelProvider, usePlaygroundModelOptional } from '@/domains/agents/context/playground-model-context';
import { ChatProvider } from '@/lib/ai-ui/chat/chat-provider';
import { Thread } from '@/lib/ai-ui/thread';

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
  threadId: string;
  columnIndex: number;
  defaultProvider?: string;
  defaultModel?: string;
  onModelChange?: (index: number, provider: string, model: string) => void;
  onRegister: (columnId: string, handlers: ColumnHandlers | null) => void;
  onRunningChange?: (columnId: string, isRunning: boolean) => void;
  onRemove: () => void;
}

export function CompareColumn({
  agentId,
  threadId,
  columnIndex,
  defaultProvider,
  defaultModel,
  onModelChange,
  onRegister,
  onRunningChange,
  onRemove,
}: CompareColumnProps) {
  const columnId = `column-${columnIndex}`;

  return (
    <ColumnErrorBoundary>
      <PlaygroundModelProvider
        key={`${columnId}-model`}
        defaultProvider={defaultProvider ?? ''}
        defaultModel={defaultModel ?? ''}
      >
        <CompareColumnInner
          agentId={agentId}
          threadId={threadId}
          columnId={columnId}
          columnIndex={columnIndex}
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
  threadId,
  columnId,
  columnIndex,
  onModelChange,
  onRegister,
  onRunningChange,
  onRemove,
}: {
  agentId: string;
  threadId: string;
  columnId: string;
  columnIndex: number;
  onModelChange?: (index: number, provider: string, model: string) => void;
  onRegister: (columnId: string, handlers: ColumnHandlers | null) => void;
  onRunningChange?: (columnId: string, isRunning: boolean) => void;
  onRemove: () => void;
}) {
  const { provider, model } = usePlaygroundModelOptional() ?? { provider: '', model: '' };
  const prevModelRef = useRef({ provider: '', model: '' });

  useEffect(() => {
    const prev = prevModelRef.current;
    if (prev.provider === provider && prev.model === model) return;
    prevModelRef.current = { provider, model };
    onModelChange?.(columnIndex, provider, model);
  }, [provider, model, onModelChange, columnIndex]);

  return (
    <ChatProvider agentId={agentId} threadId={threadId} initialMessages={[]}>
      <CompareSendCollector columnId={columnId} onRegister={onRegister} onRunningChange={onRunningChange} />
      <div className="flex flex-col h-full min-h-0 border-r-2 border-border4 last:border-r-0">
        <div className="flex items-center justify-end shrink-0 px-1 py-1 border-b border-border1 gap-1">
          <Button variant="ghost" size="icon-sm" tooltip="Remove column" onClick={onRemove}>
            <span className="text-ui-xs">×</span>
          </Button>
        </div>

        <div className="flex-1 min-h-0 overflow-hidden">
          <Thread
            agentName=""
            agentId={agentId}
            threadId={threadId}
            hasModelList={false}
            hideModelSwitcher
            composer={() => null}
          />
        </div>

        <div className="flex items-center shrink-0 px-2 py-1.5 border-t border-border1">
          <ComposerModelSwitcher />
        </div>
      </div>
    </ChatProvider>
  );
}
