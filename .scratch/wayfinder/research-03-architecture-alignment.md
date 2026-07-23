# Research 03 — Architecture Alignment Map (Feature A)

## Alignment Map

| Feature A component | Reuse / Extend / New | File(s) | Delta / note |
|---|---|---|---|
| New route `/agents/:agentId/compare` | New route, reuse layout | `packages/playground/src/App.tsx` (agent children ~442–465); new `pages/agents/agent-compare/index.tsx` | Add one child `{ path: 'compare', element: <AgentCompare /> }` behind `isExperimentalFeatures` (`coreFeatures.has('datasets')`). Reuses `AgentLayout` + its `PlaygroundModelProvider`. |
| Tab pill "Compare" | Extend | `domains/agents/components/agent-page-tabs.tsx` | Add `'compare'` to `AgentPageTab`, one `hrefMap` entry, one `<AgentTab>`, `activeTab` resolver in `agent-layout.tsx` (pathname `.includes('/compare')`). Same pattern as evaluate/review. |
| Comparison view shell | New (thin) | new `agent-compare-view.tsx` | Do NOT extend `agent-playground-view.tsx` (single-chat-coupled). New view: shared composer + N `<AgentChat>` in a CSS grid. Reuses `AgentLayout` + `SidebarPanel` + `AgentPlaygroundConfig` (read-only drawer). |
| Per-column chat | Reuse verbatim | `components/agent-chat.tsx`, `lib/ai-ui/chat/chat-provider.tsx`, `lib/ai-ui/thread.tsx` | Each column = one `<AgentChat>` with own `threadId`, wrapped in own nested `<PlaygroundModelProvider>`. No edits. `ChatProvider` threads `model: modelOverride` via `useChatSendHandler`. |
| Per-column model picker | Reuse, scoped | `composer-model-switcher.tsx`, `context/playground-model-context.tsx` | Each column wraps its OWN nested `<PlaygroundModelProvider defaultModel={columnModel}>`. `ChatProvider` reads nearest provider → each column sends its own override. Zero edits. |
| N-model multi-select UI | New (small) OR avoid | none required | `playground-ui` `Combobox` is single-value. **v1 = N independent `ComposerModelSwitcher`s + "Add column" button.** Defer true multi-select. Builder policy auto-filters via `useBuilderFilteredModels`. |
| Builder allowlist gating | Reuse verbatim | `agent-builder/hooks/use-builder-filtered-models.ts`, `use-agent-builder-allowed-models.ts`, `use-builder-settings.ts` | `ComposerModelSwitcher` → `LLMModels` already applies policy. Per-column instances inherit server authoritative allowlist. No new gating. |
| Per-model send (T1) | Reuse verbatim | `client-sdks/react/src/agent/hooks.ts` (`useChat`), `chat/use-chat-send-handler.ts` | `stream()`/`generate()` forward `model` to `POST /agents/:agentId/stream-legacy`. N concurrent calls = N `<ChatProvider>` siblings — each own `useChat` with own `_streamAbortRef`/`_currentRunId`/`_threadSubscriptionRef`/`messages`/`tasks`. **No `useAgentModelComparison` wrapper needed.** |
| Distinct `threadId` per column (T2) | Reuse pattern | `agent-playground-test-chat.tsx` (`useMemo(() => uuid(), [agentId])`) | N uuids at mount, one per column's `<AgentChat threadId isNewThread>`. No new thread API for ephemeral case. |
| Seed from source thread (opt-in) | Reuse, different surface | `client-js/src/resources/agent-controller.ts:770` `cloneThread()`; `core/src/memory/memory.ts:963` `cloneThread()` (abstract) | Clone lives on **AgentController session API**, not the `/agents/:id` chat route `AgentChat` uses. Only viable if agent is controller-backed. **Default ephemeral empty threads; seed-from-source is a separate opt-in question.** |
| Disable memory/processor pollution | Reuse existing option | `hooks.ts:737,898`; `agent-chat.tsx` (`memory` prop) | `AgentChat` takes `memory?: boolean`. Pass `memory={false}` (keep `threadId` for transport). Stops observational/working-memory side-effects. OM/WM contexts in `ChatProvider` become no-ops when `isOMEnabled` derives false. |
| Per-column trace/tool/reasoning inspector | Reuse verbatim | `lib/ai-ui/messages/message-row.tsx`, `renderers/tool-invocation-part-renderer.tsx` → `tools/tool-card.tsx`, `reasoning-part-renderer.tsx`, `data-part-renderer.tsx`, `services/tool-call-provider.tsx` | `MessageRow` + `MessageFactory` operate on `content.parts` — stateless, per-column (each column has own `messages`). N traces render side-by-side for free. |
| Swap/add/remove columns | New (small) | new view local state | `useState<ModelSelection[]>` (start cap e.g. 4). CSS grid `repeat(N, minmax(0,1fr))`. Each `ChatProvider` owns send/cancel. One "Send to all" button calls each column's `useChatSend` (collect via refs / tiny `ChatSendContext` aggregator). |
| "Send same prompt to all" | New (small) | new view-local handler | `useChatSendHandler.send({ message, attachments })` is the public surface. `forEach` over N registered send fns; no broadcast abstraction. |
| Optional persistence (T5) | Reuse NOT viable for compareExperiments; reuse `DatasetSaveProvider` | `datasets/.../dataset-experiments-comparison.tsx`, `compareExperiments`/`DatasetsManager.compareExperiments` | `compareExperiments` consumes persisted *experiments* keyed by scorer IDs — forcing live chat into that shape is invasive. **Ship ephemeral.** Per-column escape hatch = `DatasetSaveProvider` (already wraps `AgentPlaygroundTestChat:90`). |
| Run-options per column | Reuse | `composer-run-options.tsx`, `composer-model-settings.tsx`, `request-context.tsx` | Pass `runOptionsSlot={<ComposerRunOptions />}` to each `<AgentChat>`. No change. |
| E2E / MSW test | Reuse pattern | `lib/ai-ui/chat/__tests__/chat-provider.test.tsx` (SSE `ReadableStream` + `http.post` capture), `__tests__/fixtures/agent.ts` | Fixture: typed `GetAgentResponse`; MSW `http.post('/agents/:id/stream-legacy')` branches on `body.model` → one SSE stream per model (`text-start`/`text-delta`/`tool-call`/`reasoning`/`finish`). Assert N columns render N independent bubbles; partial-race no bleed; cancel-one stops only its run. |

## Recommended graft points (minimal seams)

1. **One new route child** in `App.tsx`: `{ path: 'compare', element: <AgentCompare /> }` behind `isExperimentalFeatures`.
2. **One new tab value** `'compare'` in `agent-page-tabs.tsx` + `activeTab` in `agent-layout.tsx`.
3. **One new view component** `agent-compare-view.tsx`:
   - `modelSelections: ModelSelection[]` state,
   - N `<PlaygroundModelProvider defaultModel={m}><AgentChat threadId={uuid_n} memory={false} runOptionsSlot={…}/></PlaygroundModelProvider>` in a grid,
   - one shared composer fanning out to each column's `useChatSend`.
4. **Per-column isolation via nested `PlaygroundModelProvider`** — closest provider wins.

**No edits** to `AgentChat`, `ChatProvider`, `useChat`, `useChatSendHandler`, `MessageRow`, renderers, builder policy hooks, or dataset comparison infra. That is the whole surface.

## AGENTS-file constraints to honor

- **Root `AGENTS.md`**: turborepo pnpm; narrowest script (`pnpm --filter ./packages/playground test`); colocated vitest; **literal model tokens in changesets from `docs/src/plugins/remark-model-tokens/models.ts`** (no placeholder tokens); features need docs updates; follow `docs/AGENTS.md` + styleguides when editing docs; changeset after code changes.
- **`packages/playground/AGENTS.md`**: Vitest + MSW is PRIMARY (above Playwright); never `vi.mock` own hooks/services/auth; TDD red→green→refactor; BDD `describe`/`when`/`it` enforced by eslint; MSW `onUnhandledRequest:'error'`; fixtures nearby in `__tests__/fixtures/` typed from `@mastra/client-js`; coordinate with `playground-ui`. **Skills `react-best-practices` + `playground-msw-tests` mandatory before touching React/tests.**
- **`packages/playground-ui/AGENTS.md`**: design-system APIs preserved; no new `asChild`, prefer Base UI `render` prop (only relevant if a multi-select Combobox is ever built — avoid).
- **`packages/core/AGENTS.md`**: surgical; memory/API untouched here.
- **`CONTRIBUTING.md`**: new feature → open issue first, positive feedback, then PR with `Fixes/Closes #N` link; Coderabbit review to address.
- **EE**: no `packages/ee/` in playground; comparison belongs in core `src/` behind `coreFeatures.has('datasets')`/`isExperimentalFeatures` flag (same as evaluate/review), NOT `ee/`.

## Test plan shape (MSW)

Per `playground-msw-tests`:
- Outer `describe('AgentCompare')`, inner `describe('when two models are selected and the prompt is sent')` with one MSW fixture, each `it` one outcome.
- Reuse SSE stream factory from `chat-provider.test.tsx`.
- Handlers: `http.get('/agents/:id')` → typed `GetAgentResponse`; builder models; `http.post('/agents/:id/stream-legacy')` branches on `body.model` → `HttpResponse(sseFor(body.model), { headers: {'content-type':'text/event-stream'} })`.
- Outcomes: N streamed bubbles; per-column `ToolCard` shows only that column's call; partial-race no bleed; cancel-one stops only its run.
- Streaming/visual journey may justify ONE Playwright E2E (`e2e-tests-studio`); default MSW (it can model streams).

## Open architectural questions that may become tickets

1. **Seed columns from a source thread (T2 enhancement).** Clone lives on AgentController session API; `AgentChat` uses `/agents/:id`. Real "compare on exact prior conversation" flow → (a) add clone to `/agents/:id` surface, or (b) restrict to controller-backed agents. Ephemeral v1 needs neither.
2. **OM/WM query thrash under N concurrent columns.** `memory={false}` stops persistence, but `ChatProvider`'s OM/WM contexts may still fire per-column refreshes with shared query keys (`['observational-memory', agentId]`); N streams could thrash. Confirm if a `disableObservationalMemory` prop is needed. **Surface, not a blocker for v1** — fog unless prototype surfaces it.
3. **"Save comparison" destination (T5).** `compareExperiments` is wrong shape. Cheap path = reuse `DatasetSaveProvider` per column. Ticket only if product asks.

## Already exists close enough to avoid building

- **Streaming + model-override plumbing (entire T1).** Done end-to-end. N parallel calls = N `<ChatProvider>`.
- **Per-column trace/tool/reasoning rendering.** `MessageRow` + renderers stateless per-message; N columns render N traces for free.
- **Per-column model picker + policy gating.** `ComposerModelSwitcher` + nested `PlaygroundModelProvider` + `useBuilderModelPolicy` — zero new code.
- **Route + tab + layout envelope.** `AgentLayout` already wraps subtree in providers; compare view plugs into the slot.
- **Run-options slot.** `ComposerRunOptions` passthrough on `AgentChat`.
- **Single "save chat output to dataset" escape hatch.** `DatasetSaveProvider` exists — no need to build on `compareExperiments`.

**Net-new surface for the whole feature: one route entry, one tab value, one view component with local state, N nested providers, one fan-out send handler. Everything else is reuse.**