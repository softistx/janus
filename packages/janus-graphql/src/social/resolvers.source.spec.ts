import { describe, expect, it } from 'bun:test';
import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import { janusSocialTypeDefs, type SocialAuth, socialResolvers } from './index';
import { ada, COMPLETE, fakeGoogle, START } from './resolvers.fixtures';

const clock = fixedClock(Date.UTC(2026, 10, 4));

/** One issuer: its own stores and its own fake Google. */
function tenant() {
	const google = fakeGoogle();
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		social: {
			providers: { google: google.provider },
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
		},
	});
	return { auth, google };
}

type AuthOf = (ctx: { request?: Request }) => unknown;

/** A Yoga whose resolvers take `auth` as given, and `useJanus` the same. */
function serve(auth: unknown) {
	const resolvers = socialResolvers({ auth: auth as never });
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
		plugins: [
			useJanus({
				auth: ((ctx: { request?: Request }) => (auth as AuthOf)(ctx)) as never,
				clock,
			}),
		],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	return async (
		query: string,
		headers: Record<string, string>,
		variables?: Record<string, unknown>,
	) => {
		const response = await yoga.fetch('http://yoga.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query, variables }),
		});
		return (await response.json()) as {
			// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
			data?: Record<string, any> | null;
			errors?: { message: string; extensions?: Record<string, unknown> }[];
		};
	};
}

const byHeader =
	(instances: Record<string, SocialAuth | null | undefined>) =>
	async (ctx: { request?: Request }) =>
		instances[ctx.request?.headers.get('x-tenant') ?? ''];

describe('socialResolvers({ auth: (ctx) => instance })', () => {
	it('serves each request from the instance the function answers, with its own providers', async () => {
		const a = tenant();
		const b = tenant();
		const ask = serve(byHeader({ a: a.auth as never, b: b.auth as never }));

		const onA = await ask(START, { 'x-tenant': 'a' }, { p: 'google' });
		const onB = await ask(START, { 'x-tenant': 'b' }, { p: 'google' });
		expect(onA.data?.['socialSignInStart'].url).toStartWith(
			'https://google.test/authorize?state=',
		);
		expect(onB.data?.['socialSignInStart'].url).toStartWith(
			'https://google.test/authorize?state=',
		);

		// A flow started on A completes on A (A's Google knows the code)...
		a.google.answers.set('c1', ada);
		const stateA = new URL(
			onA.data?.['socialSignInStart'].url,
		).searchParams.get('state');
		const done = await ask(
			COMPLETE,
			{ 'x-tenant': 'a' },
			{
				u: `https://app.test/cb?code=c1&state=${stateA}`,
				f: onA.data?.['socialSignInStart'].flow,
			},
		);
		expect(done.data?.['socialSignInComplete']).toMatchObject({
			__typename: 'SocialSignedIn',
			created: true,
			user: { email: 'ada@example.test' },
		});

		// ...and cannot complete on B: the flow lives in A's store.
		b.google.answers.set('c1', ada);
		const crossed = await ask(
			COMPLETE,
			{ 'x-tenant': 'b' },
			{
				u: `https://app.test/cb?code=c1&state=${stateA}`,
				f: onA.data?.['socialSignInStart'].flow,
			},
		);
		expect(crossed.data).toBeNull();
		expect(crossed.errors?.[0]?.extensions?.['code']).toBe('FLOW_EXPIRED');
	});

	it('refuses socialSignInStart with UNAUTHENTICATED when the function answers null or undefined', async () => {
		const ask = serve(byHeader({ a: tenant().auth as never, n: null }));
		for (const tenantId of ['n', 'unknown']) {
			const started = await ask(
				START,
				{ 'x-tenant': tenantId },
				{ p: 'google' },
			);
			expect(started.data).toBeNull();
			expect(started.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
		}
	});

	it('refuses with UNAUTHENTICATED an instance with no social surface', async () => {
		const plain = janus({
			user: z.strictObject({ email: z.email(), name: z.string() }),
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher: scryptHasher({ cost: 10 }),
			clock,
		});
		const ask = serve(byHeader({ p: plain as never }));
		const started = await ask(START, { 'x-tenant': 'p' }, { p: 'google' });
		expect(started.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
	});

	it('accepts a plain instance, bound once, exactly as before', async () => {
		const a = tenant();
		const ask = serve(a.auth);
		const started = await ask(START, {}, { p: 'google' });
		expect(started.data?.['socialSignInStart'].flow.length).toBeGreaterThan(20);
	});
});
