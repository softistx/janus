import { describe, expect, it } from 'bun:test';
import { hashOAuthSecret } from '../secrets';
import type { OAuthTokenPair } from '../store/types';
import { ada } from './consent.fixtures';
import {
	bearer,
	clientId,
	codeOf,
	otherResource,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
} from './flow.fixtures';

const DAY = 86_400_000;

async function opened(options: Parameters<typeof setup>[0] = {}) {
	const env = setup(options);
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo, grantId } = await env.oauth.approve(user, requestId);
	const first = await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo)));
	return { ...env, user, grantId, first };
}

const refreshRequest = (
	refresh_token: string,
	overrides: Readonly<Record<string, string | undefined>> = {},
) => ({
	grant_type: 'refresh_token',
	refresh_token,
	client_id: clientId,
	...overrides,
});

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
				oauth.exchangeRefreshToken(refreshRequest(second.refresh_token)),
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

	describe('scope narrowing', () => {
		it('narrows the access token only; the new refresh token keeps the scopes it replaces; asking for more is invalid_scope', async () => {
			const { oauth, store, first } = await opened();
			expect(
				await refused(
					oauth.exchange(
						refreshRequest(first.refresh_token, { scope: 'admin' }),
					),
				),
			).toMatchObject({ code: 'invalid_scope' });
			const narrow = await oauth.exchange(
				refreshRequest(first.refresh_token, { scope: 'read' }),
			);
			expect(narrow.scope).toBe('read');
			expect(
				(await store.findAccessToken(hashOAuthSecret(narrow.access_token)))
					?.scopes,
			).toEqual(['read']);
			expect(
				(await store.findRefreshToken(hashOAuthSecret(narrow.refresh_token)))
					?.scopes,
			).toEqual(['read', 'write']);
			const wide = await oauth.exchange(
				refreshRequest(narrow.refresh_token, { scope: 'read write' }),
			);
			expect(wide.scope).toBe('read write');
		});
	});

	describe('a narrower re-consent', () => {
		it('revokes the broader tokens, and refresh and authenticate never answer the dropped scope', async () => {
			const { oauth, user, first } = await opened();
			const { requestId } = await oauth.authorize(query());
			const { redirectTo } = await oauth.approve(user, requestId, {
				scopes: ['read'],
			});
			// The sweep: the broader pair no longer works.
			expect(
				await refused(oauth.exchange(refreshRequest(first.refresh_token))),
			).toMatchObject({ code: 'invalid_grant' });
			expect(
				await oauth.authenticate(bearer(first.access_token), { resource }),
			).toBeNull();
			const second = await oauth.exchangeCode(tokenRequest(codeOf(redirectTo)));
			expect(second.scope).toBe('read');
			const refreshed = await oauth.exchange(
				refreshRequest(second.refresh_token),
			);
			expect(refreshed.scope).toBe('read');
		});

		it('refresh and authenticate intersect with the grant when tokens outlive a shrink', async () => {
			const { oauth, store, grantId, first } = await opened();
			// A shrink that swept nothing (a racing pair): the grant alone narrows.
			const grant = await store.findGrant(grantId);
			await store.upsertGrant({
				...(grant as NonNullable<typeof grant>),
				scopes: ['read'],
			});
			expect(
				(await oauth.authenticate(bearer(first.access_token), { resource }))
					?.scopes,
			).toEqual(['read']);
			const refreshed = await oauth.exchange(
				refreshRequest(first.refresh_token),
			);
			expect(refreshed.scope).toBe('read');
			expect(
				await refused(
					oauth.exchange(
						refreshRequest(refreshed.refresh_token, { scope: 'write' }),
					),
				),
			).toMatchObject({ code: 'invalid_scope' });
		});
	});

	describe('exchange', () => {
		it('dispatches on grant_type and refuses the others', async () => {
			const { oauth } = await opened();
			expect(
				await refused(oauth.exchange({ grant_type: 'password' })),
			).toMatchObject({ code: 'unsupported_grant_type' });
			expect(await refused(oauth.exchange({}))).toMatchObject({
				code: 'invalid_request',
			});
		});
	});
});
