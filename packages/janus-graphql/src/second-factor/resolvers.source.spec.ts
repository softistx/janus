import { describe, expect, it } from 'bun:test';
import { createSchema, createYoga } from 'graphql-yoga';
import { janusMaskError } from '../errors';
import { useJanus } from '../plugin';
import { janusTypeDefs } from '../sdl';
import { janusSecondFactorTypeDefs, secondFactorResolvers } from './index';
import {
	ACTIVATE,
	adaWithTotp,
	askOf,
	codeOf,
	ENROLL,
	type Instance,
	instance,
	STATUS,
} from './resolvers.fixtures';

const CONFIRM_BARE = `mutation($c: String!, $k: String!) { confirmSecondFactor(challenge: $c, code: $k) { userId } }`;

type Ctx = { request?: Request };

/** A Yoga whose resolvers and `useJanus()` take the same `auth` source. */
function serve(auth: unknown) {
	const resolvers = secondFactorResolvers({ auth: auth as never });
	return askOf(
		createYoga({
			schema: createSchema({
				typeDefs: [
					janusTypeDefs,
					janusSecondFactorTypeDefs,
					/* GraphQL */ `type Query { hello: String! } type Mutation { noop: Boolean }`,
				],
				resolvers: {
					...resolvers,
					// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
					Query: { ...resolvers.Query, hello: () => 'hi' },
				} as never,
			}),
			plugins: [
				useJanus({
					auth: auth as never,
					clock: instance().clock,
				}),
			],
			maskedErrors: { maskError: janusMaskError() },
			logging: false,
		}),
	);
}

const byHeader =
	(instances: Record<string, Instance['auth'] | null | undefined>) =>
	async (ctx: Ctx) =>
		instances[ctx.request?.headers.get('x-tenant') ?? ''];

describe('secondFactorResolvers({ auth: (ctx) => instance })', () => {
	it('serves each request from the instance the function answers', async () => {
		const a = instance();
		const b = instance();
		const ask = serve(byHeader({ a: a.auth, b: b.auth }));
		const ada = await adaWithTotp(a);

		const onA = await ask(STATUS, { cookie: ada.cookie, 'x-tenant': 'a' });
		expect(onA.body.data?.['secondFactor']).toEqual({
			enabled: true,
			recoveryCodesLeft: 10,
		});
		// A's cookie means nothing to B: its own store never saw the session.
		const onB = await ask(STATUS, { cookie: ada.cookie, 'x-tenant': 'b' });
		expect(onB.body.errors?.[0]?.extensions?.['code']).toBe('UNAUTHENTICATED');
	});

	it('runs a write on the instance of the request', async () => {
		const a = instance();
		const b = instance();
		const ask = serve(byHeader({ a: a.auth, b: b.auth }));
		const signed = await a.auth.signUp({
			email: 'ada@example.test',
			name: 'Ada',
			password: 'correct horse',
		});
		await a.auth.verifyEmail.confirm(
			(await a.auth.verifyEmail.send(signed.user)).token,
		);
		const first = await a.auth.signIn({
			email: 'ada@example.test',
			password: 'correct horse',
		});
		if (first.status !== 'signedIn') throw new Error('expected a session');
		const headers = {
			cookie: `${a.auth.cookie.name}=${first.token}`,
			'x-tenant': 'a',
		};
		const enrolled = await ask(ENROLL, headers);
		const { secret } = enrolled.body.data?.['enrollSecondFactor'] ?? {};
		const activated = await ask(ACTIVATE, headers, { c: codeOf(a, secret) });
		expect(
			activated.body.data?.['activateSecondFactor'].recoveryCodes,
		).toHaveLength(10);
	});

	it('refuses with UNAUTHENTICATED when the function answers null or undefined', async () => {
		const ask = serve(byHeader({ a: instance().auth, n: null }));
		for (const tenant of ['n', 'unknown']) {
			// A field with no `@authenticated`: the resolver itself refuses.
			const answer = await ask(
				CONFIRM_BARE,
				{ 'x-tenant': tenant },
				{ c: 'x', k: '000000' },
			);
			expect(answer.body.data).toBeNull();
			expect(answer.body.errors?.[0]?.extensions?.['code']).toBe(
				'UNAUTHENTICATED',
			);
		}
	});

	it('refuses an instance with no secondFactor surface with a TypeError on that request', async () => {
		const bare = { authenticate: async () => null, cookie: {} };
		const resolvers = secondFactorResolvers({
			auth: (async () => bare) as never,
		});
		const query = resolvers.Query.secondFactor as (
			...args: unknown[]
		) => Promise<unknown>;
		await expect(query({}, {}, {})).rejects.toThrow(
			'secondFactorResolvers(): auth has no secondFactor surface',
		);
	});

	it('accepts a plain instance, bound once, exactly as before', async () => {
		const a = instance();
		const ask = serve(a.auth);
		const ada = await adaWithTotp(a);
		const answer = await ask(STATUS, { cookie: ada.cookie });
		expect(answer.body.data?.['secondFactor'].enabled).toBe(true);
	});
});
