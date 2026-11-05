import { describe, expect, it } from 'bun:test';
import { ada, COMPLETE, callback, START, setup } from './resolvers.fixtures';

describe('socialResolvers', () => {
	describe('masking', () => {
		it('answers a provider failure 502, with the flow spent and the returnTo, and nothing of the cause', async () => {
			const h = setup();
			const { flow, url } = await callback(h, ada, '/home');
			h.google.answers.set(
				'c1',
				new Error('token response access_token=SECRET-TOKEN'),
			);
			const { status, body, text, cookies } = await h.ask(
				COMPLETE,
				{},
				{ u: url, f: flow },
			);
			expect(status).toBe(502);
			expect(body.errors?.[0]?.message).toBe('Bad gateway');
			expect(body.errors?.[0]?.extensions).toEqual({
				code: 'PROVIDER_ERROR',
				returnTo: '/home',
				flowSpent: true,
			});
			expect(text).not.toContain('SECRET-TOKEN');
			expect(text).not.toContain(ada.accountId);
			expect(text).not.toContain(ada.email as string);
			expect(cookies).toEqual([]);
		});

		it('answers a foreign state FLOW_MISMATCH with flowSpent false and no returnTo', async () => {
			const h = setup();
			const { flow } = await callback(h, ada, '/home');
			const { status, body } = await h.ask(
				COMPLETE,
				{},
				{
					u: 'https://app.test/cb?code=c1&state=forged',
					f: flow,
				},
			);
			expect(status).toBe(400);
			const extensions = body.errors?.[0]?.extensions;
			expect(extensions?.['code']).toBe('FLOW_MISMATCH');
			expect(extensions?.['flowSpent']).toBe(false);
			expect(extensions).not.toHaveProperty('returnTo');
		});

		it('answers a returnTo off this site RETURN_TO_INVALID, 400', async () => {
			const h = setup();
			const { status, body } = await h.ask(
				START,
				{},
				{ p: 'google', r: 'https://evil.test' },
			);
			expect(status).toBe(400);
			expect(body.errors?.[0]?.extensions?.['code']).toBe('RETURN_TO_INVALID');
		});

		it('answers an unknown provider 404 SOCIAL_PROVIDER_UNKNOWN', async () => {
			const h = setup();
			const { status, body } = await h.ask(
				START,
				{},
				{ p: 'myspace', r: null },
			);
			expect(status).toBe(404);
			expect(body.errors?.[0]?.extensions?.['code']).toBe(
				'SOCIAL_PROVIDER_UNKNOWN',
			);
		});

		it('answers a callbackUrl that is not a URL BAD_USER_INPUT, 400, without echoing it', async () => {
			const h = setup();
			const { status, body, text } = await h.ask(
				COMPLETE,
				{},
				{ u: 'http://', f: 'x' },
			);
			expect(status).toBe(400);
			expect(body.errors?.[0]?.extensions?.['code']).toBe('BAD_USER_INPUT');
			expect(text).not.toContain('http://"');
		});
	});
});
