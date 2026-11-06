import { describe, expect, it } from 'bun:test';
import { type Context, server, setup, users } from '../test/harness';
import { deviceOf, sendDevice } from './device';

const DAY = 24 * 60 * 60 * 1000;

const typeDefs = /* GraphQL */ `
	type Query {
		me: String @authenticated
	}
	type Mutation {
		signIn: String
	}
`;

const resolvers = {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Query: {
		me: async (_: unknown, __: unknown, ctx: Context) =>
			(await ctx.janus.user())?.id ?? null,
	},
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Mutation: {
		signIn: async (_: unknown, __: unknown, ctx: Context) => {
			const known = deviceOf(ctx.request);
			sendDevice(ctx.request, 'd1.fresh');
			return known ?? 'new';
		},
	},
};

async function post(
	yoga: ReturnType<typeof server>,
	query: string,
	headers: Record<string, string> = {},
) {
	return yoga.fetch('http://yoga.test/graphql', {
		method: 'POST',
		headers: { 'content-type': 'application/json', ...headers },
		body: JSON.stringify({ query }),
	});
}

describe('sendDevice() in a mutation', () => {
	it('sets the device cookie on the response, reading the one sent', async () => {
		const yoga = server(setup(), typeDefs, resolvers);
		const first = await post(yoga, 'mutation { signIn }');
		expect(await first.json()).toEqual({ data: { signIn: 'new' } });
		expect(first.headers.getSetCookie()).toEqual([
			'janus-device=d1.fresh; Max-Age=34560000; Path=/; HttpOnly; Secure; SameSite=Lax',
		]);

		const again = await post(yoga, 'mutation { signIn }', {
			cookie: 'janus-device=d1.old',
		});
		expect(await again.json()).toEqual({ data: { signIn: 'd1.old' } });
	});

	it('sits beside a renewed session cookie', async () => {
		const context = setup();
		const { auth, clock } = context;
		const { ada } = await users(context);
		clock.advance(DAY + 1);

		// The mutation sends the device cookie and reads the session, which
		// renews it: the response carries both.
		const both = {
			...resolvers,
			// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
			Mutation: {
				signIn: async (_: unknown, __: unknown, ctx: Context) => {
					sendDevice(ctx.request, 'd1.fresh');
					return (await ctx.janus.user())?.id ?? null;
				},
			},
		};
		const served = server(context, typeDefs, both);
		const renewed = await post(served, 'mutation { signIn }', {
			cookie: `${auth.cookie.name}=${ada.token}`,
		});
		const cookies = renewed.headers.getSetCookie();
		expect(cookies).toHaveLength(2);
		expect(cookies.some((c) => c.startsWith('janus-device='))).toBe(true);
		expect(cookies.some((c) => c.startsWith(`${auth.cookie.name}=`))).toBe(
			true,
		);
	});
});
