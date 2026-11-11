import {
	type Clock,
	type Duration,
	parseDuration,
	systemClock,
} from '@softistx/janus';
import { assertSigningKeyStore, type SigningKeyStore } from '../keys/store';
import {
	assertDynamicRegistration,
	type OAuthDynamicRegistration,
} from '../registration/dynamic';
import {
	type ClientMetadataFetcher,
	createClientMetadataFetcher,
	type OAuthMetadataDocumentOptions,
} from '../registration/metadata';
import { assertOAuthStore } from '../store/methods';
import type { OAuthStore } from '../store/types';

/** The slice of an `@softistx/janus` instance the server reads: `janus()`'s result fits. */
export interface OAuthAuth {
	/** The signed-in user of a request, or `null`. */
	authenticate(request: Request | Headers): Promise<{
		readonly via: 'session';
		readonly user: { readonly id: string };
		readonly session: {
			readonly authenticatedAt: Date;
			readonly userId: string;
		};
	} | null>;
	/** A user by id, or `null`; checked on every token, so a deactivated user's tokens stop. */
	findUser(
		id: string,
	): Promise<{ readonly id: string; readonly active: boolean } | null>;
}

/** A protected API the server issues tokens for. */
export interface OAuthResource {
	/** The scopes a token for this resource may carry. */
	readonly scopes: readonly string[];
}

export interface OAuthLifetimes {
	/** An authorization code. Default `'60s'`. */
	readonly code?: Duration;
	/** A pending authorization request, waiting for consent. Default `'10m'`. */
	readonly request?: Duration;
	/** An access token. Default `'1h'`. */
	readonly accessToken?: Duration;
	/** A refresh token, sliding: each rotation moves it forward. Default `'30d'`. */
	readonly refreshToken?: Duration;
	/** The cap no rotation passes, counted from the grant's first token. Default `'90d'`, never below `refreshToken`. */
	readonly refreshTokenMax?: Duration;
}

/** How clients become known besides `store.upsertClient`. Nothing is on unless named. */
export interface OAuthRegistration {
	/**
	 * Dynamic Client Registration (RFC 7591), `registerClient()`: `'off'` (the
	 * default), `'open'`, or `{ redirectUris }` to accept only those redirect
	 * URIs.
	 */
	readonly dynamic?: OAuthDynamicRegistration;
	/**
	 * Client ID Metadata Documents: a `client_id` that is an https URL is
	 * fetched on `authorize`, once per cache lifetime. `true` for the defaults,
	 * or the fetcher's options (host allow-list, transport, caps), or a
	 * `createClientMetadataFetcher()` you built and share between servers.
	 */
	readonly metadataDocuments?:
		| boolean
		| OAuthMetadataDocumentOptions
		| ClientMetadataFetcher;
}

/**
 * The format of the access tokens. Opaque (a random string, looked up by its
 * hash) is the default. `{ format: 'jwt', keys }` issues RFC 9068 JWTs signed
 * with the `current` key of `keys`; run `rotateSigningKeys` first, and serve
 * the JWKS from `createOAuthEndpoints`. Refresh tokens stay opaque.
 */
export type OAuthAccessTokens =
	| { readonly format?: 'opaque'; readonly keys?: undefined }
	| { readonly format: 'jwt'; readonly keys: SigningKeyStore };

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
	readonly freshWithin: Duration | undefined;
	readonly dynamicRegistration: OAuthDynamicRegistration;
	/** `null` when metadata documents are off. */
	readonly fetchMetadata: ClientMetadataFetcher | null;
	/** The keys that sign JWT access tokens, or `null` when they are opaque. */
	readonly signingKeys: SigningKeyStore | null;
	readonly clock: Clock;
}

function absoluteUrl(value: string, where: string): URL {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new TypeError(`${where} is not an absolute URL`);
	}
	if (url.hash !== '' || value.includes('#')) {
		throw new TypeError(`${where} must not carry a fragment`);
	}
	return url;
}

function resolveSigningKeys(
	accessTokens: OAuthAccessTokens | undefined,
): SigningKeyStore | null {
	const format: unknown = accessTokens?.format ?? 'opaque';
	if (format === 'opaque') return null;
	if (format !== 'jwt' || accessTokens?.keys === undefined) {
		throw new TypeError(
			"createOAuthServer: accessTokens.format must be 'opaque' or 'jwt' (with keys)",
		);
	}
	assertSigningKeyStore(
		accessTokens.keys,
		'createOAuthServer: accessTokens.keys',
	);
	return accessTokens.keys;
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
		resources.set(url, { scopes: [...new Set(resource.scopes)] });
	}
	if (resources.size === 0) {
		throw new TypeError(
			'createOAuthServer: resources needs at least one resource',
		);
	}
	const lifetimes = options.lifetimes ?? {};
	const refreshMs = parseDuration(
		lifetimes.refreshToken ?? '30d',
		'lifetimes.refreshToken',
	);
	const refreshMaxMs = parseDuration(
		lifetimes.refreshTokenMax ?? '90d',
		'lifetimes.refreshTokenMax',
	);
	if (refreshMaxMs < refreshMs) {
		throw new TypeError(
			'createOAuthServer: lifetimes.refreshTokenMax must not be shorter than lifetimes.refreshToken',
		);
	}
	const signingKeys = resolveSigningKeys(options.accessTokens);
	const dynamicRegistration = options.registration?.dynamic ?? 'off';
	assertDynamicRegistration(dynamicRegistration);
	const documents = options.registration?.metadataDocuments ?? false;
	return {
		auth: options.auth,
		store: options.store,
		issuer: options.issuer,
		resources,
		codeMs: parseDuration(lifetimes.code ?? '60s', 'lifetimes.code'),
		requestMs: parseDuration(lifetimes.request ?? '10m', 'lifetimes.request'),
		accessTokenMs: parseDuration(
			lifetimes.accessToken ?? '1h',
			'lifetimes.accessToken',
		),
		refreshMs,
		refreshMaxMs,
		freshWithin: options.freshWithin,
		dynamicRegistration,
		fetchMetadata:
			documents === false
				? null
				: typeof documents === 'function'
					? documents
					: createClientMetadataFetcher(documents === true ? {} : documents),
		signingKeys,
		clock: options.clock ?? systemClock,
	};
}
