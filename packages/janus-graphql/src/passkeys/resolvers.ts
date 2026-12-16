/**
 * The resolvers of the passkey SDL: two `Query` fields and four `Mutation`
 * fields. A completed passkey sign-in sets the session cookie and the device
 * cookie through `useJanus()`'s `onResponse`, as a renewed session is.
 */

import { deviceOf } from '../device';
import { denial, rethrown } from '../errors';
import { noStoreOf } from '../renewal';
import { requestOf } from '../surface/request';
import { signedInAnswer } from '../surface/signed-in';
import { type Bound, binder, type Deps } from './deps';
import type { PasskeyAuthSource } from './first-factor.types';
import { jsonOf, passkeyOut } from './shape';
import { passkeySignIn, passkeySignInOptions } from './sign-in.resolvers';
import type {
	Context,
	PasskeyAuth,
	PasskeyResolvers,
	PasskeyResolversOptions,
} from './types';

/**
 * The resolvers of the passkey SDL. A refusal of the core —
 * `PASSKEY_INVALID`, `PASSKEY_TAKEN`, `PASSKEY_LIMIT`, `STEP_UP_REQUIRED`,
 * `CODE_INVALID`, `TOKEN_UNKNOWN`… — is rethrown as its `GraphQLError`, so
 * `janusMaskError()` answers its code and status. Needs `useJanus()` for the
 * directives and to set the cookies of a completed sign-in. Throws a
 * `TypeError` at wiring when `janus()` was given no `passkeys`.
 *
 * ```ts
 * const resolvers = mergeResolvers([passkeyResolvers({ auth }), mine]);
 * ```
 *
 * `Query` and `Mutation` are keys of the map: merge it with yours rather than
 * spreading over them.
 */
export function passkeyResolvers<
	A extends PasskeyAuth,
	const T extends string = never,
	const F extends boolean = false,
	Ctx = Context,
>(options: PasskeyResolversOptions<A, T, F, Ctx>): PasskeyResolvers<F> {
	const { answerToken = false, firstFactor = false } = options;
	const source = options.auth as PasskeyAuthSource<PasskeyAuth, Context>;
	const type: string | undefined = options.type;
	const device = options.device === true ? {} : options.device;
	if (
		options.signInGuard !== undefined &&
		typeof options.signInGuard !== 'function'
	) {
		throw new TypeError('passkeyResolvers: signInGuard must be a function.');
	}
	const bind = binder(type, firstFactor === true);
	// An instance is bound once, at wiring; a function is asked on every field.
	const fixed = typeof source === 'function' ? undefined : bind(source);
	const chosenBefore = new WeakMap<object, Bound>();
	const deps: Deps = {
		answerToken,
		device,
		signInGuard: options.signInGuard as Deps['signInGuard'],
		bound: async (ctx) => {
			if (fixed !== undefined) return fixed;
			const chosen = await (source as (ctx: Context) => unknown)(ctx);
			if (chosen === null || chosen === undefined) {
				throw denial('UNAUTHENTICATED');
			}
			const instance = chosen as PasskeyAuth;
			const known = chosenBefore.get(instance);
			if (known !== undefined) return known;
			const made = bind(instance);
			chosenBefore.set(instance, made);
			return made;
		},
	};
	const map: PasskeyResolvers = {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: {
			passkeys: passkeys(deps),
			passkeyRegistrationOptions: passkeyRegistrationOptions(deps),
			...(firstFactor === true
				? { passkeySignInOptions: passkeySignInOptions(deps) }
				: {}),
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			registerPasskey: registerPasskey(deps),
			renamePasskey: renamePasskey(deps),
			removePasskey: removePasskey(deps),
			confirmSecondFactorPasskey: confirmSecondFactorPasskey(deps),
			...(firstFactor === true ? { passkeySignIn: passkeySignIn(deps) } : {}),
		},
	};
	// The two sign-in fields are spread exactly when `firstFactor === true`,
	// which is what `F` carries; the compiler cannot relate the two.
	return map as PasskeyResolvers<F>;
}

type Queries = PasskeyResolvers['Query'];
type Mutations = PasskeyResolvers['Mutation'];

/** `Query.passkeys`: the signed-in user's passkeys, oldest first. */
function passkeys({ bound }: Deps): Queries['passkeys'] {
	return async (_, __, ctx) => {
		const { api, userOf } = await bound(ctx);
		const user = await userOf(ctx);
		const held = await api.passkeys.list(user).then(undefined, rethrown);
		return held.map(passkeyOut);
	};
}

/** `Query.passkeyRegistrationOptions`: a challenge, and the options the browser needs. */
function passkeyRegistrationOptions({
	bound,
}: Deps): Queries['passkeyRegistrationOptions'] {
	return async (_, __, ctx) => {
		const { api, userOf } = await bound(ctx);
		const user = await userOf(ctx);
		const made = await api.passkeys
			.registrationOptions(user)
			.then(undefined, rethrown);
		// The challenge is single-use: no cache keeps it.
		noStoreOf(ctx);
		return {
			options: JSON.stringify(made.options),
			challenge: made.challenge,
			expiresAt: made.expiresAt.toISOString(),
		};
	};
}

/** `Mutation.registerPasskey`: finishes a registration; the core asks for a fresh session. */
function registerPasskey({ bound }: Deps): Mutations['registerPasskey'] {
	return async (_, { challenge, response, name }, ctx) => {
		const { api, session } = await bound(ctx);
		const current = await session(ctx);
		if (current === null) throw denial('UNAUTHENTICATED');
		const parsed = jsonOf(response, 'response');
		return passkeyOut(
			await api.passkeys
				.register(current, { challenge, response: parsed, name })
				.then(undefined, rethrown),
		);
	};
}

/** `Mutation.renamePasskey`: true when one of the user's passkeys was renamed. */
function renamePasskey({ bound }: Deps): Mutations['renamePasskey'] {
	return async (_, { credentialId, name }, ctx) => {
		const { api, userOf } = await bound(ctx);
		const user = await userOf(ctx);
		return api.passkeys
			.rename(user, credentialId, name)
			.then(undefined, rethrown);
	};
}

/** `Mutation.removePasskey`: true when this call removed one; the core asks for a fresh session. */
function removePasskey({ bound }: Deps): Mutations['removePasskey'] {
	return async (_, { credentialId }, ctx) => {
		const { api, session } = await bound(ctx);
		const current = await session(ctx);
		if (current === null) throw denial('UNAUTHENTICATED');
		return api.passkeys.remove(current, credentialId).then(undefined, rethrown);
	};
}

/**
 * `Mutation.confirmSecondFactorPasskey`: redeems a sign-in's challenge with
 * the browser's assertion; sets the session cookie, or answers its token
 * with `answerToken`; with `device`, tracks the device and sets its cookie.
 */
function confirmSecondFactorPasskey({
	bound,
	answerToken,
	device,
	signInGuard,
}: Deps): Mutations['confirmSecondFactorPasskey'] {
	return async (_, { challenge, assertion }, ctx) => {
		const { auth, api } = await bound(ctx);
		const request = requestOf(ctx, 'passkeyResolvers');
		const parsed = jsonOf(assertion, 'assertion');
		// `firstFactor: true` does not need a `secondFactor`; this field does.
		if (api.secondFactor?.confirmPasskey === undefined) {
			throw new TypeError(
				'passkeyResolvers: confirmSecondFactorPasskey needs janus() `secondFactor`.',
			);
		}
		const done = await api.secondFactor
			.confirmPasskey(
				challenge,
				parsed,
				device === undefined && signInGuard === undefined
					? undefined
					: {
							...(device === undefined
								? {}
								: { device: deviceOf(request, device) }),
							...(signInGuard === undefined
								? {}
								: { guard: (user) => signInGuard(user, ctx) }),
						},
			)
			.then(undefined, rethrown);
		return {
			...signedInAnswer({ auth, answerToken, device }, request, done),
			method: 'passkey',
		};
	};
}
