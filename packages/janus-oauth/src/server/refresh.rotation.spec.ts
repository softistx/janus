import { describe, expect, it } from 'bun:test';
import {
	bearer,
	clientId,
	refreshOf,
	refused,
	resource,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import type { OAuthTokenPair } from '../store/types';
import { DAY, opened, refreshRequest } from './refresh.fixtures';

describe('refresh_token grant', () => {
	it('the code exchange answers a refresh token, stored hashed with the 30 d and 90 d expiries', async () => {
		const { store, first, clock } = await opened();
		const record = await store.findRefreshToken(
			hashOAuthSecret(first.refresh_token),
		);
		expect(record).toMatchObject({
			scopes: ['read', 'write'],
			expiresAt: new Date(clock.now().getTime() + 30 * DAY),
			absoluteExpiresAt: new Date(clock.now().getTime() + 90 * DAY),
			rotatedAt: null,
		});
		expect(await store.findRefreshToken(first.refresh_token)).toBeNull();
	});

	it('rotates: a new pair, the old refresh token spent, the new access token works', async () => {
		const { oauth, store, first, clock } = await opened();
		clock.advance(10 * 60_000);
		const second = await oauth.exchange(refreshRequest(first.refresh_token));
		expect(second.refresh_token).not.toBe(first.refresh_token);
		expect(second.access_token).not.toBe(first.access_token);
		expect(second).toMatchObject({ token_type: 'Bearer', scope: 'read write' });
		expect(
			(await store.findRefreshToken(hashOAuthSecret(first.refresh_token)))
				?.rotatedAt,
		).toEqual(clock.now());
		expect(
			await oauth.authenticate(bearer(second.access_token), { resource }),
		).toMatchObject({ clientId });
	});

	it('reuse of a spent refresh token is invalid_grant and revokes the grant and its tokens', async () => {
		const { oauth, store, first, grantId } = await opened();
		const second = await oauth.exchangeRefreshToken(
			refreshRequest(first.refresh_token),
		);
		expect(
			await refused(
				oauth.exchangeRefreshToken(refreshRequest(first.refresh_token)),
			),
		).toMatchObject({ code: 'invalid_grant', status: 400 });
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
		// The legitimate successor goes with it.
		expect(
			await refused(
				oauth.exchangeRefreshToken(refreshRequest(refreshOf(second))),
			),
		).toMatchObject({ code: 'invalid_grant' });
		expect(
			await oauth.authenticate(bearer(second.access_token), { resource }),
		).toBeNull();
		expect(
			await oauth.authenticate(bearer(first.access_token), { resource }),
		).toBeNull();
	});

	it('two concurrent rotations of one token: at most one pair, and the grant is revoked', async () => {
		const { oauth, store, first, grantId } = await opened();
		const results = await Promise.allSettled([
			oauth.exchangeRefreshToken(refreshRequest(first.refresh_token)),
			oauth.exchangeRefreshToken(refreshRequest(first.refresh_token)),
		]);
		// The loser is a reuse and revokes the grant, which may catch the winner's pair too.
		expect(
			results.filter((r) => r.status === 'fulfilled').length,
		).toBeLessThanOrEqual(1);
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
	});

	it('a grant revoked while the rotation runs leaves no live token', async () => {
		const { oauth, store, first, grantId } = await opened();
		const rotate = store.rotateRefreshToken.bind(store);
		let minted: OAuthTokenPair | undefined;
		store.rotateRefreshToken = async (hash, next, now) => {
			minted = next;
			const answer = await rotate(hash, next, now);
			await store.revokeGrant(grantId, now); // lands after the rotation's check, before its answer
			return answer;
		};
		expect(
			await refused(oauth.exchange(refreshRequest(first.refresh_token))),
		).toMatchObject({ code: 'invalid_grant' });
		expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
		expect(minted).toBeDefined();
		const dead = minted as OAuthTokenPair;
		expect(
			(await store.findAccessToken(dead.accessToken.tokenHash))?.revokedAt,
		).not.toBeNull();
		expect(
			(await store.findRefreshToken(dead.refreshToken.tokenHash))?.revokedAt,
		).not.toBeNull();
	});
});
