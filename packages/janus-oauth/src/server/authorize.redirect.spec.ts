import { describe, expect, it } from 'bun:test';
import { OAuthError } from './errors';
import { query, redirectUri, refused, setup } from './flow.fixtures';

describe('authorize', () => {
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

		describe('loopback (RFC 8252 §7.3)', () => {
			async function withClient(redirectUris: string[]) {
				const env = setup();
				await env.ready;
				await env.store.upsertClient({
					id: 'native',
					name: 'Native',
					redirectUris,
					source: 'registered',
					createdAt: env.clock.now(),
					expiresAt: null,
				});
				return env;
			}
			const asks = (uri: string) =>
				query({ client_id: 'native', redirect_uri: uri });

			it('takes any port on an IPv4 or IPv6 literal, with or without a registered port', async () => {
				const { oauth } = await withClient([
					'http://127.0.0.1:5000/callback',
					'http://[::1]/callback',
				]);
				for (const uri of [
					'http://127.0.0.1:5000/callback',
					'http://127.0.0.1:61234/callback',
					'http://127.0.0.1/callback',
					'http://[::1]:49152/callback',
				]) {
					expect((await oauth.authorize(asks(uri))).redirectUri).toBe(uri);
				}
			});

			it('keeps host, path and query exact, and the two literals apart', async () => {
				const { oauth } = await withClient([
					'http://127.0.0.1:5000/callback',
					'http://[::1]:5000/callback?x=1',
				]);
				for (const uri of [
					'http://127.0.0.1:6000/other',
					'http://127.0.0.1:6000/callback?x=1',
					'http://[::1]:6000/callback',
					'http://[::1]:6000/callback?x=2',
					'http://localhost:6000/callback',
					'http://127.0.0.2:6000/callback',
					'https://127.0.0.1:6000/callback',
					'http://user@127.0.0.1:6000/callback',
					'http://127.0.0.1:6000/callback#frag',
				]) {
					expect(await refused(oauth.authorize(asks(uri)))).toMatchObject({
						code: 'invalid_request',
						redirectTo: undefined,
					});
				}
			});

			it('does not widen a registered https: entry', async () => {
				const { oauth } = await withClient(['https://127.0.0.1:5000/callback']);
				expect(
					await refused(
						oauth.authorize(asks('https://127.0.0.1:6000/callback')),
					),
				).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
			});

			it('treats localhost as exact, unless its entry names no port', async () => {
				const { oauth } = await withClient([
					'http://localhost:5000/callback',
					'http://localhost/other',
				]);
				expect(
					(await oauth.authorize(asks('http://localhost:5000/callback')))
						.redirectUri,
				).toBe('http://localhost:5000/callback');
				expect(
					await refused(
						oauth.authorize(asks('http://localhost:6000/callback')),
					),
				).toMatchObject({ code: 'invalid_request' });
				expect(
					(await oauth.authorize(asks('http://localhost:6000/other')))
						.redirectUri,
				).toBe('http://localhost:6000/other');
			});

			it('refuses a fragment or credentials on localhost too', async () => {
				const { oauth } = await withClient(['http://localhost/callback']);
				for (const uri of [
					'http://localhost:9/callback#x',
					'http://a:b@localhost:9/callback',
				]) {
					expect(await refused(oauth.authorize(asks(uri)))).toMatchObject({
						code: 'invalid_request',
						redirectTo: undefined,
					});
				}
			});

			it('redirects later errors to the port that was asked', async () => {
				const { oauth } = await withClient(['http://127.0.0.1/callback']);
				const error = await refused(
					oauth.authorize({
						...asks('http://127.0.0.1:61234/callback'),
						code_challenge: undefined,
					}),
				);
				expect(error).toMatchObject({ code: 'invalid_request' });
				expect((error as OAuthError).redirectTo).toStartWith(
					'http://127.0.0.1:61234/callback?error=invalid_request',
				);
			});
		});

		it('is required', async () => {
			const { oauth, ready } = setup();
			await ready;
			expect(
				await refused(oauth.authorize(query({ redirect_uri: undefined }))),
			).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
		});
	});
});
