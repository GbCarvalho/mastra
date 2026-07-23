---
'@internal/playground': patch
---

Added an optional `composer` render-prop slot to the chat `Thread` so a parent can replace the built-in composer (or render none) while still dispatching through the surrounding `ChatProvider`'s real `send` and live `running` state. The default single-chat path is unchanged.