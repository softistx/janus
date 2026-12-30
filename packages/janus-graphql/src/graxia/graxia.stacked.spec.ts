/**
 * A second schema guard around the guarded schema: `janusGraxia()`'s `setup`
 * accepts a schema derived from the guarded one, field by field, and still
 * refuses a field whose guard is missing.
 */

import { describe, expect, it } from 'bun:test';
import { MapperKind, mapSchema } from '@graphql-tools/utils';
import {
	defaultFieldResolver,
	extendSchema,
	type GraphQLSchema,
	parse,
	version,
} from 'graphql';
import { setup, users } from '../../test/harness';
import { applyJanusDirectives } from '../directives/apply';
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
		me: String @authenticated
		open: String
		record: Record
	}
	type Record @authenticated {
		title: String
	}
	type Subscription {
		ticks: String @authenticated
	}
`;

const resolvers = {
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Query: { me: () => 'me', open: () => 'open', record: () => ({ title: 't' }) },
	// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
	Subscription: {
		ticks: {
			subscribe: async function* () {
				yield { ticks: 'tick' };
			},
		},
	},
};

const unguarded = () =>
	createSchema()({
		typeDefs: [janusTypeDefs, typeDefs],
		resolvers: resolvers as never,
	});

/** Another library's guard: a new schema, every resolver of it wrapped. */
function secondGuard(schema: GraphQLSchema, seen: string[] = []) {
	return mapSchema(schema, {
		[MapperKind.OBJECT_FIELD]: (field, fieldName, typeName) => {
			const { resolve = defaultFieldResolver, subscribe } = field;
			return {
				...field,
				resolve: (source, args, context, info) => {
					seen.push(`${typeName}.${fieldName}`);
					return resolve(source, args, context, info);
				},
				...(subscribe === undefined
					? {}
					: {
							subscribe: (source, args, context, info) =>
								subscribe(source, args, context, info),
						}),
			};
		},
	});
}

async function serve(change: (guarded: GraphQLSchema) => GraphQLSchema) {
	const context = setup();
	const { ada } = await users(context);
	const options = { auth: context.tracked, clock: context.clock };
	const graxia = createGraxia({
		schema: change(guardGraxiaSchema(unguarded(), options)),
		plugins: [janusGraxia(options)],
		onUnexpected: false,
	});
	const send = async (query: string, token?: string, accept?: string) => {
		const response = await graxia.fetch(
			new Request('http://graxia.test/graphql', {
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					...(accept === undefined ? {} : { accept }),
					...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
				},
				body: JSON.stringify({ query }),
			}),
		);
		return response.text();
	};
	return { graxia, send, ada };
}

const extended = (sdl: string) => (schema: GraphQLSchema) =>
	extendSchema(schema, parse(sdl));

describe.skipIf(!supported)(
	'janusGraxia(): a schema another guard wrapped',
	() => {
		it('starts, runs both guards, and still refuses an anonymous caller', async () => {
			const seen: string[] = [];
			const { graxia, send, ada } = await serve((s) => secondGuard(s, seen));
			await graxia.ready;
			expect(await send('{ me }')).toContain('UNAUTHENTICATED');
			expect(await send('{ record { title } }')).toContain('UNAUTHENTICATED');
			expect(JSON.parse(await send('{ me }', ada.token))).toEqual({
				data: { me: 'me' },
			});
			expect(seen).toContain('Query.me');
			expect(seen).toContain('Record.title');
		});

		it('keeps a subscription field guarded', async () => {
			const { graxia, send, ada } = await serve((s) => secondGuard(s));
			await graxia.ready;
			const query = 'subscription { ticks }';
			const stream = 'text/event-stream';
			expect(await send(query, undefined, stream)).toContain('UNAUTHENTICATED');
			expect(await send(query, ada.token, stream)).toContain('"ticks":"tick"');
		});

		it('starts over a schema extended with fields that need no guard', async () => {
			const { graxia } = await serve(
				extended('extend type Query { extra: String }'),
			);
			await graxia.ready;
		});
	},
);

describe.skipIf(!supported)(
	'janusGraxia(): a field whose guard is missing',
	() => {
		const refused = async (
			change: (guarded: GraphQLSchema) => GraphQLSchema,
			field: string,
		) => {
			const { graxia } = await serve(change);
			await expect(graxia.ready).rejects.toThrow(`janusGraxia(): ${field} `);
		};

		it('is named when the schema was never guarded', async () => {
			await refused(() => unguarded(), 'Query.me');
		});

		it('is one added after the guard', async () => {
			await refused(
				extended('extend type Query { other: String @authenticated }'),
				'Query.other',
			);
		});

		it('is one whose type is added after the guard', async () => {
			await refused(
				extended(
					'type Late @authenticated { id: ID } extend type Query { late: Late }',
				),
				'Late.id',
			);
		});

		it('is one given a directive more after the guard, on its type', async () => {
			await refused(
				extended('extend type Query @fresh(maxAge: 60)'),
				'Query.me',
			);
		});

		it('is one given its unguarded resolver back', async () => {
			await refused(
				(guarded) =>
					mapSchema(guarded, {
						[MapperKind.OBJECT_FIELD]: (field, name) =>
							name === 'me' ? { ...field, resolve: resolvers.Query.me } : field,
					}),
				'Query.me',
			);
		});

		it('is one left without a resolver, or without the subscribe it was guarded with', async () => {
			const without =
				(name: string, key: 'resolve' | 'subscribe') =>
				(guarded: GraphQLSchema) =>
					mapSchema(guarded, {
						[MapperKind.OBJECT_FIELD]: (field, fieldName) => {
							if (fieldName !== name) return field;
							const { [key]: _, ...rest } = field;
							return rest;
						},
					});
			await refused(without('me', 'resolve'), 'Query.me');
			await refused(without('ticks', 'subscribe'), 'Subscription.ticks');
		});

		it('is one a code-first schema marks in extensions.directives', async () => {
			await refused(
				() =>
					mapSchema(
						createSchema()({
							typeDefs: [janusTypeDefs, 'type Query { open: String }'],
						}),
						{
							[MapperKind.OBJECT_FIELD]: (field) => ({
								...field,
								extensions: { directives: { authenticated: {} } },
							}),
						},
					),
				'Query.open',
			);
		});

		it('is not one applyJanusDirectives() guarded itself', async () => {
			const { auth } = setup();
			const graxia = createGraxia({
				schema: applyJanusDirectives(unguarded(), { auth }),
				plugins: [janusGraxia({ auth })],
				onUnexpected: false,
			});
			await graxia.ready;
		});
	},
);
