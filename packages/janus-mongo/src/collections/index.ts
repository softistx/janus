/**
 * The collections, as `@softistx/mongo` definitions.
 *
 * **What the database holds is the port's record**, with the id under `_id`.
 * Nothing else is renamed and nothing is encoded, so a record comes back byte
 * for byte (rule 4) and a document read in a shell reads like the record in
 * the code.
 *
 * Defining them registers them with `@softistx/mongo`, so an application that
 * deploys with `syncAll(db)` creates these (and the others of this package) with the rest of its own.
 *
 * `@softistx/mongo`'s optimistic lock and soft delete stay off. The port keeps its
 * own `version`, because it must tell `NOT_FOUND` from `VERSION_CONFLICT`,
 * which takes a second read the lock does not make; and the port has no
 * deletion to soften.
 */

import { passkeys } from './passkeys';
import { sessions } from './sessions';
import { socialLinks } from './social-links';
import { tokens } from './tokens';
import { users } from './users';

export { API_KEY_GRACE_SECONDS, apiKeys } from './api-keys';
export { INVITATION_GRACE_SECONDS, invitations } from './invitations';
export {
	janusPartitionedCollections,
	partitionedInvitations,
	partitionedPasskeys,
	partitionedSessions,
	partitionedSocialLinks,
	partitionedTokens,
	partitionedUsers,
} from './partitioned';
export { passkeys, sessions, socialLinks, tokens, users };

/** The five definitions, in the order `syncMongoStores` syncs them. */
export const janusCollections = [
	users,
	sessions,
	tokens,
	socialLinks,
	passkeys,
] as const;
