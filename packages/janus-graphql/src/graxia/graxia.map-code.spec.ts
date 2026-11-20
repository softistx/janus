import { describe, expect, it } from 'bun:test';
import { GraphQLError, version } from 'graphql';
import { setup, users } from '../../test/harness';
import { janusTypeDefs } from '../sdl';

// graxia needs graphql 17: the floors job runs these specs on graphql 16.9.0, where they are skipped.
const supported = !version.startsWith('16.');
const { createGraxia, createSchema } = supported
	? await import('@graxia/core')
	: ({} as typeof import('@graxia/core'));
const { guardGraxiaSchema, janusGraxia, janusGraxiaMaskError } = supported
	? await import('./index')
	: ({} as typeof import('./index'));
const describeGraxia = describe.skipIf(!supported);

const typeDefs = /* GraphQL */ `
	type Query {
		me: String @authenticated
		missing: String
	}
	type Subscription {
		ticks: Int!
	}
`;

const resolvers = {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Query: {
		me: () => 'ada',
		missing: () => {
			throw new GraphQLError('no such thing', {
				extensions: { code: 'NOT_FOUND' },
			});
		},
	},
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Subscription: {
		ticks: {
			subscribe: async function* () {
				yield 1;
				yield 2;
			},
			resolve: (n: number) => {
				if (n === 2) {
					throw new GraphQLError('second event refused', {
						extensions: { code: 'FORBIDDEN' },
					});
				}
				return n;
			},
		},
	},
};

const mapCode = (code: string) =>
	({
		// biome-ignore lint/style/useNamingConvention: the app's own code namespace.
		UNAUTHENTICATED: { code: 'auth.errors.unauthenticated', status: 401 },
		// biome-ignore lint/style/useNamingConvention: the app's own code namespace.
		NOT_FOUND: { code: 'app.errors.not-found' },
		// biome-ignore lint/style/useNamingConvention: the app's own code namespace.
		FORBIDDEN: { code: 'auth.errors.forbidden' },
	})[code as 'NOT_FOUND'];

async function app(
	withMask = false,
	map: (code: string) => { code: string } | undefined = mapCode,
) {
	const context = setup();
	await users(context);
	const options = { auth: context.tracked, clock: context.clock, mapCode: map };
	return createGraxia({
		schema: guardGraxiaSchema(
			createSchema()({
				typeDefs: [janusTypeDefs, typeDefs],
				resolvers: resolvers as never,
			}),
			options,
		),
		plugins: [janusGraxia(options)],
		...(withMask ? { maskError: janusGraxiaMaskError({ mapCode: map }) } : {}),
		onUnexpected: false,
	});
}

type Served = Awaited<ReturnType<typeof app>>;

const post = (graxia: Served, query: string, accept = 'application/json') =>
	graxia.fetch(
		new Request('http://graxia.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept },
			body: JSON.stringify({ query }),
		}),
	);

const codes = (body: { errors?: { extensions: { code: string } }[] }) =>
	(body.errors ?? []).map((e) => e.extensions.code);

describeGraxia('janusGraxia({ mapCode })', () => {
	it('maps a janus denial in a query', async () => {
		const response = await post(await app(), '{ me }');
		expect(codes(await response.json())).toEqual([
			'auth.errors.unauthenticated',
		]);
	});

	it('maps an error that already carries a code, which graxia never masks', async () => {
		const response = await post(await app(), '{ missing }');
		expect(codes(await response.json())).toEqual(['app.errors.not-found']);
	});

	it('maps the errors of a query served as an event stream', async () => {
		const response = await post(await app(), '{ me }', 'text/event-stream');
		const text = await response.text();
		expect(text).toContain('auth.errors.unauthenticated');
		expect(text).not.toContain('"UNAUTHENTICATED"');
	});

	it('maps the error of the second event of a subscription', async () => {
		const response = await post(
			await app(),
			'subscription { ticks }',
			'text/event-stream',
		);
		const text = await response.text();
		expect(text).toContain('"ticks":1');
		expect(text).toContain('auth.errors.forbidden');
		expect(text).not.toContain('"FORBIDDEN"');
	});

	it('does not map twice when janusGraxiaMaskError({ mapCode: map }) is set too', async () => {
		const graxia = await app(true);
		expect(codes(await (await post(graxia, '{ me }')).json())).toEqual([
			'auth.errors.unauthenticated',
		]);
		expect(codes(await (await post(graxia, '{ missing }')).json())).toEqual([
			'app.errors.not-found',
		]);
	});

	it('leaves an error whose code mapCode does not know', async () => {
		const graxia = await app(false, () => undefined);
		expect(codes(await (await post(graxia, '{ missing }')).json())).toEqual([
			'NOT_FOUND',
		]);
	});
});
