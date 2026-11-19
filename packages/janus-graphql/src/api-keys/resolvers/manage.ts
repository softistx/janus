/** The write fields: `createApiKey` and `revokeApiKey`. */

import type { ApiKey } from '@softistx/janus';
import { rethrown } from '../../errors';
import { noStoreOf } from '../../renewal';
import { apiKeyOut, boundedCreate, createRefused, lifetimeOf } from '../shape';
import type { ApiKeysResolvers } from '../types';
import {
	allowed,
	type Caller,
	callerOf,
	type Deps,
	principalOf,
	sameBound,
	unknownKey,
} from './deps';

type Mutations = ApiKeysResolvers['Mutation'];

/**
 * `Mutation.createApiKey`: a key for the signed-in user, bound to the call's
 * object, and its secret once. The step-up is the core's: a session proved
 * within `apiKeys.freshWithin`, never a key.
 */
export function createApiKey(deps: Deps): Mutations['createApiKey'] {
	return async (_, args, ctx) => {
		boundedCreate(args.name, args.scopes);
		const lifetimeDays = lifetimeOf(deps.lifetimes, args.lifetimeDays);
		const scopes = args.scopes ?? null;
		const { user, bound, now } = await callerOf(deps, ctx, args.boundTo);
		await allowed(
			deps.authorize.create(
				{ user, bound, input: { name: args.name, lifetimeDays, scopes } },
				ctx,
			),
		);
		const current = await principalOf(ctx);
		const created = await deps.keys
			.create(current, {
				name: args.name,
				lifetime: `${lifetimeDays}d`,
				...(scopes === null ? {} : { scopes }),
				...(bound === null ? {} : { bound }),
			})
			.then(undefined, createRefused);
		// The secret is in the answer: no cache keeps it.
		noStoreOf(ctx);
		return { apiKey: apiKeyOut(created.apiKey, now), secret: created.token };
	};
}

/**
 * The key `id` names, for the caller: the caller's own, or one bound to the
 * call's object. Read with `get` and no `owner`, so the ownership and the
 * bound object are checked here, and a key of neither kind is no key.
 */
async function located(deps: Deps, caller: Caller, id: string) {
	const { user, bound } = caller;
	const key = await deps.keys.get(id).then(undefined, rethrown);
	// A service key has no user: this API neither reads nor revokes it.
	if (key === null || key.userId === null) return null;
	const binds = deps.bound !== undefined;
	if (key.userId === user.id && (!binds || sameBound(key.bound, bound))) {
		return { key, own: true };
	}
	if (bound !== null && sameBound(key.bound, bound)) return { key, own: false };
	return null;
}

/**
 * `Mutation.revokeApiKey`: revokes the caller's own key, or — as `authorize`
 * allows — one bound to the call's object, and answers it as stored after.
 */
export function revokeApiKey(deps: Deps): Mutations['revokeApiKey'] {
	return async (_, { id, boundTo }, ctx) => {
		const caller = await callerOf(deps, ctx, boundTo);
		const { user, bound } = caller;
		const found = await located(deps, caller, id);
		if (found === null) {
			return unknownKey(() => deps.authorize.revoke({ user, bound }, ctx));
		}
		const { key, own } = found;
		await allowed(deps.authorize.revoke({ user, bound, key, own }, ctx));
		// The owner check of the core for one's own key; another's was found
		// bound to the object, which is what `authorize` allowed.
		await deps.keys
			.revoke(key.id, own ? { owner: user } : {})
			.then(undefined, rethrown);
		const after: ApiKey = (await deps.keys
			.get(key.id)
			.then(undefined, rethrown)) ?? {
			...key,
			revokedAt: key.revokedAt ?? new Date(caller.now),
		};
		return apiKeyOut(after, caller.now);
	};
}
