import { describe, expect, it } from 'bun:test';
import {
	createMemoryApiKeys,
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { createSchema, createYoga } from 'graphql-yoga';
import { z } from 'zod';
import { ask, codes } from '../test/harness';
import { janusMaskError } from './errors';
import { useJanus } from './plugin';
import { janusTypeDefs } from './sdl';

type Ctx = {
	readonly janus: {
		user(): Promise<{ readonly id: string } | null>;
		session(): Promise<unknown>;
		apiKey?(): Promise<{ readonly id: string } | null>;
		principal(): Promise<never>;
	};
};

const password = 'correct horse';

const typeDefs = /* GraphQL */ `
	type Query {
		who: String
		hasSession: Boolean
		keyId: String
		email: String @fresh(maxAge: 600)
		mine: String @authenticated
	}
	type Mutation {
		mint(name: String!): String
	}
`;

async function setUp(options: { readonly apiKey?: boolean } = {}) {
	const clock = fixedClock(Date.UTC(2026, 8, 24));
	const auth = janus({
		users: {
			patient: {
				schema: z.strictObject({ email: z.email(), name: z.string() }),
				password: { login: 'email' },
			},
		},
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
		apiKeys: {
			store: createMemoryApiKeys(),
			prefix: 'sl_',
			lifetimes: ['30d'],
			maxActive: 1,
		},
	});
	const ada = await auth.patient.signUp({
		email: 'ada@example.test',
		name: 'Ada',
		password,
	});
	const proof = await auth.patient.verifyEmail.send(ada.user);
	await auth.patient.verifyEmail.confirm(proof.token);
	const current = await auth.authenticate({
		authorization: `Bearer ${ada.token}`,
	});
	if (current === null) throw new Error('expected a session');
	const key = await auth.apiKeys.create(current, {
		name: 'CI',
		lifetime: '30d',
	});
	const plugin = useJanus({ auth, clock, ...options });
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, typeDefs],
			resolvers: {
				// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
				Query: {
					who: async (_: unknown, __: unknown, ctx: Ctx) =>
						(await ctx.janus.user())?.id ?? null,
					hasSession: async (_: unknown, __: unknown, ctx: Ctx) =>
						(await ctx.janus.session()) !== null,
					keyId: async (_: unknown, __: unknown, ctx: Ctx) =>
						(await ctx.janus.apiKey?.())?.id ?? 'none',
					email: () => 'ada@example.test',
					mine: () => 'mine',
				},
				// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
				Mutation: {
					mint: async (_: unknown, { name }: { name: string }, ctx: Ctx) => {
						const principal = await ctx.janus.principal();
						return (
							await auth.apiKeys.create(principal, { name, lifetime: '30d' })
						).token;
					},
				},
			},
		}),
		plugins: [plugin],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	return { yoga, ada, key, clock };
}

describe('useJanus({ apiKey: true })', () => {
	it('puts the key principal in the context: the key user, no session, the key', async () => {
		const { yoga, ada, key } = await setUp({ apiKey: true });
		const { body } = await ask(
			yoga,
			'{ who hasSession keyId mine }',
			key.token,
		);
		expect(body.data).toEqual({
			who: ada.user.id,
			hasSession: false,
			keyId: key.apiKey.id,
			mine: 'mine',
		});
	});

	it('keeps a session a session: its session, no key', async () => {
		const { yoga, ada } = await setUp({ apiKey: true });
		const { body } = await ask(yoga, '{ who hasSession keyId }', ada.token);
		expect(body.data).toEqual({
			who: ada.user.id,
			hasSession: true,
			keyId: 'none',
		});
	});

	it('refuses a key on @fresh with STEP_UP_REQUIRED, 403, and not the resolver', async () => {
		const { yoga, key } = await setUp({ apiKey: true });
		const { status, body } = await ask(yoga, '{ email }', key.token);
		expect(status).toBe(403);
		expect(codes(body)).toEqual(['STEP_UP_REQUIRED']);
		expect(body.data).toEqual({ email: null });
	});

	it('still lets a fresh session through @fresh', async () => {
		const { yoga, ada } = await setUp({ apiKey: true });
		const { status, body } = await ask(yoga, '{ email }', ada.token);
		expect(status).toBe(200);
		expect(body.data).toEqual({ email: 'ada@example.test' });
	});

	it('answers an anonymous request UNAUTHENTICATED on @fresh', async () => {
		const { yoga } = await setUp({ apiKey: true });
		const { status, body } = await ask(yoga, '{ email }');
		expect(status).toBe(401);
		expect(codes(body)).toEqual(['UNAUTHENTICATED']);
	});

	it('carries maxActive on API_KEY_LIMIT', async () => {
		const { yoga, ada } = await setUp({ apiKey: true });
		const { status, body } = await ask(
			yoga,
			'mutation { mint(name: "second") }',
			ada.token,
		);
		expect(status).toBe(409);
		expect(codes(body)).toEqual(['API_KEY_LIMIT']);
		expect(body.errors?.[0]?.extensions?.['maxActive']).toBe(1);
	});

	it('carries field on API_KEY_INVALID', async () => {
		const { yoga, ada } = await setUp({ apiKey: true });
		const { status, body } = await ask(
			yoga,
			'mutation { mint(name: "") }',
			ada.token,
		);
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['API_KEY_INVALID']);
		expect(body.errors?.[0]?.extensions?.['field']).toBe('name');
	});
});

describe('useJanus() without apiKey', () => {
	it('treats a key as anonymous and adds nothing to the context', async () => {
		const { yoga, key } = await setUp();
		const { body } = await ask(yoga, '{ who keyId }', key.token);
		expect(body.data).toEqual({ who: null, keyId: 'none' });
	});
});
