# Troubleshooting `@nxgt/janus-oauth-mongo`

Each entry is headed by the text you see. This adapter defines no error class;
it throws `@nxgt/janus`'s `StoreFailure`, with `operation` the method and
`cause` the driver's error.

## Index

- [`STORE_FAILED`: `oauthStore.<method>: the store could not answer`](#store_failed-oauthstoremethod-the-store-could-not-answer)
- [`STORE_FAILED` on `rotateRefreshToken`: `Transaction numbers are only allowed on a replica set member or mongos`](#store_failed-on-rotaterefreshtoken-transaction-numbers-are-only-allowed-on-a-replica-set-member-or-mongos)
- [`STORE_FAILED`: `a duplicate key on … which this adapter never writes on purpose`](#store_failed-a-duplicate-key-on--which-this-adapter-never-writes-on-purpose)
- [`Document failed validation` (code 121)](#document-failed-validation-code-121)
- [A lapsed code or token is still found](#a-lapsed-code-or-token-is-still-found)

---

### `STORE_FAILED`: `oauthStore.<method>: the store could not answer`

**When:** MongoDB is unreachable, a primary is stepping down, or a command is refused.

**Why:** the driver rejected the call. The adapter never turns that into an absence, so the server refuses the request instead of treating a client or a token as unknown.

**Fix:** read `error.cause` for the driver's message. A refused connection or a missing role is the deployment's; retrying later is safe, since every method is idempotent or atomic.

### `STORE_FAILED` on `rotateRefreshToken`: `Transaction numbers are only allowed on a replica set member or mongos`

**When:** the first refresh on a standalone `mongod`.

**Why:** the rotation is a transaction, which MongoDB runs on a replica set or a sharded cluster only.

**Fix:** run a replica set, a single-node one included (`mongod --replSet rs0`, then `rs.initiate()`).

### `STORE_FAILED`: `a duplicate key on … which this adapter never writes on purpose`

**When:** an insert is refused by an index other than `_id`, or two grants collide on a different key.

**Why:** an index someone added by hand, or a database `syncMongoOAuth` did not shape, is stricter than the port.

**Fix:** list the indexes (`db.oauthGrants.getIndexes()`), drop the extra one, and run `syncMongoOAuth(db, { dropUnknownIndexes: true })` to see what else differs.

### `Document failed validation` (code 121)

**When:** a write after upgrading this package.

**Why:** the collection's `$jsonSchema` validator is older than the code.

**Fix:** run `syncMongoOAuth(db)` before deploying the new code.

### A lapsed code or token is still found

**Why:** the TTL monitor runs about every 60 seconds, and codes and metadata clients keep a 24 hour grace on purpose. This is the port's rule 3.

**Fix:** none needed. The server compares `expiresAt`; do not read the collections directly to decide validity.
