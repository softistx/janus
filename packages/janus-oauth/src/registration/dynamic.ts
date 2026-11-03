/**
 * Dynamic Client Registration (RFC 7591), restricted: public clients only
 * (`token_endpoint_auth_method: "none"`, PKCE), and in `restricted` mode
 * only redirect URIs the application listed.
 */

import { mintOAuthSecret } from '../secrets';
import { OAuthError } from '../server/errors';
import type { OAuthClientRecord, OAuthStore } from '../store/types';
import { clientName } from './client-name';
import { redirectUriAllowed, redirectUriProblem } from './redirect-uri';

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
	readonly token_endpoint_auth_method: 'none';
	readonly grant_types: readonly string[];
	readonly response_types: readonly string[];
}

const MAX_REDIRECT_URIS = 10;
const GRANTS = ['authorization_code', 'refresh_token'];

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
				`createOAuthServer: registration.dynamic.redirectUris: "${uri}" ${problem}`,
			);
		}
	}
}

function invalid(description: string): OAuthError {
	return new OAuthError('invalid_client_metadata', description);
}

/** The fields of an RFC 7591 request this server reads; every value is untrusted. */
interface ClientMetadata {
	readonly redirect_uris?: unknown;
	readonly token_endpoint_auth_method?: unknown;
	readonly grant_types?: unknown;
	readonly response_types?: unknown;
	readonly client_name?: unknown;
}

function stringList(
	body: ClientMetadata,
	key: 'redirect_uris' | 'grant_types' | 'response_types',
): readonly string[] | undefined {
	const value = body[key];
	if (value === undefined) return undefined;
	if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
		throw invalid(`${key} must be a list of strings`);
	}
	return value as string[];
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
	if (typeof body !== 'object' || body === null || Array.isArray(body)) {
		throw invalid('the registration request must be a JSON object');
	}
	const metadata = body as ClientMetadata;

	let uris: readonly string[] | undefined;
	try {
		uris = stringList(metadata, 'redirect_uris');
	} catch {
		uris = undefined; // not a list of strings: the same refusal as no list
	}
	if (
		uris === undefined ||
		uris.length === 0 ||
		uris.length > MAX_REDIRECT_URIS
	) {
		throw new OAuthError(
			'invalid_redirect_uri',
			`redirect_uris must be a list of 1 to ${MAX_REDIRECT_URIS} URIs`,
		);
	}
	for (const uri of uris) {
		const problem = redirectUriProblem(uri);
		if (problem !== null) {
			throw new OAuthError(
				'invalid_redirect_uri',
				`redirect_uris: ${uri} ${problem}`,
			);
		}
		if (policy !== 'open' && !redirectUriAllowed(uri, policy.redirectUris)) {
			throw new OAuthError(
				'invalid_redirect_uri',
				`redirect_uris: ${uri} is not a redirect URI this server accepts`,
			);
		}
	}

	const method = metadata.token_endpoint_auth_method;
	if (method !== undefined && method !== 'none') {
		throw invalid(
			'token_endpoint_auth_method must be "none": only public clients (with PKCE) register',
		);
	}
	const grants = stringList(metadata, 'grant_types');
	if (grants?.some((grant) => !GRANTS.includes(grant)) === true) {
		throw invalid(
			'grant_types may only hold "authorization_code" and "refresh_token"',
		);
	}
	const responses = stringList(metadata, 'response_types');
	if (responses?.some((type) => type !== 'code') === true) {
		throw invalid('response_types may only hold "code"');
	}
	const name = clientName(metadata.client_name);
	if ('problem' in name) throw invalid(name.problem);

	const record: OAuthClientRecord = {
		id: mintOAuthSecret(),
		name: name.name ?? 'Unnamed client',
		redirectUris: [...new Set(uris)],
		source: 'registered',
		createdAt: now,
		expiresAt: null,
	};
	await store.upsertClient(record);
	return {
		client_id: record.id,
		client_id_issued_at: Math.floor(now.getTime() / 1000),
		client_name: record.name,
		redirect_uris: record.redirectUris,
		token_endpoint_auth_method: 'none',
		grant_types: grants ?? ['authorization_code', 'refresh_token'],
		response_types: ['code'],
	};
}
