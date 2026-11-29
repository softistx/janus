/** The URL a visitor is sent to, shared by every provider. */

import type { SocialProvider } from '@softistx/janus';
import { calculatePKCECodeChallenge } from 'oauth4webapi';
import { providerError } from './failure';

/** What the URL is made of beside the flow's three values. */
export interface AuthorizationRequest {
	readonly endpoint: string;
	readonly clientId: string;
	readonly redirectUri: string;
	readonly scopes: readonly string[];
	/** Parameters a provider adds (Google's `hd`). They never override the standard ones. */
	readonly extra?: Readonly<Record<string, string>>;
}

/** The flow's values, as the core derives and hands them. */
type FlowValues = Parameters<SocialProvider['authorizationUrl']>[0];

/**
 * Builds the authorization URL: authorization code with PKCE `S256`, and a
 * `nonce` when `withNonce` (OpenID Connect providers). Query parameters the
 * endpoint already carries are kept.
 */
export async function authorizationUrl(
	request: AuthorizationRequest,
	flow: FlowValues,
	withNonce: boolean,
): Promise<URL> {
	const url = new URL(request.endpoint);
	if (url.protocol !== 'https:')
		throw providerError('authorization URL', 'refused');
	const query = url.searchParams;
	// Only the query response mode is read back: the flow cookie is SameSite=Lax.
	query.delete('response_mode');
	// `extra` includes the step-up parameters (`acr_values`, `max_age`: the
	// smaller of the two), which the engine sets over a preset's own
	// `authorizationParams`.
	for (const [name, value] of Object.entries(request.extra ?? {})) {
		query.set(name, value);
	}
	query.set('response_type', 'code');
	query.set('client_id', request.clientId);
	query.set('redirect_uri', request.redirectUri);
	query.set('scope', request.scopes.join(' '));
	query.set('state', flow.state);
	if (withNonce) query.set('nonce', flow.nonce);
	query.set(
		'code_challenge',
		await calculatePKCECodeChallenge(flow.codeVerifier),
	);
	query.set('code_challenge_method', 'S256');
	return url;
}
