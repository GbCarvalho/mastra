---
id: T2
type: grilling
status: closed
assignee: charting-session
resolution: Ephemeral for v1. Each column gets its own fresh `threadId` (`uuid()` at view mount, one per column) and `memory={false}` on `<AgentChat>`. No shared context, no thread pollution, no clone needed. Seed-from-source-thread deferred to fog (clone lives on AgentController session API, different surface than `/agents/:id` `AgentChat` uses; only graduates if a product flow demands "compare on exact prior conversation").
blocks: []
blocked-by: [T1]
title: "Thread & memory sharing across the N comparison columns"
---

## Question

T1 settled the mechanism: each column must use a **distinct `threadId`** (no single-flight, per-run `runScope`), and there's no first-class "ephemeral/throwaway thread" or "read-only shared memory" flag on `generate`/`stream`. So the remaining decision is **what to seed each column's thread with**:

- **N fresh threads, no shared context** — each column starts empty; loses the agent's memory semantics on the comparison, but cleanest.
- **Snapshot/clone source thread into N threads** — copy the chosen source thread's messages into N column threads before fan-out, so each column reads the same shared context then writes isolated. Closest to "shared read + ephemeral write", but needs a clone step (does storage expose a cheap copy? check the thread API in `packages/core/src/memory`).
- **Disable memory for the comparison run** — `memory: false` (or per-call `memory` override) on all N runs; pure prompt-vs-model, no history.

Pick one as the default (and whether to expose a toggle). Note T5's open gap: confirm memory processors (`structured-output`, `MessageHistory`, observational-memory) are acceptable or should be disabled on throwaway threads.