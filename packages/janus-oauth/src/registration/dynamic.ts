/**
 * Dynamic Client Registration (RFC 7591), restricted: PKCE always, a client
 * public (`token_endpoint_auth_method: "none"`) or confidential
 * (`"client_secret_basic"`, whose secret is answered once), and in
 * `restricted` mode only redirect URIs the application listed.
 */

import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import { OAuthError } from '../server/errors';
import {
	DEVICE_GRANT,
	type OAuthClientGrantType,
	type OAuthClientRecord,
	type OAuthStore,
} from '../store/types';
import { backchannelAllowed } from './backchannel';
import { asMetadata, checkedMetadata } from './client-metadata';
import { checkedPostLogoutUris, checkedRedirectUris } from './redirect-policy';
import { redirectUriProblem } from './redirect-uri';

/**
 * Who may register a client by themselves:
 *
 * - `'off'` — nobody; the endpoint is not offered (the default);
 * - `'open'` — anyone, with any redirect URI that passes the rules
 *   (`https:`, or `http:` on localhost);
 * - `{ redirectUris }` — anyone, but every redirect URI must be one of these
 *   (exact), or, for an `http:` loopback entry written without a port, that
 *   URL on any port.
 */
export type OAuthDynamicRegistration =
	| 'off'
	| 'open'
	| { readonly redirectUris: readonly string[] };

/** The RFC 7591 §3.2.1 answer. */
export interface OAuthRegisteredClient {
	readonly client_id: string;
	readonly client_id_issued_at: number;
	readonly client_name: string;
	readonly redirect_uris: readonly string[];
	/** Echoed when the request sent it (RP-Initiated Logout 1.0 §3.1). */
	readonly post_logout_redirect_uris?: readonly string[];
	/** Echoed when the request sent it (Back-Channel Logout 1.0 §2.2). */
	readonly backchannel_logout_uri?: string;
	readonly backchannel_logout_session_required?: boolean;
	readonly token_endpoint_auth_method: 'none' | 'client_secret_basic';
	/** Only for `client_secret_basic`, **only in this answer**: the server keeps its hash, never the secret. */
	readonly client_secret?: string;
	/** `0` with a `client_secret`: it does not expire (RFC 7591 §3.2.1). */
	readonly client_secret_expires_at?: 0;
	readonly grant_types: readonly string[];
	readonly response_types: readonly string[];
	/** Echoed when the request sent it (RFC 9126 §6.2). */
	readonly require_pushed_authorization_requests?: boolean;
	readonly dpop_bound_access_tokens?: boolean;
}

/** Wiring-time check of the policy; a `TypeError` for an entry that could never be registered. */
export function assertDynamicRegistration(
	policy: OAuthDynamicRegistration,
): void {
	if (policy === 'off' || policy === 'open') return;
	if (policy.redirectUris.length === 0) {
		throw new TypeError(
			'createOAuthServer: registration.dynamic.redirectUris needs at least one URI (use "off" to refuse registration)',
		);
	}
	for (const uri of policy.redirectUris) {
		const problem = redirectUriProblem(uri);
		if (problem !== null) {
			throw new TypeError(
				`createOAuthServer: registration.dynamic.redirectUris: a URI ${problem}`,
			);
		}
	}
}

/**
 * Whether the grants make a device-only client the server admits, which never
 * redirects a browser (D15). A list with neither the code grant nor an
 * offered device grant could use no grant: `invalid_client_metadata`.
 */
function isDeviceOnly(
	grants: readonly string[] | undefined,
	deviceGrant: boolean,
): boolean {
	const deviceOnly =
		deviceGrant &&
		grants?.includes(DEVICE_GRANT) === true &&
		!grants.includes('authorization_code');
	if (
		grants !== undefined &&
		!deviceOnly &&
		!grants.includes('authorization_code')
	) {
		throw new OAuthError(
			'invalid_client_metadata',
			'grant_types: a client needs authorization_code, or the device authorization grant where the server offers it',
		);
	}
	return deviceOnly;
}

/** The RFC 7591 §3.2.1 answer for the record just stored, with the secret only this answer carries. */
function answerOf(
	record: OAuthClientRecord,
	secret: string | null,
	now: Date,
): OAuthRegisteredClient {
	const method = record.tokenEndpointAuthMethod ?? 'none';
	return {
		client_id: record.id,
		client_id_issued_at: Math.floor(now.getTime() / 1000),
		client_name: record.name,
		redirect_uris: record.redirectUris,
		...(record.postLogoutRedirectUris === undefined
			? {}
			: { post_logout_redirect_uris: record.postLogoutRedirectUris }),
		...(record.backchannelLogoutUri === undefined
			? {}
			: {
					backchannel_logout_uri: record.backchannelLogoutUri,
					backchannel_logout_session_required:
						record.backchannelLogoutSessionRequired === true,
				}),
		token_endpoint_auth_method: method,
		...(secret === null
			? {}
			: { client_secret: secret, client_secret_expires_at: 0 as const }),
		grant_types: record.grantTypes ?? ['authorization_code', 'refresh_token'],
		response_types: ['code'],
		...(record.requirePushedAuthorizationRequests === undefined
			? {}
			: {
					require_pushed_authorization_requests:
						record.requirePushedAuthorizationRequests,
				}),
		...(record.dpopBoundAccessTokens === undefined
			? {}
			: { dpop_bound_access_tokens: record.dpopBoundAccessTokens }),
	};
}

/** Every check of a request body against the policy: the cleaned fields, or an `OAuthError`. */
function checkedRequest(
	policy: Exclude<OAuthDynamicRegistration, 'off'>,
	input: { readonly deviceGrant?: boolean; readonly dpop?: boolean },
	body: unknown,
) {
	const metadata = asMetadata(body);
	const checked = checkedMetadata(
		metadata,
		input.deviceGrant === true,
		input.dpop === true,
	);
	const deviceOnly = isDeviceOnly(checked.grants, input.deviceGrant === true);
	const uris = checkedRedirectUris(metadata, policy, !deviceOnly);
	const logoutUris = checkedPostLogoutUris(metadata, policy);
	const { backchannel } = checked;
	if (
		backchannel !== undefined &&
		!backchannelAllowed(backchannel.uri, policy)
	) {
		throw new OAuthError(
			'invalid_client_metadata',
			'backchannel_logout_uri: not on the origin of a URI this server accepts',
		);
	}
	return { ...checked, uris, logoutUris };
}

/**
 * Registers a client from an RFC 7591 request body (the parsed JSON).
 * Throws `OAuthError`: `invalid_redirect_uri` for a redirect URI the rules or
 * the policy refuse, `invalid_client_metadata` for the rest.
 */
export async function registerClient(
	input: {
		readonly policy: OAuthDynamicRegistration;
		readonly store: OAuthStore;
		readonly now: Date;
		/** `deviceAuthorization.dynamicClients`: may a client register for the device grant? */
		readonly deviceGrant?: boolean;
		/** Does the server offer DPoP (`options.dpop`)? */
		readonly dpop?: boolean;
	},
	body: unknown,
): Promise<OAuthRegisteredClient> {
	const { policy, store, now } = input;
	if (policy === 'off') {
		throw new OAuthError(
			'invalid_request',
			'dynamic client registration is not offered',
		);
	}
	const {
		grants,
		name,
		method,
		requirePar,
		dpopBound,
		backchannel,
		uris,
		logoutUris,
	} = checkedRequest(policy, input, body);
	const secret = method === 'none' ? null : mintOAuthSecret();

	const record: OAuthClientRecord = {
		id: mintOAuthSecret(),
		name: name ?? 'Unnamed client',
		redirectUris: [...new Set(uris)],
		...(logoutUris === undefined
			? {}
			: { postLogoutRedirectUris: [...new Set(logoutUris)] }),
		...(backchannel === undefined
			? {}
			: {
					backchannelLogoutUri: backchannel.uri,
					backchannelLogoutSessionRequired: backchannel.sessionRequired,
				}),
		source: 'registered',
		createdAt: now,
		expiresAt: null,
		...(grants === undefined
			? {}
			: { grantTypes: grants as OAuthClientGrantType[] }),
		...(requirePar === undefined
			? {}
			: { requirePushedAuthorizationRequests: requirePar }),
		...(dpopBound === undefined ? {} : { dpopBoundAccessTokens: dpopBound }),
		...(secret === null
			? {}
			: {
					tokenEndpointAuthMethod: method,
					secretHash: hashOAuthSecret(secret),
				}),
	};
	await store.upsertClient(record);
	return answerOf(record, secret, now);
}
