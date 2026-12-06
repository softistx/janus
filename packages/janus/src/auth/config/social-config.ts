/**
 * Social sign-in, as a user type configures it, and the seam a provider
 * plugs into. **The core does no HTTP and knows no protocol**: a provider
 * (`@softistx/janus-social`, or the application's own) answers the two calls
 * of `SocialProvider`, and everything else — the flow's state, the account
 * links, the sessions — is this package's.
 */

import type { Duration } from '../../time/duration';

/**
 * What a provider vouches for about the account that signed in.
 *
 * `accountId` is the provider's own stable identifier of the account (an
 * OIDC `sub`, a numeric GitHub id): the key of the link, written verbatim and
 * compared byte for byte. **`emailVerified` is the provider's claim, and the
 * only thing that lets an e-mail count**: a provider that cannot vouch for an
 * address answers `false`, never `true` by default.
 */
export interface SocialIdentity {
	readonly accountId: string;
	/** The e-mail the provider reported, or `null`. */
	readonly email: string | null;
	/** Whether the provider vouches that the account holds `email`. */
	readonly emailVerified: boolean;
	/**
	 * The person's display name, as the provider reports it. Handed on in the
	 * result's `profile` when non-blank and at most 256 characters.
	 */
	readonly name?: string;
	/**
	 * The person's picture URL, as the provider reports it. Handed on in the
	 * result's `profile` only when it is an absolute `https:` URL of at most
	 * 2048 characters; anything else is dropped. The core never fetches it.
	 */
	readonly picture?: string;
	/**
	 * The person's given name (an OIDC `given_name` claim), trimmed; absent when
	 * the provider sends none or a blank one. GitHub reports none.
	 */
	readonly givenName?: string;
	/** The person's family name (an OIDC `family_name` claim), trimmed; absent as `givenName` is. */
	readonly familyName?: string;
	/**
	 * The person's locale (an OIDC `locale` claim, a BCP 47 tag as sent),
	 * trimmed; absent as `givenName` is. `social.signUp` receives it on its
	 * `SocialProfile`.
	 */
	readonly locale?: string;
	/**
	 * The authentication context class the provider reports the sign-in met (an
	 * OIDC `acr` claim), at most 256 characters. Evidence for a step-up request
	 * (`SocialStepUpRequest.acrValues`): a flow that asked for one and gets no
	 * `acr`, or one it did not list, is refused.
	 */
	readonly acr?: string;
	/**
	 * When the user last actively authenticated at the provider (an OIDC
	 * `auth_time` claim). Evidence for a step-up request's `maxAge`: a flow that
	 * asked for one and gets none, or one that is too old, is refused.
	 */
	readonly authTime?: Date;
	/**
	 * The authentication methods the provider reports the sign-in met (an OIDC
	 * `amr` claim, RFC 8176); the core reads at most 16 values and ignores a
	 * value that is not an array of strings.
	 * Evidence only: it reaches the session's `amr` solely through the
	 * provider's `federatedAmr` mapping.
	 */
	readonly amr?: readonly string[];
}

/**
 * How a provider's reported `acr` / `amr` become methods on the session
 * (`SocialProvider.federatedAmr`). **Set by the application on a provider it
 * trusts, never from a request or a tenant's data**: each key is an upstream
 * value, each entry the RFC 8176 methods it earns the session. Only these
 * methods may be granted: `pwd`, `otp`, `hwk`, `user`, `mfa`, `sms`, `swk`,
 * `pin`, `fpt`, `face`, `iris`, `retina`, `mca`, `sc`, `tel`, `vbm`, `geo`,
 * `kba`, `rba`, `wia`. `fed` is always recorded and needs no entry.
 */
export interface FederatedAmr {
	/** Upstream `acr` value to the methods it proves: `{ 'urn:example:mfa': ['mfa'] }`. */
	readonly acr?: Readonly<Record<string, readonly string[]>>;
	/** Upstream `amr` value to the methods it proves: `{ mfa: ['mfa'], otp: ['otp'] }`. */
	readonly amr?: Readonly<Record<string, readonly string[]>>;
}

/**
 * What one `social.start` / `social.link` asked of the provider beyond a
 * plain sign-in: validated by the core, bound into the flow, and handed to
 * the provider as `flow.stepUp`. `null` for each part that was not asked.
 */
export interface SocialStepUpRequest {
	/** The `acr_values` wanted, in order of preference; `null` for none. */
	readonly acrValues: readonly string[] | null;
	/** The `max_age` wanted, in seconds; `null` for none. */
	readonly maxAge: number | null;
}

/** An identity with the provider it came from: what `social.signUp` is given. */
export interface SocialProfile extends SocialIdentity {
	/** The application's name for the provider (`'google'`). */
	readonly provider: string;
}

/**
 * One external identity provider. Both calls are asynchronous and may throw
 * anything: a `JanusError` (a `SocialError` with `PROVIDER_ERROR`) passes
 * through, any other failure becomes `PROVIDER_ERROR` with the original as its
 * `cause`.
 *
 * The core mints and keeps the flow's secret; `state`, `nonce` and
 * `codeVerifier` are derived from it and handed to the provider, which
 * computes the S256 challenge, owns its redirect URI and its scopes, and
 * checks the callback it is given against the same three values.
 */
export interface SocialProvider {
	/** The URL to send the visitor to. */
	authorizationUrl(flow: {
		readonly state: string;
		readonly nonce: string;
		readonly codeVerifier: string;
		/** The step-up this flow asked for, or `null` for a plain flow. */
		readonly stepUp: SocialStepUpRequest | null;
	}): Promise<URL>;
	/**
	 * Trades the callback's query parameters for the account's identity,
	 * verifying them against `state`, `nonce` and `codeVerifier`. A refused
	 * authorization (`error=access_denied`) is a failure here, not an identity.
	 */
	exchange(flow: {
		readonly callback: URLSearchParams;
		readonly state: string;
		readonly nonce: string;
		readonly codeVerifier: string;
		/** The step-up this flow asked for: the same one `authorizationUrl` saw. */
		readonly stepUp: SocialStepUpRequest | null;
	}): Promise<SocialIdentity>;
	/**
	 * `true` when the provider sends `stepUp` to the authorization server and
	 * reports `acr` / `authTime` on the identity it answers. **Absent or
	 * `false`, a flow asking for a step-up is refused at `start`** with a
	 * `TypeError`, before any token: a provider that ignores `acr_values`
	 * would otherwise look as if it had stepped up.
	 */
	readonly supportsStepUp?: boolean;
	/**
	 * Maps the `acr` / `amr` the provider reports on its identity into the
	 * session's `amr` (alongside `fed`), so step-up policies see the federated
	 * proof. Absent, nothing is mapped: a provider's claims never reach the
	 * session on their own. The provider must report them on the identity
	 * (`acr`, `amr`) after verifying the ID token.
	 */
	readonly federatedAmr?: FederatedAmr;
	/**
	 * Opt in to the provider's proof standing for the user's second factor:
	 * when the session's `amr` (from `federatedAmr`) is multi-factor
	 * (`isMultiFactor`: `mfa`, or `hwk` with `user`), a user with an active
	 * second factor is signed in without the challenge. Off by default and
	 * **set by the application on a provider it trusts**, never from a
	 * request or a tenant's data; without `federatedAmr` it never applies.
	 */
	readonly satisfiesSecondFactor?: boolean;
}

/**
 * Looks a provider up by name at request time: the provider the application
 * keeps outside its configuration (a tenant's own identity provider, read from
 * its database). `null` for a name it does not know.
 */
export type SocialProviderResolver = (
	name: string,
) => Promise<SocialProvider | null>;

/**
 * Decides what a provider-verified sign-in does with a user who holds the
 * e-mail and never proved it (`SocialConfig.unverifiedHolder`): given the
 * holder and the frozen profile, `'replace'` takes the account over,
 * anything else refuses. Answer from the application's own configuration —
 * which provider it trusts for which address — never from the request.
 */
export type SocialUnverifiedHolder = (
	holder: { readonly id: string; readonly type: string },
	profile: SocialProfile,
) => 'refuse' | 'replace' | Promise<'refuse' | 'replace'>;

/** What `SocialConfig` holds whichever way its providers are named. */
interface SocialOptions {
	/**
	 * Creates the user when nobody holds the provider's e-mail: given the
	 * profile, it answers the fields of the new user (no password, no `active`).
	 * The e-mail field must equal the provider's. **Absent or `false`, a stranger
	 * is `SIGN_UP_DISABLED`.** Only on a type whose login is its e-mail — a
	 * type with no password, or `password.login` naming the e-mail field.
	 */
	readonly signUp?: false | ((profile: SocialProfile) => unknown);
	/**
	 * What a sign-in does when the provider vouches for an e-mail that a user
	 * holds **without ever having proved it**. `'refuse'` when absent.
	 *
	 * - `'refuse'`: `EMAIL_NOT_VERIFIED_FOR_LINK`, every time — whoever made
	 *   the account may hold a credential on it, so nothing is linked.
	 * - `'replace'`: the provider's proof is the first proof of the address.
	 *   The user's social links are deleted, then the e-mail is verified with
	 *   the ending of every first proof (the password, the avatar, the second
	 *   factor, the passkeys, the API keys and every session go), then the
	 *   account is linked and signed in, answered with `replaced: true`.
	 * - a function: asked per sign-in, to allow it only for the providers the
	 *   application trusts for that address.
	 *
	 * **`'replace'` trusts the provider's `emailVerified`**: a provider that
	 * vouches for addresses it does not control could take over any unverified
	 * account. A verified user is never replaced, and a provider that does not
	 * vouch never replaces.
	 */
	readonly unverifiedHolder?: 'refuse' | 'replace' | SocialUnverifiedHolder;
	/**
	 * How recently the session must have proved who it is to `social.link`.
	 * `'10m'` when absent.
	 */
	readonly freshWithin?: Duration;
}

/** The providers named in the configuration; `resolveProvider` may add more. */
interface StaticProviders extends SocialOptions {
	/**
	 * The providers, by the application's name for each: lowercase letters,
	 * digits and `-`, starting with a letter, at most 32 characters.
	 */
	readonly providers: { readonly [name: string]: SocialProvider };
	readonly resolveProvider?: SocialProviderResolver;
}

/** Providers known only at request time: `providers` may be left out. */
interface ResolvedProviders extends SocialOptions {
	readonly providers?: { readonly [name: string]: SocialProvider };
	/**
	 * Answers the provider named `name`, **after** the static `providers` (a name
	 * listed there wins) and only for a name that fits the provider-name pattern.
	 * **It must answer the provider for exactly that name**: one provider
	 * answered for every name merges accounts across connections, since a link
	 * is keyed by the name. `null` is `SOCIAL_PROVIDER_UNKNOWN`; a throw — a `StoreFailure` included —
	 * propagates untouched. The answer is checked like a static provider.
	 * Called at `start`, `link` and again at `complete`, so a provider removed
	 * in between refuses the callback.
	 */
	readonly resolveProvider: SocialProviderResolver;
}

/**
 * Social sign-in for one user type. The type must have an e-mail field, and
 * names its providers in `providers`, in `resolveProvider`, or both.
 */
export type SocialConfig = StaticProviders | ResolvedProviders;
