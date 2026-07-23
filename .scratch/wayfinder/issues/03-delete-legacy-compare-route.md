# 03 — Delete the legacy `/compare` route, tab, and `agent-compare/` dir

**What to build:** Remove the legacy compare surface now that compare is a mode of the chat tab (delivered by 02). Delete the `/compare` route child from the agent route subtree, the `compare` value from `AgentPageTab`/`hrefMap`/`<AgentTab>`, the `compare` branch in the `activeTab` resolver, and the entire `agent-compare/` directory (the old `agent-compare-view`, `compare-chat-column`, and their `__tests__/`). The only compare surface remaining is the chat-tab mode from 02. `/compare` returns a 404 / not-found; the `compare` tab is gone from the agent page tabs; no `agent-compare/` files remain.

**Blocked by:** 02 — Compare mode on the chat tab. (Compare must be reachable via the chat-tab mode before the legacy route/tab are removed, otherwise compare disappears entirely.)

**Status:** ready-for-agent

- [ ] The `/compare` route child is removed from the agent route subtree; navigating to `/agents/:agentId/compare` does not render the old compare view.
- [ ] The `compare` value is removed from `AgentPageTab`, `hrefMap`, and the `<AgentTab>` list; the `compare` branch in the `activeTab` resolver is removed.
- [ ] The `agent-compare/` directory is deleted (`agent-compare-view.tsx`, `compare-chat-column.tsx`, `__tests__/`).
- [ ] No imports of the deleted surface remain (grep clean).
- [ ] `pnpm --filter ./packages/playground test` green; `pnpm --filter ./packages/playground typecheck` green.
- [ ] Changeset added for the removal (literal model tokens from `docs/src/plugins/remark-model-tokens/models.ts` if any are referenced).