---
'@softistx/janus': minor
---

An `InvitationStore` port for invitations into an organization, with an in-memory store, `createMemoryInvitations`, and its conformance suite, `describeInvitationStores`, from `@softistx/janus/conformance`. The store keeps one pending invitation per scope and address, finds an invitation by the hash of its code, and claims it under a version so that of concurrent claims exactly one wins.
