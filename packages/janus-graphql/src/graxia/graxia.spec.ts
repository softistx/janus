import { describe, expect, it } from 'bun:test';
import { JanusError } from '@softistx/janus';
import { GraphQLError, version } from 'graphql';
import { type Setup, setup, users } from '../../test/harness';
import { janusMaskError } from '../errors';
import { janusTypeDefs } from '../sdl';
import type { AuthContext } from '../types';

// graxia needs graphql 17: the floors job runs these specs on graphql 16.9.0, where they are skipped.
const supported = !version.startsWith('16.');
const { createGraxia, createSchema } = supported
	? await import('@softistx/graxia')
	: ({} as typeof import('@softistx/graxia'));
const { guardGraxiaSchema, janusGraxia, janusGraxiaMaskError } = supported
	? await import('./index')
	: ({} as typeof import('./index'));
const describeGraxia = describe.skipIf(!supported);

const DAY = 24 * 60 * 60 * 1000;

const typeDefs = /* GraphQL */ `
	type Query {
		me: String @authenticated
		open: String
		boom: String
		down: String
	}
`;

const resolvers = {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Query: {
		me: async (
			_: unknown,
			__: unknown,
			ctx: { janus: { user(): Promise<{ id: string } | null> } },
		) => (await ctx.janus.user())?.id ?? null,
		open: (
			_: unknown,
			__: unknown,
			ctx: { janus: { user(): Promise<{ id: string } | null> } },
		) => ctx.janus.user().then((user) => user?.id ?? 'anonymous'),
		boom: () => {
			throw new Error('db password leaked');
		},
		down: () => {
			throw new JanusError('STORE_FAILED');
		},
	},
};

async function app(report?: (error: JanusError) => unknown) {
	const context = setup();
	const { ada } = await users(context);
	const options = { auth: context.tracked, clock: context.clock };
	const graxia = createGraxia({
		schema: guardGraxiaSchema(
			createSchema()({
				typeDefs: [janusTypeDefs, typeDefs],
				resolvers: resolvers as never,
			}),
			options,
		),
		plugins: [janusGraxia(options)],
		maskError: janusGraxiaMaskError(report === undefined ? {} : { report }),
		onUnexpected: false,
	});
	return { ...context, ada, graxia };
}

function post(
	{ graxia }: { readonly graxia: ReturnType<typeof createGraxia> },
	query: string,
	headers: Record<string, string> = {},
) {
	return graxia.fetch(
		new Request('http://graxia.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query }),
		}),
	);
}

const cookie = (auth: Setup['auth'], token: string) => ({
	cookie: `theme=dark; ${auth.cookie.name}=${token}`,
});

describeGraxia('janusGraxia(): a renewed session', () => {
	it('is sent again as a cookie, with its new expiry, and ctx.janus is on the context', async () => {
		const served = await app();
		const { auth, clock, ada } = served;
		clock.advance(DAY + 1);

		const response = await post(served, '{ me }', cookie(auth, ada.token));
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ data: { me: ada.user.id } });
		const sent = response.headers.getSetCookie();
		expect(sent).toHaveLength(1);
		const renewed = await auth.authenticate(cookie(auth, ada.token));
		expect(sent[0]).toBe(
			auth.cookie.serialize(ada.token, renewed?.session as never),
		);
	});

	it('sends nothing when the session was not renewed, or came as a bearer token', async () => {
		const served = await app();
		const { auth, clock, ada } = served;
		const fresh = await post(served, '{ me }', cookie(auth, ada.token));
		expect(fresh.headers.getSetCookie()).toEqual([]);
		clock.advance(DAY + 1);
		const bearer = await post(served, '{ me }', {
			authorization: `Bearer ${ada.token}`,
		});
		expect(await bearer.json()).toEqual({ data: { me: ada.user.id } });
		expect(bearer.headers.getSetCookie()).toEqual([]);
	});

	it('denies an anonymous request to a guarded field, and serves an open one', async () => {
		const served = await app();
		const denied = await post(served, '{ me }');
		const body = (await denied.json()) as {
			errors: { extensions: { code: string } }[];
		};
		expect(body.errors[0]?.extensions.code).toBe('UNAUTHENTICATED');
		expect(await (await post(served, '{ open }')).json()).toEqual({
			data: { open: 'anonymous' },
		});
	});

	it('takes auth as a function of the context', async () => {
		const context = setup();
		const { ada } = await users(context);
		const seen: unknown[] = [];
		const options = {
			auth: (ctx: AuthContext) => {
				seen.push(ctx.request);
				return context.tracked;
			},
			types: context.auth.types,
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
		context.clock.advance(DAY + 1);
		const response = await post(
			{ graxia },
			'{ me }',
			cookie(context.auth, ada.token),
		);
		expect(await response.json()).toEqual({ data: { me: ada.user.id } });
		expect(seen).toHaveLength(1);
		expect(response.headers.getSetCookie()).toHaveLength(1);
	});

	it('refuses to start over a schema using the directives that guardGraxiaSchema() did not guard', async () => {
		const context = setup();
		const graxia = createGraxia({
			schema: createSchema()({
				typeDefs: [janusTypeDefs, typeDefs],
				resolvers: resolvers as never,
			}),
			plugins: [janusGraxia({ auth: context.tracked })],
			onUnexpected: false,
		});
		const response = await post({ graxia }, '{ open }');
		expect(response.status).toBeGreaterThanOrEqual(500);
		expect(await response.text()).not.toContain('open');
	});
});

describeGraxia('janusGraxiaMaskError()', () => {
	it('answers a JanusError with its code and status, and reports a 5xx once', async () => {
		const reported: string[] = [];
		const served = await app((error) => reported.push(error.code));
		const response = await post(served, '{ down }');
		const body = (await response.json()) as {
			errors: { message: string; extensions: { code: string } }[];
		};
		expect(body.errors[0]?.extensions.code).toBe('SERVICE_UNAVAILABLE');
		expect(JSON.stringify(body)).not.toContain('connection refused');
		expect(reported).toEqual(['STORE_FAILED']);
	});

	it('masks any other error as graxia does, with the correlation id', async () => {
		const served = await app();
		const response = await post(served, '{ open boom }');
		const body = (await response.json()) as {
			errors: {
				message: string;
				path: string[];
				extensions: { code: string; correlationId?: string };
			}[];
		};
		expect(JSON.stringify(body)).not.toContain('db password');
		expect(body.errors[0]?.message).toBe('Unexpected error.');
		expect(body.errors[0]?.path).toEqual(['boom']);
		expect(body.errors[0]?.extensions.code).toBe('INTERNAL_SERVER_ERROR');
		expect(body.errors[0]?.extensions.correlationId).toBeString();
	});

	it('matches janusMaskError() on the same errors, and keeps mapCode and fallback', () => {
		const mask = janusGraxiaMaskError({
			mapCode: (code) =>
				code === 'SERVICE_UNAVAILABLE' ? { code: 'UNAVAILABLE' } : undefined,
			fallback: (error) =>
				new GraphQLError('gone', { path: error.path ?? null }),
		});
		const mapped = mask(
			new GraphQLError('x', {
				originalError: new JanusError('STORE_FAILED'),
			}),
			{ correlationId: 'c1' },
		);
		expect(mapped.extensions['code']).toBe('UNAVAILABLE');
		const plain = janusGraxiaMaskError();
		const yoga = janusMaskError();
		const failure = new GraphQLError('x', {
			originalError: new JanusError('STORE_FAILED'),
		});
		expect(plain(failure, { correlationId: 'c1' }).extensions).toEqual(
			(yoga(failure, 'Unexpected error.') as GraphQLError).extensions,
		);
		expect(
			mask(new GraphQLError('x', { originalError: new Error('y') }), {
				correlationId: 'c1',
			}).message,
		).toBe('gone');
	});
});
