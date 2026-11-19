/** What every field's resolver reads, resolved once by `apiKeysResolvers()`, and the steps they share. */

import type { ApiKeyBound, Principal } from '@softistx/janus';
import { GraphQLError } from 'graphql';
import { answerOf, clockOf, janusOf } from '../../context';
import { denial, rethrown } from '../../errors';
import { requireUser } from '../../helpers';
import { boundToOf, checkedLifetimes } from '../shape';
import type {
	AnyUser,
	ApiKeyLifetimes,
	ApiKeysAuth,
	ApiKeysAuthorize,
	ApiKeysResolversOptions,
	Context,
} from '../types';

export interface Deps {
	readonly keys: ApiKeysAuth['apiKeys'];
	readonly lifetimes: ApiKeyLifetimes;
	readonly authorize: ApiKeysAuthorize;
	readonly bound: ApiKeysResolversOptions['bound'];
}

export function depsOf(options: ApiKeysResolversOptions): Deps {
	const { auth, authorize } = options;
	if ((auth as Partial<ApiKeysAuth> | undefined)?.apiKeys === undefined) {
		throw new TypeError(
			'apiKeysResolvers(): auth has no apiKeys — give janus() `apiKeys`',
		);
	}
	const hooks = ['create', 'list', 'revoke'] as const;
	if (hooks.some((hook) => typeof authorize?.[hook] !== 'function')) {
		throw new TypeError(
			'apiKeysResolvers(): `authorize` needs `create`, `list` and `revoke` — the core authorises nobody, so say who may manage keys',
		);
	}
	if (options.bound !== undefined && typeof options.bound !== 'function') {
		throw new TypeError(
			'apiKeysResolvers(): `bound` must be a function of the asked id and the context',
		);
	}
	return {
		keys: auth.apiKeys,
		lifetimes: checkedLifetimes(options.lifetimes),
		authorize,
		bound: options.bound,
	};
}

/** Who asks and about which object: the signed-in user, its principal, and the bound object. */
export interface Caller {
	readonly user: AnyUser;
	readonly bound: ApiKeyBound | null;
	/** The request's time, from `useJanus({ clock })`: what a key's `status` is read at. */
	readonly now: number;
}

/**
 * The signed-in user (an API key's owner included), then the object `boundTo`
 * names through the `bound` hook. A `boundTo` without the hook, or one the
 * hook answers `null` for, is `NOT_FOUND`.
 */
export async function callerOf(
	deps: Deps,
	ctx: Context,
	boundTo: string | null | undefined,
): Promise<Caller> {
	const asked = boundToOf(boundTo);
	const user = await requireUser<AnyUser>(
		// `ctx.janus` is what `useJanus()` puts on every context.
		ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
	);
	const now = clockOf(janusOf(ctx, 'apiKeysResolvers()')).now().getTime();
	if (deps.bound === undefined) {
		if (asked !== null) throw denial('NOT_FOUND');
		return { user, bound: null, now };
	}
	const bound = await deps.bound(asked, ctx);
	if (bound === null && asked !== null) throw denial('NOT_FOUND');
	return { user, bound, now };
}

/**
 * What `authenticate` answered for the request: `apiKeys.create` needs the
 * whole principal (its session's freshness), not the user alone.
 */
export async function principalOf(ctx: Context): Promise<Principal<AnyUser>> {
	const janus = janusOf(ctx, 'createApiKey');
	const answered =
		answerOf(janus) ??
		(
			janus as { principal?(): Promise<Principal<AnyUser> | null> }
		).principal?.();
	const principal = await answered?.then(undefined, rethrown);
	if (principal == null) throw denial('UNAUTHENTICATED');
	// A service key has no user: it cannot create a user's key, as on the guards.
	if (principal.via === 'serviceKey') {
		throw denial('FORBIDDEN', undefined, { reason: 'serviceKey' });
	}
	return principal;
}

/** Answers `true` or throws `NOT_FOUND`: a hook's `false` hides the object. */
export async function allowed(answer: boolean | Promise<boolean>) {
	if ((await answer) !== true) throw denial('NOT_FOUND');
}

/**
 * The refusal of an id that names no key the call may reach: the hook is
 * still asked, without the key, so a known and an unknown id take the same
 * path; only a `GraphQLError` it throws (a step-up) gets through, and the
 * answer is otherwise `NOT_FOUND`.
 */
export async function unknownKey(
	ask: () => boolean | Promise<boolean>,
): Promise<never> {
	try {
		await ask();
	} catch (error) {
		if (error instanceof GraphQLError) throw error;
	}
	throw denial('NOT_FOUND');
}

export const sameBound = (
	a: ApiKeyBound | null,
	b: ApiKeyBound | null,
): boolean =>
	a === null || b === null ? a === b : a.type === b.type && a.id === b.id;
