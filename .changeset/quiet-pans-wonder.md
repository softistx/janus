---
'@softistx/janus-oauth': patch
---

The refresh grant no longer answers `invalid_target` to a `resource` that only
adds a query to the one the token was issued for, as a client does when it
refreshes with its configured address. What is issued is unchanged: the tokens
and their audience stay for the resource already held. Everything before the
first `?` must match character for character, a `#` is refused, and a resource
that has a query of its own still accepts only itself. A value the server lists
as a resource of its own is never taken for the held one. A malformed query (a
space, a non-ASCII character, `"`, `<`, `>` or a broken `%` escape) stays
`invalid_target`. `/authorize` and the code exchange are unchanged.
