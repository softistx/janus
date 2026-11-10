---
'@softistx/janus-mail': minor
---

The seven e-mails that take send options (`verifyEmail`, `resetPassword`, `signInCode`, `magicLink`, `changeEmail`, `stepUp`, `invitation`) accept `{ preheader }`, which replaces the default e-mail's preheader for that send, in the HTML's hidden line and the text's first paragraph; left out, the catalogue's stays. A custom template is given it as its `preheader` variable. A blank or non-string value throws `janusMail.<method>: preheader must be a non-empty string`.
