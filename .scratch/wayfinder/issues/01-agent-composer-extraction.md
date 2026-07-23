# 01 — Extract `AgentComposer` from `Thread`

**What to build:** A prefactor that lets the built-in chat composer be swapped from outside `Thread`, so a parent can later mount a different composer (or none) above N side-by-side threads. `Thread` accepts an optional `composer` render-prop slot `(send, running) => ReactNode`; when absent it renders the built-in `AgentComposer` from `useChatSend()`/`useChatRunning()` exactly as today, so single-chat behaviour is byte-identical. The slot receives the live `send` and `running` from the surrounding `ChatProvider`, so a parent closure can dispatch through the real send path. A tiny `ThreadComposerSlot` child calls the context hooks only when the slot is provided, so the default path adds no new context subscriptions. No other component is touched.

**Blocked by:** None — can start immediately.

**Status:** ready-for-agent

- [ ] `Thread` accepts an optional `composer?: (send, running) => ReactNode` slot; when the slot is `undefined`/omitted it renders the built-in `AgentComposer` from context (today's behaviour).
- [ ] Single-chat path is byte-identical: no visual, data-flow, or context-reading change when the slot is not supplied.
- [ ] MSW test (in the existing `thread.test.tsx` seam, reusing the SSE `ReadableStream` factory) proves that when a `composer` slot is provided the built-in composer is replaced AND the slot's `send` reaches the same streaming endpoint AND the `running` state propagates live while a run is in flight; the existing `'sends the composer text through the agent stream endpoint'` test stays green as the byte-identical regression guard.
- [ ] `pnpm --filter ./packages/playground test` green; existing single-chat tests unchanged and green.
- [ ] `pnpm --filter ./packages/playground typecheck` green.

**Deferred (NOT this ticket):** Whether `AgentComposer` itself grows override props for an out-of-`ChatProvider` render is the T2 shared-composer design's call — not added speculatively here (the `chat-context` defaults already make the hooks safe outside a provider). The compare-mode consumer (T2) will add whatever seam `ChatCompareComposer` actually needs.