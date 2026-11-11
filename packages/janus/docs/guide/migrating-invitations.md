# Migrating invitations

This page is for an application that already has invitations in another
system and wants them in Janus as history: who was invited, who joined, what
was revoked. It uses [`invitations.importHistory`](invitations.md#importing-history),
which copies records in without sending anything.

An imported record is **history, not a live invitation**. It has no code that
could ever match, so it cannot be previewed or accepted; it shows in `list`,
`get` and `count`. A live invitation that is still waiting is not imported: issue it
again with `issue`, which sends a new link.

## Mapping the old fields

| Old field | `importHistory` field | Notes |
| --- | --- | --- |
| the old primary key | `key` | 1 to 100 characters, unique **within the scope**. Janus derives the id from the scope and the key. |
| organization | `scope` | Kept as given. |
| address | `email` | Normalised as `issue` does; one `@`. |
| invitee's name | `name` | 1 to 100 characters. |
| role | `role` | Opaque to Janus. |
| state | `status` | `accepted`, `revoked`, or `pending` (see below). |
| creation date | `createdAt` | A `Date`. It becomes the id's timestamp and orders the history. |
| accepted date | `acceptedAt` | Required when `accepted`. |
| user who accepted | `acceptedBy` | **A Janus user id**, or `null` when there is no such user. |
| revoked date | `revokedAt` | Required when `revoked`. |
| user who revoked | `revokedBy` | **A Janus user id**, or leave it out. |
| user who invited | `invitedBy` | **A Janus user id** or a user, or `null` for the system. |
| expiry date | `expiresAt` | Default: `createdAt` plus `invitations.lifetime`. |
| last change | `updatedAt` | Default: the accepted or revoked date, else `createdAt`. |
| language, reference | `locale`, `ref` | As for `issue`. |
| user type | `type` | One of `invitations.type`; required with several. |

**Three fields hold Janus user ids**, not your old ones: `acceptedBy`,
`revokedBy` and `invitedBy`. Import the users first, and map each old user id
to the Janus id, or pass `null` where the user is gone. An id that is not a
Janus id is refused as `invalid` on that field.

### Statuses

- `accepted` and `revoked` are imported as they are.
- `pending` whose `expiresAt` has passed is imported **as pending, lapsed**.
  It is listed as pending, as `list` shows every lapsed invitation. A later
  `issue` to that address revokes it, as it revokes a native lapsed one.
- `pending` whose `expiresAt` is still ahead is refused (`live-pending`): the
  person may still follow the link in their inbox, and the import gives them
  none. Issue it again.
- A `pending` record is also refused (`pending-held`) when the scope and
  address already hold a pending invitation, since there is one per pair.

## Dry run first

```ts
const records = old.map((row) => ({
	key: row.id,
	scope: row.organizationId,
	email: row.email,
	name: row.name,
	role: row.role,
	status: row.state,
	createdAt: row.createdAt,
	...(row.state === 'accepted' && { acceptedAt: row.answeredAt, acceptedBy: userIds.get(row.userId) ?? null }),
	...(row.state === 'revoked' && { revokedAt: row.answeredAt }),
}));

for (let from = 0; from < records.length; from += 1000) {
	const report = await auth.invitations.importHistory(records.slice(from, from + 1000), { dryRun: true });
	for (const item of report.items) {
		if (item.outcome === 'refused') console.warn(item.key, item.reason, item.field);
	}
}
```

A call takes **at most 1000 records**: cut a bigger import into calls. With
`dryRun: true` nothing is written; the report says what would happen
(`inserted` means "would be inserted"). Fix the refusals in your data, run it
again, and when it is clean run the same loop without `dryRun`.

The report has one item per record, in order: `{ key, id, outcome, reason?, field? }`
with the totals `inserted`, `present` and `refused`. A reason names a shape
(`field: 'acceptedAt'`), never the value you passed. A call that is not an array
of at most 1000 records, or has bad options, throws a `TypeError`; a store
outage throws a `StoreFailure`, and what was written before it stays.

## Re-running

The import is **idempotent by (`scope`, `key`)**: the id is derived from both,
so running it again reports the records already there as `present` and writes
nothing. That makes an interrupted import safe to repeat, and lets you import
the rows that changed in the old system, one `key` at a time. A record that is
`present` is **never updated**: its second import does not carry a changed
status. Two runs at the same time may both report `inserted` for a record; one
write wins and the other finds it taken.

Two records with one scope and key in one call: the second is refused
(`duplicate-key`). The same scope and key already imported with another
`createdAt` is refused as `key-taken`; its `id` is the one in the store.

## What keeps the history

Imported records are old, so their `expiresAt` is long past. A store that
deletes expired invitations deletes them too.

- **MongoDB** (`@softistx/janus-mongo`): the `invitations` TTL index drops
  every invitation 30 days after `expiresAt`. Imported records are older than
  that, so **the next TTL pass, within a minute, drops them**. **Run the sync
  first**, before the import, so that no pass sees the records:

  ```ts
  await syncMongoInvitations(db, { expiry: { keepAccepted: true, keepRevoked: true, keepLapsed: true } });
  ```

  `keepAccepted` keeps accepted records, `keepRevoked` revoked ones and
  `keepLapsed` lapsed pending ones; an import sets all three. The index sees only the stored status, so a native
  pending invitation that lapsed is kept too. See
  [the sync page](https://github.com/softistx/nxgt-janus/blob/develop/packages/janus-mongo/docs/guide/sync.md#keeping-history).
- **Drizzle** (`@softistx/janus-drizzle`): nothing expires on its own, but
  `deleteExpiredInvitations(before)` deletes **every status** whose `expiresAt`
  is at or before `before`. Do not schedule it on a table holding history, or
  call it with a `before` earlier than the oldest imported `expiresAt`, or
  delete lapsed pending rows yourself with a statement that keeps the
  `accepted` and `revoked` ones.
- **Your own store**: if it expires records by `expiresAt`, keep the imported
  ones out of it, or keep the statuses you want as history.

## Traps

- **Nothing is sent and nothing is emitted.** No mail, no code, no
  `invitation.*` event: a webhook or audit listener does not see the import.
- **Accepted records do not create users or memberships.** `acceptedBy` only
  names a user; adding the member to the organization is yours.
- **`present` is not "unchanged".** A record already imported is left as it
  was, even when the old row differs now.
- **The key is the identity.** Changing how you build `key` imports every
  record a second time under new ids. And a record imported once with another
  `createdAt` (the id carries it) is refused as `key-taken`, never imported
  twice: keep `createdAt` stable, or change the key.

## See also

- [Invitations](invitations.md) — issuing, resending, revoking and accepting
- [Adapters](adapters.md) — what an invitation store must keep
