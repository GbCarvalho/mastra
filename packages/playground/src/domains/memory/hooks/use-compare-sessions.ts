import { useMastraClient } from '@mastra/react';
import { useQuery } from '@tanstack/react-query';

import type { CompareSession } from '@/domains/agents/components/agent-compare/types';
import { useMergedRequestContext } from '@/domains/request-context';

/**
 * Loads thread IDs for a specific compare session from memory.
 * Returns thread IDs sorted by column index.
 */
export function useCompareSessionThreads(agentId: string, sessionId: string | undefined, enabled: boolean) {
  const client = useMastraClient();
  const requestContext = useMergedRequestContext();

  return useQuery({
    queryKey: ['compare-session-threads', agentId, sessionId, requestContext],
    queryFn: async () => {
      if (!sessionId) return undefined;
      // Fetch all threads and filter client-side (metadata key-existence filtering
      // is not supported by server-side metadata filter for all storage backends).
      const result = await client.listMemoryThreads({ resourceId: agentId, agentId, requestContext });
      const threads = 'threads' in result ? result.threads : result;

      const sessionThreads = threads
        .filter(
          t =>
            t.metadata &&
            typeof t.metadata === 'object' &&
            (t.metadata as Record<string, unknown>).compareSessionId === sessionId,
        )
        .sort((a, b) => {
          const ai = (a.metadata as Record<string, unknown>).compareColumnIndex as number;
          const bi = (b.metadata as Record<string, unknown>).compareColumnIndex as number;
          return (ai ?? 0) - (bi ?? 0);
        });

      if (sessionThreads.length === 0) return undefined;

      return sessionThreads.map(t => t.id);
    },
    enabled: enabled && Boolean(sessionId),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/**
 * Queries all memory threads tagged with compare session metadata,
 * groups them by sessionId, and auto-generates labels from model names.
 */
export function useCompareSessions(agentId: string) {
  const client = useMastraClient();
  const requestContext = useMergedRequestContext();

  return useQuery({
    queryKey: ['compare-sessions', agentId, requestContext],
    queryFn: async () => {
      // Fetch all threads. Metadata filter is per-key exact match — we can't
      // filter on key existence, so fetch all and client-side filter.
      const result = await client.listMemoryThreads({ resourceId: agentId, agentId, requestContext });
      const threads = 'threads' in result ? result.threads : result;

      const compareThreads = threads.filter(
        t => t.metadata && typeof t.metadata === 'object' && 'compareSessionId' in t.metadata,
      );

      // Group by sessionId
      const sessionMap = new Map<string, CompareSession>();

      for (const thread of compareThreads) {
        const metadata = thread.metadata as Record<string, unknown>;
        const sessionId = metadata.compareSessionId as string;
        const columnIndex = metadata.compareColumnIndex as number | undefined;

        let session = sessionMap.get(sessionId);
        if (!session) {
          session = {
            sessionId,
            label: '',
            columnThreadIds: [],
            createdAt: thread.createdAt ? new Date(thread.createdAt).getTime() : Date.now(),
            updatedAt: thread.updatedAt ? new Date(thread.updatedAt).getTime() : Date.now(),
          };
          sessionMap.set(sessionId, session);
        }

        // Track latest timestamp
        const threadTs = thread.updatedAt
          ? new Date(thread.updatedAt).getTime()
          : thread.createdAt
            ? new Date(thread.createdAt).getTime()
            : Date.now();
        session.updatedAt = Math.max(session.updatedAt, threadTs);

        // Insert threadId at the correct column index
        if (columnIndex !== undefined && columnIndex >= 0) {
          while (session.columnThreadIds.length <= columnIndex) {
            // ponytail: sparse array fill for gaps
            session.columnThreadIds.push('');
          }
          session.columnThreadIds[columnIndex] = thread.id;
        }
      }

      // Generate labels: join model names with " vs "
      for (const session of sessionMap.values()) {
        const models = session.columnThreadIds
          .map(tid => {
            const thread = compareThreads.find(t => t.id === tid);
            return thread?.metadata && typeof thread.metadata === 'object'
              ? (thread.metadata as Record<string, unknown>).compareModel
              : undefined;
          })
          .filter(Boolean) as string[];

        session.label = models.length > 0 ? models.join(' vs ') : 'Compare';
      }

      return Array.from(sessionMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
