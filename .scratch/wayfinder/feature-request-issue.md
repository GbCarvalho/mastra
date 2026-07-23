# [FEATURE] Agent-Bound Model Comparison Playground (Studio "Compare" panel)

> Draft issue, ready for submission at https://github.com/mastra-ai/mastra/issues/new?template=feature_request.yml
> Evaluate, edit, then copy-paste into the form.

---

## Problem Statement

Developers evaluating Mastra agents have no way to compare how **the same agent** (with its tools, memory, instructions, and requestContext intact) performs across **different models** on the **same prompt**. Today, you must manually switch the agent's configured model, re-run, and eyeball results side-by-side — no side-by-side comparison of streamed responses, tool-calls, or traces.

## Proposed Solution

A new Studio "Compare" panel, behind the existing `isExperimentalFeatures` flag (`coreFeatures.has('datasets')`), that lets a user:

1. Pick **one agent** — the agent's tools/memory/instructions/requestContext stay intact.
2. Pick **N models** (cap 4) via the existing `ComposerModelSwitcher`, respecting builder model-policy allowlists via `useBuilderFilteredModels`.
3. Enter **one prompt** — sent to all N models in parallel via N independent client requests to `POST /agents/:id/stream-legacy`, each with `{ model, threadId }`.
4. View N **streamed responses** side-by-side in a CSS grid, each with its own trace (tool-calls, reasoning blocks, data-parts) rendered independently via the existing `MessageRow`/`MessageFactory`/`ToolCard`/renderer stack.
5. Abort all or per-column cancel, with per-column error states.

**Key insight — almost pure reuse (PR #19749):** Mastra already ships a per-call `model` override on `agent.stream/generate`. The entire agent loop, capability checks, and auth resolve against the overridden model. `<AgentChat>` already encapsulates its own state (messages, abort refs, thread subscription) per instance, and `MessageRow` + `MessageFactory` renderers are stateless per-message, so N comparison columns = N standard `<AgentChat>` instances rendered side-by-side with independent traces — each wrapped in a nested `<PlaygroundModelProvider>` to scope its model override, each with a distinct ephemeral `threadId` and `memory={false}`. No new endpoints, no changes to core, no edits to `AgentChat`/`ChatProvider`/`useChat`/renderers/builder policy.

**Net-new surface:** one route child, one tab value, one view component with local state, N nested providers, one fan-out send handler. Everything else is reuse.

## Component

- Studio
- Agents

## Example Use Case

As a developer building a customer-support agent with custom tools and structured output, I want to compare how Google Gemini 2.5 Flash, Anthropic Claude Sonnet 4.6, and OpenAI GPT-5 handle the **same customer query** through the **same agent** (same tools, same system prompt, same requestContext). I open the Compare tab, select my agent, add 3 columns (one per model), type one prompt, hit "Send to all", and watch 3 streamed responses build up side-by-side — tool-calls on one model that the other didn't make, reasoning differences, final output quality — all visible in one view.

## Alternatives Considered

- **Manual model switching**: switch the agent's configured model, re-run, copy results into a diff tool. Too slow and error-prone.
- **Multi-model configuration on the agent itself**: forces agent config changes to compare models, pollutes the agent's default settings.
- **`DatasetsManager.compareExperiments`**: designed for persisted experiments keyed by scorer IDs — forcing live chat runs into that shape is invasive. Ship ephemeral; per-column `DatasetSaveProvider` escape hatch already exists.
- **True multi-select combobox for models**: `playground-ui` Combobox is single-value. v1 uses N independent `ComposerModelSwitcher` pills + "Add column" button. Defer multi-select.

## Additional Context

### Architecture (already verified — PR #19749)
- Per-call `model` override exists end-to-end: `client-js` → server handler → `agent.stream(messages, { model })` → full loop + capability checks against the override.
- `runScope` is per-`runId` — N concurrent runs on one agent are safe (no single-flight lock).
- Each column gets a distinct ephemeral `threadId` + `memory={false}` — no thread collision, no OM/WM side-effects.
- Auth resolves per-call per-gateway independently.
- Trace/tool-call/reasoning rendering is per-message stateless — N columns render N traces for free.

### What will NOT be built (v1 scope)
- Seed columns from a source thread (clone lives on AgentController session API — not the `/agents/:id` route).
- Multi-model picker (deferred — N single-model pickers instead).
- Persistence beyond per-column `DatasetSaveProvider` escape hatch.
- Pin-best → agent default (separate feature).

### Gating
Behind `isExperimentalFeatures` (`coreFeatures.has('datasets')`), same flag as evaluate/review. NOT `ee/` — all in core `src/`.

### Files/packages affected
- `packages/playground` only — one route child, one tab value, one new view component.
- No changes to `packages/core`, `packages/server`, `client-sdks/*`, `packages/playground-ui`, or any renderer/chat-provider/hook.

## Verification

- [x] I have searched the existing issues to make sure this is not a duplicate
- [x] I have provided sufficient context for the team to understand the request
