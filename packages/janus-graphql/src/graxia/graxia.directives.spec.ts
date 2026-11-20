import { describe, expect, it } from 'bun:test';
import { version } from 'graphql';
import { setup, users } from '../../test/harness';
import { janusTypeDefs } from '../sdl';

// graxia needs graphql 17: the floors job runs these specs on graphql 16.9.0, where they are skipped.
const supported = !version.startsWith('16.');
const { createGraxia, createSchema } = supported
	? await import('@softistx/graxia')
	: ({} as typeof import('@softistx/graxia'));
const { guardGraxiaSchema, janusGraxia } = supported
	? await import('./index')
	: ({} as typeof import('./index'));

const typeDefs = /* GraphQL */ `
	type Query {
		secret: String @fresh(maxAge: 600)
		ward(id: ID!): String @permission(name: "enter", type: "ward")
	}
`;

const resolvers = {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Query: {
		secret: () => 'secret',
		ward: (_: unknown, { id }: { id: string }) => `ward ${id}`,
	},
};

async function app() {
	const context = setup();
	const { ada, grace } = await users(context);
	await context.access.grant({ type: 'ward', id: 'w1' }, 'visitors', ada.user);
	const options = {
		auth: context.tracked,
		access: context.access,
		clock: context.clock,
	};
	const graxia = createGraxia({
		schema: guardGraxiaSchema(
			createSchema()({
				typeDefs: [janusTypeDefs, typeDefs],
				resolvers: resolvers as never,
			}),
			options,
		),
		plugins: [janusGraxia(options)],
		onUnexpected: false,
	});
	const ask = async (query: string, token?: string) => {
		const response = await graxia.fetch(
			new Request('http://graxia.test/graphql', {
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
				},
				body: JSON.stringify({ query }),
			}),
		);
		return (await response.json()) as {
			data?: Record<string, string | null> | null;
			errors?: { extensions: { code: string } }[];
		};
	};
	return { ...context, ada, grace, ask };
}

describe.skipIf(!supported)('janusGraxia(): @fresh', () => {
	it('answers a session signed in less than maxAge ago', async () => {
		const { ask, ada, clock } = await app();
		clock.advance(599_000);
		expect((await ask('{ secret }', ada.token)).data).toEqual({
			secret: 'secret',
		});
	});

	it('answers an older session STEP_UP_REQUIRED', async () => {
		const { ask, ada, clock } = await app();
		clock.advance(601_000);
		const body = await ask('{ secret }', ada.token);
		expect(body.errors?.[0]?.extensions.code).toBe('STEP_UP_REQUIRED');
	});
});

describe.skipIf(!supported)('janusGraxia(): @permission', () => {
	it('answers a user holding the permission', async () => {
		const { ask, ada } = await app();
		expect((await ask('{ ward(id: "w1") }', ada.token)).data).toEqual({
			ward: 'ward w1',
		});
	});

	it('answers NOT_FOUND to a user who does not hold it', async () => {
		const { ask, ada } = await app();
		const body = await ask('{ ward(id: "w2") }', ada.token);
		expect(body.errors?.[0]?.extensions.code).toBe('NOT_FOUND');
	});
});
