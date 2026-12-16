/** What every passkey field reads: the instance serving the request, bound to the user type and the surfaces it must carry. */

import type { DeviceCookieOptions } from '../device';
import { rethrown } from '../errors';
import { requireUser } from '../helpers';
import { apiOf, type SurfaceSpec } from '../surface/api';
import { requestOf } from '../surface/request';
import type { PasskeyFirstFactorTypeApi } from './first-factor.types';
import type {
	AnyUser,
	Context,
	Current,
	PasskeyAuth,
	PasskeyTypeApi,
} from './types';

/** With `firstFactor` an instance needs no `secondFactor`: the management fields only need `passkeys`. */
const MANAGE: SurfaceSpec<PasskeyTypeApi> = {
	name: 'passkeyResolvers',
	key: 'passkeys',
	complete: (holder) => holder?.passkeys !== undefined,
	missing:
		'auth has no passkeys — give janus() `passkeys`; with several user types, name the one with `type`',
	missingOf: (type) =>
		`auth.${type} has no passkeys — give janus() \`passkeys\`, and name a user type that exists`,
};

const SURFACE: SurfaceSpec<PasskeyTypeApi> = {
	name: 'passkeyResolvers',
	key: 'passkeys',
	complete: (holder) =>
		holder?.passkeys !== undefined &&
		holder.secondFactor?.confirmPasskey !== undefined,
	missing:
		'auth has no passkeys — give janus() `passkeys` and a `secondFactor`; with several user types, name the one with `type`',
	missingOf: (type) =>
		`auth.${type} has no passkeys — give janus() \`passkeys\` and a \`secondFactor\`, and name a user type that exists`,
};

const FIRST_FACTOR: SurfaceSpec<PasskeyFirstFactorTypeApi> = {
	name: 'passkeyResolvers',
	key: 'passkeys',
	complete: (holder) =>
		typeof holder?.passkeys?.signInOptions === 'function' &&
		typeof holder.passkeys.signIn === 'function',
	missing:
		'firstFactor needs an auth with passkeys.firstFactor — give janus() `passkeys: { firstFactor: true }`',
	missingOf: (type) =>
		`firstFactor needs auth.${type} with passkeys.firstFactor — give janus() \`passkeys: { firstFactor: true }\`, and name a user type that exists`,
};

/** What `passkeyResolvers()` resolves from one instance: the calls every field makes. */
export interface Bound {
	readonly auth: PasskeyAuth;
	readonly api: PasskeyTypeApi;
	readonly first: PasskeyFirstFactorTypeApi | undefined;
	session(ctx: Context): Promise<Current | null>;
	userOf(ctx: Context): Promise<AnyUser>;
}

/** Binds an instance to the user type and the surfaces it must carry; throws a `TypeError` when one is missing. */
export function binder(
	type: string | undefined,
	firstFactor: boolean,
): (auth: PasskeyAuth) => Bound {
	const only = type === undefined ? {} : { type };
	return (auth) => ({
		auth,
		api: apiOf<PasskeyTypeApi>(auth, type, firstFactor ? MANAGE : SURFACE),
		first: firstFactor
			? apiOf<PasskeyFirstFactorTypeApi>(auth, type, FIRST_FACTOR)
			: undefined,
		session: (ctx) =>
			auth
				.authenticate(requestOf(ctx, 'passkeyResolvers'), only)
				.then(undefined, rethrown),
		// `ctx.janus` is what `useJanus()` puts on every context.
		userOf: (ctx) =>
			requireUser<AnyUser>(
				ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
				only,
			),
	});
}

/** What every field's resolver reads. */
export interface Deps {
	readonly answerToken: boolean;
	/** The device cookie's attributes, or `undefined` when devices are not tracked. */
	readonly device: DeviceCookieOptions | undefined;
	/** The `signInGuard` option: refuses `passkeySignIn` and `confirmSecondFactorPasskey` before the session exists. */
	readonly signInGuard:
		| ((user: AnyUser, ctx: Context) => void | Promise<void>)
		| undefined;
	/** The instance serving this request, bound. */
	bound(ctx: Context): Promise<Bound>;
}
