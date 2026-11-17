/**
 * Social sign-in as application code sees it: the `social` surface
 * `janus()` adds when a user type configures `social`, and what its flows
 * answer.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { JanusConfig } from '../config';
import type { LoginOf, TypesOf, UserOfType } from './inference';
import type { Authenticated } from './session';
import type { SecondFactorRequired, SignedIn, SignInOptions } from './sign-in';
import type { UserRef } from './user';

/** One linked social account, as application code sees it. */
export interface SocialLink {
	/** The application's name for the provider (`'google'`). */
	readonly provider: string;
	/** The provider's identifier of the account. Keep it out of logs and events. */
	readonly accountId: string;
	/** The e-mail the provider reported when the account was linked, or `null`. */
	readonly email: string | null;
	readonly linkedAt: Date;
}

/**
 * A flow begun: send the visitor to `url`, with the flow kept until the
 * callback. **`flow` is a secret** like a session token: it goes in
 * `setCookie`'s `HttpOnly` cookie (or, behind a BFF, in one of its own) and
 * comes back to `social.complete`; never in a URL or a log.
 */
export interface SocialFlowStart {
	/** The provider's authorization URL. */
	readonly url: string;
	/** The flow's secret and contents: the flow cookie's value. */
	readonly flow: string;
	/** When the flow lapses (`tokens.socialFlow`, ten minutes by default). */
	readonly expiresAt: Date;
	/** The flow cookie as a `Set-Cookie` value: `HttpOnly`, `SameSite=Lax`. */
	readonly setCookie: string;
}

/**
 * A per-request step-up for `social.start` / `social.link`: what to ask the
 * provider for beyond a plain sign-in, at least one of the two. The provider
 * must set `supportsStepUp`, else `start` throws a `TypeError`.
 *
 * `acrValues` are the authentication context classes wanted (`acr_values`),
 * best first; the identity must come back with one of them. `maxAge` is how
 * old, in seconds (0 to 2 592 000), the user's last active authentication at
 * the provider may be (`max_age`), with a 60 s tolerance either way, so `0`
 * means roughly "just now".
 */
export type SocialStepUp =
	| {
			readonly acrValues: readonly string[];
			readonly maxAge?: number;
	  }
	| {
			readonly acrValues?: readonly string[];
			readonly maxAge: number;
	  };

/**
 * What a flow that asked for a step-up and got it carries: what was asked
 * (`acrValues`, `maxAge`, `null` for a part not asked) and what the provider
 * reported (`acr`, `authTime`, `null` when it reported none and none was
 * needed). **A plain flow answers `stepUp: null`**: an application that needs
 * the step-up checks `result.stepUp !== null` itself, since a flow cookie
 * from a plain `start` completes at the same callback.
 */
export interface SocialStepUpProof {
	readonly acrValues: readonly string[] | null;
	readonly maxAge: number | null;
	readonly acr: string | null;
	readonly authTime: Date | null;
}

/**
 * A link flow completed: the signed-in user now has the account. Not a
 * sign-in, so there is no session.
 */
export interface SocialLinked<U> {
	readonly status: 'linked';
	readonly user: U;
	readonly link: SocialLink;
	/** The path the flow was started with, or `null`. */
	readonly returnTo: string | null;
	/** The step-up the flow asked for and proved, or `null` for a plain flow. */
	readonly stepUp: SocialStepUpProof | null;
}

/**
 * What `social.complete` answers: switch on `status`.
 *
 * Both sign-in variants carry `provider`, the application's name for the
 * provider that vouched.
 *
 * - `signedIn`: a session, as every sign-in answers. `created` is whether a
 *   user was made for this account; `linked` whether this call linked the
 *   account (a sign-up or a match by e-mail), `false` for an account that was
 *   linked already.
 * - `secondFactor`: the user has an active second factor; confirm it with
 *   `secondFactor.confirm`. Present only when `Challenge` is.
 * - `linked`: a link flow completed.
 *
 * `returnTo` is the path to send the visitor on to, or `null`. `stepUp` is
 * the proof of the step-up the flow asked for, or `null` for a plain flow;
 * on `secondFactor` it is echoed here, not again at `secondFactor.confirm`.
 */
export type SocialCompleted<
	U,
	Challenge extends SecondFactorRequired = SecondFactorRequired,
> =
	| (SignedIn<U> & {
			readonly provider: string;
			readonly created: boolean;
			readonly linked: boolean;
			readonly returnTo: string | null;
			readonly stepUp: SocialStepUpProof | null;
	  })
	| (Challenge & {
			readonly provider: string;
			readonly returnTo: string | null;
			readonly stepUp: SocialStepUpProof | null;
	  })
	| SocialLinked<U>;

type IsUnion<T, All = T> = T extends unknown
	? [All] extends [T]
		? false
		: true
	: never;

/** `type` is optional when one user type has `social`, required when several do. */
type TypeOption<T extends string> = [T] extends [never]
	? { readonly type?: never }
	: true extends IsUnion<T>
		? { readonly type: T }
		: { readonly type?: T };

/**
 * `auth.social` — only on an instance where a user type configures `social`.
 * `U` is the users of those types, `T` their names and `P` the providers they
 * name; `Challenge` is `SecondFactorRequired` when a second factor may be asked.
 */
export interface SocialApi<
	U extends { readonly type: string },
	T extends string,
	P extends string,
	Challenge extends SecondFactorRequired = SecondFactorRequired,
> {
	readonly social: {
		/**
		 * Begins a sign-in with `provider`. Answers where to send the visitor and
		 * the flow to keep until the callback. `returnTo` is a path of this site
		 * (`RETURN_TO_INVALID` otherwise); `type` is needed only when several
		 * user types configure `social`.
		 *
		 * `stepUp` asks the provider for more than a plain sign-in (`acr_values`,
		 * `max_age`), and `complete` refuses with `SOCIAL_STEP_UP_UNMET` an
		 * identity that does not prove it. A provider without `supportsStepUp`
		 * makes `start` throw a `TypeError`; a malformed `stepUp` too.
		 *
		 * `SOCIAL_PROVIDER_UNKNOWN` for a provider the type does not configure;
		 * `PROVIDER_ERROR` when the provider could not be reached.
		 */
		start(
			options: TypeOption<T> & {
				readonly provider: P;
				readonly returnTo?: string;
				readonly stepUp?: SocialStepUp;
			},
		): Promise<SocialFlowStart>;

		/**
		 * Begins linking an account to the signed-in user, **behind a fresh
		 * proof** (`social.freshWithin`, ten minutes by default): else
		 * `STEP_UP_REQUIRED`. Takes the session `authenticate` answered, never a
		 * bare id, since freshness is the session's.
		 */
		link(
			current: Authenticated<U>,
			options: {
				readonly provider: P;
				readonly returnTo?: string;
				readonly stepUp?: SocialStepUp;
			},
		): Promise<SocialFlowStart>;

		/**
		 * Completes the flow with the provider's callback: `callback` is the
		 * callback URL's query parameters, `flow` the value `start` or `link`
		 * answered (the cookie), `current` the signed-in user of a link flow.
		 *
		 * Rejects with `FLOW_MISMATCH` (no cookie, a foreign `state`, a changed
		 * cookie, a link flow completed by someone else), `FLOW_PURPOSE_MISMATCH`
		 * (the flow is not of the `purpose` expected), `FLOW_EXPIRED`,
		 * `PROVIDER_ERROR`, `SOCIAL_ACCOUNT_TAKEN`, `EMAIL_NOT_VERIFIED_FOR_LINK`,
		 * `SIGN_UP_DISABLED`, `EMAIL_UNVERIFIED`, `USER_INACTIVE` and, for a flow
		 * that asked for a `stepUp`, `SOCIAL_STEP_UP_UNMET`. The flow is
		 * spent whatever happens after the `state` matched; clear the cookie.
		 * Takes the device options of every sign-in.
		 */
		complete(
			input: {
				readonly callback: URLSearchParams;
				readonly flow: string;
				/**
				 * What the caller expects the flow to be: `'signIn'` for one
				 * `start` began, `'link'` for one `link` began. A flow of the
				 * other kind is refused with `FLOW_PURPOSE_MISMATCH`, spent,
				 * before the provider is called and before any link or session.
				 * Left out, either kind is accepted. Pass it wherever the
				 * endpoint is only for one of them.
				 */
				readonly purpose?: 'signIn' | 'link';
				readonly current?:
					| {
							readonly user: { readonly id: string };
					  }
					| null
					| undefined;
			},
			options?: SignInOptions,
		): Promise<SocialCompleted<U, Challenge>>;

		/**
		 * Deletes one of the user's links. `true` when this call deleted it,
		 * `false` for one that is not theirs or not there. `LAST_SIGN_IN_METHOD`
		 * when it is the user's only way to sign in: a password, another link, or,
		 * on a type with no password, a verified e-mail.
		 */
		unlink(
			user: UserRef,
			link: { readonly provider: P; readonly accountId: string },
		): Promise<boolean>;

		/** The user's links, oldest first; none for an unknown user. */
		list(user: UserRef): Promise<readonly SocialLink[]>;

		/** The flow cookie. Synchronous. */
		readonly cookie: {
			readonly name: string;
			serialize(flow: string, expiresAt: Date): string;
			clear(): string;
		};
	};
}

/** The user types that configure `social`, by name. */
type SocialNames<C> = {
	[K in keyof TypesOf<C> & string]: TypesOf<C>[K] extends {
		readonly social: { readonly providers: object };
	}
		? K
		: never;
}[keyof TypesOf<C> & string];

/** The providers those types name. */
type SocialProviders<C> = {
	[K in SocialNames<C>]: TypesOf<C>[K] extends {
		readonly social: { readonly providers: infer P };
	}
		? keyof P & string
		: never;
}[SocialNames<C>];

/** Whether `social.complete` may ask for a second factor: a social type with a password, in an instance with a `secondFactor`. */
type SocialChallenge<C, TwoFactor extends boolean> = TwoFactor extends true
	? true extends {
			[K in SocialNames<C>]: [LoginOf<TypesOf<C>[K]>] extends [never]
				? false
				: true;
		}[SocialNames<C>]
		? SecondFactorRequired
		: never
	: never;

/**
 * `auth.social` — only when a user type configures `social`, with the
 * providers it names as the only ones its calls take.
 */
export type SocialOf<C extends JanusConfig, TwoFactor extends boolean> = [
	SocialNames<C>,
] extends [never]
	? unknown
	: SocialApi<
			{
				[K in SocialNames<C>]: UserOfType<K, TypesOf<C>[K]>;
			}[SocialNames<C>],
			SocialNames<C>,
			SocialProviders<C>,
			SocialChallenge<C, TwoFactor>
		>;
