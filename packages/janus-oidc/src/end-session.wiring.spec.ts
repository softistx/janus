import { describe, expect, test } from 'bun:test';
import { clientId, issuer, rawOptions, setup } from '../test/flow';
import { createOidcProvider } from './create';
import { hooks, ready } from './end-session.fixtures';
import { signIdToken } from './id-token/sign';
import { at, issuerOf, wire } from './issuers.fixtures';

describe('end-session: discovery and wiring', () => {
	test('discovery advertises end_session_endpoint only when enabled', async () => {
		const on = await ready();
		const doc = (await (
			await on.provider.discovery(new Request(on.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(doc['end_session_endpoint']).toBe(`${issuer}/end-session`);
		const off = await setup();
		const none = (await (
			await off.provider.discovery(new Request(off.provider.urls.discovery))
		).json()) as Record<string, unknown>;
		expect(none['end_session_endpoint']).toBeUndefined();
		expect(off.provider.endSession).toBeUndefined();
		expect(off.provider.routes.map((r) => r.path)).not.toContain(
			'/end-session',
		);
	});

	test('routes serve GET and POST at the endpoint path', async () => {
		const env = await ready();
		const methods = env.provider.routes
			.filter((r) => r.path === '/end-session')
			.map((r) => r.method);
		expect(methods.sort()).toEqual(['GET', 'POST']);
	});

	test('a wiring mistake is a TypeError', () => {
		const h = hooks().options;
		const bad = (over: object) => () =>
			createOidcProvider(rawOptions(over as never));
		expect(bad({ endSession: { ...h, endSession: 'x' } })).toThrow(TypeError);
		expect(bad({ endSession: { ...h, confirm: undefined } })).toThrow(
			TypeError,
		);
		expect(bad({ endSession: { ...h, defaultRedirect: 'ftp://x' } })).toThrow(
			TypeError,
		);
		expect(bad({ endSession: { ...h, defaultRedirect: 3 } })).toThrow(
			TypeError,
		);
		expect(bad({ paths: { endSession: '/out' } })).toThrow(
			'createOidcProvider: paths.endSession needs the endSession option',
		);
	});
});

describe('end-session: several issuers', () => {
	async function issuersEnv() {
		const h = hooks();
		const env = await wire({ endSession: h.options });
		const hintOf = async (keysOf: 'a' | 'b', issuedBy: 'a' | 'b') => {
			const key = await env.tenants[keysOf].keys.findCurrentKey(new Date());
			if (key === null) throw new Error('no key');
			return signIdToken(key, {
				iss: issuerOf(issuedBy),
				sub: 'user-1',
				aud: clientId,
				iat: new Date(),
				exp: new Date(Date.now() + 60_000),
				extra: {},
			});
		};
		return { ...env, ...h, hintOf };
	}
	const logoutAt = (name: 'a' | 'b', hint: string) =>
		at(name, `/end-session?${new URLSearchParams({ id_token_hint: hint })}`);

	test('each issuer ends sessions with its own keys', async () => {
		const env = await issuersEnv();
		const res = await env.handlers.handle(
			logoutAt('a', await env.hintOf('a', 'a')),
		);
		expect(res?.status).toBe(302);
		expect(env.ended).toHaveLength(1);
		expect(env.ended[0]).toMatchObject({ issuer: issuerOf('a') });
		const other = await env.handlers.handle(
			logoutAt('b', await env.hintOf('b', 'b')),
		);
		expect(other?.status).toBe(302);
		expect(env.ended[1]).toMatchObject({ issuer: issuerOf('b') });
	});

	test("one issuer's hint is no hint for another", async () => {
		const env = await issuersEnv();
		const res = await env.handlers.handle(
			logoutAt('b', await env.hintOf('a', 'a')),
		);
		expect(res?.status).toBe(200);
		expect(env.ended).toHaveLength(0);
		expect(env.confirmed[0]).toMatchObject({
			reason: 'invalidHint',
			issuer: issuerOf('b'),
		});
	});

	test('an unknown host is not handled', async () => {
		const env = await issuersEnv();
		const res = await env.handlers.handle(
			new Request('https://nobody.example.test/end-session', {
				headers: { host: 'nobody.example.test' },
			}),
		);
		expect(res).toBeNull();
	});
});
