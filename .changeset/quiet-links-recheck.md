---
'@softistx/janus': patch
---

Social sign-in hardening around removed links. With
`social.unverifiedHolder: 'replace'`, sessions are swept again once the former
links are deleted, and one failing delete no longer stops the others. A social
sign-in now reads its link again after writing its session: a link removed
meanwhile refuses it with `FLOW_MISMATCH`, the session revoked or the
second-factor challenge spent. A link flow overtaken by a proof of the e-mail
takes its link back.
