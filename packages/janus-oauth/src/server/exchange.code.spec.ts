import { describe, expect, it } from 'bun:test';
import { hashOAuthSecret } from '../secrets';
import type { OAuthRefreshTokenRecord } from '../store/types';
import { ada } from './consent.fixtures';
import { approved } from './exchange.fixtures';
import {
	clientId,
	codeOf,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
} from './flow.fixtures';

describe('exchangeCode', () => {
	it('trades the code for an opaque bearer token bound to the resource, stored hashed', async () => {
		const { oauth, store, code, user, grantId, clock } = await approved();
		const answer = await oauth.exchangeCode(tokenRequest(code));
		expect(answer).toMatchObject({
			token_type: 'Bearer',
			expires_in: 3600,
			scope: 'read write',
		});
		expect(await store.findAccessToken(answer.access_token)).toBeNull(); // not stored in plain
		expect(
			await store.findAccessToken(hashOAuthSecret(answer.access_token)),
		).toMatchObject({
			userId: user.id,
			clientId,
			grantId,
			resource,
			scopes: ['read', 'write'],
			expiresAt: new Date(clock.now().getTime() + 3_600_000),
		});
	});

	it('takes a URLSearchParams body', async () => {
		const { oauth, code } = await approved();
		const body = new URLSearchParams(
			tokenRequest(code) as Record<string, string>,
		);
		expect((await oauth.exchangeCode(body)).token_type).toBe('Bearer');
	});

	describe('code single use', () => {
		it('a replay is invalid_grant, and revokes the grant and the token the first exchange opened', async () => {
			const { oauth, store, code, grantId } = await approved();
			const first = await oauth.exchangeCode(tokenRequest(code));
			expect(
				await refused(oauth.exchangeCode(tokenRequest(code))),
			).toMatchObject({ code: 'invalid_grant', status: 400 });
			expect((await store.findGrant(grantId))?.revokedAt).not.toBeNull();
			expect(
				(await store.findAccessToken(hashOAuthSecret(first.access_token)))
					?.revokedAt,
			).not.toBeNull();
		});

		it('two concurrent exchanges produce one token', async () => {
			const { oauth, code } = await approved();
			const results = await Promise.allSettled([
				oauth.exchangeCode(tokenRequest(code)),
				oauth.exchangeCode(tokenRequest(code)),
			]);
			// The replay revokes the grant, which may also catch the winner's pair.
			expect(
				results.filter((r) => r.status === 'fulfilled').length,
			).toBeLessThanOrEqual(1);
			expect(results.filter((r) => r.status === 'rejected')).not.toHaveLength(
				0,
			);
		});

		it('a grant revoked while the exchange runs leaves no live token', async () => {
			const { oauth, store, code, grantId, clock } = await approved();
			const insert = store.insertRefreshToken.bind(store);
			let stored: OAuthRefreshTokenRecord | undefined;
			store.insertRefreshToken = async (token) => {
				stored = token;
				await insert(token);
				await store.revokeGrant(grantId, clock.now()); // lands after the grant check, before the answer
			};
			expect(
				await refused(oauth.exchangeCode(tokenRequest(code))),
			).toMatchObject({ code: 'invalid_grant', status: 400 });
			expect(stored).toBeDefined();
			expect(
				(
					await store.findRefreshToken(
						(stored as OAuthRefreshTokenRecord).tokenHash,
					)
				)?.revokedAt,
			).not.toBeNull();
		});
	});

	describe('code expiry (60 s)', () => {
		it('works until the last millisecond, then is invalid_grant', async () => {
			const a = await approved();
			a.clock.advance(59_999);
			await expect(
				a.oauth.exchangeCode(tokenRequest(a.code)),
			).resolves.toBeDefined();
			const b = await approved();
			b.clock.advance(60_000);
			expect(
				await refused(b.oauth.exchangeCode(tokenRequest(b.code))),
			).toMatchObject({ code: 'invalid_grant' });
		});

		it('follows lifetimes.code', async () => {
			const env = setup({ lifetimes: { code: '5s' } });
			await env.ready;
			const user = await env.auth.create(ada);
			const { requestId } = await env.oauth.authorize(query());
			const code = codeOf(
				(await env.oauth.approve(user, requestId)).redirectTo,
			);
			env.clock.advance(5_000);
			expect(
				await refused(env.oauth.exchangeCode(tokenRequest(code))),
			).toMatchObject({ code: 'invalid_grant' });
		});
	});
});
