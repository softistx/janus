/** The read fields: `apiKeys`, `boundApiKeys` and `apiKeyLifetimes`. */

import { limitOf } from '../../bad-input';
import { denial, rethrown } from '../../errors';
import { requireUser } from '../../helpers';
import { apiKeyOut } from '../shape';
import type { AnyUser, ApiKeyPageOut, ApiKeysResolvers } from '../types';
import { allowed, callerOf, type Deps } from './deps';

type Queries = ApiKeysResolvers['Query'];

/** The core's page size when the query gives none, and its largest. */
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** The page arguments as `authorize` is told them, and the size to read. */
function pageOf(
	limit: number | null | undefined,
	after: string | null | undefined,
) {
	const asked = {
		...limitOf(limit),
		...(after == null ? {} : { after }),
	};
	return {
		asked,
		size: Math.min(asked.limit ?? DEFAULT_LIMIT, MAX_LIMIT),
		after: after ?? null,
	};
}

/**
 * `Query.apiKeys`: the user's own keys, oldest first — only those bound to
 * the call's object when the application binds keys (unbound ones when the
 * call names none).
 */
export function apiKeys(deps: Deps): Queries['apiKeys'] {
	return async (_, { boundTo, limit, after }, ctx): Promise<ApiKeyPageOut> => {
		const page = pageOf(limit, after);
		const { user, bound, now } = await callerOf(deps, ctx, boundTo);
		await allowed(
			deps.authorize.list({ user, bound, every: false, page: page.asked }, ctx),
		);
		// One core call: the keys of the call's object (the unbound ones when
		// it names none) when the application binds keys, else all of them.
		const found = await deps.keys
			.list(user, {
				limit: page.size,
				after: page.after,
				...(deps.bound === undefined ? {} : { bound }),
			})
			.then(undefined, rethrown);
		return {
			items: found.items.map((key) => apiKeyOut(key, now)),
			nextCursor: found.nextCursor,
		};
	};
}

/** `Query.boundApiKeys`: every key bound to the call's object, whoever holds it. */
export function boundApiKeys(deps: Deps): Queries['boundApiKeys'] {
	return async (_, { boundTo, limit, after }, ctx): Promise<ApiKeyPageOut> => {
		const page = pageOf(limit, after);
		const { user, bound, now } = await callerOf(deps, ctx, boundTo);
		if (bound === null) throw denial('NOT_FOUND');
		await allowed(
			deps.authorize.list({ user, bound, every: true, page: page.asked }, ctx),
		);
		const found = await deps.keys
			.listBound(bound, { limit: page.size, after: page.after })
			.then(undefined, rethrown);
		return {
			// A service key has no user: it is not a key of this API.
			items: found.items
				.filter((key) => key.userId !== null)
				.map((key) => apiKeyOut(key, now)),
			nextCursor: found.nextCursor,
		};
	};
}

/** `Query.apiKeyLifetimes`: what `createApiKey` offers. */
export function apiKeyLifetimes(deps: Deps): Queries['apiKeyLifetimes'] {
	return async (_, __, ctx) => {
		await requireUser<AnyUser>(
			ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
		);
		return deps.lifetimes;
	};
}
