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
const OPTIONAL = [
	'pushed_authorization_request_endpoint',
	'userinfo_endpoint',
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
			if (!allowed(as[name], allowUrl)) {
				throw providerError('discovery', 'refused');
			}
		}
		for (const name of OPTIONAL) {
			if (as[name] !== undefined && !allowed(as[name], allowUrl)) {
				throw providerError('discovery', 'refused');
			}
		}
		const algs = as.id_token_signing_alg_values_supported;
		if (algs !== undefined && (!Array.isArray(algs) || algs.includes('none'))) {
			throw providerError('discovery', 'refused');
		}
		return as;
	});
}

function allowed(value: unknown, allowUrl: AllowUrl | undefined): boolean {
	if (typeof value !== 'string') return false;
	try {
		return urlRefusal(new URL(value), allowUrl) === undefined;
	} catch {
		return false;
	}
}
