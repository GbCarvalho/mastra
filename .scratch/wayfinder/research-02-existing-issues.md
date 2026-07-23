# Research 02 — Existing issues/PRs (public net-new check)

Source: GitHub webfetch on `mastra-ai/mastra` issues, PRs, discussions search. Repo: 26.5k stars, 270 open issues, 244 open PRs. **Discussions disabled** (404).

## Feature A — Agent model comparison playground

**Unclaimed.** No issue or PR proposes running one Agent across N models in parallel with side-by-side streamed comparison in Studio.

Closest hits (all unrelated vocabulary):
- **#19239** [FEATURE] Studio-UI: Display experiment names/descriptions in dataset experiment lists and comparisons — Open. Uses model-varying experiments as motivating example but does NOT propose parallel-agent comparison. The evals/datasets comparison, not a playground.
- **#19256** feat(playground): display experiment names — PR closing #19239. Datasets-experiments cards.
- **#19749** fix(studio): keep model picker changes tab-scoped — single-model picker scoping (the opposite of multi-model compare). Mildly relevant as prior art (Studio has a per-tab model picker).
- All other "compare model"/"model comparison"/"side by side"/"parallel model" hits are bugs (memory, durable agents, MCP, OTEL) containing keywords in body text.

## Feature B — `model: 'auto'` selection

**Unclaimed.** `model recommender` → 0 results. No issue/PR proposes runtime automatic model selection from capability/leaderboard data.

Non-matches (different "router" concept):
- #19436/#16281 — OpenRouter provider bundling/pricing-route bugs.
- #19849 — Factory default model (hardcoded default, not capability-based).
- #19500 — embedding router to AI SDK v6 (embeddings, not chat-agent).

## Net-new confirmation

- **Feature A: unclaimed publicly.**
- **Feature B: unclaimed publicly.**

Community conversation happens on Discord (not indexable); issues tagged `discord` are migrated from there, and none matched the feature.