/** What every field's resolver reads, resolved once by `secondFactorResolvers()`. */

import { type Duration, parseDuration } from '@softistx/janus';
import type { DeviceCookieOptions } from '../../device';
import { denial, rethrown } from '../../errors';
import { requireFresh } from '../../fresh';
import { requireUser } from '../../helpers';
import { apiOf, type SurfaceSpec } from '../../surface/api';
import { requestOf } from '../../surface/request';
import type {
	AnyUser,
	Context,
	Current,
	SecondFactorAction,
	SecondFactorAuth,
	SecondFactorAuthSource,
	SecondFactorResolversOptions,
	SecondFactorTypeApi,
} from '../types';

export interface Deps {
	readonly auth: SecondFactorAuth;
	readonly api: SecondFactorTypeApi;
	readonly answerToken: boolean;
	/** The device cookie's attributes, or `undefined` when devices are not tracked. */
	readonly device: DeviceCookieOptions | undefined;
	readonly freshWithin: Exclude<Duration, number> | undefined;
	readonly freshMs: number | undefined;
	readonly options: SecondFactorResolversOptions<
		SecondFactorAuth,
		string,
		never
	>;
	/** The request's session; null for no credential and for an API key, which is no session. */
	session(ctx: Context): Promise<Current | null>;
	/** `ctx.janus`'s user: for the reads of the viewer's own status. */
	userOf(ctx: Context): Promise<AnyUser>;
}

/** What `depsOf()` answers: the bound instance serving this request. */
export type DepsSource = (ctx: Context) => Promise<Deps>;

/**
 * The instance of each request, bound. A given instance is bound once, at
 * wiring (a missing surface is a `TypeError` then); a function is asked on
 * every field, and its answer bound once per instance (a missing surface is
 * a `TypeError` on that request).
 */
export function depsOf(
	options: SecondFactorResolversOptions<SecondFactorAuth, string, never>,
): DepsSource {
	const type: string | undefined = options.type;
	const only = type === undefined ? {} : { type };
	const { freshWithin } = options;
	if (freshWithin !== undefined && typeof freshWithin !== 'string') {
		throw new TypeError(
			"secondFactorResolvers(): freshWithin is a duration with its unit, such as '10m'",
		);
	}
	if (
		options.signInGuard !== undefined &&
		typeof options.signInGuard !== 'function'
	) {
		throw new TypeError(
			'secondFactorResolvers(): signInGuard must be a function',
		);
	}
	const bind = (auth: SecondFactorAuth): Deps => ({
		auth,
		api: apiOf<SecondFactorTypeApi>(auth, type, SURFACE),
		answerToken: options.answerToken ?? false,
		device: options.device === true ? {} : options.device,
		freshWithin,
		freshMs:
			freshWithin === undefined
				? undefined
				: parseDuration(freshWithin, 'secondFactorResolvers(): freshWithin'),
		options,
		session: (ctx) =>
			auth
				.authenticate(requestOf(ctx, 'secondFactorResolvers'), only)
				.then(undefined, rethrown),
		// `ctx.janus` is what `useJanus()` puts on every context.
		userOf: (ctx) =>
			requireUser<AnyUser>(
				ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
				type === undefined ? {} : { type },
			),
	});
	const source = options.auth as SecondFactorAuthSource<
		SecondFactorAuth,
		Context
	>;
	const fixed = typeof source === 'function' ? undefined : bind(source);
	const chosenBefore = new WeakMap<object, Deps>();
	return async (ctx) => {
		if (fixed !== undefined) return fixed;
		const chosen = await (source as (ctx: Context) => unknown)(ctx);
		if (chosen === null || chosen === undefined) {
			throw denial('UNAUTHENTICATED');
		}
		const instance = chosen as SecondFactorAuth;
		const known = chosenBefore.get(instance);
		if (known !== undefined) return known;
		const made = bind(instance);
		chosenBefore.set(instance, made);
		return made;
	};
}

const SURFACE: SurfaceSpec<SecondFactorTypeApi> = {
	name: 'secondFactorResolvers',
	key: 'secondFactor',
	complete: (holder) => holder?.secondFactor !== undefined,
	missing:
		'auth has no secondFactor surface — pass what janus() answered; with several user types, name the one with `type`',
	missingOf: (type) =>
		`auth.${type} has no secondFactor — give janus() \`secondFactor\`, and name a user type that exists`,
};

/**
 * The request's session, or `UNAUTHENTICATED`: an API key is no session, so
 * under `useJanus({ apiKey: true })` it cannot change its owner's factor or
 * touch their step-ups.
 */
export async function sessionOrDeny(
	deps: Deps,
	ctx: Context,
): Promise<Current> {
	const current = await deps.session(ctx);
	if (current === null) throw denial('UNAUTHENTICATED');
	return current;
}

/**
 * The user of a write, once the request's session is proved, fresh when
 * `freshWithin` is given, and let through by the `guard` hook.
 */
export async function writer(
	deps: Deps,
	action: SecondFactorAction,
	ctx: Context,
): Promise<AnyUser> {
	const { user } = await sessionOrDeny(deps, ctx);
	if (deps.freshWithin !== undefined) {
		await requireFresh(
			ctx as Parameters<typeof requireFresh>[0],
			deps.freshWithin,
		);
	}
	await deps.options.guard?.(action, user, ctx);
	return user;
}
