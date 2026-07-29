import type { CoreUserMessage } from '@mastra/core/llm';
import { Button } from '@mastra/playground-ui/components/Button';
import { ButtonsGroup } from '@mastra/playground-ui/components/ButtonsGroup';
import {
  Composer,
  ComposerActions,
  ComposerAttachments,
  ComposerBox,
  ComposerInput,
} from '@mastra/playground-ui/components/Composer';
import { useCopyToClipboard } from '@mastra/playground-ui/hooks/use-copy-to-clipboard';
import { ArrowUp, CircleStop, Link as LinkIcon, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { CompareColumn } from './compare-column';
import type { ColumnHandlers } from './compare-send-collector';
import { MAX_COLUMNS } from './types';
import { ComposerModelSettings } from '@/domains/agents/components/composer-model-settings';
import { ComposerModelWarning } from '@/domains/agents/components/composer-model-switcher';
import { usePermissions } from '@/domains/auth/hooks/use-permissions';
import { AttachFilePopover } from '@/lib/ai-ui/attachments/attach-file-popover';
import { ComposerAttachments as ChatComposerAttachments } from '@/lib/ai-ui/attachments/attachment';
import { ComposerAttachmentsProvider, useComposerAttachments } from '@/lib/ai-ui/attachments/composer-attachments';

type ColumnState = { threadId: string; provider: string; model: string };

interface AgentCompareViewProps {
  agentId: string;
  agentName?: string;
  modelVersion?: string;
  sessionId: string;
  threadIds?: string[];
  memory: boolean;
  supportsMemory?: boolean;
  onLeaveCompare: () => void;
}

function SharedComposer({
  agentId,
  columnsRunning,
  onSend,
  onCancelAll,
  allColumnsHaveModel,
}: {
  agentId: string;
  columnsRunning: boolean;
  onSend: (text: string, content?: CoreUserMessage[]) => void;
  onCancelAll: () => void;
  allColumnsHaveModel: boolean;
}) {
  const [text, setText] = useState('');
  const { attachments, clear, toCoreUserMessages } = useComposerAttachments();
  const { canExecute } = usePermissions();
  const canExecuteAgent = canExecute('agents');
  const [sendPulseKey, setSendPulseKey] = useState(0);

  const isEmpty = text.trim().length === 0 && attachments.length === 0;
  const sendBlocked = columnsRunning;
  const modelBlocked = !allColumnsHaveModel;

  const getSendTooltip = () => {
    if (!canExecuteAgent) return 'No permission to execute';
    if (modelBlocked) return 'Select a model for all columns to send.';
    return 'Send to all columns';
  };

  const submit = async () => {
    if (isEmpty || sendBlocked || !canExecuteAgent || modelBlocked) return;
    const content = attachments.length > 0 ? await toCoreUserMessages() : undefined;
    setText('');
    clear();
    setSendPulseKey(k => k + 1);
    onSend(text, content);
  };

  return (
    <div className="relative" style={{ viewTransitionName: 'agent-chat-composer' }}>
      <Composer
        className="relative px-2 pb-2"
        onSubmit={event => {
          event.preventDefault();
          void submit();
        }}
      >
        <ComposerAttachments>
          <ChatComposerAttachments />
        </ComposerAttachments>
        <ComposerBox sendingPulseKey={sendPulseKey}>
          <ComposerInput
            value={text}
            autoFocus={false}
            placeholder={
              canExecuteAgent ? 'Enter your message for all models...' : "You don't have permission to execute agents"
            }
            onChange={event => setText(event.target.value)}
            onKeyDown={event => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === 'Enter' && !event.shiftKey) {
                if (sendBlocked || modelBlocked) return;
                event.preventDefault();
                event.stopPropagation();
                void submit();
              }
            }}
            disabled={!canExecuteAgent}
          />
          {agentId && <ComposerModelWarning />}
          <ComposerActions>
            <div className="flex items-center gap-1.5 shrink-0 max-w-full">
              <ComposerModelSettings agentId={agentId} />
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <ButtonsGroup spacing="close">{canExecuteAgent && <AttachFilePopover />}</ButtonsGroup>
              <div className="flex items-center gap-1.5">
                {columnsRunning && (
                  <Button variant="default" size="icon-md" type="button" tooltip="Cancel all" onClick={onCancelAll}>
                    <CircleStop className="h-5 w-5 text-neutral3 hover:text-neutral6" />
                  </Button>
                )}
                <Button
                  type="submit"
                  variant="default"
                  size="icon-md"
                  tooltip={getSendTooltip()}
                  className="rounded-full border border-border1 bg-surface5"
                  disabled={!canExecuteAgent || isEmpty || sendBlocked || modelBlocked}
                >
                  <ArrowUp className="h-6 w-6 text-neutral3 hover:text-neutral6" />
                </Button>
              </div>
            </div>
          </ComposerActions>
        </ComposerBox>
      </Composer>
    </div>
  );
}

export function AgentCompareView({
  agentId,
  agentName,
  modelVersion,
  sessionId,
  threadIds,
  memory,
  supportsMemory = false,
  onLeaveCompare,
}: AgentCompareViewProps) {
  const [columns, setColumns] = useState<ColumnState[]>(() =>
    Array.from({ length: threadIds?.length ? Math.max(threadIds.length, 2) : 2 }, (_, i) => ({
      threadId: threadIds?.[i] ?? `${sessionId}-${i}`,
      provider: '',
      model: '',
    })),
  );
  const [runningColumns, setRunningColumns] = useState<Set<string>>(new Set());

  const handlersRef = useRef<Map<string, ColumnHandlers>>(new Map());

  // When stored threadIds arrive async, sync column threadIds and expand to match
  useEffect(() => {
    if (!threadIds?.length) return;
    setColumns(prev => {
      const next = prev.map((col, i) =>
        i < threadIds.length && col.threadId !== threadIds[i] ? { ...col, threadId: threadIds[i] } : col,
      );
      for (let i = prev.length; i < threadIds.length; i++) {
        next.push({ threadId: threadIds[i], provider: '', model: '' });
      }
      return next;
    });
  }, [threadIds]);

  const allColumnsHaveModel = columns.length > 0 && columns.every(c => c.provider && c.model);

  const handleModelChange = useCallback((index: number, provider: string, model: string) => {
    setColumns(prev => prev.map((col, i) => (i === index ? { ...col, provider, model } : col)));
  }, []);

  // Share URL includes all thread IDs
  const basePath = (window.MASTRA_STUDIO_BASE_PATH ?? '').replace(/\/$/, '');
  const shareUrl = useMemo(() => {
    const params = new URLSearchParams({ mode: 'compare', session: sessionId });
    const threadIdsList = columns.map(c => c.threadId);
    if (threadIdsList.length) {
      params.set('threads', threadIdsList.join(','));
    }
    return `${window.location.origin}${basePath}/agents/${encodeURIComponent(agentId)}/chat/new?${params.toString()}`;
  }, [agentId, sessionId, columns, basePath]);

  const { handleCopy, isCopied } = useCopyToClipboard({
    text: shareUrl,
    copyMessage: 'Comparison URL copied to clipboard!',
  });

  const registerHandler = useCallback((columnId: string, handlers: ColumnHandlers | null) => {
    if (handlers) {
      handlersRef.current.set(columnId, handlers);
    } else {
      handlersRef.current.delete(columnId);
    }
  }, []);

  const handleRunningChange = useCallback((columnId: string, isRunning: boolean) => {
    setRunningColumns(prev => {
      const next = new Set(prev);
      if (isRunning) {
        next.add(columnId);
      } else {
        next.delete(columnId);
      }
      return next;
    });
  }, []);

  const sendToAll = useCallback((message: string, attachments?: CoreUserMessage[]) => {
    handlersRef.current.forEach(({ send }) => {
      void send({ message, attachments });
    });
  }, []);

  const cancelAll = useCallback(() => {
    handlersRef.current.forEach(({ cancelRun }) => {
      void cancelRun();
    });
    setRunningColumns(new Set());
  }, []);

  const addColumn = useCallback(() => {
    setColumns(prev => {
      if (prev.length >= MAX_COLUMNS) return prev;
      let defaultProvider = '';
      for (let i = 0; i < prev.length; i++) {
        if (prev[i].provider) {
          defaultProvider = prev[i].provider;
          break;
        }
      }
      return [...prev, { threadId: `${sessionId}-${prev.length}`, provider: defaultProvider, model: '' }];
    });
  }, [sessionId]);

  const removeColumn = useCallback(
    (index: number) => {
      setColumns(prev => {
        if (prev.length <= 2) {
          onLeaveCompare();
          return prev;
        }
        return prev.filter((_, i) => i !== index);
      });
    },
    [onLeaveCompare],
  );

  return (
    <ComposerAttachmentsProvider>
      <div className="flex flex-col h-full min-h-0 compare-view-enter" data-testid="agent-compare-view">
        <div
          className="flex-1 min-h-0 grid"
          style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
          data-testid="compare-columns-grid"
        >
          {columns.map((col, index) => (
            <div
              key={`col-${index}`}
              className="compare-column-enter h-full min-h-0"
              style={{ animationDelay: `${index * 80}ms` }}
            >
              <CompareColumn
                threadId={col.threadId}
                agentId={agentId}
                agentName={agentName}
                modelVersion={modelVersion}
                columnIndex={index}
                sessionId={sessionId}
                defaultProvider={col.provider}
                defaultModel={col.model}
                supportsMemory={supportsMemory}
                memory={memory}
                onModelChange={handleModelChange}
                onRegister={registerHandler}
                onRunningChange={handleRunningChange}
                onRemove={() => removeColumn(index)}
              />
            </div>
          ))}
        </div>

        <div
          className="flex items-center justify-end gap-2 px-3 py-1.5 border-y border-border1 shrink-0 compare-controls-enter"
          data-testid="compare-controls-bar"
        >
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleCopy}
            tooltip="Copy comparison URL with all threads"
            data-testid="compare-share-button"
          >
            {isCopied ? <span className="text-ui-xs text-neutral6">Copied!</span> : <LinkIcon className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={addColumn}
            disabled={columns.length >= MAX_COLUMNS}
            tooltip={columns.length >= MAX_COLUMNS ? `Maximum ${MAX_COLUMNS} columns` : 'Add a model column'}
            data-testid="compare-add-column"
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        <SharedComposer
          agentId={agentId}
          columnsRunning={runningColumns.size > 0}
          onSend={sendToAll}
          onCancelAll={cancelAll}
          allColumnsHaveModel={allColumnsHaveModel}
        />
      </div>
    </ComposerAttachmentsProvider>
  );
}
