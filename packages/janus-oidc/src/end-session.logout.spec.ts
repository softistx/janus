import { describe, expect, test } from 'bun:test';
import { clientId, issuer } from '../test/flow';
import {
	back,
	fallback,
	ready,
	signTwoAudiences,
} from './end-session.fixtures';
import { signIdToken } from './id-token/sign';

describe('end-session: the logout', () => {
	test('a valid hint ends the session and redirects with state', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(
				env.url({
					id_token_hint: env.idToken,
					post_logout_redirect_uri: back,
					state: 's 1',
				}),
			),
		);
		expect(res.status).toBe(302);
		expect(res.headers.get('cache-control')).toBe('no-store');
		expect(res.headers.get('pragma')).toBe('no-cache');
		expect(res.headers.get('location')).toBe(`${back}?state=s+1`);
		expect(env.ended).toHaveLength(1);
		expect(env.ended[0]).toMatchObject({
			issuer,
			subject: env.user.id,
			clientId,
		});
		expect(env.confirmed).toHaveLength(0);
	});

	test('without a redirect URI it goes to the default page', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.url({ id_token_hint: env.idToken })),
		);
		expect(res.headers.get('location')).toBe(fallback);
	});

	test('the default page gets no state of its own', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.url({ id_token_hint: env.idToken, state: 'abc' })),
		);
		expect(res.headers.get('location')).toBe(fallback);
	});

	test('an expired hint is accepted', async () => {
		const env = await ready();
		const key = await env.keys.findCurrentKey(new Date());
		if (key === null) throw new Error('no key');
		const old = new Date(Date.now() - 86_400_000);
		const hint = await signIdToken(key, {
			iss: issuer,
			sub: env.user.id,
			aud: clientId,
			iat: new Date(old.getTime() - 3_600_000),
			exp: old,
			extra: {},
		});
		const res = await env.end(
			new Request(
				env.url({ id_token_hint: hint, post_logout_redirect_uri: back }),
			),
		);
		expect(res.status).toBe(302);
		expect(env.ended).toHaveLength(1);
	});

	test('client_id alone, with a hint of that audience', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(
				env.url({
					id_token_hint: env.idToken,
					client_id: clientId,
					post_logout_redirect_uri: back,
				}),
			),
		);
		expect(res.status).toBe(302);
	});

	test('a hint for another audience than client_id goes to confirm', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.url({ id_token_hint: env.idToken, client_id: 'other' })),
		);
		expect(res.status).toBe(200);
		expect(env.ended).toHaveLength(0);
		expect(env.confirmed[0]?.reason).toBe('invalidHint');
	});

	test('a missing hint goes to confirm with the target and hints', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(
				env.url({
					client_id: clientId,
					post_logout_redirect_uri: back,
					logout_hint: 'ada@example.test',
					ui_locales: 'fr',
				}),
			),
		);
		expect(res.status).toBe(200);
		expect(env.ended).toHaveLength(0);
		expect(env.confirmed[0]).toMatchObject({
			reason: 'missingHint',
			subject: null,
			clientId,
			redirectTo: back,
			logoutHint: 'ada@example.test',
			uiLocales: 'fr',
		});
	});

	test('a forged hint goes to confirm as invalidHint', async () => {
		const env = await ready();
		const forged = `${env.idToken.slice(0, -4)}AAAA`;
		const res = await env.end(new Request(env.url({ id_token_hint: forged })));
		expect(res.status).toBe(200);
		expect(env.confirmed[0]?.reason).toBe('invalidHint');
		expect(env.ended).toHaveLength(0);
	});

	test('a session of another user goes to confirm', async () => {
		const env = await ready('otherUser');
		const res = await env.end(
			new Request(env.url({ id_token_hint: env.idToken })),
		);
		expect(res.status).toBe(200);
		expect(env.ended).toHaveLength(1);
		expect(env.confirmed[0]).toMatchObject({
			reason: 'otherUser',
			subject: env.user.id,
		});
	});

	test('POST reads a form body', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.provider.urls.endSession ?? '', {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: new URLSearchParams({
					id_token_hint: env.idToken,
					post_logout_redirect_uri: back,
				}),
			}),
		);
		expect(res.status).toBe(302);
		const json = await env.end(
			new Request(env.provider.urls.endSession ?? '', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{}',
			}),
		);
		expect(json.status).toBe(400);
	});

	test('other methods are 405', async () => {
		const env = await ready();
		const res = await env.end(
			new Request(env.provider.urls.endSession ?? '', { method: 'DELETE' }),
		);
		expect(res.status).toBe(405);
	});

	test('several audiences and no client_id: confirm as ambiguousClient', async () => {
		const env = await ready();
		const key = await env.keys.findCurrentKey(new Date());
		if (key === null) throw new Error('no key');
		const two = await signTwoAudiences(key, env.user.id);
		const res = await env.end(new Request(env.url({ id_token_hint: two })));
		expect(res.status).toBe(200);
		expect(env.ended).toHaveLength(0);
		expect(env.confirmed[0]).toMatchObject({
			reason: 'ambiguousClient',
			clientId: null,
		});
		// naming one of them settles it
		const named = await env.end(
			new Request(env.url({ id_token_hint: two, client_id: clientId })),
		);
		expect(named.status).toBe(302);
	});
});
