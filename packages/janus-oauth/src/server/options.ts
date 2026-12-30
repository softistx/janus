import { type Clock, type Duration, systemClock } from '@softistx/janus';
import type { AccessTokenClaimsHook } from '../jwt/sign';
import type { SigningKeyStore } from '../keys/store';
import {
	assertDynamicRegistration,
	type OAuthDynamicRegistration,
} from '../registration/dynamic';
import {
	type ClientMetadataFetcher,
	createClientMetadataFetcher,
} from '../registration/metadata';
import { assertOAuthStore } from '../store/methods';
import type { OAuthStore } from '../store/types';
import {
	type AccessTokenScopesHook,
	resolveAccessTokenScopes,
} from './access-token-scopes';
import { resolveDetailTypes } from './authorization-details/options';
import { resolveClientCredentials } from './client-credentials-options';
import {
	type DeviceContext,
	type OAuthDeviceOptions,
	resolveDevice,
} from './device/options';
import {
	type DPoPContext,
	type OAuthDPoPOptions,
	resolveDPoP,
} from './dpop/options';
import {
	type OAuthEventListener,
	type OAuthEvents,
	resolveOAuthEvents,
} from './events';
import { resolveLifetimes } from './lifetimes';
import type {
	OAuthAuth,
	OAuthLifetimes,
	OAuthRegistration,
	OAuthResource,
} from './option-types';
import {
	type OAuthPushedRequestOptions,
	type ParContext,
	resolvePar,
} from './par/options';
import {
	type OAuthAccessTokens,
	resolveAccessTokenClaims,
	resolveSigningKeys,
} from './signing-keys';
import {
	type OAuthTokenExchangeOptions,
	resolveTokenExchange,
	type TokenExchangeContext,
} from './token-exchange/options';
import type { OAuthTokenResponseHook } from './token-response';
import { absoluteUrl } from './url';

export type {
	OAuthAuth,
	OAuthLifetimes,
	OAuthRegistration,
	OAuthResource,
} from './option-types';
export type { OAuthAccessTokens } from './signing-keys';

export interface OAuthServerOptions {
	readonly auth: OAuthAuth;
	readonly store: OAuthStore;
	/** This server's issuer identifier (RFC 8414): an `https:` URL without query or fragment. `http:` is accepted for loopback hosts. Sent as `iss` on every redirect (RFC 9207). */
	readonly issuer: string;
	/** The protected resources, by URL (RFC 8707): a token is bound to exactly one. */
	readonly resources: Readonly<Record<string, OAuthResource>>;
	readonly lifetimes?: OAuthLifetimes;
	/** Default: the system clock. Pass the one given to `janus()` when it is not. */
	readonly clock?: Clock;
	/**
	 * Refuses `approve` unless the signed-in session proved who it is less than
	 * this long ago (`assertFresh`): the application then asks for a step-up.
	 * Needs the `Authenticated` that `consent()` answers, not a bare user.
	 */
	readonly freshWithin?: Duration;
	/** Client registration: dynamic, metadata documents, both or neither (the default). */
	readonly registration?: OAuthRegistration;
	/** The access token format: opaque (the default) or `{ format: 'jwt', keys }`. */
	readonly accessTokens?: OAuthAccessTokens;
	/**
	 * The resource (a key of `resources`) a request without a `resource`
	 * parameter (RFC 8707) is for, at `/authorize` and at the token endpoint.
	 * Omitted: such a request is refused with `invalid_target`.
	 */
	readonly defaultResource?: string;
	/**
	 * Adds fields to the token endpoint's answer, given the issued tokens and
	 * the record context (how `@softistx/janus-oidc` adds `id_token`). It cannot
	 * set `access_token`, `token_type`, `expires_in`, `refresh_token` or
	 * `scope`: returning one rejects with a `TypeError`. A hook that throws
	 * rejects the request, and no token is stored.
	 */
	readonly tokenResponse?: OAuthTokenResponseHook;
	/** Turns on the device authorization grant (RFC 8628): see `OAuthDeviceOptions`. */
	readonly deviceAuthorization?: OAuthDeviceOptions;
	/** Turns on pushed authorization requests (RFC 9126): see `OAuthPushedRequestOptions`. */
	readonly pushedAuthorizationRequests?: OAuthPushedRequestOptions;
	/** Turns on DPoP sender-constrained tokens (RFC 9449): see `OAuthDPoPOptions`. */
	readonly dpop?: OAuthDPoPOptions;
	/** Turns on the token exchange grant (RFC 8693): see `OAuthTokenExchangeOptions`. Clients still list the grant in `grantTypes`. */
	readonly tokenExchange?: OAuthTokenExchangeOptions;
	/**
	 * Turns on the `client_credentials` grant (RFC 6749 §4.4): a confidential
	 * client that lists the grant in `grantTypes` gets an access token of its
	 * own (subject: its client id, no user, no refresh token), for the
	 * resources that opt in (`resources[url].clientCredentials: true`; at least
	 * one must). Default `false`:
	 * the token endpoint answers `unsupported_grant_type` and the metadata
	 * does not list the grant.
	 */
	readonly clientCredentials?: boolean;
	/**
	 * A listener, or a list, called with each `OAuthEvent` (grants, denials,
	 * refresh reuse, client login failures, device decisions, exchanges,
	 * registrations) after the write it reports. Sync or async; an error is
	 * caught and warned about, never failing the request.
	 */
	readonly events?: OAuthEvents;
}

/** What every flow reads: the options, validated once. */
export interface ServerContext {
	readonly auth: OAuthAuth;
	readonly store: OAuthStore;
	readonly issuer: string;
	readonly resources: ReadonlyMap<string, OAuthResource>;
	readonly codeMs: number;
	readonly requestMs: number;
	readonly accessTokenMs: number;
	readonly refreshMs: number;
	readonly refreshMaxMs: number;
	readonly refreshReuseGraceMs: number;
	readonly freshWithin: Duration | undefined;
	readonly dynamicRegistration: OAuthDynamicRegistration;
	/** `null` when metadata documents are off. */
	readonly fetchMetadata: ClientMetadataFetcher | null;
	/** The keys that sign JWT access tokens, or `null` when they are opaque. */
	readonly signingKeys: SigningKeyStore | null;
	/** The hook that adds claims to JWT access tokens, or `null`. */
	readonly accessTokenClaims: AccessTokenClaimsHook | null;
	/** The hook that narrows the scopes of access tokens, or `null`. */
	readonly accessTokenScopes: AccessTokenScopesHook | null;
	/** The resource a request without one is for, or `null`: refused. */
	readonly defaultResource: string | null;
	/** The hook that adds fields to the token answer, or `null`. */
	readonly tokenResponse: OAuthTokenResponseHook | null;
	/** The device grant's settings, or `null` when it is off. */
	readonly device: DeviceContext | null;
	/** The pushed authorization settings, or `null` when they are off. */
	readonly par: ParContext | null;
	/** The DPoP settings, or `null` when they are off. */
	readonly dpop: DPoPContext | null;
	/** The token exchange settings, or `false` when the grant is off. */
	readonly tokenExchange: TokenExchangeContext | false;
	/** Whether the `client_credentials` grant is on. */
	readonly clientCredentials: boolean;
	/** The event listeners, in order; empty for none. */
	readonly events: readonly OAuthEventListener[];
	readonly clock: Clock;
}

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Validates the options once, at wiring time: every refusal is a `TypeError`. */
export function resolveOptions(options: OAuthServerOptions): ServerContext {
	assertOAuthStore(options.store);
	const issuer = absoluteUrl(options.issuer, 'createOAuthServer: issuer');
	if (
		issuer.search !== '' ||
		(issuer.protocol !== 'https:' &&
			!(issuer.protocol === 'http:' && LOOPBACK.has(issuer.hostname)))
	) {
		throw new TypeError(
			`createOAuthServer: issuer must be an https: URL without a query (http: only for localhost)`,
		);
	}
	const resources = new Map<string, OAuthResource>();
	for (const [url, resource] of Object.entries(options.resources)) {
		absoluteUrl(url, 'createOAuthServer: resources');
		const types = resolveDetailTypes(url, resource.authorizationDetails);
		if (resource.scopes.length === 0 && types === undefined) {
			throw new TypeError(
				`createOAuthServer: resources["${url}"].scopes is empty: a request must ask for at least one scope, so list what the resource offers (or declare authorizationDetails types)`,
			);
		}
		resources.set(url, {
			scopes: [...new Set(resource.scopes)],
			...(resource.clientCredentials === true
				? { clientCredentials: true }
				: {}),
			...(types === undefined ? {} : { authorizationDetails: types }),
		});
	}
	if (resources.size === 0) {
		throw new TypeError(
			'createOAuthServer: resources needs at least one resource',
		);
	}
	const defaultResource = options.defaultResource ?? null;
	if (defaultResource !== null && !resources.has(defaultResource)) {
		throw new TypeError(
			'createOAuthServer: defaultResource must be one of the resources',
		);
	}
	if (
		options.tokenResponse !== undefined &&
		typeof options.tokenResponse !== 'function'
	) {
		throw new TypeError('createOAuthServer: tokenResponse must be a function');
	}
	const lifetimes = options.lifetimes ?? {};
	const times = resolveLifetimes(lifetimes, options.store);
	const signingKeys = resolveSigningKeys(options.accessTokens);
	const dynamicRegistration = options.registration?.dynamic ?? 'off';
	assertDynamicRegistration(dynamicRegistration);
	const documents = options.registration?.metadataDocuments ?? false;
	return {
		auth: options.auth,
		store: options.store,
		issuer: options.issuer,
		resources,
		...times,
		freshWithin: options.freshWithin,
		dynamicRegistration,
		fetchMetadata:
			documents === false
				? null
				: createClientMetadataFetcher(documents === true ? {} : documents),
		signingKeys,
		accessTokenClaims: resolveAccessTokenClaims(options.accessTokens),
		accessTokenScopes: resolveAccessTokenScopes(options.accessTokens),
		defaultResource,
		tokenResponse: options.tokenResponse ?? null,
		device: resolveDevice(options, lifetimes),
		par: resolvePar(options, lifetimes, times.requestMs),
		dpop: resolveDPoP(options),
		tokenExchange: resolveTokenExchange(options),
		clientCredentials: resolveClientCredentials(options, resources),
		events: resolveOAuthEvents(options.events),
		clock: options.clock ?? systemClock,
	};
}
