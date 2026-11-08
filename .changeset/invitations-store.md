---
'@softistx/janus': minor
'@softistx/janus-telemetry': patch
---

An `InvitationStore` port for invitations into an organization, with an in-memory store, `createMemoryInvitations`, and its conformance suite, `describeInvitationStores`, from `@softistx/janus/conformance`. The store keeps one pending invitation per scope and address, finds an invitation by the hash of its code, and claims it under a version so that of concurrent claims exactly one wins.

`StoreFailure` and `JanusErrorOptions` accept `slot: 'invitations'`. `StoreConflict.on` gains `'pending'` and the new code `INVITATION_PENDING` (409), thrown when a write would make an invitation pending while another pending one holds its scope and address: an exhaustive switch over `StoreConflict.on` or `JanusErrorCode` must handle the new members.

`@softistx/janus-telemetry` classifies the new `INVITATION_PENDING` code as a refusal, like `VERSION_CONFLICT`.
