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
		principal(): Promise<{
			readonly via: string;
			readonly bound?: unknown;
		} | null>;
	};
};

const typeDefs = /* GraphQL */ `
	type Query {
		via: String
		boundId: String
		email: String @fresh(maxAge: 600)
	}
`;

async function setUp(apiKey: boolean | 'service') {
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
			lifetimes: ['30d', 'never'] as const,
			service: { authorize: () => true },
		},
	});
	const ada = await auth.patient.signUp({
		email: 'ada@example.test',
		name: 'Ada',
		password: 'correct horse',
	});
	const proof = await auth.patient.verifyEmail.send(ada.user);
	await auth.patient.verifyEmail.confirm(proof.token);
	const current = await auth.authenticate({
		authorization: `Bearer ${ada.token}`,
	});
	if (current === null) throw new Error('expected a session');
	const key = await auth.apiKeys.createService(current, {
		name: 'Mailer',
		owner: { type: 'account', id: 'a1' },
		scopes: ['mail:send'],
		lifetime: 'never',
	});
	const yoga = createYoga({
		schema: createSchema({
			typeDefs: [janusTypeDefs, typeDefs],
			resolvers: {
				// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
				Query: {
					via: async (_: unknown, __: unknown, ctx: Ctx) =>
						(await ctx.janus.principal())?.via ?? null,
					boundId: async (_: unknown, __: unknown, ctx: Ctx) =>
						((await ctx.janus.principal())?.bound as { id: string } | undefined)
							?.id ?? null,
					email: () => 'ada@example.test',
				},
			},
		}),
		plugins: [useJanus({ auth, clock, apiKey } as never)],
		maskedErrors: { maskError: janusMaskError() },
		logging: false,
	});
	return { yoga, key };
}

describe("useJanus({ apiKey: 'service' })", () => {
	it('puts the service key principal in the context, bound to its owner', async () => {
		const { yoga, key } = await setUp('service');
		const { body } = await ask(yoga, '{ via boundId }', key.token);
		expect(body.data).toEqual({ via: 'serviceKey', boundId: 'a1' });
	});

	it('answers a service key FORBIDDEN, reason serviceKey, on the user guards (@fresh)', async () => {
		const { yoga, key } = await setUp('service');
		const { status, body } = await ask(yoga, '{ email }', key.token);
		expect(status).toBe(403);
		expect(codes(body)).toEqual(['FORBIDDEN']);
		expect(body.errors?.[0]?.extensions?.['reason']).toBe('serviceKey');
	});

	it('leaves a service key anonymous with apiKey: true', async () => {
		const { yoga, key } = await setUp(true);
		const { body } = await ask(yoga, '{ via }', key.token);
		expect(body.data).toEqual({ via: null });
	});
});
