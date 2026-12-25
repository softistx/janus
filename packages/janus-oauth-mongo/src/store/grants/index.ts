import type { OAuthStore } from '@softistx/janus-oauth';
import type { StoreContext } from '../context';
import { grantReads } from '../grant-reads';
import {
	deleteUserGrants,
	revokeClientGrants,
	revokeGrant,
	revokeGrantsByResource,
	revokeUserGrants,
} from './revoke';
import { undoStore } from './undo';
import { upsertGrant } from './upsert';

type GrantMethods = Required<
	Pick<
		OAuthStore,
		| 'upsertGrant'
		| 'findGrant'
		| 'findUserGrant'
		| 'listUserGrants'
		| 'revokeGrant'
		| 'revokeUserGrants'
		| 'revokeGrantsByResource'
		| 'deleteUserGrants'
		| 'listClientGrants'
		| 'revokeClientGrants'
		| 'listBoundGrants'
		| 'listGrantsBySid'
		| 'withdrawApproval'
		| 'restoreGrant'
	>
>;

/** The grants, and the sweeps of a grant's or a user's tokens that go with revoking or deleting them. */
export function grantStore(ctx: StoreContext): GrantMethods {
	return {
		upsertGrant: (grant) => upsertGrant(ctx, grant),
		...grantReads(ctx),
		revokeClientGrants: (clientId, at) => revokeClientGrants(ctx, clientId, at),
		revokeGrant: (id, at, options) => revokeGrant(ctx, id, at, options?.spare),
		revokeUserGrants: (userId, at) => revokeUserGrants(ctx, userId, at),
		revokeGrantsByResource: (selector, at, options) =>
			revokeGrantsByResource(ctx, selector, at, options?.dryRun === true),
		deleteUserGrants: (userId) => deleteUserGrants(ctx, userId),
		...undoStore(ctx),
	};
}
