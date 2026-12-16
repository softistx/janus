import { mintId } from '@softistx/janus';
import { equal } from '../../assert';
import {
	awkwardDetails,
	keepsDetails,
	lacksDetails,
	narrowerDetails,
	scribble,
} from '../../details-fixtures';
import { at, grantOf, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

export const grantDetailsCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.authorizationDetailsRoundTrip',
		group: 'grants',
		name: 'keeps the authorization details of a grant, replaces them at each upsert, removes them when the new grant has none, and keeps them through a revoke and a re-approval',
		async run({ store }) {
			const details = awkwardDetails();
			const grant = grantOf({ authorizationDetails: details });
			const stored = await store.upsertGrant(grant);
			equal(
				stored.authorizationDetails,
				awkwardDetails(),
				'upsertGrant answers the details',
			);
			scribble(details);
			scribble(stored.authorizationDetails ?? []);
			const { userId } = grant;
			const read = () => store.findGrant(grant.id);
			await keepsDetails(read, awkwardDetails(), 'findGrant');
			await keepsDetails(
				async () =>
					store.findUserGrant(grant.userId, grant.clientId, grant.resource),
				awkwardDetails(),
				'findUserGrant',
			);
			equal(
				(await store.listUserGrants(grant.userId))[0]?.authorizationDetails,
				awkwardDetails(),
				'listUserGrants',
			);

			const replaced = await store.upsertGrant(
				grantOf({
					id: mintId(T0 + 1),
					userId,
					authorizationDetails: narrowerDetails(),
					updatedAt: at(5),
				}),
			);
			equal(replaced.id, grant.id, 'the grant keeps its id');
			equal(
				replaced.authorizationDetails,
				narrowerDetails(),
				'a new consent replaces the details',
			);
			await keepsDetails(read, narrowerDetails(), 'findGrant after replacing');

			await store.revokeGrant(grant.id, at(10));
			await keepsDetails(read, narrowerDetails(), 'a revoked grant');
			const reopened = await store.upsertGrant(
				grantOf({
					id: mintId(T0 + 2),
					userId,
					authorizationDetails: awkwardDetails(),
					updatedAt: at(20),
				}),
			);
			equal(reopened.revokedAt, null, 'the new grant stands');
			const readNow = () =>
				store.findUserGrant(grant.userId, grant.clientId, grant.resource);
			await keepsDetails(readNow, awkwardDetails(), 'a re-approved grant');

			const cleared = await store.upsertGrant(
				grantOf({ id: mintId(T0 + 3), userId, updatedAt: at(30) }),
			);
			lacksDetails(cleared, 'upsertGrant without details answers none');
			lacksDetails(
				await readNow(),
				'findUserGrant after upserting without details',
			);
		},
	},
];
