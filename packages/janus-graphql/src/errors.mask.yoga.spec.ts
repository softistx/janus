import { describe, expect, it } from 'bun:test';
import { GraphQLError } from 'graphql';
import { createSchema, createYoga } from 'graphql-yoga';
import { janusMaskError } from './errors';

function yogaWith(options: {
	context?: () => unknown;
	boom?: () => never;
	isDev?: boolean;
}) {
	return createYoga({
		logging: false,
		schema: createSchema({
			typeDefs: 'type Query { boom: String, ok: String }',
			resolvers: {
				// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
				Query: {
					ok: () => 'fine',
					boom:
						options.boom ??
						(() => {
							throw new Error('db password leaked');
						}),
				},
			},
		}),
		context: options.context as never,
		maskedErrors: { maskError: janusMaskError() },
	});
}

async function ask(yoga: ReturnType<typeof yogaWith>, query: string) {
	const response = await yoga.fetch('http://localhost/graphql', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ query }),
	});
	return { status: response.status, body: (await response.json()) as never };
}

describe('janusMaskError() default fallback, under Yoga', () => {
	it('answers HTTP 500 when the context factory throws', async () => {
		const yoga = yogaWith({
			context: () => {
				throw new Error('context failed');
			},
		});
		const { status, body } = await ask(yoga, '{ ok }');
		expect(status).toBe(500);
		const error = (body as { errors: GraphQLError[] }).errors[0];
		expect(error?.message).toBe('Unexpected error.');
		expect(error?.extensions?.['code']).toBe('INTERNAL_SERVER_ERROR');
	});

	it('masks a resolver that throws: 200, null field, no detail', async () => {
		const { status, body } = await ask(yogaWith({}), '{ ok boom }');
		expect(status).toBe(200);
		const result = body as {
			data: { ok: string; boom: null };
			errors: GraphQLError[];
		};
		expect(result.data).toEqual({ ok: 'fine', boom: null });
		expect(result.errors[0]?.message).toBe('Unexpected error.');
		expect(result.errors[0]?.extensions).toEqual({
			code: 'INTERNAL_SERVER_ERROR',
		});
		expect(JSON.stringify(result)).not.toContain('leaked');
	});

	it('masks a GraphQLError wrapping an Error, answered 418 by its extensions.http', async () => {
		const yoga = yogaWith({
			boom: () => {
				throw new GraphQLError('inner', {
					originalError: new Error('boom'),
					extensions: { http: { status: 418 } },
				});
			},
		});
		const { status, body } = await ask(yoga, '{ boom }');
		expect(status).toBe(418);
		const extensions = (body as { errors: GraphQLError[] }).errors[0]
			?.extensions;
		expect(extensions?.['code']).toBe('INTERNAL_SERVER_ERROR');
	});

	it('keeps a GraphQLError whose originalError chain holds only GraphQLErrors', async () => {
		const yoga = yogaWith({
			boom: () => {
				throw new GraphQLError('outer', {
					originalError: new GraphQLError('inner', {
						extensions: { code: 'MINE' },
					}),
				});
			},
		});
		const { body } = await ask(yoga, '{ boom }');
		const error = (body as { errors: GraphQLError[] }).errors[0];
		expect(error?.message).toBe('outer');
		expect(error?.extensions?.['code']).toBe('MINE');
	});

	it('marks a masked error unexpected, and keeps extensions.http', () => {
		const masked = janusMaskError()(
			new GraphQLError('x', {
				originalError: new Error('boom'),
				extensions: { http: { status: 418 } },
			}),
			'Unexpected error.',
			false,
		) as GraphQLError;
		expect(masked.extensions).toEqual({
			code: 'INTERNAL_SERVER_ERROR',
			unexpected: true,
			http: { status: 418 },
		});
	});

	it('shows the original error only when isDev', () => {
		const mask = janusMaskError();
		const hidden = mask(new Error('secret'), 'Unexpected error.', false);
		const shown = mask(new Error('secret'), 'Unexpected error.', true);
		expect(
			(hidden as GraphQLError).extensions['originalError'],
		).toBeUndefined();
		expect((shown as GraphQLError).extensions['originalError']).toMatchObject({
			message: 'secret',
		});
	});
});
