---
'@softistx/janus-graphql': minor
---

`janusGraxia({ mapCode })` maps the error codes of every result: a janus denial, an error that already carries a code, each event of a subscription and each `@defer`/`@stream` payload, which `janusGraxiaMaskError({ mapCode })` never reached since graxia gives `maskError` only the errors it masks. It uses graxia's `onResultChunk` (present in the `@graxia/core` 0.9 floor) and an `onExecute` after-hook, and maps an error once.
