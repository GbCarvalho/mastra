---
id: T1
type: research
status: closed
assignee: research-subagent
resolution: Per-call model override exists end-to-end (PR #19749). `agent.stream/generate(messages, { model, threadId })` swaps only the model; tools/memory/instructions/requestContext intact; full loop + capability checks run against the overridden model. `runScope` is per-`runId` (no single-flight on Agent). Auth resolves per-call per-gateway. Studio can fan out N client requests to one agent, each with its own `model` + distinct `threadId` — per-column SSE, no multiplexed endpoint needed. See `## Findings` in this file for citations.
blocks: [T2, T3-prototype, T4, T5]
blocked-by: []
title: "Run fan-out: can one Agent.generate() be driven per-call against a chosen model, and what does that imply for N parallel runs?"
---

## Question

Feature A needs to run **one Agent** against **N different models** on the **same prompt**, in parallel, with the agent's real loop (tools/memory/instructions/requestContext) intact. The linchpin: does Mastra already expose a per-call model override on `Agent.generate()` / the streaming path, and how does it behave?

PR #19749 ("Added request-scoped model overrides to agent execution and approvals") and the Studio fix ("each tab can use a different model without changing the agent's configured default") strongly suggest yes. Verify, precisely:

1. **Surface**: exact API on `Agent` (core) and the client path (`@mastra/client-js` agent generate/stream, `@mastra/react` hooks) for supplying a model override on a single call. Is it a model id string, a `MastraModelConfig`, a `requestContext` key, or a run option?
2. **Behaviour under the agent loop**: when the model is overridden per call, do tools/memory/instructions/requestContext still run identically? Does the agent's tool-loop, structured-output prep, and `jsonPromptInjection:'auto'` capability check run against the *overridden* model (expected) or the *configured* one?
3. **Memory/thread behaviour**: does a per-call model override write to the agent's configured thread (so N parallel runs would collide on the same thread) or must each run be pointed at a distinct/ephemeral thread? How is thread scoping expressed (`threadId`, `memory`, `requestContext`)?
4. **Concurrency**: any internal lock / single-flight on an agent instance that would block N concurrent `generate()` calls on the same agent id? Is the run-scope (`runScope`) per-run (safe) or per-agent (serialised)?
5. **Provider/auth**: when N different providers' models run concurrently through one agent, is each call's auth resolved independently through the gateway chain? Any shared rate-limit/cache assumption that breaks?

Cite file:line from the repo for each answer. This ticket gates T2 (thread/memory sharing), T3 (UI racing), T4 (transport), T5 (persistence/guardrails).

## Findings

### 1. Surface — the per-call model override (PR #19749 trail)

Changeset `@mastra/server`/`@mastra/client-js`/`@mastra/core`/`@mastra/react` minor (`.changeset/silver-hats-invite.md:1-9`) ships `await agent.stream(messages, { model: 'google/gemini-2.5-flash' })`. PR #19749 adds a request-scoped model override that does NOT mutate the agent's configured default.

**Core (`packages/core/src/agent/agent.ts`):**
- `Agent.generate()` overloads all accept `model?: DynamicArgument<MastraModelConfig>` in the options bag — `agent.ts:7484`, `:7490`, `:7496`, `:7503`. The merged-options type is reaffirmed at `agent.ts:7528`.
- The streaming path (`Agent.stream`) carries the same `model?` option into `loopOptions` (`agent.ts:7529`).
- `Agent.getLLM({ requestContext, model })` (`agent.ts:2794-2800`) resolves the override INSTEAD of the configured model: `model ? this.resolveModelSelection(model, …) : this.resolveModelSelection(this.model, …)` (`agent.ts:2801-2806`). `getModel({ modelConfig })` mirrors this (`agent.ts:3033-3040`).
- `resolveModelSelection` (`agent.ts:2968-3018`) handles a static value, a config object, or a function `({requestContext, mastra}) => MastraModelConfig | ModelWithRetries[]`.
- Accepted shape: a magic-string model id (`'openai/gpt-5'`, `'google/gemini-2.5-flash'`), a `MastraModelConfig` object (`{id}` / `{providerId, modelId}` / `{provider, name}`), a direct `LanguageModel` instance, or a dynamic function of `requestContext`. It is a **run option**, not a `requestContext` key. (`requestContext.get('model')` is a separate, older dynamic-model mechanism used by memory/rag — `packages/memory/integration-tests/src/shared/agent-memory.ts:546-632`, `packages/agent-builder/src/utils.ts:676-700` — not the agent.generate override path.)
- `getLLM`/`getModel` are also exposed for the docs (`docs/src/content/en/reference/agents/getLLM.mdx:3-50`): "Optional request-scoped model override. The agent's configured model is not mutated."

**Client (`client-sdks/client-js/src/resources/agent.ts`):**
- The stream/generate/network params types declare `model?: string` — `agent.ts:2424`, `:2474`, `:2786`, `:2862`, `:3174`, `:3191`.
- The override is serialized onto the request body as `body.model`. Test `client-sdks/client-js/src/resources/agent.test.ts:1549-1557` asserts `await agent.stream('test', { model: 'google/gemini-2.5-flash' })` ⇒ `mockRequest.calls[0][1].body.model === 'google/gemini-2.5-flash'`.

**Server (`packages/server/src/server/handlers/responses.ts`):**
- The Responses route reads `body.model` and threads it as `modelOverride` into the execution helpers — non-stream `:944`, stream `:976`.
- `executeGenerate`/`executeStream` build `const modelOption = modelOverride ? { model: modelOverride } : {}` (`responses.ts:358`, `:424`) and spread it into `agent.generate`/`agent.stream`/`generateLegacy`/`streamLegacy` (`responses.ts:363, 375, 387, 393` and `:429, …`). The agent receives it as the same `model?` run option.

**React (`client-sdks/react/src/agent/hooks.ts`):**
- The `useAgent` hook surfaces the override as `model?: string` on the continuation/send-message args — `SignalContinuationOptions.model?` (`hooks.ts:142`), `ActiveContinuation.model?` (`hooks.ts:160`), forwarded through `agent.stream`/`agent.generate`/`agent.sendMessage`/`agent.approveToolCall` (`hooks.ts:598, 721, 796, 976, 1053`).
- `hooks.test.ts:207-238` asserts a `model: 'google/gemini-2.5-flash'` send is forwarded to both `agent.stream` and `agent.approveToolCall` (`expect.objectContaining({ model: 'google/gemini-2.5-flash' })`).
- Note: `ModelSettings` (`client-sdks/react/src/agent/types.ts:7-22`) does NOT include `model` — the override rides on the send-message args, not the static settings object.

### 2. Behaviour under the agent loop

- `generate()` merges options (default ← configured, then per-call override wins via `deepMerge`, `agent.ts:7525-7529`) and resolves the LLM from the **override**: `llm = await this.getLLM({ requestContext: mergedOptions.requestContext, model: mergedOptions.model })` (`agent.ts:7540-7543`). Only `model` is swapped — tools, memory, instructions, `requestContext` come from the same agent config.
- The network loop re-resolves the model per step from the carried override: `const resolvedModel = await agent.getModel({ requestContext, modelConfig: model })` (`packages/core/src/loop/network/index.ts:187`), where `model` is the override from `loopOptions`. So the tool-loop, tool-call generation, and structured-output prep all run against the **overridden** model.
- `jsonPromptInjection:'auto'` capability/retry logic (`packages/core/src/agent/utils.ts:72-82`, `packages/core/src/processors/processors/structured-output.ts:48,75,248,266`) re-invokes `agent.generate(prompt, options)` with the same carried `model` override — i.e. it runs against the overridden model, not the configured one.
- Confirmed by `agent.test.ts:275-346`: agent configured with `configuredModel`, called with `{ model: overrideModel }` ⇒ `overrideModelUsed === true`, `configuredModelUsed === false`, `result.text === 'override model'`.
- Conclusion: the entire loop + capability checks follow the per-call model, while tools/memory/instructions/requestContext remain the agent's own. Exactly the behaviour Feature A requires.

### 3. Memory / thread behaviour

- Thread binding on a generate/stream call is expressed via the run options `threadId`, `resourceId`, `memory`, plus `requestContext` keys `MASTRA_THREAD_ID_KEY` / `MASTRA_RESOURCE_ID_KEY` (`agent.ts:85`). The server Responses handler derives these from `threadContext` and passes `threadId`/`resourceId` into the execution options (`responses.ts:378-379`).
- If N parallel model-override runs share the same `threadId`, they all write completion messages and run memory output processors against that SAME thread. observational-memory (`packages/memory/src/processors/observational-memory/*`) and `MessageHistory` run per-run with the run's `requestContext`; concurrent runs on one thread will interleave assistant messages and let processors read partial/sibling state — a real collision, not a guard.
- There is no documented "ephemeral/throwaway thread" flag on `generate`/`stream`; isolation is achieved by passing a **distinct `threadId` per run** (and/or a per-run `memory` override). Read-only shared memory is not a first-class option on the generate/stream signature — you either disable memory for the comparison run, fork/clone the source thread into N threads first, or rely on storage thread isolation.
- This is the crux for T2: the N columns must not share a thread.

### 4. Concurrency / single-flight

- `Agent.generate()`/`Agent.stream()` themselves take **no** lock and enforce **no** single-flight. A grep of `packages/core/src/agent/agent.ts` for `threadLock|acquire|release|runScope|__createRunScope` returns no hits — the core agent path does not acquire a thread lock.
- The per-run scratch space (`runScope`) is keyed by `runId`, refcounted with `__registerInternalWorkflow`, never persisted, dies with the run — `packages/core/AGENTS.md:12`. It is **per-run**, not per-agent, so N concurrent `generate()` calls on one agent id each get an independent runScope. Safe to parallelize at the framework level.
- Thread locking exists ONLY on the `AgentController`/`Session` path (Mastra Code), via an injectable `threadLock: {acquire, release}` — `packages/core/src/agent-controller/thread-locking.test.ts:8-22`. The server Responses handler does NOT route through `AgentController`; it calls `agent.generate`/`stream` directly (`responses.ts:393`, stream counterpart). So N concurrent client requests to one agent over the server are not serialized by the agent or the handler.
- Conclusion: the only thing that could serialize N concurrent model-override runs is contention on a SHARED thread in storage (Q3), not the agent instance. Framework-level fan-out is safe.

### 5. Provider / auth under concurrent fan-out

- Every `generate()` call resolves its own LLM independently: `getLLM({ model })` → `resolveModelSelection` → `resolveModelConfig(override, requestContext, mastra)` (`packages/core/src/llm/model/resolve-model.ts:75-138`). A string override becomes `new ModelRouterLanguageModel(modelConfig, customGateways)` (`resolve-model.ts:135`), where `customGateways` come from `mastra.listGateways()` as a record (`resolve-model.ts:130-131`) — not a single shared mutable client.
- Auth is resolved per-call per-gateway: `resolveModelAuth` invokes `gateway.resolveAuth(request)` then `gateway.getApiKey(routerId)` (`packages/core/src/llm/model/model-auth-resolver.ts:31-49`), now handled internally by `ModelRouterLanguageModel` (`model-auth-resolver.ts:27-28` deprecation note). Each `ModelRouterLanguageModel` instance is independent; nothing on the `Agent` instance is mutated by a run.
- No shared rate-limit object or shared HTTP client is held on the agent. The only shared-state risk is external: if N columns fan out to models that resolve to the SAME provider API key, that key's real RPM/TPM is the ceiling — but that is the provider's own limit, not a framework serialization. Different providers on different keys resolve fully independently.

### 6. Verdict for Feature A

**Yes — the per-call model override exists end-to-end (client → server → core loop), so the Studio can fan out N independent client requests to one agent, each with its own `model` override, each getting its own per-column SSE stream. No multiplexed endpoint is required; each column is a normal `agent.stream(messages, { model, threadId })` call.** T4's lazy default (one SSE per column) is directly supported by the shipped API.

Recommended thread/memory pattern for the N columns (feeds T2):
- Give each column its OWN distinct `threadId` (ephemeral per column) so completion-message writes and memory processors (observational-memory, `MessageHistory`) do not collide. Never point all N streams at the same `threadId`.
- If shared conversational context is needed, snapshot/clone the source thread into N independent threads before fan-out, or disable memory for the comparison run. Read-only shared memory is not a first-class generate option.
- The framework imposes no single-flight on `Agent.generate`, and `runScope` is per-`runId` — N concurrent runs on one agent id are safe. The only contention surface is the shared thread in storage; distinct threadIds eliminate it.
- Provider auth resolves independently per call through the gateway chain; the only cross-column rate-limit risk is an external provider limit on a shared key, not framework serialization.

Open gaps for downstream tickets: T2 must define the per-column thread lifecycle (creation, cleanup, optional shared-read snapshot); T5 must confirm guardrail/persistence processors (`structured-output`, `MessageHistory`, observational-memory) are acceptable on throwaway threads or whether they should be disabled for comparison runs.