// @vitest-environment jsdom
import { TooltipProvider } from '@mastra/playground-ui/components/Tooltip';
import { MastraReactProvider } from '@mastra/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import React from 'react';
import { MemoryRouter, Route, Routes, useSearchParams } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import Agent from '../index';
import { emptyThreads, memoryDisabled, testAgentCore } from './fixtures/compare';
import { server } from '@/test/msw-server';

const BASE_URL = 'http://localhost:4111';
const AGENT_ID = 'agent-1';

vi.mock('@/domains/agents/agent-sidebar', () => ({
  AgentSidebar: () => <div data-testid="stub-sidebar" />,
}));
vi.mock('@/domains/agents/components/agent-information/agent-information', () => ({
  AgentInformation: () => <div data-testid="stub-agent-information" />,
}));
vi.mock('@/domains/agents/components/browser-view', () => ({
  BrowserViewPanel: () => null,
}));
vi.mock('@/domains/agents/components/agent-layout', () => ({
  AgentLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/domains/agents/components/agent-compare/compare-column', () => ({
  CompareColumn: ({ columnIndex, onRemove }: { columnIndex: number; onRemove: () => void }) => (
    <div data-testid={`compare-column-${columnIndex}`}>
      Column {columnIndex + 1}
      <button data-testid={`compare-column-${columnIndex}-remove`} onClick={onRemove}>
        Remove
      </button>
    </div>
  ),
}));

function SyncSearchParams() {
  const [searchParams] = useSearchParams();
  return (
    <div
      data-testid="search-params-probe"
      data-mode={searchParams.get('mode') ?? ''}
      data-session={searchParams.get('session') ?? ''}
    />
  );
}

function useDefaultHandlers() {
  server.use(
    http.get(`${BASE_URL}/api/agents/${AGENT_ID}`, () => HttpResponse.json(testAgentCore)),
    http.get(`${BASE_URL}/api/memory/status`, () => HttpResponse.json(memoryDisabled)),
    http.get(`${BASE_URL}/api/memory/config`, () => HttpResponse.json({ config: {} })),
    http.get(`${BASE_URL}/api/auth/capabilities`, () => HttpResponse.json({ enabled: false })),
    http.get(`${BASE_URL}/api/system/packages`, () => HttpResponse.json({ packages: [] })),
    http.get(`${BASE_URL}/api/editor/builder/settings`, () => HttpResponse.json({})),
    http.get(`${BASE_URL}/api/scores/scorers`, () => HttpResponse.json({ scorers: [] })),
    http.get(`${BASE_URL}/api/channels/platforms`, () => HttpResponse.json([])),
    http.get(`${BASE_URL}/api/memory/threads`, () => HttpResponse.json(emptyThreads)),
    http.get(`${BASE_URL}/api/memory/threads/:threadId/working-memory`, () =>
      HttpResponse.json({ workingMemory: null, source: 'thread' }),
    ),
    http.get(`${BASE_URL}/api/memory/threads/:threadId/messages`, () => HttpResponse.json({ messages: [] })),
    http.get(`${BASE_URL}/api/editor/builder/models/available`, () => HttpResponse.json({ providers: [], models: [] })),
    http.post(
      `${BASE_URL}/api/agents/:agentId/threads/subscribe`,
      () =>
        new HttpResponse(
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.close();
            },
          }),
          { status: 200, headers: { 'content-type': 'text/event-stream' } },
        ),
    ),
  );
}

function renderCompareRoute(initialEntry = `/agents/${AGENT_ID}/chat/new?mode=compare&session=test-session`) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <MastraReactProvider baseUrl={BASE_URL}>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <TooltipProvider>
            <SyncSearchParams />
            <Routes>
              <Route path="/agents/:agentId/chat/:threadId" element={<Agent />} />
              <Route path="/agents/:agentId/settings" element={<div data-testid="settings-route" />} />
            </Routes>
          </TooltipProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </MastraReactProvider>,
  );
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('Agent compare mode', () => {
  describe('when navigating to a chat route with ?mode=compare', () => {
    it('renders the compare view', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      expect(await screen.findByTestId('agent-compare-view')).not.toBeNull();
    });

    it('does not render the agent chat', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      await screen.findByTestId('agent-compare-view');
      expect(screen.queryByTestId('thread-wrapper')).toBeNull();
    });

    it('shows the compare controls bar', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      expect(await screen.findByTestId('compare-controls-bar')).not.toBeNull();
    });

    it('starts with two columns', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      expect(await screen.findByTestId('compare-column-0')).not.toBeNull();
      expect(screen.getByTestId('compare-column-1')).not.toBeNull();
      expect(screen.queryByTestId('compare-column-2')).toBeNull();
    });

    it('shows an add column button in the controls bar', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      const bar = await screen.findByTestId('compare-controls-bar');
      const addButton = bar.querySelector('[data-testid="compare-add-column"]');
      expect(addButton).not.toBeNull();
    });
  });

  describe('when adding a column', () => {
    it('adds a third column', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      const addButton = await screen.findByTestId('compare-add-column');

      await act(async () => {
        fireEvent.click(addButton);
      });

      expect(screen.getByTestId('compare-column-0')).not.toBeNull();
      expect(screen.getByTestId('compare-column-1')).not.toBeNull();
      expect(screen.getByTestId('compare-column-2')).not.toBeNull();
      expect(screen.queryByTestId('compare-column-3')).toBeNull();
    });

    it('adds up to the fourth column', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      const addButton = await screen.findByTestId('compare-add-column');

      for (let i = 0; i < 2; i++) {
        await act(async () => {
          fireEvent.click(addButton);
        });
      }

      expect(screen.getByTestId('compare-column-0')).not.toBeNull();
      expect(screen.getByTestId('compare-column-3')).not.toBeNull();
      expect(screen.queryByTestId('compare-column-4')).toBeNull();
    });
  });

  describe('when columns exceed the maximum', () => {
    it('disables the add column button at MAX_COLUMNS', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      const addButton = await screen.findByTestId('compare-add-column');

      for (let i = 0; i < 3; i++) {
        await act(async () => {
          fireEvent.click(addButton);
        });
      }

      expect(screen.getByTestId('compare-column-0')).not.toBeNull();
      expect(screen.getByTestId('compare-column-3')).not.toBeNull();
      expect(screen.queryByTestId('compare-column-4')).toBeNull();
      expect((addButton as HTMLButtonElement).disabled).toBe(true);
    });
  });

  describe('when removing a column with more than 2 columns present', () => {
    it('removes just the clicked column without exiting compare', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      const addButton = await screen.findByTestId('compare-add-column');
      await act(async () => {
        fireEvent.click(addButton);
      });

      // At 3 columns — remove column 0
      const removeButton = screen.getByTestId('compare-column-0-remove');
      await act(async () => {
        fireEvent.click(removeButton);
      });

      // Still in compare mode
      const probe = screen.getByTestId('search-params-probe');
      expect(probe.getAttribute('data-mode')).toBe('compare');
      // The third column (index 2) is now gone
      expect(screen.queryByTestId('compare-column-2')).toBeNull();
    });
  });

  describe('when removing a column with exactly 2 columns', () => {
    it('exits compare mode', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      await screen.findByTestId('compare-column-0');

      const removeButton = screen.getByTestId('compare-column-0-remove');
      await act(async () => {
        fireEvent.click(removeButton);
      });

      const probe = screen.getByTestId('search-params-probe');
      expect(probe.getAttribute('data-mode')).toBe('');
      expect(probe.getAttribute('data-session')).toBe('');
    });
  });

  describe('when columns render', () => {
    it('each column shows a remove button', async () => {
      useDefaultHandlers();
      renderCompareRoute();

      await screen.findByTestId('compare-column-0');
      expect(screen.getByTestId('compare-column-0-remove')).not.toBeNull();
      expect(screen.getByTestId('compare-column-1-remove')).not.toBeNull();
    });
  });
});
