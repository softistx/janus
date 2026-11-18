/** Discovery of a connection's issuer through the guarded transport. */

import * as oauth from 'oauth4webapi';
import { inStep, providerError } from '../failure';
import type { transport } from '../transport';
import { type AllowUrl, urlRefusal } from './url-policy';

/** The metadata members that name an endpoint this server will call. */
const REQUIRED = [
	'authorization_endpoint',
	'token_endpoint',
	'jwks_uri',
] as const;

/**
 * Reads the issuer's discovery document and refuses it, as a
 * `PROVIDER_ERROR` with reason `refused`, unless:
 * - its `issuer` equals the configured one **byte for byte** (oauth4webapi
 *   compares the parsed URLs, which would let `https://a.test` pass for
 *   `https://a.test/`);
 * - the endpoints a sign-in needs (authorization, token, `jwks_uri`) are
 *   there, and every endpoint it names (those, PAR and userinfo) passes the
 *   URL policy, so a hostile document cannot aim the server at `http:`, a
 *   private address or the metadata service;
 * - `none` is not among the ID token signature algorithms.
 *
 * The failure carries no URL and no part of the document.
 */
export function discoverIssuer(
	issuer: string,
	http: ReturnType<typeof transport>,
	allowUrl: AllowUrl | undefined,
): Promise<oauth.AuthorizationServer> {
	return inStep('discovery', async () => {
		const url = new URL(issuer);
		const as = await oauth.processDiscoveryResponse(
			url,
			await oauth.discoveryRequest(url, { algorithm: 'oidc', ...http }),
		);
		if (as.issuer !== issuer) throw providerError('discovery', 'refused');
		for (const name of REQUIRED) {
			if (typeof as[name] !== 'string')
				throw providerError('discovery', 'refused');
		}
		for (const value of urlMembers(as)) {
			if (!allowed(value, allowUrl))
				throw providerError('discovery', 'refused');
		}
		const algs = as.id_token_signing_alg_values_supported;
		if (algs !== undefined && (!Array.isArray(algs) || algs.includes('none'))) {
			throw providerError('discovery', 'refused');
		}
		return as;
	});
}

/**
 * Every member that holds a URL the server or a visitor may be sent to: the
 * names ending in `_endpoint` or `_uri`, `check_session_iframe` and each
 * `mtls_endpoint_aliases` value. A value that is not a string is kept as is,
 * so `allowed` refuses it.
 */
function urlMembers(as: oauth.AuthorizationServer): unknown[] {
	const found: unknown[] = [];
	for (const [name, value] of Object.entries(as)) {
		if (
			name.endsWith('_endpoint') ||
			name.endsWith('_uri') ||
			name === 'check_session_iframe'
		) {
			found.push(value);
		} else if (name === 'mtls_endpoint_aliases') {
			if (typeof value !== 'object' || value === null) found.push(value);
			else found.push(...Object.values(value));
		}
	}
	return found;
}

function allowed(value: unknown, allowUrl: AllowUrl | undefined): boolean {
	if (typeof value !== 'string') return false;
	try {
		return urlRefusal(new URL(value), allowUrl) === undefined;
	} catch {
		return false;
	}
}
