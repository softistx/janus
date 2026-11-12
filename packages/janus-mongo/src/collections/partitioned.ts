import type { AnyCollectionDefinition } from '@softistx/mongo';
import type { IndexDescription } from 'mongodb';
import { z } from 'zod';
import { invitations } from './invitations';
import { passkeys } from './passkeys';
import { sessions } from './sessions';
import { socialLinks } from './social-links';
import { tokens } from './tokens';
import { users } from './users';

/**
 * The partitioned layout, for `createMongoStores(db, { partition })` and
 * `createMongoInvitations(db, { partition })`: the same collections under
 * other names, so the default layout is untouched.
 *
 * Each document carries its `partition`; a document keyed by a string has
 * `JSON.stringify([partition, id])` for `_id`, so no two partitions share a
 * key (a user id, a session id, a token hash). Every index that is not a TTL
 * index starts with `partition`, and a unique one is unique inside a
 * partition: the same e-mail is two users in two partitions, and a credential
 * id of one is not found from the other. A TTL index stays on its own field,
 * since MongoDB only expires on a single-field index.
 *
 * They are derived from the default definitions, so a field or an index added
 * there reaches both layouts. They are copies, **not** a second
 * `defineCollection`: that would register the names in `@softistx/mongo`'s
 * registry, and a `syncAll(db)` would create collections an unpartitioned
 * application never asked for.
 */

function partitionIndex(index: IndexDescription): IndexDescription {
	if (index.expireAfterSeconds !== undefined) return index;
	return { ...index, key: { partition: 1, ...index.key } };
}

/** The definition under another name, with `partition` in its schema and at the head of its indexes. */
export function partitionedAs<D extends AnyCollectionDefinition>(
	definition: D,
	name: string,
): D {
	return {
		...definition,
		name,
		schema: (definition.schema as z.ZodObject).extend({
			partition: z.string(),
		}),
		indexes: (definition.indexes ?? []).map(partitionIndex),
	} as unknown as D;
}

export const partitionedUsers = partitionedAs(users, 'partitionedUsers');
export const partitionedSessions = partitionedAs(
	sessions,
	'partitionedSessions',
);
export const partitionedTokens = partitionedAs(tokens, 'partitionedTokens');
export const partitionedSocialLinks = partitionedAs(
	socialLinks,
	'partitionedSocialLinks',
);
export const partitionedPasskeys = partitionedAs(
	passkeys,
	'partitionedPasskeys',
);
export const partitionedInvitations = partitionedAs(
	invitations,
	'partitionedInvitations',
);

/** The five identity definitions, in the order `syncMongoStoresPartitioned` syncs them. */
export const janusPartitionedCollections = [
	partitionedUsers,
	partitionedSessions,
	partitionedTokens,
	partitionedSocialLinks,
	partitionedPasskeys,
] as const;
