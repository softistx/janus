---
'@softistx/janus': patch
'@softistx/janus-oauth': patch
---

The conformance suites date their records a century ahead. A store with a TTL
monitor, such as MongoDB's, could delete a record whose expiry the real clock
had passed in the middle of a case, so a case failed now and then. The suites'
API is unchanged: every time is still passed in explicitly, and the order
between the dates is the same.
