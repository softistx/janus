import { describe, expect, it } from 'bun:test';
import {
	issuer,
	otherResource,
	query,
	redirectUri,
	refused,
	setup,
} from '../../test/flow';
import type { OAuthError } from './errors';

describe('authorize', () => {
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

	describe('scope', () => {
		it('is required: absent, empty or blank is invalid_scope, redirected with state and iss', async () => {
			const { oauth, ready } = setup();
			await ready;
			for (const scope of [undefined, '', '   ']) {
				const error = (await refused(
					oauth.authorize(query({ scope })),
				)) as OAuthError;
				expect(error.code).toBe('invalid_scope');
				const to = new URL(error.redirectTo ?? '');
				expect(to.searchParams.get('error')).toBe('invalid_scope');
				expect(to.searchParams.get('state')).toBe('xyz');
				expect(to.searchParams.get('iss')).toBe(issuer);
			}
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
});
