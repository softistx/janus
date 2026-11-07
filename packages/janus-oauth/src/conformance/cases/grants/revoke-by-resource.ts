import { mintId, StoreFailure } from '@softistx/janus';
import { equal } from '../../assert';
import { accessOf, at, grantOf, RESOURCE, refreshOf, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'grants';

export const grantRevokeByResourceCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.revokeByResource',
		group,
		name: 'revokes the grants and tokens of other resources, counts with dryRun without writing, keeps the first revokedAt, and answers zeros the second time',
		async run({ store }) {
			const old = 'https://old.example.com/mcp';
			const stale = grantOf({ resource: old });
			const current = grantOf({
				id: mintId(T0 + 1),
				clientId: 'client-2',
			});
			const earlier = grantOf({
				id: mintId(T0 + 2),
				clientId: 'client-3',
				resource: old,
				revokedAt: at(5),
			});
			for (const grant of [stale, current, earlier]) {
				await store.upsertGrant(grant);
			}
			await store.revokeGrant(earlier.id, at(5));
			await store.insertAccessToken(accessOf(stale, 's'));
			await store.insertRefreshToken(refreshOf(stale, 's'));
			await store.insertAccessToken(accessOf(current, 'c'));
			await store.insertRefreshToken(refreshOf(current, 'c'));

			const expected = { grants: 1, accessTokens: 1, refreshTokens: 1 };
			equal(
				await store.revokeGrantsByResource({ differs: RESOURCE }, at(10), {
					dryRun: true,
				}),
				expected,
				'dryRun counts what would be revoked',
			);
			equal(
				(await store.findGrant(stale.id))?.revokedAt,
				null,
				'dryRun writes nothing',
			);
			equal(
				(await store.findAccessToken(accessOf(stale, 's').tokenHash))
					?.revokedAt,
				null,
				'dryRun leaves the stale access token open',
			);
			equal(
				(await store.findRefreshToken(refreshOf(stale, 's').tokenHash))
					?.revokedAt,
				null,
				'dryRun leaves the stale refresh token open',
			);
			equal(
				await store.revokeGrantsByResource({ differs: RESOURCE }, at(10)),
				expected,
				'revokeGrantsByResource',
			);
			equal(
				(await store.findGrant(stale.id))?.revokedAt,
				at(10),
				'the stale grant is revoked',
			);
			equal(
				(await store.findGrant(earlier.id))?.revokedAt,
				at(5),
				'a grant revoked before keeps its first revokedAt',
			);
			equal(
				(await store.findAccessToken(accessOf(stale, 's').tokenHash))
					?.revokedAt,
				at(10),
				'the stale access token is revoked',
			);
			equal(
				(await store.findRefreshToken(refreshOf(stale, 's').tokenHash))
					?.revokedAt,
				at(10),
				'the stale refresh token is revoked',
			);
			equal(
				(await store.findGrant(current.id))?.revokedAt,
				null,
				'the current grant stands',
			);
			equal(
				(await store.findAccessToken(accessOf(current, 'c').tokenHash))
					?.revokedAt,
				null,
				'the current access token stands',
			);
			equal(
				(await store.findRefreshToken(refreshOf(current, 'c').tokenHash))
					?.revokedAt,
				null,
				'the current refresh token stands',
			);

			const none = { grants: 0, accessTokens: 0, refreshTokens: 0 };
			equal(
				await store.revokeGrantsByResource({ differs: RESOURCE }, at(99)),
				none,
				'a second call revokes nothing',
			);
			equal(
				(await store.findGrant(stale.id))?.revokedAt,
				at(10),
				'a second call keeps the first revokedAt',
			);
		},
	},
	{
		id: 'grants.revokeByResourceEquals',
		group,
		name: 'revokes only the records of the named resource, tokens of an already revoked grant included',
		async run({ store }) {
			const old = 'https://old.example.com/mcp';
			const stale = grantOf({ resource: old });
			const current = grantOf({ id: mintId(T0 + 1), clientId: 'client-2' });
			await store.upsertGrant(stale);
			await store.upsertGrant(current);
			await store.revokeGrant(stale.id, at(5));
			await store.insertAccessToken(accessOf(stale, 'late'));
			await store.insertAccessToken(accessOf(current, 'c'));
			await store.insertRefreshToken(refreshOf(stale, 'late'));

			equal(
				await store.revokeGrantsByResource({ equals: old }, at(10), {
					dryRun: true,
				}),
				{ grants: 0, accessTokens: 1, refreshTokens: 1 },
				'dryRun with equals counts the access and refresh tokens',
			);
			equal(
				(await store.findRefreshToken(refreshOf(stale, 'late').tokenHash))
					?.revokedAt,
				null,
				'dryRun with equals writes nothing',
			);
			equal(
				await store.revokeGrantsByResource({ equals: old }, at(10)),
				{ grants: 0, accessTokens: 1, refreshTokens: 1 },
				'revokeGrantsByResource equals',
			);
			equal(
				(await store.findAccessToken(accessOf(stale, 'late').tokenHash))
					?.revokedAt,
				at(10),
				'the token stored after the revoke is closed',
			);
			equal(
				(await store.findRefreshToken(refreshOf(stale, 'late').tokenHash))
					?.revokedAt,
				at(10),
				'the refresh token under equals is closed',
			);
			equal(
				(await store.findAccessToken(accessOf(current, 'c').tokenHash))
					?.revokedAt,
				null,
				'another resource stands',
			);
		},
	},
	{
		id: 'grants.revokeByResourceRefusesBadSelector',
		group,
		name: 'refuses a missing selector, a selector with no key, both keys or a non-string value with a TypeError that is not a StoreFailure, and revokes nothing',
		async run({ store }) {
			const grant = grantOf({});
			await store.upsertGrant(grant);
			await store.insertAccessToken(accessOf(grant, 'a'));
			const bad: readonly unknown[] = [
				{},
				{ equals: 'a', differs: 'b' },
				{ equals: { $exists: true } },
				{ differs: { $ne: null } },
				{ equals: 5 },
				null,
				undefined,
			];
			for (const selector of bad) {
				const outcome = await store
					.revokeGrantsByResource(selector as never, at(10))
					.then(
						() => 'resolved',
						(error: unknown) =>
							error instanceof TypeError && !(error instanceof StoreFailure)
								? 'TypeError'
								: 'other',
					);
				equal(
					outcome,
					'TypeError',
					`a bad selector is refused: ${JSON.stringify(selector)}`,
				);
			}
			equal(
				(await store.findGrant(grant.id))?.revokedAt,
				null,
				'a refused call revokes nothing',
			);
			equal(
				(await store.findAccessToken(accessOf(grant, 'a').tokenHash))
					?.revokedAt,
				null,
				'a refused call leaves the tokens open',
			);
		},
	},
];
