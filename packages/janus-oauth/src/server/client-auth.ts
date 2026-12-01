/**
 * Client authentication at the token, revocation and introspection endpoints:
 * `none` (a public client, PKCE) or `client_secret_basic` (RFC 6749 §2.3.1).
 */

import { timingSafeEqual } from 'node:crypto';
import { hashOAuthSecret } from '../secrets';
import type { OAuthClientRecord } from '../store/types';
import { OAuthError } from './errors';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';
import { type OAuthParams, param } from './params';

/** The `client_id` and `client_secret` of an HTTP Basic header, already decoded. */
export interface OAuthClientCredentials {
	readonly clientId: string;
	readonly clientSecret: string;
}

/** An authenticated client, as a hook or a caller sees it: never its secret hash. */
export interface OAuthClientInfo {
	readonly id: string;
	readonly name: string;
	readonly redirectUris: readonly string[];
	/** The URIs a logout may send the user back to; absent or `[]` when the client has none. */
	readonly postLogoutRedirectUris?: readonly string[];
	/** Where a back-channel logout token is POSTed; absent when the client takes none. */
	readonly backchannelLogoutUri?: string;
	/** Whether its logout token must carry `sid`; `false` when the client did not say. */
	readonly backchannelLogoutSessionRequired?: boolean;
	readonly tokenEndpointAuthMethod: 'none' | 'client_secret_basic';
}

/** Reading a client without authenticating it. */
export interface OAuthClientLookup {
	/**
	 * The client `clientId` names: `null` when it is unknown. A client known by
	 * a metadata document is fetched when its stored copy lapsed
	 * (`invalid_client` when the document cannot be used). Public data only,
	 * for an endpoint that reads registered URIs, such as RP-initiated logout.
	 */
	client(clientId: string): Promise<OAuthClientInfo | null>;
}

export interface AuthenticateClientOptions {
	/** Refuse a public client: introspection is for confidential clients only. */
	readonly confidential?: boolean;
}

const refused = (description: string) =>
	new OAuthError('invalid_client', description);

/** Reports a client that failed to prove itself, then answers the refusal to throw. */
async function loginFailed(
	ctx: ServerContext,
	clientId: string,
	reason: 'unknown_client' | 'wrong_secret' | 'secret_missing',
	description: string,
): Promise<OAuthError> {
	await emitOAuthEvent(ctx, {
		type: 'oauth.client.loginFailed',
		clientId,
		data: { reason },
	});
	return refused(description);
}

export function isConfidential(client: OAuthClientRecord): boolean {
	return client.tokenEndpointAuthMethod === 'client_secret_basic';
}

/** The record without its secret hash. */
export function clientInfo(client: OAuthClientRecord): OAuthClientInfo {
	return {
		id: client.id,
		name: client.name,
		redirectUris: [...client.redirectUris],
		postLogoutRedirectUris: [...(client.postLogoutRedirectUris ?? [])],
		...(client.backchannelLogoutUri === undefined
			? {}
			: {
					backchannelLogoutUri: client.backchannelLogoutUri,
					backchannelLogoutSessionRequired:
						client.backchannelLogoutSessionRequired === true,
				}),
		tokenEndpointAuthMethod: isConfidential(client)
			? 'client_secret_basic'
			: 'none',
	};
}

/** Constant-time comparison of the hash of the presented secret with the stored one. */
function secretMatches(client: OAuthClientRecord, secret: string): boolean {
	const stored = Buffer.from(client.secretHash ?? '', 'utf8');
	const presented = Buffer.from(hashOAuthSecret(secret), 'utf8');
	return (
		stored.length === presented.length && timingSafeEqual(stored, presented)
	);
}

/**
 * The client a token-endpoint request is from, once it proved who it is.
 *
 * - A `client_secret_basic` client must send its secret in the Basic header
 *   (`credentials`); a wrong or missing secret is `invalid_client`.
 * - A public client sends `client_id` in the body and no secret: a Basic
 *   header or a `client_secret` parameter is refused, never ignored.
 * - A `client_id` in the body next to a Basic header must name the same client.
 *
 * Answers `null` for a `client_id` no client has, when no credentials were
 * sent: the grant checks that follow refuse it as before, with the same answer
 * for every cause. With credentials, or when `confidential` is asked for, an
 * unknown client is `invalid_client`. **A store outage rejects.**
 */
export async function authenticateClient(
	ctx: ServerContext,
	params: OAuthParams,
	credentials: OAuthClientCredentials | null,
	options: AuthenticateClientOptions = {},
): Promise<OAuthClientRecord | null> {
	const invalid = (description: string) =>
		new OAuthError('invalid_request', description);
	if (param(params, 'client_secret', invalid) !== undefined) {
		throw refused(
			'client_secret in the body is not supported: send the secret in an HTTP Basic Authorization header (client_secret_basic)',
		);
	}
	const bodyId = param(params, 'client_id', invalid);
	if (
		credentials !== null &&
		bodyId !== undefined &&
		bodyId !== credentials.clientId
	) {
		throw invalid('client_id differs from the one in the Authorization header');
	}
	const id = credentials?.clientId ?? bodyId;
	if (id === undefined) throw invalid('client_id is required');

	const client = await ctx.store.findClient(id);
	if (client === null) {
		if (credentials === null && options.confidential !== true) return null;
		throw await loginFailed(
			ctx,
			id,
			'unknown_client',
			'client authentication failed',
		);
	}
	if (!isConfidential(client)) {
		if (credentials !== null) {
			throw refused(
				'this client is public (token_endpoint_auth_method "none"): send client_id in the body, without a secret',
			);
		}
		if (options.confidential === true) {
			throw refused(
				'client authentication is required: only a confidential client (client_secret_basic) may do this',
			);
		}
		return client;
	}
	if (credentials === null) {
		throw await loginFailed(
			ctx,
			id,
			'secret_missing',
			'client authentication is required: this client uses client_secret_basic',
		);
	}
	if (!secretMatches(client, credentials.clientSecret)) {
		throw await loginFailed(
			ctx,
			id,
			'wrong_secret',
			'client authentication failed',
		);
	}
	return client;
}
