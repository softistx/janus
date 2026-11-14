---
'@softistx/janus-mail': patch
---

Build the default e-mails with `@maizzle/framework` 6.3.2 (from 6.1.7). The shipped e-mails are unchanged: the build keeps the preheader as the first paragraph of the text part, keeps each summary row (`Device {{ device }}`) on one line, and reads the `<h1>` title through its HTML entities when it checks the tidied text. Fixes #764
