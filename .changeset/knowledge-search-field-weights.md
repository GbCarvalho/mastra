---
'@mastra/core': patch
'@mastra/libsql': patch
'@mastra/pg': patch
'@mastra/mysql': patch
'@mastra/mongodb': patch
---

Improved Knowledge keyword search ranking. Each matched word's rarity is now multiplied by the field it matches in (name ×3, description ×2, body or note ×1), so a page whose name contains a rare search word ranks above long pages that only mention it in their body. Previously the field only broke ties, which were rare. Fixes [#32502](https://github.com/mastra-ai/mastra/issues/32502).
