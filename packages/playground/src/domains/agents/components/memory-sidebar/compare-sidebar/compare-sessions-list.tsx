import { Button } from '@mastra/playground-ui/components/Button';
import { EmptyState } from '@mastra/playground-ui/components/EmptyState';
import { Skeleton } from '@mastra/playground-ui/components/Skeleton';
import {
  ThreadList,
  ThreadListEmpty,
  ThreadListItem,
  ThreadListItems,
} from '@mastra/playground-ui/components/ThreadList';
import { Txt } from '@mastra/playground-ui/components/Txt';
import { Columns2 } from 'lucide-react';

import { useCompareSessions } from '@/domains/memory/hooks/use-compare-sessions';
import { formatRelativeTime } from '@/domains/schedules/utils/format';
import { useLinkComponent } from '@/lib/framework';

interface CompareSessionsListProps {
  agentId: string;
}

export function CompareSessionsList({ agentId }: CompareSessionsListProps) {
  const { Link } = useLinkComponent();
  const { data: sessions, isLoading, isError } = useCompareSessions(agentId);

  if (isLoading) {
    return (
      <div data-testid="compare-sessions-skeleton" className="flex h-full min-h-0 w-full flex-col gap-2.5 p-3">
        <Skeleton className="h-3 w-28" />
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-16" />
      </div>
    );
  }

  if (isError) {
    return (
      <ThreadList embedded aria-label="Compare sessions">
        <ThreadListEmpty>Could not load compare sessions.</ThreadListEmpty>
      </ThreadList>
    );
  }

  if (!sessions || sessions.length === 0) {
    return (
      <EmptyState
        iconSlot={null}
        titleSlot="No compare sessions yet"
        actionSlot={
          <Button as={Link} to={`/agents/${agentId}/chat/new?mode=compare`}>
            <Columns2 className="h-4 w-4" />
            Start comparing
          </Button>
        }
      />
    );
  }

  return (
    <ThreadList embedded aria-label="Compare sessions">
      <ThreadListItems>
        {sessions.map(session => {
          const compareLink = `/agents/${agentId}/chat/new?mode=compare&session=${session.sessionId}`;

          return (
            <ThreadListItem key={session.sessionId} as={Link} to={compareLink}>
              <div className="flex min-w-0 flex-col gap-0.5">
                <Txt as="span" variant="ui-sm" className="truncate text-neutral6">
                  {session.label}
                </Txt>
                <span className="flex items-center gap-2 text-neutral3">
                  <Txt as="span" variant="ui-xs">
                    {session.columnThreadIds.filter(Boolean).length} models
                  </Txt>
                  <Txt as="span" variant="ui-xs">
                    {formatRelativeTime(session.updatedAt)}
                  </Txt>
                </span>
              </div>
            </ThreadListItem>
          );
        })}
      </ThreadListItems>
    </ThreadList>
  );
}
