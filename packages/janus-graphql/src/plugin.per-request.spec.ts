import { describe, expect, it } from 'bun:test';
import { createSchema, createYoga } from 'graphql-yoga';
import { type Context, password, setup, users } from '../test/harness';
import { janusConnection } from './connection/connection';
import { useJanus } from './plugin';
import { janusTypeDefs } from './sdl';

const typeDefs = /* GraphQL */ `
	type Query {
		me: String @authenticated
		who: String
		open: String
	}
`;

const resolvers = {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Query: {
		me: async (_: unknown, __: unknown, ctx: Context) =>
			(await ctx.janus.user())?.id ?? null,
		who: async (_: unknown, __: unknown, ctx: Context) =>
			(await ctx.janus.user())?.id ?? 'anonymous',
		open: () => 'open',
	},
};

/** Two issuers, each its own `janus()` over its own stores, a patient signed up in each. */
async function issuers() {
	const a = setup();
	const b = setup();
	const ada = await users(a);
	const bob = await users(b);
	const byHost: Record<string, typeof a.auth> = {
		'a.test': a.auth,
		'b.test': b.auth,
	};
	return { a, b, ada, bob, byHost };
}

function post(
	yoga: { fetch: (url: string, init: RequestInit) => unknown },
	query: string,
	host: string,
	token?: string,
) {
	return yoga.fetch(`http://${host}/graphql`, {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
		},
		body: JSON.stringify({ query }),
	}) as Promise<Response>;
}

function served(auth: Parameters<typeof useJanus>[0]['auth']) {
	return createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, typeDefs],
			resolvers: resolvers as never,
		}),
		plugins: [useJanus({ auth } as never)],
		maskedErrors: false,
		logging: false,
	});
}

describe('useJanus({ auth: (ctx) => … })', () => {
	it('routes each request to the instance its resolver picks', async () => {
		const { a, ada, bob, byHost } = await issuers();
		const yoga = served((ctx: { request?: Request }) => {
			return byHost[new URL(ctx.request?.url ?? 'http://x').host] ?? null;
		});
		const forA = await (
			await post(yoga, '{ me }', 'a.test', ada.ada.token)
		).json();
		expect(forA.data.me).toBe(ada.ada.user.id);
		const forB = await (
			await post(yoga, '{ me }', 'b.test', bob.ada.token)
		).json();
		expect(forB.data.me).toBe(bob.ada.user.id);
		expect(a.auth).toBeDefined();
	});

	it('does not show a session of A through B', async () => {
		const { ada, byHost } = await issuers();
		const yoga = served((ctx: { request?: Request }) => {
			return byHost[new URL(ctx.request?.url ?? 'http://x').host] ?? null;
		});
		const body = await (
			await post(yoga, '{ who }', 'b.test', ada.ada.token)
		).json();
		expect(body.data.who).toBe('anonymous');
		const denied = await (
			await post(yoga, '{ me }', 'b.test', ada.ada.token)
		).json();
		expect(denied.errors[0].extensions.code).toBe('UNAUTHENTICATED');
	});

	it('accepts a promise, and is not called for a request that asks nothing', async () => {
		const { ada, byHost } = await issuers();
		let calls = 0;
		const yoga = served(async (ctx: { request?: Request }) => {
			calls++;
			return byHost[new URL(ctx.request?.url ?? 'http://x').host] ?? null;
		});
		await post(yoga, '{ open }', 'a.test');
		expect(calls).toBe(0);
		const body = await (
			await post(yoga, '{ me }', 'a.test', ada.ada.token)
		).json();
		expect(body.data.me).toBe(ada.ada.user.id);
		expect(calls).toBe(1);
	});

	it('keeps a plain instance as it was', async () => {
		const { a, ada } = await issuers();
		const yoga = served(a.tracked);
		const body = await (
			await post(yoga, '{ me }', 'any.test', ada.ada.token)
		).json();
		expect(body.data.me).toBe(ada.ada.user.id);
	});

	it('answers a TypeError naming the call when the resolver answers null', async () => {
		const { ada } = await issuers();
		const yoga = served(() => null);
		const body = await (
			await post(yoga, '{ me }', 'z.test', ada.ada.token)
		).json();
		expect(body.errors[0].message).toBe(
			'useJanus(): the auth resolver answered no janus() instance for this request — return what janus() answered, or throw to refuse the request',
		);
		const open = await (await post(yoga, '{ open }', 'z.test')).json();
		expect(open.data.open).toBe('open');
	});

	it('answers a TypeError when the resolver answers something else', async () => {
		const yoga = served((() => ({ nope: true })) as never);
		const body = await (await post(yoga, '{ me }', 'z.test', 'x')).json();
		expect(body.errors[0].message).toBe(
			'useJanus(): the auth resolver answered something that is not what janus() answered',
		);
	});

	it("answers the resolver's own rejection", async () => {
		const yoga = served(() => {
			throw new Error('unknown issuer');
		});
		const body = await (await post(yoga, '{ me }', 'z.test', 'x')).json();
		expect(body.errors[0].message).toBe('unknown issuer');
	});

	it("sends a renewed session again with the resolved instance's cookie", async () => {
		const { a, ada, byHost } = await issuers();
		const yoga = served((ctx: { request?: Request }) => {
			return byHost[new URL(ctx.request?.url ?? 'http://x').host] ?? null;
		});
		a.clock.advance(24 * 60 * 60 * 1000 + 1);
		const response = await yoga.fetch('http://a.test/graphql', {
			method: 'POST',
			headers: {
				'content-type': 'application/json',
				cookie: `${a.auth.cookie.name}=${ada.ada.token}`,
			},
			body: JSON.stringify({ query: '{ me }' }),
		});
		expect((await response.json()).data.me).toBe(ada.ada.user.id);
		const sent = response.headers.getSetCookie();
		expect(sent).toHaveLength(1);
		expect(sent[0]?.startsWith(`${a.auth.cookie.name}=${ada.ada.token}`)).toBe(
			true,
		);
	});

	it('refuses a types list that names nothing at start-up, and checks directives against it', () => {
		const { auth } = setup();
		const build = (types: string[]) =>
			createYoga({
				schema: createSchema({
					typeDefs: [
						janusTypeDefs,
						'type Query { a: Int @authenticated(type: ["ghost"]) }',
					],
				}),
				plugins: [useJanus({ auth: () => auth, types } as never)],
				logging: false,
			});
		expect(() => build(['patient'])).toThrow(/ghost/);
		expect(() => build(['patient', 'ghost'])).not.toThrow();
	});

	it('refuses a resolver at start-up only when it is not a function or a janus() instance', () => {
		expect(() => useJanus({ auth: 'nope' as never })).toThrow(
			new TypeError(
				'useJanus(): auth is not what janus() answered — pass { auth }',
			),
		);
	});
});

describe('janusConnection({ auth: (ctx) => … })', () => {
	it('picks the instance per connection, in onConnect and in context', async () => {
		const { ada, bob, byHost } = await issuers();
		const connection = janusConnection({
			auth: (ctx) => {
				const request = (ctx.extra as { request: { headers: Headers } })
					.request;
				return byHost[request.headers.get('host') ?? ''] ?? null;
			},
		});
		const connect = (host: string, token: string) => {
			const extra = { request: { headers: new Headers({ host }) } };
			return {
				extra,
				ctx: {
					extra,
					connectionParams: { authorization: `Bearer ${token}` },
				},
			};
		};
		const okA = connect('a.test', ada.ada.token);
		expect(await connection.onConnect(okA.ctx)).toBe(true);
		expect(
			await connection
				.context(okA.ctx)
				.janus.user()
				.then((u) => u?.id),
		).toBe(ada.ada.user.id);
		const okB = connect('b.test', bob.ada.token);
		expect(await connection.onConnect(okB.ctx)).toBe(true);
		const cross = connect('b.test', ada.ada.token);
		expect(await connection.onConnect(cross.ctx)).toBe(false);
		expect(password).toBeDefined();
	});

	it('rejects with a TypeError when the resolver answers null', async () => {
		const connection = janusConnection({ auth: () => null });
		const extra = { request: new Headers() };
		await expect(
			connection.onConnect({
				extra,
				connectionParams: { authorization: 'Bearer x' },
			}),
		).rejects.toThrow(
			new TypeError(
				'janusConnection(): the auth resolver answered no janus() instance for this connection — return what janus() answered, or throw to refuse it',
			),
		);
	});
});
