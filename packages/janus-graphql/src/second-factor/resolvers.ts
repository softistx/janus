/**
 * The resolvers of the second-factor SDL: two `Query` fields and eight
 * `Mutation` fields. A completed sign-in sets the session cookie and the
 * device cookie through `useJanus()`'s `onResponse`, as a renewed session is.
 */

import { parseDuration, SecondFactorError } from '@softistx/janus';
import { type DeviceCookieOptions, deviceOf, sendDevice } from '../device';
import { janusGraphQLError, rethrown } from '../errors';
import { requireFresh } from '../fresh';
import { requireUser } from '../helpers';
import { sendCookie } from '../renewal';
import { requestOf } from './shape';
import type {
	AnyUser,
	Context,
	SecondFactorAction,
	SecondFactorAuth,
	SecondFactorResolvers,
	SecondFactorResolversOptions,
	SecondFactorTypeApi,
	SecondFactorViewerFields,
	SignedInOut,
} from './types';

/**
 * The resolvers of the second-factor SDL. A refusal of the core —
 * `CODE_INVALID`, `TOKEN_UNKNOWN`, `SECOND_FACTOR_ACTIVE`,
 * `SECOND_FACTOR_NOT_ENROLLED`, `STEP_UP_REQUIRED`… — is rethrown as its
 * `GraphQLError`, so `janusMaskError()` answers its code and status. Needs
 * `useJanus()` for the directives and to set the cookies of a completed
 * sign-in. Throws a `TypeError` at wiring when `auth` (or `auth[type]`)
 * carries no `secondFactor` surface.
 *
 * ```ts
 * const resolvers = mergeResolvers([secondFactorResolvers({ auth, freshWithin: '10m' }), mine]);
 * ```
 *
 * `Query` and `Mutation` are keys of the map: merge it with yours rather than
 * spreading over them.
 */
export function secondFactorResolvers<
	A extends SecondFactorAuth,
	const T extends string = never,
>(options: SecondFactorResolversOptions<A, T>): SecondFactorResolvers {
	const deps = depsOf(options);
	return {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: {
			secondFactor: status(deps),
			sessionConfirmedUntil: sessionConfirmedUntil(deps),
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			confirmSecondFactor: confirmSecondFactor(deps),
			recoverSecondFactor: recoverSecondFactor(deps),
			enrollSecondFactor: enrollSecondFactor(deps),
			activateSecondFactor: activateSecondFactor(deps),
			regenerateRecoveryCodes: regenerateRecoveryCodes(deps),
			disableSecondFactor: disableSecondFactor(deps),
			requestStepUp: requestStepUp(deps),
			confirmStepUp: confirmStepUp(deps),
		},
	};
}

/**
 * The two fields for your own `Viewer` type — `secondFactor { enabled
 * recoveryCodesLeft }` and `sessionConfirmedUntil` — read from the request's
 * session, with the same options as `secondFactorResolvers`.
 *
 * ```ts
 * resolvers: { Viewer: secondFactorViewerFields({ auth, freshWithin: '10m' }) }
 * ```
 */
export function secondFactorViewerFields<
	A extends SecondFactorAuth,
	const T extends string = never,
>(options: SecondFactorResolversOptions<A, T>): SecondFactorViewerFields {
	const deps = depsOf(options);
	return {
		secondFactor: status(deps),
		sessionConfirmedUntil: sessionConfirmedUntil(deps),
	};
}

/** What every field's resolver reads, resolved once. */
interface Deps {
	readonly auth: SecondFactorAuth;
	readonly api: SecondFactorTypeApi;
	readonly answerToken: boolean;
	readonly device: DeviceCookieOptions | undefined;
	readonly freshWithin: string | undefined;
	readonly freshMs: number | undefined;
	readonly options: SecondFactorResolversOptions;
	session(ctx: Context): ReturnType<SecondFactorAuth['authenticate']>;
	userOf(ctx: Context): Promise<AnyUser>;
}

function depsOf(options: SecondFactorResolversOptions): Deps {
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

type Queries = SecondFactorResolvers['Query'];
type Mutations = SecondFactorResolvers['Mutation'];

/** `secondFactor`: whether the factor is active, and the recovery codes left. */
function status({ api, userOf }: Deps): Queries['secondFactor'] {
	return async (_, __, ctx) => {
		const user = await userOf(ctx);
		if (user.hasSecondFactor !== true) {
			return { enabled: false, recoveryCodesLeft: null };
		}
		const left = await api.secondFactor
			.recoveryCodesLeft(user)
			.then(undefined, rethrown);
		return { enabled: true, recoveryCodesLeft: left };
	};
}

/** `sessionConfirmedUntil`: the session's last proof plus `freshWithin`; null without either. */
function sessionConfirmedUntil({
	session,
	freshMs,
}: Deps): Queries['sessionConfirmedUntil'] {
	return async (_, __, ctx) => {
		if (freshMs === undefined) return null;
		const current = await session(ctx);
		if (current === null) return null;
		return new Date(
			current.session.authenticatedAt.getTime() + freshMs,
		).toISOString();
	};
}

/** The signed-in user of a write: the policy (freshness, then the `guard` hook) has passed. */
async function writer(
	deps: Deps,
	action: SecondFactorAction,
	ctx: Context,
): Promise<AnyUser> {
	const user = await deps.userOf(ctx);
	if (deps.freshWithin !== undefined) {
		await requireFresh(
			ctx as Parameters<typeof requireFresh>[0],
			deps.freshWithin as Exclude<typeof deps.freshWithin, undefined> as never,
		);
	}
	await deps.options.guard?.(action, user, ctx);
	return user;
}

/** The sign-in answered: cookies set, or the token answered; the shape of `SecondFactorSignedIn`. */
function signedIn(
	{ auth, answerToken, device }: Deps,
	request: Request,
	done: {
		readonly user: AnyUser;
		readonly token: string;
		readonly session: { readonly expiresAt: Date };
		readonly newDevice: boolean;
		readonly deviceToken: string | null;
	},
	recoveryCodesLeft: number | null,
): SignedInOut {
	if (!answerToken) {
		sendCookie(
			request,
			auth.cookie.serialize(
				done.token,
				done.session as Parameters<SecondFactorAuth['cookie']['serialize']>[1],
			),
		);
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
		recoveryCodesLeft,
	};
}

/** `confirmSecondFactor`: redeems a sign-in's challenge with the app's code. */
function confirmSecondFactor(deps: Deps): Mutations['confirmSecondFactor'] {
	return async (_, { challenge, code }, ctx) => {
		const request = requestOf(ctx);
		const done = await deps.api.secondFactor
			.confirm(
				challenge,
				code,
				deps.device === undefined
					? undefined
					: { device: deviceOf(request, deps.device) },
			)
			.then(undefined, rethrown);
		return signedIn(deps, request, done, null);
	};
}

/** `recoverSecondFactor`: redeems it with a recovery code. */
function recoverSecondFactor(deps: Deps): Mutations['recoverSecondFactor'] {
	return async (_, { challenge, recoveryCode }, ctx) => {
		const request = requestOf(ctx);
		const done = await deps.api.secondFactor
			.recover(
				challenge,
				recoveryCode,
				deps.device === undefined
					? undefined
					: { device: deviceOf(request, deps.device) },
			)
			.then(undefined, rethrown);
		return signedIn(deps, request, done, done.recoveryCodesLeft);
	};
}

/** `enrollSecondFactor`: the secret and the URI to show as a QR code. */
function enrollSecondFactor(deps: Deps): Mutations['enrollSecondFactor'] {
	return async (_, __, ctx) => {
		const user = await writer(deps, 'enroll', ctx);
		const { secret, uri } = await deps.api.secondFactor
			.enroll(user)
			.then(undefined, rethrown);
		return { secret, uri };
	};
}

/** `activateSecondFactor`: the first code; answers the ten recovery codes. */
function activateSecondFactor(deps: Deps): Mutations['activateSecondFactor'] {
	return async (_, { code }, ctx) => {
		const user = await writer(deps, 'activate', ctx);
		const { recoveryCodes } = await deps.api.secondFactor
			.activate(user, code)
			.then(undefined, rethrown);
		return { recoveryCodes: [...recoveryCodes] };
	};
}

/** `regenerateRecoveryCodes`: ten new codes on a current code of the app. */
function regenerateRecoveryCodes(
	deps: Deps,
): Mutations['regenerateRecoveryCodes'] {
	return async (_, { code }, ctx) => {
		const user = await writer(deps, 'regenerateRecoveryCodes', ctx);
		const { recoveryCodes } = await deps.api.secondFactor
			.regenerateRecoveryCodes(user, code)
			.then(undefined, rethrown);
		return { recoveryCodes: [...recoveryCodes] };
	};
}

/** The step-up surface, or a wiring `TypeError`: `stepUp` exists on a user type with an e-mail only. */
function stepUpOf(api: SecondFactorTypeApi, caller: string) {
	if (api.stepUp === undefined) {
		throw new TypeError(
			`secondFactorResolvers(): ${caller} needs a step-up — a user type with an e-mail has \`stepUp\``,
		);
	}
	return api.stepUp;
}

/**
 * `disableSecondFactor`: a current code of the app, checked by a step-up of
 * the request's session (five attempts per challenge, counted with the
 * recovery-code tries), then the factor is removed.
 */
function disableSecondFactor(deps: Deps): Mutations['disableSecondFactor'] {
	return async (_, { code }, ctx) => {
		const user = await writer(deps, 'disable', ctx);
		const stepUp = stepUpOf(deps.api, 'disableSecondFactor');
		const issued = await stepUp.request(user).then(undefined, rethrown);
		if (issued.via !== 'secondFactor') {
			throw janusGraphQLError(
				new SecondFactorError(
					'SECOND_FACTOR_NOT_ENROLLED',
					'the user has no active second factor',
				),
			);
		}
		await stepUp
			.confirm(requestOf(ctx), issued.challenge, code)
			.then(undefined, rethrown);
		await deps.api.secondFactor.disable(user).then(undefined, rethrown);
		return true;
	};
}

/** `requestStepUp`: the app's code for a user with a factor, else an e-mailed one through `sendStepUpCode`. */
function requestStepUp(deps: Deps): Mutations['requestStepUp'] {
	return async (_, __, ctx) => {
		const user = await deps.userOf(ctx);
		const issued = await stepUpOf(deps.api, 'requestStepUp')
			.request(user)
			.then(undefined, rethrown);
		if (issued.via === 'email') {
			if (deps.options.sendStepUpCode === undefined) {
				throw new TypeError(
					'secondFactorResolvers(): a step-up by e-mail needs `sendStepUpCode` — give it, or require a second factor of every user',
				);
			}
			await deps.options.sendStepUpCode(issued, ctx);
		}
		return {
			via: issued.via,
			challenge: issued.challenge,
			expiresAt: issued.expiresAt.toISOString(),
		};
	};
}

/** `confirmStepUp`: the code; the request's session is stamped, and answered with its end. */
function confirmStepUp(deps: Deps): Mutations['confirmStepUp'] {
	return async (_, { challenge, code }, ctx) => {
		await deps.userOf(ctx);
		const session = await stepUpOf(deps.api, 'confirmStepUp')
			.confirm(requestOf(ctx), challenge, code)
			.then(undefined, rethrown);
		const at = session.authenticatedAt;
		return {
			confirmedAt: at.toISOString(),
			confirmedUntil:
				deps.freshMs === undefined
					? null
					: new Date(at.getTime() + deps.freshMs).toISOString(),
		};
	};
}
