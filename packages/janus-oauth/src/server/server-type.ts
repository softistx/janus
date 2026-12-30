/** The shape of the object `createOAuthServer` answers. */

import type { DPoPAlgorithm } from '../dpop/types';
import type { Jwks } from '../keys/types';
import type {
	OAuthCreatedClient,
	OAuthNewClient,
} from '../registration/create-client';
import type { OAuthRegisteredClient } from '../registration/dynamic';
import type { OAuthSessionRevocationCounts } from '../store/types';
import type { OAuthApprovalReceipt } from './approval-receipt';
import type {
	OAuthAuthenticateInput,
	OAuthAuthenticateOptions,
	OAuthAuthentication,
	OAuthClientAuthenticateOptions,
	OAuthPrincipal,
	OAuthUserAuthentication,
	OAuthUserPrincipal,
} from './authenticate';
import type { AuthorizationView } from './authorize';
import type {
	AuthenticateClientOptions,
	OAuthClientCredentials,
	OAuthClientInfo,
	OAuthClientLookup,
} from './client-auth';
import type {
	Approved,
	ApproveOptions,
	DenyOptions,
	OAuthApprover,
	Redirection,
} from './decide';
import type { OAuthDeviceAuthorization } from './device/authorize';
import type { OAuthDeviceRequestView } from './device/decide';
import type { DPoPRequest } from './dpop/endpoint-proof';
import type { OAuthTokenResponse } from './exchange';
import type { OAuthGrants } from './grants';
import type { OAuthIntrospection, OAuthIntrospectOptions } from './introspect';
import type { OAuthServerOptions } from './options';
import type { OAuthPushedAuthorization } from './par/push';
import type { OAuthParams } from './params';

/** What `consent` answers: the request, and who is signed in to decide it. */
export interface Consent {
	readonly authorization: AuthorizationView;
	/** The signed-in user, or `null` for an anonymous request: send them to sign in, then back. */
	readonly signedIn: Awaited<
		ReturnType<OAuthServerOptions['auth']['authenticate']>
	>;
}

export interface OAuthServer extends OAuthClientLookup {
	/** The issuer identifier, as given to `createOAuthServer` (RFC 8414 `issuer`). */
	readonly issuer: string;
	/** Every scope any resource offers, sorted: the metadata's `scopes_supported`. */
	readonly scopes: readonly string[];
	/** Every authorization detail type (RFC 9396) any resource declares, sorted: the metadata's `authorization_details_types_supported`. Empty when no resource declares one. */
	readonly authorizationDetailsTypes: readonly string[];
	/**
	 * Validates an `/authorize` request — PKCE `S256`, an exact `redirect_uri`,
	 * a `resource` this server serves, scopes that resource offers — and keeps
	 * it as pending. Answers what a consent screen shows. Throws `OAuthError`;
	 * its `redirectTo` is set once the redirect URI was checked.
	 */
	authorize(params: OAuthParams): Promise<AuthorizationView>;
	/** The pending request `requestId` names, or `null` when unknown, decided or lapsed. */
	request(requestId: string): Promise<AuthorizationView | null>;
	/** The pending request and who is signed in, from one request of the consent screen. */
	consent(
		httpRequest: Request | Headers,
		requestId: string,
	): Promise<Consent | null>;
	/** The user allows the request (all its scopes, or a non-empty subset; `invalid_scope` for more, or for none: refuse with `deny`): answers where to redirect, with `code`, `state` and `iss`. */
	approve(
		who: OAuthApprover,
		requestId: string,
		options?: ApproveOptions,
	): Promise<Approved>;
	/** The user refuses: answers where to redirect, with `access_denied` (or `options.error`, e.g. `unmet_authentication_requirements`), `state` and `iss`. A code outside `DenyError` is a `TypeError`. */
	deny(requestId: string, options?: DenyOptions): Promise<Redirection>;
	/** The token endpoint's `authorization_code` grant. Throws `OAuthError` (`toJSON()` is the body, `status` the HTTP status); `unauthorized_client` when the client's `grantTypes` leave out `authorization_code`, before the code is spent. */
	exchangeCode(
		params: OAuthParams,
		credentials?: OAuthClientCredentials | null,
		dpop?: DPoPRequest,
	): Promise<OAuthTokenResponse>;
	/** The token endpoint's `refresh_token` grant: rotates the token (a reuse revokes the grant) and answers a new pair. Throws `OAuthError`; `unauthorized_client` when the client's `grantTypes` leave out `refresh_token`, before anything is rotated. */
	exchangeRefreshToken(
		params: OAuthParams,
		credentials?: OAuthClientCredentials | null,
		dpop?: DPoPRequest,
	): Promise<OAuthTokenResponse>;
	/**
	 * The device authorization endpoint (RFC 8628 §3.1): authenticates the
	 * client (it must list the device grant in `grantTypes`, else
	 * `unauthorized_client`), keeps a pending request, and answers the codes.
	 * `unsupported_grant_type` unless `deviceAuthorization` is set.
	 */
	authorizeDevice(
		params: OAuthParams,
		credentials?: OAuthClientCredentials | null,
	): Promise<OAuthDeviceAuthorization>;
	/**
	 * The pushed authorization request endpoint (RFC 9126 §2.1): authenticates
	 * the client, runs the `/authorize` checks (every refusal is plain, never
	 * redirected), keeps the request for `lifetimes.pushedRequest`, and answers
	 * the `request_uri` to put in `/authorize`. `invalid_request` unless
	 * `pushedAuthorizationRequests` is set. With `dpop` set on the server, a
	 * `DPoP` proof (`dpop`: its header, `POST` and the public `/par` URL) binds
	 * the request to its key (RFC 9449 §10.1); a `dpop_jkt` parameter does the
	 * same, and both must agree.
	 */
	pushAuthorizationRequest(
		params: OAuthParams,
		credentials?: OAuthClientCredentials | null,
		dpop?: DPoPRequest,
	): Promise<OAuthPushedAuthorization>;
	/** The pending device request `userCode` names (any spelling of it), or `null` when unknown, decided or lapsed. Count the misses: it is the brute-force surface. */
	deviceRequest(userCode: string): Promise<OAuthDeviceRequestView | null>;
	/** The user allows the device request, all its scopes or a non-empty subset; the device's next poll gets the tokens. Throws `OAuthError` for an unknown, decided or lapsed code, and `invalid_scope` for a scope not asked for or for an empty `scopes` (refuse with `denyDevice`). */
	approveDevice(
		who: OAuthApprover,
		userCode: string,
		options?: ApproveOptions,
	): Promise<{
		readonly grantId: string;
		/** What `grants.undoApproval` takes. Keep it on the server. */
		readonly receipt: OAuthApprovalReceipt;
	}>;
	/** The user refuses the device request: the device's next poll is `access_denied`. */
	denyDevice(userCode: string): Promise<void>;
	/** The token endpoint's device grant: `authorization_pending`, `slow_down`, `expired_token` and `access_denied` while it waits, then the tokens once. Throws `OAuthError`. */
	exchangeDeviceCode(
		params: OAuthParams,
		credentials?: OAuthClientCredentials | null,
		dpop?: DPoPRequest,
	): Promise<OAuthTokenResponse>;
	/**
	 * The token endpoint: `exchangeCode`, `exchangeRefreshToken` or
	 * `exchangeDeviceCode` by
	 * `grant_type`; any other is `unsupported_grant_type`. `credentials` are the
	 * Basic header's `client_id` and `client_secret` (`createOAuthEndpoints`
	 * reads them for you): a `client_secret_basic` client must send them (else
	 * `invalid_client`), a public client must not.
	 */
	exchange(
		params: OAuthParams,
		credentials?: OAuthClientCredentials | null,
		dpop?: DPoPRequest,
	): Promise<OAuthTokenResponse>;
	/** RFC 7009 revocation of an access or refresh token; the client names itself (`client_id`, or `credentials` for a `client_secret_basic` client) and must be the token's client. Idempotent: an unknown token succeeds. A refresh token revokes its grant and every token of it. */
	revoke(
		params: OAuthParams,
		credentials?: OAuthClientCredentials | null,
	): Promise<void>;
	/**
	 * Proves who a caller of the token, revocation or introspection endpoint
	 * is, as those do: answers the client, or throws `OAuthError`
	 * `invalid_client`. `confidential: true` refuses a public client.
	 * Answers `null` for an unknown `client_id` sent without credentials.
	 */
	authenticateClient(
		params: OAuthParams,
		credentials: OAuthClientCredentials | null,
		options?: AuthenticateClientOptions,
	): Promise<OAuthClientInfo | null>;
	/**
	 * Creates a client from your own code (an admin screen, a seed). A
	 * `client_secret_basic` client's plain secret is answered here **once**:
	 * the store keeps its hash. `TypeError` for a name or redirect URI the
	 * rules refuse.
	 */
	createClient(client: OAuthNewClient): Promise<OAuthCreatedClient>;
	/**
	 * Deletes a client and closes everything it held: the record goes first,
	 * then `revokeClientGrants` revokes its grants and every token it holds
	 * (exchanged tokens under another client's grant included), so a token
	 * exchange in flight revokes what it stored. Answers whether a record was
	 * deleted; the sweep runs either way. A `TypeError` on a store without
	 * `revokeClientGrants`, with the client left intact. Prefer it to
	 * `store.deleteClient`, a raw record delete that closes no token.
	 */
	deleteClient(clientId: string): Promise<boolean>;
	/** Whether `deviceAuthorization` is set: the endpoint and the metadata of RFC 8628 exist only then. */
	readonly deviceAuthorization: boolean;
	/** Whether `tokenExchange` is set: the grant (RFC 8693) is served, and listed in the metadata, only then. */
	readonly tokenExchange: boolean;
	/** Whether `clientCredentials` is set: the grant (RFC 6749 §4.4) is served, and listed in the metadata, only then. */
	readonly clientCredentials: boolean;
	/** `false` unless `pushedAuthorizationRequests` is set: the `/par` endpoint and its metadata (RFC 9126) exist only then. `required` is the server-wide setting. */
	readonly pushedAuthorizationRequests: false | { readonly required: boolean };
	/** `false` unless `dpop` is set (RFC 9449): the algorithms proofs may use (RFC 8414 `dpop_signing_alg_values_supported`) and the server-wide `required` setting. */
	readonly dpop:
		| false
		| {
				readonly required: boolean;
				readonly algorithms: readonly DPoPAlgorithm[];
		  };
	/**
	 * Which registration paths are on, for the metadata document
	 * (`registration_endpoint`, `client_id_metadata_document_supported`).
	 */
	readonly registration: {
		readonly dynamic: 'off' | 'open' | 'restricted';
		readonly metadataDocuments: boolean;
	};
	/**
	 * RFC 7591 registration of a client from the request's parsed JSON body.
	 * Throws `OAuthError` (`invalid_redirect_uri`, `invalid_client_metadata`;
	 * `invalid_request` when registration is `'off'`). Public clients only. The
	 * answer is the RFC 7591 §3.2.1 body, to send with status 201.
	 */
	registerClient(body: unknown): Promise<OAuthRegisteredClient>;
	/**
	 * RFC 7662 introspection of an access token (opaque or JWT): its claims, or
	 * `{ active: false }` for one that is unknown, lapsed or revoked. **It
	 * authenticates nobody**: the caller must be checked first (the endpoint's
	 * `introspection.authorize`). `options.resources` limits the answer to
	 * tokens of those resources. Throws `OAuthError` without a `token`.
	 */
	introspect(
		params: OAuthParams,
		options?: OAuthIntrospectOptions,
	): Promise<OAuthIntrospection>;
	/**
	 * The JWKS of the signing keys (current, next and not-yet-expired retired,
	 * public members only); present only when access tokens are JWTs.
	 */
	readonly jwks: (() => Promise<Jwks>) | undefined;
	/** What users allowed: list it, revoke one, revoke all. */
	readonly grants: OAuthGrants;
	/**
	 * Ends everything issued under a session that is **over**: call it when the
	 * user signs out or the session is revoked, with the `sid` the approval
	 * carried. Its unconsumed codes are deleted, its approved device codes
	 * denied, its access and refresh tokens revoked; grants are kept, since the
	 * user's other sessions share them. The `sid` is then refused for 24 hours,
	 * so a request in flight hands nothing out: never call it for a session
	 * that goes on. Answers how many records each step ended.
	 *
	 * A token exchanged from a session's access token carries its `sid` and ends
	 * with it. A client credentials token has no session, and a JWT access token
	 * a resource server checks on its own stays valid until it expires. A replayed
	 * consumed authorization code still revokes the grant, ended session or not.
	 * A `TypeError` for an empty `sid` or a
	 * store without the `sessionRevocation` capability (`revokeSession`,
	 * `isSessionRevoked`).
	 */
	revokeSession(sid: string): Promise<OAuthSessionRevocationCounts>;
	/**
	 * Who an access token (`Bearer`, or `DPoP` with its proof) belongs to, for
	 * the API that is `options.resource`; `null` when it is no good. A
	 * client-only token (`client_credentials`) is refused unless
	 * `options.clientCredentials` is `true`; the principal then narrows on
	 * `subjectType`, else it is always a user's.
	 */
	authenticate(
		httpRequest: OAuthAuthenticateInput,
		options: OAuthClientAuthenticateOptions,
	): Promise<OAuthPrincipal | null>;
	authenticate(
		httpRequest: OAuthAuthenticateInput,
		options: OAuthAuthenticateOptions,
	): Promise<OAuthUserPrincipal | null>;
	/**
	 * `authenticate`, with the reason: `{ ok: principal }`, or `{ refused: {
	 * scheme, error, nonce? } }` to build the `WWW-Authenticate` challenge (and
	 * the `DPoP-Nonce` header for `use_dpop_nonce`) with.
	 */
	authenticateRequest(
		httpRequest: OAuthAuthenticateInput,
		options: OAuthClientAuthenticateOptions,
	): Promise<OAuthAuthentication>;
	authenticateRequest(
		httpRequest: OAuthAuthenticateInput,
		options: OAuthAuthenticateOptions,
	): Promise<OAuthUserAuthentication>;
}
