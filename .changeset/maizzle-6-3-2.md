---
'@softistx/janus-mail': patch
---

Build the default e-mails with `@maizzle/framework` 6.3.2 (from 6.1.7).

- **Text parts:** byte for byte the same as in 0.26.4. Under 6.3.2 the build:
  - puts the preheader back as the first paragraph;
  - keeps each summary row (`Device {{ device }}`) on one line;
  - drops the "open this link" sentence only in the e-mails that dropped it before;
  - reads the `<h1>` title through its HTML entities when it checks the tidied text.
- **HTML parts:** two changes come from Maizzle itself, and neither changes what a reader sees.
  - The button link gains `mso-padding-alt:0;` (Outlook).
  - The hidden preheader filler is written as character references.
- **Build guard:** the build now fails, naming the e-mail, when it finds a hidden preheader it cannot carry into the text part.

Fixes #764
