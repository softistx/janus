import { describe, expect, it } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	type SocialProvider,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import { janusSocialTypeDefs, socialResolvers } from './index';
import { ada, COMPLETE, START } from './resolvers.fixtures';

const clock = fixedClock(Date.UTC(2026, 10, 4));

/**
 * Stands in for `oidcConnections({ redirectUri: fn })`: `bind` is its
 * `connections.callback(id, params)` (a copy held beside the object), and a
 * provider refuses a callback not bound to its own connection, as the
 * function form does.
 */
function rig() {
	const bound = new WeakMap<URLSearchParams, string>();
	const bind = (id: string, callback: URLSearchParams) => {
		const copy = new URLSearchParams(callback);
		bound.set(copy, id);
		return copy;
	};
	const providerOf = (name: string): SocialProvider => ({
		async authorizationUrl({ state }) {
			return new URL(`https://${name}.test/authorize?state=${state}`);
		},
		async exchange({ callback }) {
			if (bound.get(callback) !== name) throw new Error('refused');
			return ada;
		},
	});
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		social: {
			resolveProvider: async (name: string) =>
				name === 'acme' || name === 'globex' ? providerOf(name) : null,
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
		},
	});
	const serve = (
		options: Partial<Parameters<typeof socialResolvers>[0]> = {},
	) => {
		const resolvers = socialResolvers({ auth: auth as never, ...options });
		const yoga = createYoga({
			schema: createSchema({
				typeDefs: [
					janusTypeDefs,
					janusSocialTypeDefs,
					/* GraphQL */ `
						type Query { hello: String! }
						type Mutation { noop: Boolean }
						extend type SocialSignedIn { user: Viewer! }
						type Viewer { email: String! }
					`,
				],
				resolvers: {
					...resolvers,
					// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
					SocialSignedIn: { user: (r: { user: unknown }) => r.user },
				} as never,
			}),
			plugins: [useJanus({ auth: auth as never, clock })],
			maskedErrors: { maskError: janusMaskError() },
			logging: false,
		});
		return async (
			query: string,
			variables: Record<string, unknown>,
			headers: Record<string, string> = {},
		) =>
			(await (
				await yoga.fetch('http://yoga.test/graphql', {
					method: 'POST',
					headers: { 'content-type': 'application/json', ...headers },
					body: JSON.stringify({ query, variables }),
				})
			).json()) as {
				// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
				data?: Record<string, any> | null;
				errors?: { extensions?: Record<string, unknown> }[];
			};
	};
	return { bind, serve };
}

type Ask = ReturnType<ReturnType<typeof rig>['serve']>;

/** A flow started on `acme`, and the callback the visitor comes back with. */
async function begun(ask: Ask) {
	const start = (await ask(START, { p: 'acme' })).data?.['socialSignInStart'];
	const state = new URL(start.url).searchParams.get('state');
	return {
		f: start.flow as string,
		u: `https://app.test/sso/acme/callback?code=c1&state=${state}`,
	};
}

describe('socialResolvers({ bindCallback })', () => {
	it('refuses a function-form connection without it (the default, unchanged)', async () => {
		const ask = rig().serve();
		const out = await ask(COMPLETE, await begun(ask));
		expect(out.data).toBeNull();
		expect(out.errors?.[0]?.extensions?.['code']).toBe('PROVIDER_ERROR');
	});

	it('completes the sign-in of the connection the hook binds', async () => {
		const r = rig();
		// The route's way: the connection id is the callback route the BFF received.
		const ask = r.serve({
			bindCallback: (callback, { ctx }) =>
				r.bind(ctx.request?.headers.get('x-connection') ?? '', callback),
		});
		const out = await ask(COMPLETE, await begun(ask), {
			'x-connection': 'acme',
		});
		expect(out.data?.['socialSignInComplete']).toMatchObject({
			__typename: 'SocialSignedIn',
			created: true,
			user: { email: 'ada@example.test' },
		});
	});

	it("refuses connection globex's callback on acme's flow", async () => {
		const r = rig();
		const ask = r.serve({
			bindCallback: (callback, { ctx }) =>
				r.bind(ctx.request?.headers.get('x-connection') ?? '', callback),
		});
		const out = await ask(COMPLETE, await begun(ask), {
			'x-connection': 'globex',
		});
		expect(out.data).toBeNull();
		expect(out.errors?.[0]?.extensions?.['code']).toBe('PROVIDER_ERROR');
	});

	it('hands an async hook the flow and the callback URL', async () => {
		const r = rig();
		let seen: { callbackUrl: string; flow: string } | undefined;
		const ask = r.serve({
			bindCallback: async (callback, { args }) => {
				seen = args;
				return r.bind('acme', callback);
			},
		});
		const input = await begun(ask);
		const out = await ask(COMPLETE, input);
		expect(out.data?.['socialSignInComplete'].__typename).toBe(
			'SocialSignedIn',
		);
		expect(seen).toEqual({ callbackUrl: input.u, flow: input.f });
	});
});
