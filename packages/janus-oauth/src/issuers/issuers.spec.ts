import { describe, expect, it } from 'bun:test';
import {
	ada,
	bearer,
	codeOf,
	query,
	redirectUri,
	refused,
	resource,
	tokenRequest,
} from '../../test/flow';
import { at, hosts, wire } from './issuers.fixtures';

describe('createOAuthIssuers: isolation', () => {
	it('keeps two issuers apart: a code, a token and a client of A are refused on B', async () => {
		const env = wire();
		const a = await env.issuers.serverFor(at(hosts.a));
		const b = await env.issuers.serverFor(at(hosts.b));
		expect(a?.issuer).toBe('https://a.example.test');
		expect(b?.issuer).toBe('https://b.example.test');
		if (a === null || b === null) throw new Error('unreachable');

		const user = await env.auth.create(ada);
		const { requestId } = await a.authorize(query());
		const code = codeOf((await a.approve(user, requestId)).redirectTo);
		// the code is B's no more than the pending request was
		expect(await b.request(requestId)).toBeNull();
		expect(await refused(b.exchange(tokenRequest(code)))).toMatchObject({
			code: 'invalid_grant',
		});
		const token = await a.exchange(tokenRequest(code));
		const principal = (server: typeof a) =>
			server.authenticate(bearer(token.access_token), { resource });
		expect(await principal(a)).not.toBeNull();
		expect(await principal(b)).toBeNull();
		// nor is A's refresh token B's
		expect(
			await refused(
				b.exchange({
					grant_type: 'refresh_token',
					refresh_token: token.refresh_token,
					client_id: 'client-1',
					resource,
				}),
			),
		).toMatchObject({ code: 'invalid_grant' });

		// a client known to A only is unknown to B
		await env.stores.get('https://a.example.test')?.upsertClient({
			id: 'only-a',
			name: 'A only',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: env.clock.now(),
			expiresAt: null,
		});
		expect(await a.authorize(query({ client_id: 'only-a' }))).toBeDefined();
		expect(
			await refused(b.authorize(query({ client_id: 'only-a' }))),
		).toMatchObject({ message: 'unknown client' });
	});

	it('answers each issuer its own metadata through handle', async () => {
		const env = wire();
		for (const host of Object.values(hosts)) {
			const response = await env.issuers.handle(
				at(host, '/.well-known/oauth-authorization-server'),
			);
			expect(response.status).toBe(200);
			expect(((await response.json()) as { issuer: string }).issuer).toBe(
				`https://${host}`,
			);
		}
	});

	it('answers 404 for no issuer and for a path no route serves', async () => {
		const env = wire();
		expect((await env.issuers.handle(at('c.example.test'))).status).toBe(404);
		expect(await env.issuers.serverFor(at('c.example.test'))).toBeNull();
		expect((await env.issuers.handle(at(hosts.a, '/nope'))).status).toBe(404);
		expect(env.built).toEqual(['https://a.example.test@1']);
	});
});
