/** What every field's resolver reads, resolved once by `secondFactorResolvers()`. */

import { type Duration, parseDuration } from '@softistx/janus';
import type { DeviceCookieOptions } from '../../device';
import { denial, rethrown } from '../../errors';
import { requireFresh } from '../../fresh';
import { requireUser } from '../../helpers';
import { requestOf } from '../shape';
import type {
	AnyUser,
	Context,
	Current,
	SecondFactorAction,
	SecondFactorAuth,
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
	readonly options: SecondFactorResolversOptions;
	/** The request's session; null for no credential and for an API key, which is no session. */
	session(ctx: Context): Promise<Current | null>;
	/** `ctx.janus`'s user: for the reads of the viewer's own status. */
	userOf(ctx: Context): Promise<AnyUser>;
}

export function depsOf(options: SecondFactorResolversOptions): Deps {
	const auth: SecondFactorAuth = options.auth;
	const type: string | undefined = options.type;
	const only = type === undefined ? {} : { type };
	const { freshWithin } = options;
	if (freshWithin !== undefined && typeof freshWithin !== 'string') {
		throw new TypeError(
			"secondFactorResolvers(): freshWithin is a duration with its unit, such as '10m'",
		);
	}
	return {
		auth,
		api: apiOf(auth, type),
		answerToken: options.answerToken ?? false,
		device: options.device === true ? {} : options.device,
		freshWithin,
		freshMs:
			freshWithin === undefined
				? undefined
				: parseDuration(freshWithin, 'secondFactorResolvers(): freshWithin'),
		options,
		session: (ctx) =>
			auth.authenticate(requestOf(ctx), only).then(undefined, rethrown),
		// `ctx.janus` is what `useJanus()` puts on every context.
		userOf: (ctx) =>
			requireUser<AnyUser>(
				ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
				type === undefined ? {} : { type },
			),
	};
}

/** The surface of the user type: the instance itself with one type, `auth[type]` with several. */
function apiOf(
	auth: SecondFactorAuth,
	type: string | undefined,
): SecondFactorTypeApi {
	const top = auth as unknown as Partial<SecondFactorTypeApi>;
	const holder: Partial<SecondFactorTypeApi> | undefined =
		type === undefined || top.secondFactor !== undefined
			? top
			: (
					auth as unknown as Record<
						string,
						Partial<SecondFactorTypeApi> | undefined
					>
				)[type];
	if (holder?.secondFactor === undefined) {
		throw new TypeError(
			type === undefined
				? 'secondFactorResolvers(): auth has no secondFactor surface — pass what janus() answered; with several user types, name the one with `type`'
				: `secondFactorResolvers(): auth.${type} has no secondFactor — give janus() \`secondFactor\`, and name a user type that exists`,
		);
	}
	return holder as SecondFactorTypeApi;
}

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
