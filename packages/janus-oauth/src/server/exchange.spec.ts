import { describe, expect, it } from 'bun:test';
import { hashOAuthSecret } from '../secrets';
import type { OAuthRefreshTokenRecord } from '../store/types';
import { ada } from './consent.fixtures';
import {
	challenge,
	clientId,
	codeOf,
	otherResource,
	query,
	redirectUri,
	refused,
	resource,
	setup,
	tokenRequest,
	verifier,
} from './flow.fixtures';
import { s256Challenge } from './pkce';

async function approved(scope?: string) {
	const env = setup();
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(
		query(scope === undefined ? {} : { scope }),
	);
	const { redirectTo, grantId } = await env.oauth.approve(user, requestId);
	return { ...env, user, grantId, code: codeOf(redirectTo) };
}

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

	describe('PKCE verification', () => {
		it('a wrong verifier is invalid_grant', async () => {
			const { oauth, code } = await approved();
			expect(
				await refused(
					oauth.exchangeCode(
						tokenRequest(code, { code_verifier: 'w'.repeat(64) }),
					),
				),
			).toMatchObject({ code: 'invalid_grant' });
		});

		it('a verifier that is the challenge itself, or has the wrong shape, is refused', async () => {
			for (const bad of [challenge, 'short', `${'v'.repeat(63)} `]) {
				const { oauth, code } = await approved();
				expect(
					await refused(
						oauth.exchangeCode(tokenRequest(code, { code_verifier: bad })),
					),
				).toMatchObject({ code: 'invalid_grant' });
			}
		});

		it('a failed attempt spends the code: one try per code', async () => {
			const { oauth, code } = await approved();
			await refused(
				oauth.exchangeCode(
					tokenRequest(code, { code_verifier: 'w'.repeat(64) }),
				),
			);
			expect(
				await refused(oauth.exchangeCode(tokenRequest(code))),
			).toMatchObject({ code: 'invalid_grant' });
		});

		it('is required', async () => {
			const { oauth, code } = await approved();
			expect(
				await refused(
					oauth.exchangeCode(tokenRequest(code, { code_verifier: undefined })),
				),
			).toMatchObject({ code: 'invalid_request' });
		});

		it('the challenge is the S256 of the verifier', () => {
			expect(s256Challenge(verifier)).toBe(challenge);
		});
	});

	describe('binding', () => {
		it("redirect_uri must be the authorization request's", async () => {
			const { oauth, code } = await approved();
			expect(
				await refused(
					oauth.exchangeCode(
						tokenRequest(code, { redirect_uri: `${redirectUri}/` }),
					),
				),
			).toMatchObject({ code: 'invalid_grant' });
		});

		it("client_id must be the code's", async () => {
			const { oauth, code } = await approved();
			expect(
				await refused(
					oauth.exchangeCode(tokenRequest(code, { client_id: 'other' })),
				),
			).toMatchObject({ code: 'invalid_grant' });
		});

		it("resource is required (invalid_target) and must be the code's", async () => {
			const a = await approved();
			expect(
				await refused(
					a.oauth.exchangeCode(tokenRequest(a.code, { resource: undefined })),
				),
			).toMatchObject({ code: 'invalid_target' });
			const b = await approved();
			expect(
				await refused(
					b.oauth.exchangeCode(
						tokenRequest(b.code, { resource: otherResource }),
					),
				),
			).toMatchObject({ code: 'invalid_grant' });
		});
	});

	it('a revoked grant refuses the code', async () => {
		const { oauth, store, code, grantId, clock } = await approved();
		await store.revokeGrant(grantId, clock.now());
		expect(await refused(oauth.exchangeCode(tokenRequest(code)))).toMatchObject(
			{ code: 'invalid_grant' },
		);
	});

	it('an unknown code is invalid_grant', async () => {
		const { oauth } = await approved();
		expect(
			await refused(oauth.exchangeCode(tokenRequest('nope'))),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it('only authorization_code is a grant type here', async () => {
		const { oauth, code } = await approved();
		expect(
			await refused(
				oauth.exchangeCode(tokenRequest(code, { grant_type: 'refresh_token' })),
			),
		).toMatchObject({ code: 'unsupported_grant_type' });
		expect(
			await refused(
				oauth.exchangeCode(tokenRequest(code, { grant_type: undefined })),
			),
		).toMatchObject({ code: 'unsupported_grant_type' });
	});

	it('the token carries the approved subset', async () => {
		const env = setup();
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query());
		const code = codeOf(
			(await env.oauth.approve(user, requestId, { scopes: ['read'] }))
				.redirectTo,
		);
		expect((await env.oauth.exchangeCode(tokenRequest(code))).scope).toBe(
			'read',
		);
	});

	it('follows lifetimes.accessToken', async () => {
		const env = setup({ lifetimes: { accessToken: '5m' } });
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query());
		const code = codeOf((await env.oauth.approve(user, requestId)).redirectTo);
		expect((await env.oauth.exchangeCode(tokenRequest(code))).expires_in).toBe(
			300,
		);
	});

	it('refuses a deactivated user, like refresh does', async () => {
		const { oauth, auth, user, code } = await approved();
		await auth.setActive(user, false);
		expect(await refused(oauth.exchangeCode(tokenRequest(code)))).toMatchObject(
			{ code: 'invalid_grant' },
		);
	});

	it('a first code exchanged after a narrower re-consent answers the narrower scope', async () => {
		const { oauth, user, code } = await approved();
		const { requestId } = await oauth.authorize(query());
		await oauth.approve(user, requestId, { scopes: ['read'] });
		expect((await oauth.exchangeCode(tokenRequest(code))).scope).toBe('read');
	});

	it('refuses a code whose scopes the grant no longer shares', async () => {
		const { oauth, store, grantId, code } = await approved('read');
		const grant = await store.findGrant(grantId);
		await store.upsertGrant({
			...(grant as NonNullable<typeof grant>),
			scopes: ['write'],
		});
		expect(await refused(oauth.exchangeCode(tokenRequest(code)))).toMatchObject(
			{ code: 'invalid_grant' },
		);
	});
});
