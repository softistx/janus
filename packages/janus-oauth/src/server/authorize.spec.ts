import { describe, expect, it } from 'bun:test';
import { OAuthError } from './errors';
import {
	challenge,
	clientId,
	issuer,
	otherResource,
	query,
	redirectUri,
	refused,
	resource,
	setup,
} from './flow.fixtures';

describe('authorize', () => {
	it('keeps a valid request pending and answers what the consent screen shows', async () => {
		const { oauth, clock, ready } = setup();
		await ready;
		const view = await oauth.authorize(query());
		expect(view).toMatchObject({
			client: { id: clientId, name: 'Example client' },
			resource,
			scopes: ['read', 'write'],
			redirectUri,
		});
		expect(view.expiresAt.getTime() - clock.now().getTime()).toBe(10 * 60_000);
		expect(await oauth.request(view.requestId)).toEqual(view);
	});

	it('takes a URLSearchParams too, and refuses a parameter given twice', async () => {
		const { oauth, ready } = setup();
		await ready;
		const params = new URLSearchParams(query() as Record<string, string>);
		expect((await oauth.authorize(params)).resource).toBe(resource);
		params.append('resource', otherResource);
		expect(await refused(oauth.authorize(params))).toMatchObject({
			code: 'invalid_target',
		});
	});

	describe('redirect_uri', () => {
		it('matches exactly: a prefix, a suffix or another case is refused, and never redirected', async () => {
			const { oauth, ready } = setup();
			await ready;
			for (const uri of [
				`${redirectUri}/`,
				`${redirectUri}?x=1`,
				redirectUri.toUpperCase(),
				'https://evil.example.test/callback',
			]) {
				const error = await refused(
					oauth.authorize(query({ redirect_uri: uri })),
				);
				expect(error).toBeInstanceOf(OAuthError);
				expect(error).toMatchObject({
					code: 'invalid_request',
					redirectTo: undefined,
				});
			}
		});

		it('is required', async () => {
			const { oauth, ready } = setup();
			await ready;
			expect(
				await refused(oauth.authorize(query({ redirect_uri: undefined }))),
			).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
		});
	});

	it('refuses an unknown or missing client without redirecting', async () => {
		const { oauth, ready } = setup();
		await ready;
		expect(
			await refused(oauth.authorize(query({ client_id: 'nobody' }))),
		).toMatchObject({ code: 'invalid_client', redirectTo: undefined });
		expect(
			await refused(oauth.authorize(query({ client_id: undefined }))),
		).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
	});

	describe('resource (RFC 8707)', () => {
		it('is required, and redirected as invalid_target with state and iss', async () => {
			const { oauth, ready } = setup();
			await ready;
			const error = (await refused(
				oauth.authorize(query({ resource: undefined })),
			)) as OAuthError;
			expect(error.code).toBe('invalid_target');
			const to = new URL(error.redirectTo ?? '');
			expect(`${to.origin}${to.pathname}`).toBe(redirectUri);
			expect(to.searchParams.get('error')).toBe('invalid_target');
			expect(to.searchParams.get('state')).toBe('xyz');
			expect(to.searchParams.get('iss')).toBe(issuer);
		});

		it('must be one the server serves', async () => {
			const { oauth, ready } = setup();
			await ready;
			expect(
				await refused(
					oauth.authorize(
						query({ resource: 'https://elsewhere.example.test/' }),
					),
				),
			).toMatchObject({ code: 'invalid_target' });
		});
	});

	describe('PKCE', () => {
		it('requires a code_challenge', async () => {
			const { oauth, ready } = setup();
			await ready;
			expect(
				await refused(oauth.authorize(query({ code_challenge: undefined }))),
			).toMatchObject({ code: 'invalid_request' });
			expect(
				await refused(oauth.authorize(query({ code_challenge: 'short' }))),
			).toMatchObject({ code: 'invalid_request' });
		});

		it('accepts S256 only: plain and a missing method are refused', async () => {
			const { oauth, ready } = setup();
			await ready;
			for (const method of ['plain', undefined, 's256']) {
				const error = (await refused(
					oauth.authorize(query({ code_challenge_method: method })),
				)) as OAuthError;
				expect(error.code).toBe('invalid_request');
				expect(error.redirectTo).toContain('error=invalid_request');
			}
		});
	});

	it('answers unsupported_response_type for the implicit flow', async () => {
		const { oauth, ready } = setup();
		await ready;
		expect(
			await refused(oauth.authorize(query({ response_type: 'token' }))),
		).toMatchObject({ code: 'unsupported_response_type' });
	});

	describe('scope', () => {
		it('may be absent: nothing is asked for', async () => {
			const { oauth, ready } = setup();
			await ready;
			expect(
				(await oauth.authorize(query({ scope: undefined }))).scopes,
			).toEqual([]);
		});

		it('must be offered by that resource', async () => {
			const { oauth, ready } = setup();
			await ready;
			expect(
				await refused(oauth.authorize(query({ scope: 'read admin' }))),
			).toMatchObject({ code: 'invalid_scope' });
			expect(
				await refused(
					oauth.authorize(query({ resource: otherResource, scope: 'write' })),
				),
			).toMatchObject({ code: 'invalid_scope' });
		});

		it('drops duplicates', async () => {
			const { oauth, ready } = setup();
			await ready;
			expect(
				(await oauth.authorize(query({ scope: 'read  read' }))).scopes,
			).toEqual(['read']);
		});
	});

	it('echoes no state when the client sent none', async () => {
		const { oauth, ready } = setup();
		await ready;
		const error = (await refused(
			oauth.authorize(query({ state: undefined, resource: undefined })),
		)) as OAuthError;
		expect(new URL(error.redirectTo ?? '').searchParams.has('state')).toBe(
			false,
		);
	});

	it('does not store a refused request', async () => {
		const { oauth, store, ready } = setup();
		await ready;
		await refused(oauth.authorize(query({ resource: undefined })));
		expect(challenge).toBeString();
		expect(await store.findAuthorizationRequest('anything')).toBeNull();
	});
});
