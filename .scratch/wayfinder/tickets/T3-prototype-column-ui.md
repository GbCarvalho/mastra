---
id: T3-prototype
type: prototype
status: closed
assignee: charting-session
resolution: User accepted the research-03 mapped plan as the build spec — no separate prototype artifact needed. Resolved UI decisions: v1 = N independent `ComposerModelSwitcher` pills + "Add column" button (defer true capability-table multi-select); cap N = 4 (floor, user-overridable TBD by builder); CSS grid `repeat(N, minmax(0,1fr))`; per-column `memory={false}` + distinct `threadId={uuid_n}` + nested `PlaygroundModelProvider`; one "Send to all" fans out to each column's `useChatSend.send()` (collect via refs / tiny `ChatSendContext` aggregator); per-column trace/tool/reasoning renders for free via `MessageRow`. Graft points and test plan in research-03.
blocks: []
blocked-by: [T1]
title: "Side-by-side column UI + N-model picker (rough prototype)"
---

## Question

Raise the fidelity of the comparison panel's UI with a rough artifact (`/prototype`). The alignment map (research-03) already names the seams, so the prototype confirms the feel, not the wiring.

Decided graft points (from research-03):
- New route child `{ path: 'compare', element: <AgentCompare /> }` behind `isExperimentalFeatures` (`coreFeatures.has('datasets')`) — `packages/playground/src/App.tsx`.
- New tab value `'compare'` in `agent-page-tabs.tsx` + `activeTab` in `agent-layout.tsx`.
- New `agent-compare-view.tsx`: shared composer + N `<AgentChat>` in a CSS grid, each wrapped in its OWN nested `<PlaygroundModelProvider defaultModel={m}>` with its own `threadId={uuid_n}` and `memory={false}`.
- Per-column model pick = N independent `ComposerModelSwitcher` instances (NOT a new multi-select combobox — deferred). Builder policy auto-gates via `useBuilderFilteredModels`.
- One "Send to all" button fans out to each column's `useChatSend.send()`; no `useAgentModelComparison` wrapper.

Two surfaces to react to in the prototype:
1. **N-model picker feel** — N `ComposerModelSwitcher` pills + an "Add column" button, vs an OpenRouter `/compare` capability-table multi-select. Confirm v1 stays N-pill (research-03 says yes unless UX demands otherwise). Cap N at e.g. 4 (real-estate + cost floor from T5).
2. **Side-by-side column layout** — CSS grid `repeat(N, minmax(0,1fr))`; per-column trace/tool/reasoning renders for free via `MessageRow` (stateless per message). Responsive wrap vs horizontal scroll at small N?

Produce a stub/outline under `.scratch/wayfinder/prototypes/` linked from this ticket. MSW test shape (for when the build lands): outer `describe('AgentCompare')` → `when two models are selected and prompt sent` → per-outcome `it`; MSW `http.post('/agents/:id/stream-legacy')` branches on `body.model` → one SSE stream per model (reuse `chat-provider.test.tsx` SSE factory); assert N independent bubbles, no cross-column bleed, cancel-one stops only its run.