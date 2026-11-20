/**
 * `janusGraxia()`, the graxia plugin — `useJanus()` for `@softistx/graxia`.
 */

import type { OnExecuteDone, OnResultChunkPayload } from '@softistx/graxia';
import { definePlugin } from '@softistx/graxia';
import type { RequestLike } from '@softistx/janus';
import type { GraphQLSchema } from 'graphql';
import { acceptedOf } from '../connection/credential';
import { createJanusContext } from '../context';
import { applyJanusDirectives } from '../directives/apply';
import type { MapCode } from '../map-code';
import { checkWiring } from '../options';
import { resendRenewed, track } from '../renewal';
import type { Auth, JanusContext, JanusOptions, UserOfAuth } from '../types';
import { remapPayload } from './remap-result';

/** What `janusGraxia()` takes beside `useJanus()`'s options. */
export interface JanusGraxiaOptions {
	/**
	 * Answers a code of yours in place of the one an error carries, in
	 * **every result the server sends**: a query's or a mutation's, each event
	 * of a subscription, each payload of a `@defer`/`@stream` result — and so
	 * the errors graxia never gives to `maskError` (a janus denial, any
	 * `GraphQLError` that already has an `extensions.code`).
	 *
	 * Same function as `janusGraxiaMaskError({ mapCode })`: called with the
	 * `extensions.code` and the error, returns `{ code, message?, status? }`
	 * or `undefined` to keep the error.
	 *
	 * The plugin maps before graxia masks, so it covers the errors graxia
	 * exposes and `janusGraxiaMaskError({ mapCode })` the ones it masks (a
	 * `StoreFailure`, an unexpected error): pass the same `mapCode` to both and
	 * no error is mapped twice. Not covered: a parse or validation failure
	 * answered as plain JSON, which graxia gives no hook to map without replacing the validator; the same
	 * failure sent over SSE or WebSocket is mapped.
	 */
	readonly mapCode?: MapCode;
}

/** The schemas `guardGraxiaSchema()` made: what `janusGraxia()` checks its server was given. */
const guarded = new WeakSet<GraphQLSchema>();

/** The names of the directives the plugin enforces. */
const DIRECTIVES = new Set(['authenticated', 'fresh', 'permission']);

function usesDirectives(schema: GraphQLSchema): boolean {
	for (const type of Object.values(schema.getTypeMap())) {
		if (type.name.startsWith('__')) continue;
		const nodes = [type.astNode, ...(type.extensionASTNodes ?? [])];
		if ('getFields' in type) {
			for (const field of Object.values(type.getFields())) {
				nodes.push(field.astNode);
			}
		}
		for (const node of nodes) {
			if (node?.directives?.some((d) => DIRECTIVES.has(d.name.value))) {
				return true;
			}
		}
	}
	return false;
}

/**
 * The schema with `@authenticated`, `@fresh` and `@permission` applied, for
 * `createGraxia({ schema })`. A graxia plugin cannot replace the schema it
 * is given, so this is the step `useJanus()`'s `onSchemaChange` does under
 * Yoga: take the same `options` as `janusGraxia()` and wrap the schema once,
 * before the server is made.
 *
 * ```ts
 * const options = { auth, access };
 * createGraxia({
 *   schema: guardGraxiaSchema(schema, options),
 *   plugins: [janusGraxia(options)],
 * });
 * ```
 */
export function guardGraxiaSchema<
	A extends Auth<{ readonly type: string; readonly id: string }>,
	P extends object | undefined = undefined,
	const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
	const K extends boolean | 'service' = false,
>(schema: GraphQLSchema, options: JanusOptions<A, P, T, K>): GraphQLSchema {
	const { auth, access, type, loaders, conditions } = options;
	checkWiring('guardGraxiaSchema()', { auth, access, clock: options.clock });
	const types =
		typeof auth === 'function' ? (options.types ?? null) : auth.types;
	const next = applyJanusDirectives(schema, {
		auth: { types },
		...(type === undefined ? {} : { type }),
		access: access as { readonly model: unknown } | undefined,
		loaders,
		conditions,
	});
	guarded.add(next);
	return next;
}

/**
 * The plugin that wires `@softistx/janus` into a graxia server, as
 * `useJanus()` does into Yoga:
 *
 * - every request's context gets `ctx.janus` — `user()` and `session()`,
 *   authenticated lazily and once, and `access` when it is given (`onContext`);
 * - a session `authenticate` renewed for a request that presented it as the
 *   session cookie is sent again, `Set-Cookie` on the response
 *   (`onResponse`), so a browser keeps the new expiry;
 * - the server refuses to start (`setup`) when its schema uses
 *   `@authenticated`, `@fresh` or `@permission` and was not made by
 *   `guardGraxiaSchema()`: unguarded fields would be open.
 *
 * `mapCode` answers your own codes in every result (see `JanusGraxiaOptions`).
 * It takes `useJanus()`'s options, `auth` as a function of the context
 * included (`ctx.request` is the request).
 *
 * ```ts
 * const options = { auth, access };
 * createGraxia({
 *   schema: guardGraxiaSchema(schema, options),
 *   plugins: [janusGraxia(options)],
 *   maskError: janusGraxiaMaskError(),
 * });
 * ```
 */
export function janusGraxia<
	A extends Auth<{ readonly type: string; readonly id: string }>,
	P extends object | undefined = undefined,
	const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
	const K extends boolean | 'service' = false,
>(options: JanusOptions<A, P, T, K> & JanusGraxiaOptions) {
	const { auth, access, type, clock, apiKey, mapCode } = options;
	checkWiring('janusGraxia()', { auth, access, clock });

	return definePlugin({
		name: 'janus',
		setup: ({ schema }) => {
			if (!guarded.has(schema) && usesDirectives(schema)) {
				throw new TypeError(
					'janusGraxia(): the schema uses @authenticated, @fresh or @permission but was not made by guardGraxiaSchema(schema, options) — its fields would be open. Pass the guarded schema to createGraxia()',
				);
			}
		},
		onContext: ({ request, context }): JanusContext<A, P, T, K> => {
			const janus = createJanusContext(
				(request as RequestLike | undefined) ?? acceptedOf(context),
				{
					auth,
					context: { ...(context as object), request },
					access: access as { readonly can: unknown } | undefined,
					type,
					clock,
					apiKey,
					caller: 'janusGraxia()',
				},
			);
			if (typeof request === 'object' && request !== null) {
				track(request, janus);
			}
			return { janus } as unknown as JanusContext<A, P, T, K>;
		},
		...(mapCode === undefined
			? {}
			: {
					// A plain JSON answer never reaches `onResultChunk`; streams and
					// incremental results do, once per payload, before masking.
					onExecute: () => (done: OnExecuteDone) => {
						if (done.result !== undefined) {
							done.setResult(remapPayload(done.result, mapCode));
						}
					},
					onResultChunk: ({ chunk, setChunk }: OnResultChunkPayload) => {
						const next = remapPayload(chunk, mapCode);
						if (next !== chunk) setChunk(next);
					},
				}),
		onResponse: ({ request, response }) =>
			resendRenewed(
				{ request, response },
				typeof auth === 'function' ? undefined : auth.cookie,
			),
	});
}
