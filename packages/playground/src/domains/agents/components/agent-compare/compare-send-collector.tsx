import { useEffect, useRef } from 'react';

import { useChatRunning, useChatSend } from '@/lib/ai-ui/chat/chat-context';

export interface ColumnHandlers {
  send: ReturnType<typeof useChatSend>;
  cancelRun: () => void | Promise<void>;
}

/**
 * Mounted inside a ChatProvider to hoist the column's send/cancel
 * up to the compare view without drilling props through Thread.
 * Registers on mount, unregisters on unmount.
 */
export function CompareSendCollector({
  columnId,
  onRegister,
  onRunningChange,
}: {
  columnId: string;
  onRegister: (columnId: string, handlers: ColumnHandlers | null) => void;
  onRunningChange?: (columnId: string, isRunning: boolean) => void;
}) {
  const send = useChatSend();
  const { cancelRun, isRunning } = useChatRunning();
  const prevRunning = useRef(isRunning);

  useEffect(() => {
    onRegister(columnId, { send, cancelRun });
    return () => {
      onRegister(columnId, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnId]);

  useEffect(() => {
    if (prevRunning.current !== isRunning) {
      prevRunning.current = isRunning;
      onRunningChange?.(columnId, isRunning);
    }
  }, [columnId, isRunning, onRunningChange]);

  return null;
}
