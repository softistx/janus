import { describe, expect, it } from 'bun:test';
import { hashOAuthSecret } from '../secrets';
import {
	clientId,
	otherResource,
	query,
	refused,
	resource,
	setup,
} from './flow.fixtures';
import { DAY, opened, refreshRequest } from './refresh.fixtures';

describe('refresh_token grant', () => {
	describe('lifetimes', () => {
		it('slides: 29 d idle is fine and moves the expiry 30 d forward; 30 d idle lapses', async () => {
			const { oauth, store, first, clock } = await opened();
			clock.advance(29 * DAY);
			const second = await oauth.exchange(refreshRequest(first.refresh_token));
			expect(
				(await store.findRefreshToken(hashOAuthSecret(second.refresh_token)))
					?.expiresAt,
			).toEqual(new Date(clock.now().getTime() + 30 * DAY));
			clock.advance(30 * DAY);
			expect(
				await refused(oauth.exchange(refreshRequest(second.refresh_token))),
			).toMatchObject({ code: 'invalid_grant' });
		});

		it('is capped at 90 d from the first issue however often it is used', async () => {
			const { oauth, store, first, clock } = await opened();
			const start = clock.now().getTime();
			let token = first.refresh_token;
			for (let day = 25; day <= 75; day += 25) {
				clock.advance(25 * DAY);
				token = (await oauth.exchange(refreshRequest(token))).refresh_token;
				expect(clock.now().getTime() - start).toBe(day * DAY);
			}
			// Day 75: the new token would slide to day 105 but stops at day 90.
			const record = await store.findRefreshToken(hashOAuthSecret(token));
			expect(record?.expiresAt).toEqual(new Date(start + 90 * DAY));
			expect(record?.absoluteExpiresAt).toEqual(new Date(start + 90 * DAY));
			clock.advance(14 * DAY); // day 89
			token = (await oauth.exchange(refreshRequest(token))).refresh_token;
			clock.advance(DAY); // day 90
			expect(
				await refused(oauth.exchange(refreshRequest(token))),
			).toMatchObject({ code: 'invalid_grant' });
		});

		it('follows lifetimes.refreshToken and refreshTokenMax, and refuses a cap below the sliding window', async () => {
			const { oauth, first, clock } = await opened({
				lifetimes: { refreshToken: '1h', refreshTokenMax: '2h' },
			});
			clock.advance(3_600_000);
			expect(
				await refused(oauth.exchange(refreshRequest(first.refresh_token))),
			).toMatchObject({ code: 'invalid_grant' });
			expect(() =>
				setup({ lifetimes: { refreshToken: '2h', refreshTokenMax: '1h' } }),
			).toThrow(TypeError);
		});
	});

	describe('refusals', () => {
		it('an unknown token, a token of another client, a wrong resource', async () => {
			const { oauth, store, first, grantId } = await opened();
			expect(
				await refused(oauth.exchange(refreshRequest('nope'))),
			).toMatchObject({ code: 'invalid_grant' });
			expect(
				await refused(
					oauth.exchange(
						refreshRequest(first.refresh_token, { client_id: 'client-2' }),
					),
				),
			).toMatchObject({ code: 'invalid_grant' });
			expect(
				await refused(
					oauth.exchange(
						refreshRequest(first.refresh_token, { resource: otherResource }),
					),
				),
			).toMatchObject({ code: 'invalid_target' });
			// None of these spent the token or touched the grant.
			expect((await store.findGrant(grantId))?.revokedAt).toBeNull();
			await expect(
				oauth.exchange(refreshRequest(first.refresh_token, { resource })),
			).resolves.toBeDefined();
		});

		it('a missing parameter is invalid_request; a repeated one too', async () => {
			const { oauth, first } = await opened();
			expect(
				await refused(
					oauth.exchangeRefreshToken({
						grant_type: 'refresh_token',
						client_id: clientId,
					}),
				),
			).toMatchObject({ code: 'invalid_request' });
			expect(
				await refused(
					oauth.exchangeRefreshToken(
						new URLSearchParams(
							`grant_type=refresh_token&client_id=${clientId}&refresh_token=${first.refresh_token}&refresh_token=x`,
						),
					),
				),
			).toMatchObject({ code: 'invalid_request' });
		});

		it('a deactivated user cannot refresh', async () => {
			const { oauth, auth, user, first } = await opened();
			await auth.setActive(user, false);
			expect(
				await refused(oauth.exchange(refreshRequest(first.refresh_token))),
			).toMatchObject({ code: 'invalid_grant' });
		});

		it('re-approving with the same scopes keeps the first refresh token usable', async () => {
			const { oauth, user, first } = await opened();
			const { requestId } = await oauth.authorize(query());
			await oauth.approve(user, requestId);
			expect(
				(await oauth.exchange(refreshRequest(first.refresh_token))).scope,
			).toBe('read write');
		});

		it('refuses a refresh token whose scopes the grant no longer shares', async () => {
			const { oauth, store, grantId, first } = await opened();
			const grant = await store.findGrant(grantId);
			await store.upsertGrant({
				...(grant as NonNullable<typeof grant>),
				scopes: ['admin'],
			});
			expect(
				await refused(oauth.exchange(refreshRequest(first.refresh_token))),
			).toMatchObject({ code: 'invalid_grant' });
		});
	});
});
