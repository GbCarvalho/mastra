---
id: T4
type: grilling
status: closed
assignee: charting-session
resolution: Per-column SSE. T1 confirmed the per-call `model` override is reachable from the client (`agent.stream(messages, { model, threadId })`), so each column is an independent SSE request to the existing endpoint. No multiplexed endpoint required — the lazy default wins. Client orchestration hook shape (N `useAgent` calls vs a new `useAgentModelComparison` hook) folds into the T3 prototype.
blocks: []
blocked-by: [T1]
title: "Streaming fan-out transport: per-column SSE vs multiplexed"
---

## Question

How are the N streamed responses delivered to the Studio panel?

- **Per-column SSE** — N independent client requests to the existing agent stream endpoint, each with its per-call model override (T1). Reuses the current streaming path verbatim; client orchestrates N streams. Simplest if T1 confirms client-side fan-out.
- **One multiplexed stream** — a new endpoint that runs N agent generations server-side and tags each chunk with a column id. Fewer connections, server-side orchestration, but new API surface and server-side concurrency management.

Decide one. Depends on T1's finding of whether per-call model override is reachable from the client (→ per-column) or only server-side (→ multiplexed). Ponytail: take per-column SSE if T1 allows it; only add a multiplexed endpoint if the client can't fan out the override.