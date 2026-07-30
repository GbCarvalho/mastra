---
'@internal/playground': patch
---

Added an agent **Compare** mode: a standalone 2-4 column layout that fans out a single shared composer to per-column chat providers, so you can route the same prompt to different models side-by-side. Toggle via the new "Compare" button in the agent view header; URL param `?mode=compare` enters, leaving strips the param. Includes a `composer` render-prop slot on the chat `Thread` so the shared composer can dispatch through each column's real `send` and live `running` state without the default composer re-rendering per column.
