/**
 * The resolvers of the passkey SDL: two `Query` fields and four `Mutation`
 * fields. A completed passkey sign-in sets the session cookie and the device
 * cookie through `useJanus()`'s `onResponse`, as a renewed session is.
 */

import { type DeviceCookieOptions, deviceOf, sendDevice } from '../device';
import { denial, rethrown } from '../errors';
import { requireUser } from '../helpers';
import { sendCookie } from '../renewal';
import { jsonOf, passkeyOut, requestOf } from './shape';
import type {
	AnyUser,
	Context,
	Current,
	PasskeyAuth,
	PasskeyResolvers,
	PasskeyResolversOptions,
	PasskeyTypeApi,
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
>(options: PasskeyResolversOptions<A, T>): PasskeyResolvers {
	const { answerToken = false } = options;
	const auth: PasskeyAuth = options.auth;
	const type: string | undefined = options.type;
	const device = options.device === true ? {} : options.device;
	const api = apiOf(auth, type);
	const only = type === undefined ? {} : { type };
	const deps: Deps = {
		auth,
		api,
		answerToken,
		device,
		session: (ctx) =>
			auth.authenticate(requestOf(ctx), only).then(undefined, rethrown),
		// `ctx.janus` is what `useJanus()` puts on every context.
		userOf: (ctx) =>
			requireUser<AnyUser>(
				ctx as { readonly janus: { user(): Promise<AnyUser | null> } },
				type === undefined ? {} : { type },
			),
	};
	return {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: {
			passkeys: passkeys(deps),
			passkeyRegistrationOptions: passkeyRegistrationOptions(deps),
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			registerPasskey: registerPasskey(deps),
			renamePasskey: renamePasskey(deps),
			removePasskey: removePasskey(deps),
			confirmSecondFactorPasskey: confirmSecondFactorPasskey(deps),
		},
	};
}

/** The surface of the user type: the instance itself with one type, `auth[type]` with several. */
function apiOf(auth: PasskeyAuth, type: string | undefined): PasskeyTypeApi {
	const top = auth as unknown as Partial<PasskeyTypeApi>;
	// One user type puts the surface on `auth`; several, under the type's name.
	const holder: Partial<PasskeyTypeApi> | undefined =
		type === undefined || top.passkeys !== undefined
			? top
			: (
					auth as unknown as Record<string, Partial<PasskeyTypeApi> | undefined>
				)[type];
	if (
		holder?.passkeys === undefined ||
		holder.secondFactor?.confirmPasskey === undefined
	) {
		throw new TypeError(
			type === undefined
				? 'passkeyResolvers(): auth has no passkeys — give janus() `passkeys` and a `secondFactor`; with several user types, name the one with `type`'
				: `passkeyResolvers(): auth.${type} has no passkeys — give janus() \`passkeys\` and a \`secondFactor\`, and name a user type that exists`,
		);
	}
	return holder as PasskeyTypeApi;
}

/** What every field's resolver reads, resolved once by `passkeyResolvers()`. */
interface Deps {
	readonly auth: PasskeyAuth;
	readonly api: PasskeyTypeApi;
	readonly answerToken: boolean;
	/** The device cookie's attributes, or `undefined` when devices are not tracked. */
	readonly device: DeviceCookieOptions | undefined;
	session(ctx: Context): Promise<Current | null>;
	userOf(ctx: Context): Promise<AnyUser>;
}

type Queries = PasskeyResolvers['Query'];
type Mutations = PasskeyResolvers['Mutation'];

/** `Query.passkeys`: the signed-in user's passkeys, oldest first. */
function passkeys({ api, userOf }: Deps): Queries['passkeys'] {
	return async (_, __, ctx) => {
		const user = await userOf(ctx);
		const held = await api.passkeys.list(user).then(undefined, rethrown);
		return held.map(passkeyOut);
	};
}

/** `Query.passkeyRegistrationOptions`: a challenge, and the options the browser needs. */
function passkeyRegistrationOptions({
	api,
	userOf,
}: Deps): Queries['passkeyRegistrationOptions'] {
	return async (_, __, ctx) => {
		const user = await userOf(ctx);
		const made = await api.passkeys
			.registrationOptions(user)
			.then(undefined, rethrown);
		return {
			options: JSON.stringify(made.options),
			challenge: made.challenge,
			expiresAt: made.expiresAt.toISOString(),
		};
	};
}

/** `Mutation.registerPasskey`: finishes a registration; the core asks for a fresh session. */
function registerPasskey({ api, session }: Deps): Mutations['registerPasskey'] {
	return async (_, { challenge, response, name }, ctx) => {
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
function renamePasskey({ api, userOf }: Deps): Mutations['renamePasskey'] {
	return async (_, { credentialId, name }, ctx) => {
		const user = await userOf(ctx);
		return api.passkeys
			.rename(user, credentialId, name)
			.then(undefined, rethrown);
	};
}

/** `Mutation.removePasskey`: true when this call removed one; the core asks for a fresh session. */
function removePasskey({ api, session }: Deps): Mutations['removePasskey'] {
	return async (_, { credentialId }, ctx) => {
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
	auth,
	api,
	answerToken,
	device,
}: Deps): Mutations['confirmSecondFactorPasskey'] {
	return async (_, { challenge, assertion }, ctx) => {
		const request = requestOf(ctx);
		const parsed = jsonOf(assertion, 'assertion');
		const done = await api.secondFactor
			.confirmPasskey(
				challenge,
				parsed,
				device === undefined
					? undefined
					: { device: deviceOf(request, device) },
			)
			.then(undefined, rethrown);
		if (!answerToken) {
			sendCookie(request, auth.cookie.serialize(done.token, done.session));
		}
		if (device !== undefined && done.deviceToken !== null) {
			sendDevice(request, done.deviceToken, device);
		}
		return {
			user: done.user,
			token: answerToken ? done.token : null,
			userId: done.user.id,
			expiresAt: done.session.expiresAt.toISOString(),
			newDevice: done.newDevice,
		};
	};
}
