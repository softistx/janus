import { describe, expect, it } from 'bun:test';
import {
	ada,
	challenge,
	codeOf,
	otherResource,
	query,
	redirectUri,
	refused,
	setup,
	tokenRequest,
	verifier,
} from '../../test/flow';
import { approved } from './exchange.fixtures';
import { s256Challenge } from './pkce';

describe('exchangeCode', () => {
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

	it('refuses a code issued before a narrower re-consent: the narrowing closes the grant, the new one is another', async () => {
		const { oauth, user, code } = await approved();
		const { requestId } = await oauth.authorize(query());
		await oauth.approve(user, requestId, { scopes: ['read'] });
		expect(await refused(oauth.exchangeCode(tokenRequest(code)))).toMatchObject(
			{ code: 'invalid_grant' },
		);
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
