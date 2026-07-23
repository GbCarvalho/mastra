---
id: T5
type: grilling
status: closed
assignee: charting-session
resolution: Confirmed via research-03. (1) Persistence: ephemeral by default — `DatasetsManager.compareExperiments` is the wrong shape for live runs; per-column escape hatch = reuse existing `DatasetSaveProvider` (already wraps `AgentPlaygroundTestChat`), NOT `compareExperiments`. (2) N-cap: default 4 (real-estate + cost + rate-limit floor); user-overridable left to builder. (3) Guardrails floor: per-column error state + abort-all control; auth resolves independently per column (T1), cross-column rate-limit risk is external provider limit on shared key, not framework serialization.
blocks: []
blocked-by: [T1]
title: "Persistence, N-cap, and cost/limit guardrails for a comparison run"
---

## Question

Three small decisions bundled (kill two if they dissolve):

1. **Persistence** — research-03 verdict: **ephemeral by default.** `DatasetsManager.compareExperiments` is the wrong shape for live runs (consumes persisted experiments keyed by scorer IDs); forcing a live chat into it is invasive. Per-column escape hatch = reuse existing `DatasetSaveProvider` (already wraps `AgentPlaygroundTestChat:90`) — save one column's output to a dataset, no new infra. Confirm "ship ephemeral" as the spec default and defer "Save comparison" to a real product ask.
2. **N-cap** — hard maximum on simultaneous columns (default 4 from research-03). Real-estate + cost + rate-limit floor. Decide default cap and whether user-overridable.
3. **Cost/rate-limit guardrails** — fanning N concurrent paid calls: per-column error state + abort-all control is the floor. Decide retry/abort policy for partial-race failures. (T1 confirmed: each column's auth resolves independently; cross-column rate-limit risk is an external provider limit on a shared key, not framework serialization.)

Depends on T1 (concurrency + auth model). Keep the floor low; the rest graduates from fog once transport (T4) resolves.