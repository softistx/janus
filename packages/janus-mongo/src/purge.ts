import { type AnyCollectionDefinition, getCollection } from '@softistx/mongo';
import type { Db } from 'mongodb';
import {
	partitionedPasskeys,
	partitionedSessions,
	partitionedSocialLinks,
	partitionedTokens,
	partitionedUsers,
} from './collections';
import type { InvitationsOptions } from './invitations';
import { invitationsNamed } from './invitations/named';
import { run } from './translate';

/** What both purges take: the partition to empty. Required, unlike the stores' `partition`. */
export interface PurgePartitionOptions {
	/** The partition to empty: the name given to the store. A non-empty string. */
	readonly partition: string;
}

/** What `purgeMongoStoresPartition` deleted: the number of documents per collection. All zeros when the partition held nothing. */
export interface MongoStoresPartitionPurge {
	readonly users: number;
	readonly sessions: number;
	readonly tokens: number;
	readonly socialLinks: number;
	readonly passkeys: number;
}

/** `purgeMongoInvitationsPartition`'s options: the partition, and where the invitations live (the same `collection` as the store's). */
export interface PurgeMongoInvitationsPartitionOptions
	extends PurgePartitionOptions,
		InvitationsOptions {}

/** What `purgeMongoInvitationsPartition` deleted. */
export interface MongoInvitationsPartitionPurge {
	readonly invitations: number;
}

/**
 * What a stores purge empties, in the order it does: what signs somebody in
 * first (sessions, tokens, passkeys, social links), the users last, so a
 * purge that stops half-way leaves no way into the pool.
 * `partitions.purge.spec.ts` holds this list equal to
 * `janusPartitionedCollections`: a collection added to the layout and not
 * here fails it.
 */
export const PURGED = [
	['sessions', partitionedSessions],
	['tokens', partitionedTokens],
	['passkeys', partitionedPasskeys],
	['socialLinks', partitionedSocialLinks],
	['users', partitionedUsers],
] as const;

/** Deletes the partition's documents of one collection, in one driver call, and counts them. */
async function deleteOf(
	db: Db,
	definition: AnyCollectionDefinition,
	partition: string,
): Promise<number> {
	const { deletedCount } = await getCollection(db, definition).raw.deleteMany({
		partition,
	});
	return deletedCount;
}

/** The partition a purge names; a refusal for anything that is not a non-empty string, a missing key included. */
function partitionToPurge(
	db: Db,
	options: PurgePartitionOptions,
	where: string,
): string {
	if (typeof db?.collection !== 'function') {
		throw new TypeError(
			`${where}: pass the Db your app opened with @softistx/mongo (got ${db === null ? 'null' : typeof db})`,
		);
	}
	if (typeof options !== 'object' || options === null) {
		throw new TypeError(`${where}: pass { partition }`);
	}
	const { partition } = options;
	if (typeof partition !== 'string' || partition === '') {
		throw new TypeError(`${where}: partition must be a non-empty string`);
	}
	return partition;
}

/**
 * **Destructive, and not undoable**: deletes every user, session, token,
 * social link and passkey of one partition of `createMongoStores(db, {
 * partition })`. For the day a user pool is deleted for good.
 *
 * ```ts
 * const deleted = await purgeMongoStoresPartition(db, { partition: 'issuer-a' });
 * // { users: 12, sessions: 3, tokens: 1, socialLinks: 0, passkeys: 7 }
 * ```
 *
 * - It never touches the default (unpartitioned) collections, nor another
 *   partition: every delete is filtered on the exact `partition`.
 * - It is idempotent: a second run, or a partition that never existed,
 *   answers zeros.
 * - A missing, empty or non-string `partition` is a `TypeError`, before any
 *   I/O. There is no "purge everything".
 * - It is not a transaction: the collections are emptied one after the
 *   other. A failure is a `StoreFailure`; run it again to finish.
 * - Stop serving the pool first: a request still in flight can write a
 *   record after its collection was emptied. A second run removes it.
 * - Invitations are `purgeMongoInvitationsPartition`'s; relations and API
 *   keys are not partitioned and are not touched.
 */
export async function purgeMongoStoresPartition(
	db: Db,
	options: PurgePartitionOptions,
): Promise<MongoStoresPartitionPurge> {
	const partition = partitionToPurge(db, options, 'purgeMongoStoresPartition');
	const deleted: Record<(typeof PURGED)[number][0], number> = {
		users: 0,
		sessions: 0,
		tokens: 0,
		socialLinks: 0,
		passkeys: 0,
	};
	for (const [slot, definition] of PURGED) {
		deleted[slot] = await run(slot, 'purgePartition', () =>
			deleteOf(db, definition, partition),
		);
	}
	return deleted;
}

/**
 * **Destructive, and not undoable**: deletes every invitation of one
 * partition of `createMongoInvitations(db, { partition })`, whatever its
 * scope and status. Pass the same `collection` as to the store when the
 * application named one.
 *
 * ```ts
 * const { invitations } = await purgeMongoInvitationsPartition(db, { partition: 'issuer-a' });
 * ```
 *
 * Same contract as `purgeMongoStoresPartition`: only the exact `partition`,
 * never the default `invitations` collection; zeros the second time; a
 * `TypeError` for a missing or empty `partition`, before any I/O.
 */
export async function purgeMongoInvitationsPartition(
	db: Db,
	options: PurgeMongoInvitationsPartitionOptions,
): Promise<MongoInvitationsPartitionPurge> {
	const where = 'purgeMongoInvitationsPartition';
	const partition = partitionToPurge(db, options, where);
	const definition = invitationsNamed(options.collection, where, true);
	const invitations = await run('invitations', 'purgePartition', async () => {
		const { deletedCount } = await getCollection(db, definition).raw.deleteMany(
			{ partition },
		);
		return deletedCount;
	});
	return { invitations };
}
