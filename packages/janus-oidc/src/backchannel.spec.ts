import { describe, expect, test } from 'bun:test';
import {
	createMemorySigningKeys,
	NoSigningKeyError,
} from '@softistx/janus-oauth';
import { decodeProtectedHeader, jwtVerify } from 'jose';
import { clientId, issuer, localJwks, rawOptions, setup } from '../test/flow';
import { BACKCHANNEL_LOGOUT_EVENT } from './backchannel/token';
import { createOidcProvider } from './create';
import type { OidcProviderOptions } from './types';

const uri = 'https://client.example.test/backchannel';

interface Sent {
	readonly url: string;
	readonly init: RequestInit;
	readonly token: string;
}

/** A transport that records each POST and answers the statuses given, then the last one again. */
function transport(...statuses: (number | Error)[]) {
	const sent: Sent[] = [];
	const fetch = async (url: string, init: RequestInit) => {
		const body = new URLSearchParams(String(init.body));
		sent.push({ url, init, token: body.get('logout_token') ?? '' });
		const next = statuses[Math.min(sent.length, statuses.length) - 1] ?? 200;
		if (next instanceof Error) throw next;
		return new Response(null, { status: next });
	};
	return { sent, fetch };
}

async function ready(
	statuses: (number | Error)[],
	client: Record<string, unknown> = { backchannelLogoutUri: uri },
	options: Partial<NonNullable<OidcProviderOptions['backchannelLogout']>> = {},
) {
	const t = transport(...statuses);
	const env = await setup({
		backchannelLogout: { fetch: t.fetch, retryDelay: 1, ...options },
	});
	await env.store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: ['https://client.example.test/callback'],
		source: 'registered',
		createdAt: new Date(),
		expiresAt: null,
		...client,
	});
	return { ...env, ...t };
}

describe('backchannelLogout: the logout token', () => {
	test('is a logout+jwt signed by the issuer with the claims of §2.4 and no nonce', async () => {
		const env = await ready([200]);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			sid: 'sid-1',
			clientIds: [clientId],
		});
		expect(result).toEqual({
			clientId,
			outcome: 'delivered',
			attempts: 1,
			status: 200,
		});
		const [sent] = env.sent;
		expect(sent?.url).toBe(uri);
		expect(decodeProtectedHeader(sent?.token ?? '').typ).toBe('logout+jwt');
		const { payload } = await jwtVerify(
			sent?.token ?? '',
			await localJwks(env.oauth),
			{ issuer, audience: clientId, typ: 'logout+jwt' },
		);
		expect(payload.sub).toBe(env.user.id);
		expect(payload['sid']).toBe('sid-1');
		expect(payload['events']).toEqual({ [BACKCHANNEL_LOGOUT_EVENT]: {} });
		expect(payload['nonce']).toBeUndefined();
		expect(payload.jti).toBeString();
		const now = Math.floor(Date.now() / 1000);
		expect(payload.iat).toBeGreaterThan(now - 5);
		expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(120);
	});

	test('posts a form with no redirect following, and a different jti each time', async () => {
		const env = await ready([200]);
		const request = { subject: env.user.id, clientIds: [clientId] };
		await env.oidc.backchannelLogout(env.oauth, request);
		await env.oidc.backchannelLogout(env.oauth, request);
		const [first, second] = env.sent;
		expect(first?.init.method).toBe('POST');
		expect(first?.init.redirect).toBe('manual');
		expect(new Headers(first?.init.headers).get('content-type')).toBe(
			'application/x-www-form-urlencoded',
		);
		const jti = async (token?: string) =>
			(await jwtVerify(token ?? '', await localJwks(env.oauth))).payload.jti;
		expect(await jti(first?.token)).not.toBe(await jti(second?.token));
	});

	test('omits sid when none is given, and honours tokenLifetime', async () => {
		const env = await ready([200], undefined, { tokenLifetime: '30s' });
		await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		const { payload } = await jwtVerify(
			env.sent[0]?.token ?? '',
			await localJwks(env.oauth),
		);
		expect(payload['sid']).toBeUndefined();
		expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(30);
	});
});

describe('backchannelLogout: a stored URI that registration never saw', () => {
	test('is never POSTed to when it is not https:', async () => {
		const env = await ready([200], {
			backchannelLogoutUri: 'http://client.example.test/logout',
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({ outcome: 'failed', attempts: 0 });
		expect(env.sent).toHaveLength(0);
	});
});

describe('backchannelLogout: which clients', () => {
	test('skips a client with no URI, an unknown one, and one that needs a sid', async () => {
		const env = await ready([200], {
			backchannelLogoutUri: uri,
			backchannelLogoutSessionRequired: true,
		});
		await env.store.upsertClient({
			id: 'plain',
			name: 'Plain',
			redirectUris: ['https://plain.example.test/cb'],
			source: 'registered',
			createdAt: new Date(),
			expiresAt: null,
		});
		const results = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId, 'plain', 'ghost', 'plain'],
		});
		expect(results).toEqual([
			{ clientId, outcome: 'skipped', reason: 'sidRequired', attempts: 0 },
			{ clientId: 'plain', outcome: 'skipped', reason: 'noUri', attempts: 0 },
			{
				clientId: 'ghost',
				outcome: 'skipped',
				reason: 'unknownClient',
				attempts: 0,
			},
		]);
		expect(env.sent).toHaveLength(0);
	});

	test('sends a client that needs a sid one when the application has it', async () => {
		const env = await ready([200], {
			backchannelLogoutUri: uri,
			backchannelLogoutSessionRequired: true,
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			sid: 'sid-9',
			clientIds: [clientId],
		});
		expect(result?.outcome).toBe('delivered');
	});

	test('a failing client does not stop the others', async () => {
		const sent: string[] = [];
		const env = await ready([200], undefined, {
			retries: 0,
			fetch: async (url) => {
				sent.push(url);
				return new Response(null, { status: url === uri ? 500 : 204 });
			},
		});
		await env.store.upsertClient({
			id: 'second',
			name: 'Second',
			redirectUris: ['https://second.example.test/cb'],
			source: 'registered',
			createdAt: new Date(),
			expiresAt: null,
			backchannelLogoutUri: 'https://second.example.test/bc',
		});
		const results = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId, 'second'],
		});
		expect(results.map((r) => [r.clientId, r.outcome])).toEqual([
			[clientId, 'failed'],
			['second', 'delivered'],
		]);
		expect(sent).toHaveLength(2);
	});
});

describe('backchannelLogout: delivery', () => {
	test('retries a 5xx and a network error, then succeeds', async () => {
		const env = await ready([503, new Error('connection reset'), 200]);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toEqual({
			clientId,
			outcome: 'delivered',
			attempts: 3,
			status: 200,
		});
	});

	test('gives up after the retries and reports the last status', async () => {
		const env = await ready([500]);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(env.sent).toHaveLength(3);
		expect(result).toMatchObject({
			outcome: 'failed',
			attempts: 3,
			status: 500,
			error: 'the client answered 500',
		});
	});

	test('does not retry a 4xx: the client refused the token', async () => {
		const env = await ready([400]);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(env.sent).toHaveLength(1);
		expect(result).toMatchObject({
			outcome: 'failed',
			attempts: 1,
			status: 400,
		});
	});

	test('retries a 429, and a redirect answer is not a success', async () => {
		const env = await ready([429, 302], undefined, { retries: 1 });
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({
			outcome: 'failed',
			attempts: 2,
			status: 302,
		});
	});

	test('reports a failure of the transport and never throws', async () => {
		const env = await ready([new Error('connection refused')], undefined, {
			retries: 0,
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toEqual({
			clientId,
			outcome: 'failed',
			attempts: 1,
			error: 'connection refused',
		});
	});

	test('times out an attempt that never answers', async () => {
		const env = await ready([200], undefined, {
			retries: 0,
			timeout: 20,
			fetch: (_url, init) =>
				new Promise((_resolve, reject) => {
					init.signal?.addEventListener('abort', () =>
						reject(init.signal?.reason),
					);
				}),
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({
			outcome: 'failed',
			error: 'no answer within 20 ms',
		});
	});
});

describe('backchannelLogout: wiring and requests', () => {
	test('is a TypeError without the option, or without a tokenResponse for the issuer', async () => {
		const plain = await setup();
		await expect(
			plain.oidc.backchannelLogout(plain.oauth, {
				subject: 'u',
				clientIds: [],
			}),
		).rejects.toThrow('needs the backchannelLogout option');
		const other = createOidcProvider(rawOptions({ backchannelLogout: {} }));
		await expect(
			other.backchannelLogout(plain.oauth, { subject: 'u', clientIds: [] }),
		).rejects.toThrow('no tokenResponse hook was made');
	});

	test('refuses wrong options at wiring time', () => {
		for (const backchannelLogout of [
			{ retries: -1 },
			{ retries: 6 },
			{ retries: 1.5 },
			{ timeout: 'soon' as never },
			{ fetch: 'no' as never },
		]) {
			expect(() =>
				createOidcProvider(rawOptions({ backchannelLogout })),
			).toThrow(TypeError);
		}
	});

	test('refuses a request with no subject or a bad client list', async () => {
		const env = await ready([200]);
		const call = (request: object) =>
			env.oidc.backchannelLogout(env.oauth, request as never);
		await expect(call({ subject: '', clientIds: [] })).rejects.toThrow(
			'subject',
		);
		await expect(
			call({ subject: 'u', sid: '', clientIds: [] }),
		).rejects.toThrow('sid');
		await expect(call({ subject: 'u', clientIds: 'client-1' })).rejects.toThrow(
			'clientIds',
		);
	});

	test('rejects when the issuer has no current signing key', async () => {
		const env = await ready([200]);
		const oidc = createOidcProvider(
			rawOptions({ backchannelLogout: { fetch: env.fetch } }),
		);
		oidc.tokenResponse({ issuer, keys: createMemorySigningKeys() });
		await expect(
			oidc.backchannelLogout(env.oauth, {
				subject: env.user.id,
				clientIds: [clientId],
			}),
		).rejects.toBeInstanceOf(NoSigningKeyError);
		expect(env.sent).toHaveLength(0);
	});
});
