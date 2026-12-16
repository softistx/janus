import { mintId, StoreFailure } from '@softistx/janus';
import type { OAuthGrantRecord } from '@softistx/janus-oauth';
import { toGrant, toGrantDocument } from '../../records';
import {
	isDuplicateKey,
	onId,
	onKey,
	run,
	unexpectedDuplicate,
} from '../../translate';
import type { StoreContext } from '../context';
import { decode, encode, where } from '../scope';

type Ctx = StoreContext;

/** How many times an upsert starts over after losing a race on its key. */
const UPSERT_TRIES = 5;

/** The members of a grant a consent without them removes. */
const unsetOf = (document: {
	readonly bound?: unknown;
	readonly authorizationDetails?: unknown;
}) => [
	...(document.bound === undefined ? ['bound' as const] : []),
	...(document.authorizationDetails === undefined
		? ['authorizationDetails' as const]
		: []),
];

export function upsertGrant(
	{ collections, partition }: Ctx,
	grant: OAuthGrantRecord,
): Promise<OAuthGrantRecord> {
	const { grants } = collections;
	return run('upsertGrant', async () => {
		const key = {
			...where(partition),
			userId: grant.userId,
			clientId: grant.clientId,
			resource: grant.resource,
		};
		let offered = encode(partition, toGrantDocument(grant));
		for (let attempt = 0; attempt < UPSERT_TRIES; attempt += 1) {
			// A standing grant keeps its id and creation; the filter on
			// `revokedAt: null` means a revoke that lands now is never undone.
			const stored = await grants.findOneAndUpdate(
				{ ...key, revokedAt: null },
				{
					$set: {
						scopes: offered.scopes,
						updatedAt: offered.updatedAt,
						...(offered.bound === undefined ? {} : { bound: offered.bound }),
						...(offered.authorizationDetails === undefined
							? {}
							: { authorizationDetails: offered.authorizationDetails }),
					},
					...(unsetOf(offered).length === 0
						? {}
						: {
								$unset: Object.fromEntries(
									unsetOf(offered).map((k) => [k, '']),
								),
							}),
				},
				{ returnDocument: 'after' },
			);
			if (stored !== null) return toGrant(decode(partition, stored));
			// A revoked grant is never re-opened: it is removed and a new grant,
			// under a new id, takes its place. The removed row's id is never
			// given back. An id offered with no row to replace is kept: the
			// server offers an existing grant's id only to update it, and an
			// artefact older than its grant is refused by its `createdAt`.
			const replaced = await grants.findOneAndDelete({
				...key,
				revokedAt: { $ne: null },
			});
			const document =
				replaced !== null && replaced._id === offered._id
					? encode(partition, toGrantDocument({ ...grant, id: mintId() }))
					: offered;
			try {
				await grants.insertOne({ ...document, revokedAt: null });
				return toGrant(decode(partition, { ...document, revokedAt: null }));
			} catch (error) {
				// Two concurrent upserts on a new key: the unique index refuses
				// the second, which starts over and finds the first.
				if (!isDuplicateKey(error)) throw error;
				if (onKey(error)) continue;
				if (onId(error)) {
					// The offered id names a row of another key: never overwritten,
					// the grant takes a new id (as the memory store does).
					offered = encode(
						partition,
						toGrantDocument({ ...grant, id: mintId() }),
					);
					continue;
				}
				throw unexpectedDuplicate('upsertGrant', error);
			}
		}
		throw new StoreFailure(
			`oauthStore.upsertGrant: lost ${UPSERT_TRIES} races on its key`,
			{ operation: 'upsertGrant' },
		);
	});
}
