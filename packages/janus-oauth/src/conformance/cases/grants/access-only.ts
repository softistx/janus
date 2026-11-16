import { mintId } from '@softistx/janus';
import { equal } from '../../assert';
import { accessOf, at, grantOf, HOUR, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'grants';

/**
 * A grant with no refresh token (its client's `grantTypes` leave out
 * `refresh_token`) has only an access row. A store that finds a grant's tokens through its
 * refresh row would leave it standing; every case here gives each assertion
 * its own grant so one failure names one path.
 */
export const grantAccessOnlyCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.accessOnly',
		group,
		name: 'revokes a grant whose only token is an access token by grant, client and resource, and sweeps its lapsed access token',
		async run({ store }) {
			const byGrant = grantOf();
			const byClient = grantOf({ id: mintId(T0 + 1), clientId: 'client-2' });
			const byResource = grantOf({
				id: mintId(T0 + 2),
				clientId: 'client-3',
				resource: 'https://old.example.com/mcp',
			});
			for (const grant of [byGrant, byClient, byResource]) {
				await store.upsertGrant(grant);
				await store.insertAccessToken(accessOf(grant, grant.clientId));
			}
			const revokedAt = async (grant: typeof byGrant) =>
				(await store.findAccessToken(accessOf(grant, grant.clientId).tokenHash))
					?.revokedAt;

			equal(await store.revokeGrant(byGrant.id, at(10)), true, 'revokeGrant');
			equal(
				(await store.findGrant(byGrant.id))?.revokedAt,
				at(10),
				'the grant is revoked',
			);
			equal(await revokedAt(byGrant), at(10), 'its access token is revoked');

			if (store.revokeClientGrants !== undefined) {
				equal(
					await store.revokeClientGrants('client-2', at(11)),
					1,
					'revokeClientGrants counts the grant',
				);
				equal(
					(await store.findGrant(byClient.id))?.revokedAt,
					at(11),
					'the client grant is revoked',
				);
				equal(
					await revokedAt(byClient),
					at(11),
					'its access token is revoked by client',
				);
			}

			equal(
				await store.revokeGrantsByResource(
					{ differs: byGrant.resource },
					at(12),
				),
				{ grants: 1, accessTokens: 1, refreshTokens: 0 },
				'revokeGrantsByResource counts no refresh token',
			);
			equal(
				(await store.findGrant(byResource.id))?.revokedAt,
				at(12),
				'the other-resource grant is revoked',
			);
			equal(
				await revokedAt(byResource),
				at(12),
				'its access token is revoked by resource',
			);

			if (store.deleteExpiredOAuthRecords === undefined) return;
			const swept = grantOf({ id: mintId(T0 + 3), clientId: 'client-4' });
			const token = accessOf(swept, 'swept', { expiresAt: at(HOUR) });
			await store.upsertGrant(swept);
			await store.insertAccessToken(token);
			await store.deleteExpiredOAuthRecords(at(HOUR));
			equal(
				await store.findAccessToken(token.tokenHash),
				null,
				'the lapsed access token of a grant with no refresh token is swept',
			);
			equal(
				(await store.findGrant(swept.id))?.revokedAt,
				null,
				'the grant stays',
			);
		},
	},
];
