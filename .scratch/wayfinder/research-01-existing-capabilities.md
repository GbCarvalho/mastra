# Research 01 — Existing Capabilities (Mastra)

Scope: confirm whether Mastra already has (A) an agent-bound model-comparison playground and (B) a `model: 'auto'` selection mechanism.

Sources: mastra.ai docs (fetched), Context7 `/mastra-ai/mastra`, GitHub repo grep + issue search, models.dev, openrouter.ai/compare, artificialanalysis.ai/models, ai-sdk.dev/playground, local repo grep of `packages/core`, `packages/playground`, `packages/playground-ui`.

## Feature A — Agent model-comparison playground

**Verdict: Partial.** Live single-agent chat with model switching exists; a *batch* experiment side-by-side comparison exists; **no** live N-model parallel streamed chat through the same agent for one prompt exists.

What exists today:
- **Studio Agents panel — single-agent chat with live model switching.** Gist: one thread, one active model, switch between runs — not simultaneous.
- **Datasets → Experiments → Compare two experiments side by side.** Offline (run dataset → score → compare tables), not a live streamed chat bound to the agent.
- **Evals parallel scorers** — multi-scorer并行 on one response, not multi-model.

What is missing (net-new delta for A):
1. A Studio/playground route where the user chooses **N models** and a **single prompt + thread**, and the Agent runs the prompt through **each of the N models in parallel**, streaming into N side-by-side columns — with **agent context intact** (tools, memory, instructions, requestContext, structured output schema).
2. Per-column trace/tool-call/reasoning inspection (Studio already shows this for one chat — extend to N concurrent streams sharing one agent id).
3. "Pin best column" / promote-to-default action tying A into B.
4. (Optional) Reuse the existing `Datasets.compareExperiments` path to persist a comparison as a dataset run for later scoring.

## Feature B — `model: 'auto'` selection

**Verdict: Not found.** No built-in magic `'auto'` string, no model recommender, no capability/performance ranking source consumed for model choice, no benchmark dataset or leaderboard integration.

What exists today (closest neighbors):
- **Dynamic model selection via function of `requestContext`**: the user writes the routing logic; Mastra only calls the function. No internal picker.
- **Model fallbacks (ordered failover, not capability routing).** Fires only on 500/rate-limit/timeout. Capability-agnostic.
- **`jsonPromptInjection: 'auto'`** — the *one* place Mastra consults model-capability data internally to make an auto decision, but it routes structured-output injection mode, not the model. Precedent: capability data already wired into core.
- **Agent Builder model policy** — admin allowlist + default (admin-pinned literal). No recommender/auto.

Negative evidence (grep): `model:\s*['"]auto['"]` → 0; `recommend|bestModel|leaderboard|capability.?routing|selectBestModel` → 0 in `packages/core/src`. GitHub issue search → only unrelated; #19239 is about experiment-name display only.

What is missing (net-new delta for B):
1. A reserved value (`'auto'` or `AgentModel.auto`) accepted on `Agent({ model })` resolving at request time.
2. A recommender that inspects the agent's static config (tools present/count, instructions length, `outputSchema`/structured requirement, memory/thread context size, reasoning hint) and per-request context to produce a `provider/model`.
3. A capability/performance data source adapter: models.dev (free, structured) for the **capability sieve**; Artificial Analysis for the **quality ranking** (Agentic/Coding Index); OpenRouter for cost/context popularity.
4. A pluggable ranking strategy interface (cheapest-fastest, best-quality, best-task-affinity, balanced).
5. Reuse the `jsonPromptInjection:'auto'` precedent: Mastra already loads model capability data internally — extend that store to feed the recommender.

## Data source audit (Feature B input)

| Source | Fields per model | Cost / Access | Notes |
|---|---|---|---|
| **models.dev** | context window, max output tokens, input modalities, reasoning flag, tool-call support, structured-output support, temperature support, open weights, price ($/M in+out), dates. | Free, open-source JSON API. | Richer than Mastra currently captures (only `{modalities, attachment, temperature, structured_output}`). No task-affinity / benchmark scores. |
| **OpenRouter `/compare`** | price, context, modalities, tool support, reasoning, provider list + `/rankings` usage-based popularity. | Free public pages; machine-readable via OpenRouter API. | Has *usage* rankings (popularity), not capability-quality scores. |
| **Artificial Analysis** | Intelligence Index + **Coding Index**, **Agentic Index**, AA-Omniscience, AA-LCR, per-eval breakdowns (GDPval-AA, Terminal-Bench v2.1, SciCode, HLE, GPQA Diamond, etc.), output speed, latency/TTFT, end-to-end time, price, context, model size, openness, cost-per-task. | Public HTML (scrapable, ToS-dependent); Microevals Playground product appears to gate programmatic access. No confirmed free bulk API. | Strongest task-affinity + perf source. Agentic/Coding Index are exactly the "best model for this agent" signals needed. Paid/scrape risk. |
| **LMArena** | Human-vote Elo leaderboards (overall, coding, hard prompts, vision). | Public, scrapable; rate-limited API. | Human-preference signal, crowdsourced. |

Free + structured best fits: **models.dev** → coarse capability filter. **Artificial Analysis** → ranking within filtered set. **OpenRouter** → cost/context + popularity tiebreak. **LMArena** → human-pref tiebreak.

## Precedent

- **Vercel AI SDK Playground** — "Compare top AI models side-by-side." Runs **bare model calls** (prompt → model) in parallel columns; NOT bound to a host agent (no Mastra-style tools/memory/instructions/requestContext). Lift: side-by-side column UI + per-column streaming + shared prompt; delta: bind each column to the Agent instance.
- **OpenRouter `/compare`** — capability/price/context matrix, no live chat. Lift: model-picker → capability-table pre-filter before the live race.
- **LMArena** — blind A/B side-by-side chat, human vote. Lift: optional blind/vote mode.
- **Artificial Analysis `microevals` playground** — programmatic micro-evals; closest to "auto best-model" by task family. Lift: offline recommender using Agentic/Coding Index against the agent's task signature.
- **Anthropic Console model comparisons** — in-product side-by-side, Anthropic only, manual prompts. UI reference, not cross-vendor.

## Confidence

- **Feature A → Partial: high.** Single-agent chat + model switching documented and in `composer-model-switcher.tsx`; batch experiment side-by-side documented + `compareExperiments()`. Live N-model parallel side-by-side chat absent in code (grep empty) and docs. Genuinely net-new.
- **Feature B → Not found: high.** No `'auto'` literal, no recommender symbols, no leaderboard consumption, no related open issues. Dynamic-model-as-function + model-fallbacks are user-driven. Net-new.
- **Data source audit: high** for models.dev (fetched live columns), **high** for OpenRouter, **high** for Artificial Analysis (rich fields), **medium** for paid-vs-scrape status (public HTML; official bulk API / Microevals access terms not confirmed at fetch).
- **Precedent patterns: high** (ai-sdk.dev playground tagline + bare-model compare; OpenRouter compare; LMArena public).