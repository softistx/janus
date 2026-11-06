import { mintId } from '@softistx/janus';
import { equal, ok } from '../../assert';
import { accessOf, at, codeOf, grantOf, refreshOf, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'grants';

export const grantRevokeCases: readonly OAuthStoreCase[] = [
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
