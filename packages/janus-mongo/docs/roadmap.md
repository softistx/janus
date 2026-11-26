# Roadmap

Where `@softistx/janus-mongo` is heading. A direction, not a commitment: there are
no dates here, and the version something shipped in is the only number.

## Now

Nothing yet.

## Next

Nothing yet.

## Later

Nothing yet.

## Not planned

- **`collectExpired()` with this adapter** — it answers `UNSUPPORTED` on
  purpose, and for tokens as well as sessions (`@softistx/janus` 0.25 collects
  lapsed tokens from the stores that implement `deleteExpiredTokens`). The TTL
  indexes on `sessions` and `tokens` already drop lapsed records, and the core decides expiry on every read regardless.
- **Retrying a relation transaction for you** — the driver's
  `withTransaction` would retry an outage for two minutes before answering. A
  relation write is idempotent, so retry it yourself, on your own terms.
- **Multi-tuple relation writes on a standalone mongod** — a write of more
  than one tuple is a transaction, and MongoDB runs transactions on a replica
  set only. `grant` and `revoke` write one tuple and run anywhere.
- **Managing the schema from the store** — the collections and indexes are
  created by `syncMongoStores` and `syncMongoRelations`, a deployment step you
  run. The stores never create anything per request.
- **Error classes of its own** — the adapter throws `@softistx/janus`'s classes,
  which is why `@softistx/janus` is a required peer and never a dependency:
  `instanceof StoreFailure` has to hold in your code.
- **`moduleResolution: "nodenext"`** — like `@softistx/janus`, the package imports
  without extensions and resolves as Bun and every bundler do. Use
  `"moduleResolution": "bundler"`.

## Shipped

Each entry names the version it came in; `CHANGELOG.md` holds the rest.

- **Replacing a service key** — `createMongoApiKeys(db)` has the `update` capability: `updateApiKey` is one `findOneAndUpdate` on a key that is not revoked, and `replacedBy` is written once. The validator accepts the new `replacedBy` field after `syncMongoApiKeys(db)`. [#1070](https://github.com/softistx/janus/issues/1070)
- **The proof of a phone** — 0.34.0. The users store keeps `phoneVerifiedAt` and says so (`users.phoneProof: true`), so a user type signing in with a code sent to its phone wires over it; the validator knows the field after `syncMongoStores`. [#1063](https://github.com/softistx/janus/issues/1063)
- **Display-name search** — 0.29.0. `listUsers` and `countUsers` take `namePrefix`, an anchored `$regex` over the new `nameKey` field, served by a `{ type, nameKey }` index (`typeNameKey`). Run `syncMongoStores(db)` before deploying; users written before need a backfill ([guide](guide/sync.md#backfilling-name-keys)). [#842](https://github.com/softistx/janus/issues/842)
- **Scoped and bound API keys, and expiry notices** — 0.27.0. `createMongoApiKeys(db)` has the `bound` and `expiryNotice` capabilities of `@softistx/janus`: `scopes`, `bound` and `expiryNotifiedAt` are stored on the key (absent when unset), a partial `bound` index serves listing and revoking an object's keys, and `markApiKeyExpiryNotified` is one conditional `updateOne`. Run `syncMongoApiKeys(db)` before deploying: it creates the index and lets the validator accept the new fields.
- **Purging a partition** — 0.25.0. `purgeMongoStoresPartition(db, { partition })` deletes every user, session, token, social link and passkey of one partition, and `purgeMongoInvitationsPartition(db, { partition, collection? })` its invitations, for the day a user pool is deleted for good; each answers the count per collection. Destructive and not undoable, but idempotent; a missing or empty `partition` is refused, and the default layout and other partitions are never touched.
- **Partitioned user stores** — 0.23.0. `createMongoStores(db, { partition })` and `createMongoInvitations(db, { partition })` keep several issuers' pools in one database, with every key and index (login, credential id, token hash, pending invitation) scoped by the partition. Run `syncMongoStoresPartitioned(db)`. Relations and API keys are not partitioned yet. [#650](https://github.com/softistx/janus/issues/650)
- **Keeping imported invitation history** — 0.22.0. `syncMongoInvitations(db, { expiry: { keepRevoked: true, keepLapsed: true } })` keeps revoked and lapsed pending invitations past the TTL, each on its own, beside `keepAccepted`, so history imported with `importHistory` is not dropped 30 days after its `expiresAt`.
- **Invitation store** — 0.18.0. `createMongoInvitations` and the `invitations` collection (unique `codeHash`, one pending invitation per scope and address, a TTL 30 days after `expiresAt`), so invitations work on MongoDB. Opt-in: run `syncMongoInvitations(db)` before deploying. From 0.19, the invitation's `ref` and a `scopeRef` index; run it again before deploying. From 0.21, `revokedBy` and `resentBy`, and the invitation's `type` (absent on older documents, which read as the first listed type); run the sync again before deploying.
- **Passkey store** — 0.17.0. The `passkeys` collection (unique `credentialId` index) and the `passkeyRegistration` token kind, wired by `createMongoStores`, so passkeys work on MongoDB. Run `syncMongoAdapter(db)` before deploying.
- **Social login** — 0.15.0. The `socialLinks` collection (unique `{ provider, accountId }` index) and the `socialFlow` token kind, wired by `createMongoStores`, so sign-in with Google, GitHub and Microsoft works on MongoDB. Run `syncMongoAdapter(db)` before deploying. [#359](https://github.com/softistx/janus/issues/359)
- **Moved to `@softistx` on GitHub Packages** (0.14.0) — formerly
  the `@nxgt` scope on npm; same names under the new scope, published privately.

- **Several users in one query, v0.8.0** — for `@softistx/janus` 0.18:
  `users.findUsers` is one `find` on `{ _id: { $in: ids } }`, so
  `auth.<type>.findMany(ids)` reads a list of up to 100 ids in one round
  trip instead of one `find` per id. No sync needed: `_id` serves it.
- **The e-mail change kind, v0.9.0** — for `@softistx/janus` 0.23: the `kind`
  enum admits `changeEmail`, the token of a link sent to a new address, so run
  the sync before deploying. No document is rewritten.
- **The sign-in link kind, v0.7.0** — for `@softistx/janus` 0.15: the `kind`
  enum admits `magicLink`, the token of a link that signs a user in, so run
  the sync before deploying. No document is rewritten.
- **The step-up kind and `reauthenticateSession`, v0.6.0** — for
  `@softistx/janus` 0.12: one `findOneAndUpdate` filtered on `revokedAt: null`,
  and the `kind` enum admits `stepUp`, so run the sync before deploying. No
  document is rewritten.
- **Recovery codes on a second factor, v0.5.0** — for `@softistx/janus` 0.10:
  a user's `secondFactor` keeps its `recoveryCodes`, the codes' keyed hashes,
  in order. A factor written before reads as having none, so no document is
  rewritten; run the sync before deploying, since the previous validator
  refuses the new field.
- **A user's tokens spent in one write, v0.4.0** — for `@softistx/janus` 0.7:
  `spendUserTokens(userId, kind, at, except?)` is one `updateMany`, and
  passes the four new conformance cases. No sync needed: it reads through the
  `userId` index the collection already has.
- **A second factor on a user, and attempts counted on a token** — the stores
  keep a user's `secondFactor` and a token's `codeHash` and `attempts`, and
  `countAttempt` counts an attempt at a code in one conditional write, for
  `@softistx/janus` 0.4. Documents written before read as no second factor and no
  attempt; run the sync before deploying. — v0.3.0
- **The permission model written with `related` and `permits`**, the keys of
  `@softistx/janus` 0.2, which it requires. — v0.2.0
- **`LOGIN_TAKEN` no longer quotes the login in its message**; `error.login`
  still names it. — v0.2.0
- **One call for both sides** — `createMongoAdapter(db)` answers
  `{ store, relations }`, spread into `janus()` so deleting a user deletes
  their tuples without a second wiring; `syncMongoAdapter(db)` syncs the
  collections in one step. — v0.1.2
- **Guides and troubleshooting pages** — a `docs/` folder shipped in the
  package, with the errors and traps you can meet running the adapter, each
  with its cause and fix. — v0.1
- **The relation store** — `createMongoRelations(db)` and
  `syncMongoRelations(db)`: the `RelationStore` of `@softistx/janus/permissions`,
  one document per tuple, and `findObjects` served by an index with no
  in-memory sort. — v0.1
- **Deleting a user, and everything of theirs** — the stores delete a user's
  sessions and one-time tokens with them, as `delete(user)` requires. — v0.1
- **Users, sessions and one-time tokens** — `createMongoStores(db)` and
  `syncMongoStores(db)`, passing the `@softistx/janus/conformance` suite against a
  real mongod, outages included. — v0.1
