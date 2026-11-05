import { mintId } from '@softistx/janus';
import { equal, ok } from '../assert';
import { accessOf, at, codeOf, grantOf, refreshOf, T0 } from '../fixtures';
import type { OAuthStoreCase } from '../types';

const group = 'grants';

export const grantCases: readonly OAuthStoreCase[] = [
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
		name: 'keeps the id and creation of the grant a user, client and resource already have, takes the new scopes, and re-opens it',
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
			const expected = {
				...first,
				scopes: ['read', 'write'],
				updatedAt: at(500),
				revokedAt: null,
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
	{
		id: 'grants.revoke',
		group,
		name: 'revokes a grant with its tokens, keeps the first revokedAt, and answers false for a stranger',
		async run({ store }) {
			const grant = grantOf();
			const kept = grantOf({ id: mintId(T0 + 1), clientId: 'client-2' });
			await store.upsertGrant(grant);
			await store.upsertGrant(kept);
			await store.insertAccessToken(accessOf(grant, 'a'));
			await store.insertRefreshToken(refreshOf(grant, 'a'));
			await store.insertAccessToken(accessOf(kept, 'k'));

			equal(await store.revokeGrant(grant.id, at(10)), true, 'revokeGrant');
			equal(
				await store.revokeGrant(grant.id, at(99)),
				true,
				'revokeGrant again',
			);
			equal(
				(await store.findGrant(grant.id))?.revokedAt,
				at(10),
				'the grant keeps its first revokedAt',
			);
			equal(
				(await store.findAccessToken(accessOf(grant, 'a').tokenHash))
					?.revokedAt,
				at(10),
				'its access token is revoked',
			);
			equal(
				(await store.findRefreshToken(refreshOf(grant, 'a').tokenHash))
					?.revokedAt,
				at(10),
				'its refresh token is revoked',
			);
			equal(
				(await store.findAccessToken(accessOf(kept, 'k').tokenHash))?.revokedAt,
				null,
				'another grant token stands',
			);
			equal(
				await store.revokeGrant(mintId(T0 + 9), at(10)),
				false,
				'revokeGrant of a stranger',
			);
		},
	},
	{
		id: 'grants.revokeAgain',
		group,
		name: 'revokes again the tokens stored after the grant was revoked, keeping the first revokedAt',
		async run({ store }) {
			const grant = grantOf();
			await store.upsertGrant(grant);
			await store.revokeGrant(grant.id, at(10));
			await store.insertAccessToken(accessOf(grant, 'late'));
			await store.insertRefreshToken(refreshOf(grant, 'late'));

			equal(
				await store.revokeGrant(grant.id, at(99)),
				true,
				'revokeGrant again',
			);
			equal(
				(await store.findGrant(grant.id))?.revokedAt,
				at(10),
				'the grant keeps its first revokedAt',
			);
			equal(
				(await store.findAccessToken(accessOf(grant, 'late').tokenHash))
					?.revokedAt,
				at(99),
				'the access token stored since is revoked',
			);
			equal(
				(await store.findRefreshToken(refreshOf(grant, 'late').tokenHash))
					?.revokedAt,
				at(99),
				'the refresh token stored since is revoked',
			);
		},
	},
	{
		id: 'grants.revokeUser',
		group,
		name: 'revokes the standing grants of one user and counts only those it revoked',
		async run({ store }) {
			const userId = mintId(T0);
			const a = grantOf({ id: mintId(T0), userId, clientId: 'a' });
			const b = grantOf({ id: mintId(T0 + 1), userId, clientId: 'b' });
			const other = grantOf({ id: mintId(T0 + 2) });
			for (const one of [a, b, other]) await store.upsertGrant(one);
			await store.revokeGrant(a.id, at(5));
			await store.insertAccessToken(accessOf(b, 'b'));

			equal(
				await store.revokeUserGrants(userId, at(10)),
				1,
				'revokeUserGrants',
			);
			equal(
				(await store.findGrant(a.id))?.revokedAt,
				at(5),
				'a keeps its first revokedAt',
			);
			equal((await store.findGrant(b.id))?.revokedAt, at(10), 'b is revoked');
			equal(
				(await store.findAccessToken(accessOf(b, 'b').tokenHash))?.revokedAt,
				at(10),
				'its token is revoked',
			);
			equal(
				(await store.findGrant(other.id))?.revokedAt,
				null,
				'another user is untouched',
			);
			equal(
				await store.revokeUserGrants(userId, at(20)),
				0,
				'a second call revokes none',
			);
		},
	},
	{
		id: 'grants.deleteUser',
		group,
		name: 'deletes every grant, token and code of one user and leaves the others',
		async run({ store }) {
			const grant = grantOf();
			const other = grantOf({ id: mintId(T0 + 1), userId: mintId(T0 + 1) });
			for (const one of [grant, other]) {
				await store.upsertGrant(one);
				await store.insertAccessToken(accessOf(one, one.id));
				await store.insertRefreshToken(refreshOf(one, one.id));
			}
			const code = codeOf({ userId: grant.userId, grantId: grant.id });
			await store.insertOAuthCode(code);

			equal(await store.deleteUserGrants(grant.userId), 1, 'deleteUserGrants');
			equal(await store.findGrant(grant.id), null, 'the grant is gone');
			equal(
				await store.findAccessToken(accessOf(grant, grant.id).tokenHash),
				null,
				'its access token is gone',
			);
			equal(
				await store.findRefreshToken(refreshOf(grant, grant.id).tokenHash),
				null,
				'its refresh token is gone',
			);
			equal(
				await store.consumeOAuthCode(code.codeHash, at(0)),
				{ status: 'absent' },
				'its code is gone',
			);
			ok(
				(await store.findGrant(other.id)) !== null &&
					(await store.findAccessToken(accessOf(other, other.id).tokenHash)) !==
						null,
				'another user keeps their grant and tokens',
			);
			equal(
				await store.deleteUserGrants(grant.userId),
				0,
				'a second call deletes none',
			);
		},
	},
];
