/**
 * `janusGraxia()`, the graxia plugin — `useJanus()` for `@graxia/core`.
 */

import { definePlugin } from '@graxia/core';
import type { RequestLike } from '@softistx/janus';
import type { GraphQLSchema } from 'graphql';
import { acceptedOf } from '../connection/credential';
import { createJanusContext } from '../context';
import { applyJanusDirectives } from '../directives/apply';
import { checkWiring } from '../options';
import { resendRenewed, track } from '../renewal';
import type { Auth, JanusContext, JanusOptions, UserOfAuth } from '../types';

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
>(options: JanusOptions<A, P, T, K>) {
	const { auth, access, type, clock, apiKey } = options;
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
		onResponse: ({ request, response }) =>
			resendRenewed(
				{ request, response },
				typeof auth === 'function' ? undefined : auth.cookie,
			),
	});
}
