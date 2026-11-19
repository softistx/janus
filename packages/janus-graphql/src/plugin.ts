/**
 * `useJanus()`, the envelop plugin — for Yoga, or any server built on
 * envelop.
 */

import type { Plugin } from '@envelop/core';
import type { RequestLike } from '@softistx/janus';
import type { GraphQLSchema } from 'graphql';
import { acceptedOf } from './connection/credential';
import { createJanusContext } from './context';
import { applyJanusDirectives } from './directives/apply';
import { checkWiring } from './options';
import { resendRenewed, track } from './renewal';
import type { Auth, JanusContext, JanusOptions, UserOfAuth } from './types';

/**
 * The plugin that wires `@softistx/janus` into a GraphQL server:
 *
 * - every request's context gets `ctx.janus` — `user()` and `session()`,
 *   authenticated lazily and once, and `access` when it is given;
 * - every schema the server is given has its directives applied, once, by
 *   `applyJanusDirectives()`.
 *
 * ```ts
 * createYoga({
 *   schema: createSchema({ typeDefs: [janusTypeDefs, typeDefs], resolvers }),
 *   plugins: [useJanus({ auth, access })],
 *   maskedErrors: { maskError: janusMaskError() },
 * });
 * ```
 *
 * `type` treats a user of any other type as anonymous, as
 * `auth.authenticate(request, { type })` does. `clock` is what `@fresh` and
 * `requireFresh()` read the time from — the one given to `janus()`.
 * `loaders` and `conditions` are what `@permission` needs beside `access`:
 * the objects it checks by id, and the `ctx` of the conditions it reaches.
 *
 * `apiKey: true` also accepts an API key (`Authorization: Bearer sl_…`):
 * `ctx.janus` gains `principal()` and `apiKey()`, `user()` is the key's user,
 * `session()` is `null` for a key, and `@fresh` refuses one with
 * `STEP_UP_REQUIRED`. Off, a key is anonymous and nothing else changes.
 *
 * A session `authenticate` renewed for a request that presented it as the
 * session cookie is sent again, `Set-Cookie` on Yoga's response
 * (`onResponse`), so a browser keeps the new expiry. Not to a bearer token or
 * `X-Session-Token`, and never when nothing authenticated.
 *
 * `auth` may also be a function of the request's context — `(ctx) =>
 * instance`, `ctx.request` over HTTP — answering the `janus()` instance that
 * serves it, so one server serves several issuers. It runs once per context,
 * the first time `user()` or `session()` asks; `types` then names the user
 * types the directives may use, which no instance can tell at start-up.
 *
 * An operation over graphql-ws has no request: its `ctx.janus`
 * authenticates the credential its connection presented, once
 * `janusConnection().onConnect` accepted it — and has no response to carry a
 * renewed cookie.
 */
export function useJanus<
	A extends Auth<{ readonly type: string; readonly id: string }>,
	P extends object | undefined = undefined,
	const T extends UserOfAuth<A>['type'] = UserOfAuth<A>['type'],
	const K extends boolean | 'service' = false,
>(
	options: JanusOptions<A, P, T, K>,
): Plugin<JanusContext<A, P, T, K>> & {
	readonly onResponse: (payload: {
		readonly request: Request;
		readonly response: Response;
	}) => Promise<void>;
} {
	const { auth, access, type, clock, apiKey, loaders, conditions } = options;
	const types =
		typeof auth === 'function' ? (options.types ?? null) : auth.types;
	checkWiring('useJanus()', { auth, access, clock });
	const applied = new WeakSet<GraphQLSchema>();

	return {
		onContextBuilding: ({ context, extendContext }) => {
			const { request } = context as { readonly request?: RequestLike };
			const janus = createJanusContext(request ?? acceptedOf(context), {
				auth,
				context,
				access: access as { readonly can: unknown } | undefined,
				type,
				clock,
				apiKey,
			});
			if (typeof request === 'object' && request !== null) {
				track(request, janus);
			}
			extendContext({ janus } as unknown as Partial<JanusContext<A, P, T, K>>);
		},
		// `replaceSchema` calls this hook again with the schema it was given:
		// the one it made is remembered, or it would transform it for ever.
		onSchemaChange: ({ schema, replaceSchema }) => {
			if (applied.has(schema)) return;
			const next = applyJanusDirectives(schema, {
				auth: { types },
				...(type === undefined ? {} : { type }),
				access: access as { readonly model: unknown } | undefined,
				loaders,
				conditions,
			});
			applied.add(next);
			replaceSchema(next);
		},
		// Yoga's own hook, which envelop ignores: the HTTP response, once made.
		onResponse: (payload) =>
			resendRenewed(
				payload,
				typeof auth === 'function' ? undefined : auth.cookie,
			),
	};
}
