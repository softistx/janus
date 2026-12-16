import { mintId } from '@softistx/janus';
import { equal } from '../../assert';
import { accessOf, at, grantOf, hashOf, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'grants';

export const grantUpsertCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.roundTrip',
		group,
		name: 'stores a grant and finds it by id and by user, client and resource',
		async run({ store }) {
			const grant = grantOf();
			equal(
				await store.upsertGrant(grant),
				grant,
				'upsertGrant of a new grant',
			);
			equal(await store.findGrant(grant.id), grant, 'findGrant');
			equal(
				await store.findUserGrant(grant.userId, grant.clientId, grant.resource),
				grant,
				'findUserGrant',
			);
			equal(await store.findGrant(mintId(T0)), null, 'findGrant of a stranger');
		},
	},
	{
		id: 'grants.keyedByTriple',
		group,
		name: 'tells grants apart by user, client and resource',
		async run({ store }) {
			const grant = grantOf();
			await store.upsertGrant(grant);
			equal(
				await store.findUserGrant(grant.userId, 'client-2', grant.resource),
				null,
				'findUserGrant of another client',
			);
			equal(
				await store.findUserGrant(
					grant.userId,
					grant.clientId,
					'https://other.example',
				),
				null,
				'findUserGrant of another resource',
			);
			equal(
				await store.findUserGrant(mintId(T0), grant.clientId, grant.resource),
				null,
				'findUserGrant of another user',
			);
		},
	},
	{
		id: 'grants.upsertKeepsIdentity',
		group,
		name: 'keeps the id and creation of the standing grant a user, client and resource already have, and takes the new scopes',
		async run({ store }) {
			const first = grantOf({ scopes: ['read'] });
			await store.upsertGrant(first);

			const again = grantOf({
				id: mintId(T0 + 1),
				userId: first.userId,
				scopes: ['read', 'write'],
				createdAt: at(500),
				updatedAt: at(500),
			});
			const stored = await store.upsertGrant(again);
			const expected = {
				...first,
				scopes: ['read', 'write'],
				updatedAt: at(500),
			};
			equal(stored, expected, 'upsertGrant answers the grant it kept');
			equal(await store.findGrant(first.id), expected, 'findGrant after');
			equal(
				await store.findGrant(again.id),
				null,
				'the proposed id was not used',
			);
		},
	},
	{
		id: 'grants.upsertReplacesRevoked',
		group,
		name: 'never re-opens a revoked grant: a new approval of the same user, client and resource is a new grant under a new id',
		async run({ store }) {
			const first = grantOf({ scopes: ['read'] });
			await store.upsertGrant(first);
			await store.revokeGrant(first.id, at(10));

			const again = grantOf({
				id: mintId(T0 + 1),
				userId: first.userId,
				scopes: ['read', 'write'],
				createdAt: at(500),
				updatedAt: at(500),
			});
			const stored = await store.upsertGrant(again);
			equal(stored, again, 'upsertGrant answers the new grant, as given');
			equal(await store.findGrant(again.id), again, 'findGrant of the new id');
			equal(
				await store.findUserGrant(first.userId, first.clientId, first.resource),
				again,
				'findUserGrant answers the new grant',
			);
			const old = await store.findGrant(first.id);
			equal(
				old === null || old.revokedAt !== null,
				true,
				'the revoked id is gone or still revoked, never standing',
			);
			equal(
				(await store.listUserGrants(first.userId)).filter(
					(one) => one.revokedAt === null,
				).length,
				1,
				'how many grants stand for the user',
			);
		},
	},
	{
		id: 'grants.revokeClosesTokensOfDeletedGrant',
		group,
		name: 'a second revoke of a replaced (deleted) grant still closes the tokens stored under its id, and answers false',
		async run({ store }) {
			const first = grantOf({ scopes: ['read'] });
			await store.upsertGrant(first);
			await store.revokeGrant(first.id, at(10));
			await store.upsertGrant(
				grantOf({
					id: mintId(T0 + 1),
					userId: first.userId,
					createdAt: at(500),
					updatedAt: at(500),
				}),
			);
			// A token stored under the old id after the first revoke (a raced rotation).
			await store.insertAccessToken(accessOf(first, 'raced'));
			equal(
				await store.revokeGrant(first.id, at(600)),
				false,
				'revokeGrant of a replaced grant answers false',
			);
			equal(
				(await store.findAccessToken(hashOf('access-raced')))?.revokedAt !==
					null,
				true,
				'the raced token is closed',
			);
		},
	},
	{
		id: 'grants.upsertRevokedNewId',
		group,
		name: 'gives a new id to the grant that replaces a revoked one when it is offered the revoked id',
		async run({ store }) {
			const first = grantOf({ scopes: ['read'] });
			await store.upsertGrant(first);
			await store.revokeGrant(first.id, at(10));

			const stored = await store.upsertGrant({
				...first,
				scopes: ['write'],
				updatedAt: at(500),
				revokedAt: null,
			});
			equal(stored.id === first.id, false, 'the revoked id is not reused');
			equal(stored.revokedAt, null, 'the new grant stands');
			equal(
				await store.findGrant(stored.id),
				stored,
				'findGrant of the new id',
			);
			const old = await store.findGrant(first.id);
			equal(
				old === null || old.revokedAt !== null,
				true,
				'the revoked id never stands again',
			);
		},
	},
	{
		id: 'grants.upsertConcurrent',
		group,
		name: 'leaves one grant when concurrent consents upsert the same user, client and resource',
		async run({ store }) {
			const userId = mintId(T0);
			const answers = await Promise.all(
				Array.from({ length: 6 }, (_, i) =>
					store.upsertGrant(grantOf({ id: mintId(T0 + i), userId })),
				),
			);
			equal(
				new Set(answers.map((one) => one.id)).size,
				1,
				'how many grant ids the concurrent upserts answered',
			);
			equal(
				(await store.listUserGrants(userId)).length,
				1,
				'how many grants the user holds',
			);
		},
	},
	{
		id: 'grants.list',
		group,
		name: 'lists one user grants in id order, standing or revoked, and none for a stranger',
		async run({ store }) {
			const userId = mintId(T0);
			const a = grantOf({ id: mintId(T0), userId, clientId: 'a' });
			const b = grantOf({ id: mintId(T0 + 1), userId, clientId: 'b' });
			const other = grantOf({ id: mintId(T0 + 2), clientId: 'a' });
			await store.upsertGrant(b);
			await store.upsertGrant(a);
			await store.upsertGrant(other);
			await store.revokeGrant(b.id, at(10));

			const listed = await store.listUserGrants(userId);
			equal(
				listed.map((one) => one.id),
				[a.id, b.id],
				'listUserGrants: ids in order, the revoked one included',
			);
			equal(
				await store.listUserGrants(mintId(T0 + 9)),
				[],
				'listUserGrants of a user without grants',
			);
		},
	},
];
