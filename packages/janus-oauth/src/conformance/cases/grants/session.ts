import { mintId } from '@softistx/janus';
import { equal } from '../../assert';
import { accessOf, at, grantOf, HOUR, refreshOf, T0 } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const SID = 'ses_0S6_WzA2Mj';

/**
 * The optional `session` capability (`listGrantsBySid`): a store that does not
 * implement it passes these cases untried.
 */
export const grantSessionCases: readonly OAuthStoreCase[] = [
	{
		id: 'grants.listBySid',
		group: 'grants',
		name: 'lists, once each and in id order, the grants that hold a standing token issued under a sid',
		async run({ store }) {
			if (store.listGrantsBySid === undefined) return;
			const first = grantOf({
				id: mintId(T0),
				clientId: 'client-a',
				resource: 'https://api.example.com/a',
			});
			const second = grantOf({
				id: mintId(T0 + 1),
				clientId: 'client-b',
				resource: 'https://api.example.com/b',
			});
			const other = grantOf({
				id: mintId(T0 + 2),
				clientId: 'client-c',
				resource: 'https://api.example.com/c',
			});
			for (const grant of [first, second, other])
				await store.upsertGrant(grant);
			// The later grant is written first, and holds two tokens: it is listed once.
			await store.insertAccessToken(accessOf(second, 'b', { sid: SID }));
			await store.insertRefreshToken(refreshOf(second, 'b', { sid: SID }));
			await store.insertRefreshToken(refreshOf(first, 'a', { sid: SID }));
			await store.insertAccessToken(accessOf(other, 'c', { sid: 'ses_other' }));
			await store.insertAccessToken(accessOf(other, 'none'));

			equal(
				await store.listGrantsBySid(SID, at(0)),
				[
					{ grantId: first.id, clientId: 'client-a' },
					{ grantId: second.id, clientId: 'client-b' },
				],
				'the two grants of the session, by id',
			);
			equal(
				await store.listGrantsBySid('ses_nobody', at(0)),
				[],
				'a session without grants',
			);
		},
	},
	{
		id: 'grants.listBySidStanding',
		group: 'grants',
		name: 'leaves out revoked, lapsed and rotated tokens, and the grants only they hold',
		async run({ store }) {
			if (store.listGrantsBySid === undefined) return;
			const revoked = grantOf({
				id: mintId(T0),
				clientId: 'client-r',
				resource: 'https://api.example.com/r',
			});
			const lapsed = grantOf({
				id: mintId(T0 + 1),
				clientId: 'client-l',
				resource: 'https://api.example.com/l',
			});
			const rotated = grantOf({
				id: mintId(T0 + 2),
				clientId: 'client-o',
				resource: 'https://api.example.com/o',
			});
			const refreshed = grantOf({
				id: mintId(T0 + 3),
				clientId: 'client-f',
				resource: 'https://api.example.com/f',
			});
			for (const grant of [revoked, lapsed, rotated, refreshed]) {
				await store.upsertGrant(grant);
			}
			await store.insertAccessToken(
				accessOf(revoked, 'r', { sid: SID, revokedAt: at(-5) }),
			);
			await store.insertAccessToken(
				accessOf(lapsed, 'l', { sid: SID, expiresAt: at(HOUR) }),
			);
			await store.insertRefreshToken(
				refreshOf(rotated, 'o', { sid: SID, rotatedAt: at(5) }),
			);
			// An expired access token, but a standing refresh token: still a client of the session.
			await store.insertAccessToken(
				accessOf(refreshed, 'f', { sid: SID, expiresAt: at(HOUR) }),
			);
			await store.insertRefreshToken(refreshOf(refreshed, 'f', { sid: SID }));

			equal(
				await store.listGrantsBySid(SID, at(2 * HOUR)),
				[{ grantId: refreshed.id, clientId: 'client-f' }],
				'only the grant with a standing token at that time',
			);
			equal(
				(await store.listGrantsBySid(SID, at(0))).map((one) => one.grantId),
				[lapsed.id, refreshed.id],
				'at the start: the lapsed one stands, the revoked and rotated do not',
			);
		},
	},
];
