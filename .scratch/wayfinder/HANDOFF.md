# HANDOFF — Build the Agent-Bound Model Comparison Playground

> Build-ready spec. Hand this to a fresh agent to implement. No planning remains; this is the do-doc.

## What to build

A new Studio panel ("Compare") where a user picks **one Agent** (tools/memory/instructions/requestContext intact) and **N models**, runs the **same prompt** through the agent against each model in parallel, and compares N streamed responses side-by-side with per-column traces.

## Why it is almost pure reuse (key insight)

PR #19749 shipped a request-scoped `model` override on `agent.stream/generate`. The entire streaming + agent-loop + capability-check + auth path already runs against the overridden model. So **N parallel comparison columns = N independent client requests** to the existing endpoint, each `{ model, threadId }`. No multiplexed endpoint, no new core, no edits to `AgentChat`/`ChatProvider`/`useChat`/renderers/builder policy.

## Net-new surface (the entire diff)

1. **One route child** — `packages/playground/src/App.tsx`: add `{ path: 'compare', element: <AgentCompare /> }` to the `/agents/:agentId` subtree, gated by `isExperimentalFeatures` (`coreFeatures.has('datasets')`) — same flag as evaluate/review.
2. **One tab value** — `packages/playground/src/domains/agents/components/agent-page-tabs.tsx`: add `'compare'` to `AgentPageTab`, one `hrefMap` entry, one `<AgentTab>` (icon `Rows3`/`Columns3`); `activeTab` resolver in `agent-layout.tsx` (pathname `.includes('/compare')`).
3. **One new view component** `agent-compare-view.tsx` (new dir `domains/agents/components/agent-compare/`) that:
   - holds `modelSelections: ModelSelection[]` state (array of N),
   - renders N `<PlaygroundModelProvider defaultModel={m}><AgentChat threadId={uuid_n} memory={false} runOptionsSlot={...} isNewThread /></PlaygroundModelProvider>` in a CSS grid `repeat(N, minmax(0,1fr))`,
   - renders one shared composer whose "Send to all" button fans out to each column's `useChatSend.send({ message, attachments })` (collect via refs or a tiny `ChatSendContext` aggregator),
   - an "Add column" button (cap N = 4 default),
   - an "Abort all" control + per-column error state.
4. **Per-column isolation via nested `PlaygroundModelProvider`** — closest provider wins; each column sends its own `model` override.
5. **Per-column model picker** — N independent `ComposerModelSwitcher` instances (NOT a new multi-select combobox — deferred). Builder policy auto-gates via `useBuilderFilteredModels`.

## Decisions locked (do not re-litigate)

| Decision | Resolution |
|---|---|
| Per-call model override | Exists end-to-end (PR #19749). `agent.stream/generate(messages, { model, threadId })`. Full loop + capability checks run against the override. `runScope` per-run (no single-flight). Auth per-call per-gateway. |
| Streaming transport | Per-column SSE. No multiplexed endpoint. |
| Thread/memory per column | **Ephemeral v1.** Fresh `threadId={uuid()}` per column, `memory={false}`. No shared context, no clone. |
| N-model picker | N `ComposerModelSwitcher` pills + "Add column". Defer multi-select capability-table. |
| N-cap | 4 (cost + real-estate + rate-limit floor). |
| Persistence | Ephemeral. Per-column escape hatch = `DatasetSaveProvider` (already wraps chats). NOT `compareExperiments` (wrong shape for live runs). |
| Guardrail floor | Per-column error state + abort-all. Cross-column rate-limit risk is external provider limit on a shared key, not framework. |
| Graft point / license | `coreFeatures.has('datasets')` (`isExperimentalFeatures`), NOT `ee/`. |

## What NOT to touch

`AgentChat`, `ChatProvider`, `useChat`, `useChatSendHandler`, `MessageRow`, renderers (`tool-card`, `reasoning`, `data-part`), `ToolCallProvider`, `ComposerModelSwitcher`, `playground-model-context`, `useBuilderModelPolicy`, `useBuilderFilteredModels`, `DatasetsManager.compareExperiments`, the datasets/experiments comparison infra.

Trace/tool-call/reasoning renders **for free** — `MessageRow` + `MessageFactory` renderers are stateless per-message; each column has its own `messages` array from its own `useChat`.

## Files to read before coding (orient)

- `packages/playground/src/domains/agents/components/agent-playground/agent-playground-view.tsx` — the single-chat view template (do NOT extend it; graft a new view).
- `packages/playground/src/domains/agents/components/agent-chat.tsx` — the chat component you'll render N of.
- `packages/playground/src/domains/agents/components/composer-model-switcher.tsx` — the per-column model picker.
- `packages/playground/src/domains/agents/context/playground-model-context.tsx` — `usePlaygroundModelOptional`; you'll nest a provider per column.
- `client-sdks/react/src/agent/hooks.ts` — `useChat`; `model?: string` per send (T1 confirmed).
- `client-sdks/react/src/agent/chat/use-chat-send-handler.ts` — `send({ message, attachments })`, the fan-out target.
- `packages/playground/src/domains/agents/components/agent-playground/agent-playground-test-chat.tsx` — `useMemo(() => uuid(), [agentId])` pattern for ephemeral threads.
- `packages/playground/src/App.tsx` (~line 442–465) — agent route subtree; add the `compare` child.
- `packages/playground/src/domains/agents/components/agent-page-tabs.tsx` — add the tab.
- Full alignment detail: `.scratch/wayfinder/research-03-architecture-alignment.md`.
- T1 citations: `.scratch/wayfinder/tickets/T1-run-fan-out.md` (## Findings section, file:line).

## Constraints to honor

- **`packages/playground/AGENTS.md`** (mandatory): Vitest + MSW is PRIMARY (above Playwright). Never `vi.mock` own hooks/services/auth. TDD red→green→refactor. BDD `describe`/`when`/`it` enforced by eslint; MSW `onUnhandledRequest:'error'`. Fixtures nearby in `__tests__/fixtures/` typed from `@mastra/client-js`. Coordinate with `playground-ui` for cross-boundary changes.
- **Root `AGENTS.md`**: narrowest package script — `pnpm --filter ./packages/playground test`; colocated vitest; **literal model tokens in changesets from `docs/src/plugins/remark-model-tokens/models.ts`** (no placeholder tokens); features need docs updates; changeset after code changes.
- **`packages/playground-ui/AGENTS.md`**: design-system APIs preserved; no new `asChild`, prefer Base UI `render` prop.
- **`CONTRIBUTING.md`**: new feature → open a feature issue first (*human decision — user said no GitHub issues yet*), then PR with `Fixes/Closes #N`; Coderabbit review to address.
- **EE**: comparison belongs in core `src/` behind the features flag, NOT `ee/`.

## Test plan (MSW-first)

Per `playground-msw-tests` skill:
- Outer `describe('AgentCompare')`, inner `describe('when two models are selected and the prompt is sent')` with ONE MSW fixture, each `it` ONE outcome.
- Reuse the SSE `ReadableStream` factory from `packages/playground/src/domains/agents/lib/ai-ui/chat/__tests__/chat-provider.test.tsx`.
- MSW handlers:
  - `http.get('/agents/:id')` → typed `GetAgentResponse` from `__tests__/fixtures/agent.ts` (single agent, `modelVersion:'v2'`).
  - builder models endpoint (two providers/models under test).
  - `http.post('/agents/:id/stream-legacy')` → branch on `body.model` → `HttpResponse(sseFor(body.model), { headers: {'content-type':'text-event-stream'} })`; each stream emits `text-start`/`text-delta`/`tool-call`/`reasoning`/`finish`.
- Outcomes to assert: N independent streamed bubbles; per-column `ToolCard` shows ONLY that column's tool-call; partial-race (one still streaming, one done) does NOT bleed messages across columns; cancel-one stops ONLY its run.
- ONE Playwright E2E (`e2e-tests-studio` skill) only if MSW can't model the visual journey — it can, so default MSW.

## Post-v1 fog (NOT for this build; surface to the human if hit)

- Seed columns from a source thread (clone lives on AgentController session API, not `/agents/:id`).
- OM/WM query thrash under N columns (does `memory={false}` suffice or does `ChatProvider`'s OM context need a `disableObservationalMemory` prop?).
- Pin-best → agent default (ties to Feature B, out of scope here).
- Tool credentials under parallel fan-out (provider-specific; handle per-column error state).

## Suggested skills to invoke

- `playground-msw-tests` (PRIMARY test approach — mandatory)
- `react-best-practices` (before any React code — mandatory per AGENTS.md)
- `tailwind-v4` + `mastra-frontend` (design system / styling for the grid layout)
- `e2e-tests-studio` (SECONDARY — only if MSW can't cover a visual journey)
- `ponytail` (keep the diff minimal — reuse over rebuild)

## Verification commands

- `pnpm --filter ./packages/playground test` (Vitest + MSW)
- `pnpm --filter ./packages/playground typecheck`
- `pnpm --filter ./packages/playground test:e2e` (only the one cross-page journey if added)

## Artifacts for context

- `.scratch/wayfinder/MAP.md` — the planning map (all decisions).
- `.scratch/wayfinder/tickets/T1-run-fan-out.md` — per-call override citations (## Findings).
- `.scratch/wayfinder/research-01-existing-capabilities.md` — what exists / net-new.
- `.scratch/wayfinder/research-02-existing-issues.md` — public net-new confirmation.
- `.scratch/wayfinder/research-03-architecture-alignment.md` — the full alignment map (the spec's backbone).