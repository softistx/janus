/**
 * The resolvers of the API key SDL: three `Query` fields and two `Mutation`
 * fields over the core's `apiKeys`.
 */

import type {
	ApiKeysAuth,
	ApiKeysResolvers,
	ApiKeysResolversOptions,
} from '../types';
import { depsOf } from './deps';
import { apiKeyLifetimes, apiKeys, boundApiKeys } from './list';
import { createApiKey, revokeApiKey } from './manage';

/**
 * The resolvers of the API key SDL. A refusal of the core —
 * `API_KEY_INVALID` (`field`), `API_KEY_LIMIT` (`maxActive`),
 * `STEP_UP_REQUIRED`, `USER_INACTIVE`, `INVALID_CURSOR`… — is rethrown as its
 * `GraphQLError`, so `janusMaskError()` answers its code and status. Needs
 * `useJanus()` for the directives. Throws a `TypeError` at wiring when `auth`
 * has no `apiKeys`, `authorize` lacks a hook, or `lifetimes` lists no
 * lifetime or a default outside it.
 *
 * **`authorize` is the only guard**: say who may create, list and revoke,
 * and which scopes a caller may grant. `bound` names the object a key acts
 * in, for an application that binds keys.
 *
 * ```ts
 * const resolvers = mergeResolvers([
 *   apiKeysResolvers({
 *     auth,
 *     lifetimes: { days: [30, 90, 365], default: 90 },
 *     bound: (id) => (id === null ? null : { type: 'workspace', id }),
 *     authorize: {
 *       create: ({ bound }, ctx) => bound !== null && can(ctx, 'member', bound),
 *       list: ({ bound, every }, ctx) => bound !== null && can(ctx, every ? 'own' : 'member', bound),
 *       revoke: ({ bound, own }, ctx) => own === true || (bound !== null && can(ctx, 'own', bound)),
 *     },
 *   }),
 *   mine,
 * ]);
 * ```
 *
 * `Query` and `Mutation` are keys of the map: merge it with yours rather than
 * spreading over them.
 */
export function apiKeysResolvers<A extends ApiKeysAuth>(
	options: ApiKeysResolversOptions<A>,
): ApiKeysResolvers {
	const deps = depsOf(options);
	return {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: {
			apiKeys: apiKeys(deps),
			boundApiKeys: boundApiKeys(deps),
			apiKeyLifetimes: apiKeyLifetimes(deps),
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			createApiKey: createApiKey(deps),
			revokeApiKey: revokeApiKey(deps),
		},
	};
}
