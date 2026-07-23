# Wayfinder Map — Agent-Bound Model Comparison Playground

> Local-markdown tracker (no GitHub issues for this effort). Tickets live in `tickets/`. This file is the canonical index.

## Destination

A build-ready spec for **Feature A**: a Studio panel where a user picks **one Agent** (its tools/memory/instructions/requestContext intact) and **N models**, runs the **same prompt** through the agent against each model in parallel, and compares N streamed responses side-by-side with per-column traces. Decisions locked here hand off to a builder. No code shipped by this map.

**Status: BUILDING — development started on `feature/agent-model-compare`.**

| Milestone | Status |
|---|---|
| Research & tickets (T1–T6) | Done |
| Architecture alignment (research-03) | Done |
| `HANDOFF.md` build spec | Done |
| Feature request issue draft | Done — `feature-request-issue.md` |
| Feature request issue opened | Done — [opened on fork](https://github.com/GbCarvalho/mastra/issues) |
| Git fork + branch | Done — `origin` = `GbCarvalho/mastra`, branch `feature/agent-model-compare` |
| Implementation | In progress — developing while waiting for maintainer feedback (user decision) |

## Notes

- Domain: Mastra `packages/core` (agent loop, model router, request-scoped model overrides PR #19749), `packages/playground` + `packages/playground-ui` (Studio), `client-sdks/client-js` + `react` (API + hooks).
- Skills the builder MUST consult: `react-best-practices`, `playground-msw-tests` (mandatory before touching React/tests per `packages/playground/AGENTS.md`); `tailwind-v4`, `mastra-frontend` (design system).
- Standing preferences: ponytail ultra / caveman ultra — fewest tickets, terse. Artifacts under `.scratch/wayfinder/`.
- Feature request opened on fork (human decision: develop now while waiting for upstream maintainer feedback — `CONTRIBUTING.md` requires feature issue first, then maintainer approval, then PR).
- Remotes: `origin` = `https://github.com/GbCarvalho/mastra.git` (fork), `upstream` = `https://github.com/mastra-ai/mastra.git` (source).
- Branch: `feature/agent-model-compare`.
- Convention to honor: the agent must run through its real `generate()` (not bare model calls — that's the ai-sdk.dev delta).
- Research artifacts: `research-01-existing-capabilities.md`, `research-02-existing-issues.md`, `research-03-architecture-alignment.md`. The build-ready spec is `HANDOFF.md`.

## Decisions so far

- [T1 — Run fan-out: per-call model override](tickets/T1-run-fan-out.md) — `agent.stream/generate(messages, { model, threadId })` (PR #19749) swaps only the model; full loop + capability checks run against the override; `runScope` is per-run (no single-flight); auth per-call per-gateway. Studio fans out N client requests to one agent, each its own `model` + distinct `threadId`.
- [T2 — Thread & memory sharing](tickets/T2-thread-memory-sharing.md) — Ephemeral for v1. Each column: fresh `threadId={uuid_n}`, `memory={false}`. No shared context, no clone.
- [T3 — Side-by-side column UI + N-model picker](tickets/T3-prototype-column-ui.md) — Accepted research-03 mapped plan as the build spec. N `ComposerModelSwitcher` pills + "Add column" (cap 4), CSS grid, nested `PlaygroundModelProvider` per column, "Send to all" fan-out. No separate prototype artifact.
- [T4 — Streaming fan-out transport](tickets/T4-streaming-fan-out-transport.md) — Per-column SSE. Each column is an independent request to the existing stream endpoint. No multiplexed endpoint.
- [T5 — Persistence, cap, guardrails](tickets/T5-persistence-cap-guardrails.md) — Ephemeral (per-column `DatasetSaveProvider` hatch, NOT `compareExperiments`); N-cap 4; per-column error state + abort-all.
- [T6 — Public net-new check](tickets/T6-public-net-new-check.md) — Both A and B unclaimed publicly on `mastra-ai/mastra`; discussions disabled.
- **Architecture alignment** (research-03, not a ticket): Feature A ≈ pure reuse. Net-new surface = one route child, one `AgentPageTab` value, one `agent-compare-view.tsx`, N nested `PlaygroundModelProvider` + N `<AgentChat threadId memory={false}>`, one fan-out send handler. No edits to `AgentChat`/`ChatProvider`/`useChat`/renderers/builder policy. Graft behind `isExperimentalFeatures` (`coreFeatures.has('datasets')`), not `ee/`. Per `CONTRIBUTING.md`: open a feature issue first, then PR with `Fixes/Closes #N`; literal model tokens in changesets from `docs/src/plugins/remark-model-tokens/models.ts`. MSW-first testing (playground BDD); never `vi.mock` own hooks.

## Not yet specified

<!-- Map complete: all tickets resolved. Remaining fog is post-build follow-up, not pre-build decisions. -->

- **Seed columns from a source thread (post-v1).** Clone lives on AgentController session API (`agent-controller.ts:770`); `AgentChat` uses `/agents/:id`. Compare-on-exact-prior-conversation needs clone on the `/agents/:id` surface. Ephemeral v1 ships without.
- **OM/WM query thrash under N concurrent columns (post-v1).** `memory={false}` stops persistence but OM/WM contexts may still per-column refresh with shared query keys; confirm during build.
- **Pin-best → agent default (post-v1 / ties to Feature B).** Minimal = write chosen model id as agent default; full = feeds Feature B (out of scope).
- **Tool credentials under parallel fan-out (build-time).** Some providers disallow concurrent calls on one key; surfaces during build.

## Out of scope

- **Feature B — `model: 'auto'` selection, recommender, capability/performance source strategy.** Deferred per user: A ships first; B is a separate future effort once A produces real comparison data. (Includes: models.dev enrichment, Artificial Analysis / OpenRouter / LMArena integration, `'auto'` magic string, ranking strategy interface.)
- **Cross-agent comparison** (racing the same model across different agents, or N (agent,model) pairs). This map is one-agent-N-models only.
- **LMArena-style blind/vote mode.** Optional later; not in this destination.
- **Dataset-persist-from-comparison.** Saving a live comparison as a `Datasets` experiment — `compareExperiments` is the wrong shape; `DatasetSaveProvider` per-column is the hatch if a product ask ever arrives.