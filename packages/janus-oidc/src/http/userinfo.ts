/** The userinfo endpoint (OpenID Connect Core §5.3): a bearer or DPoP token in, the released claims out. */

import type { OAuthRefusal, OAuthServer } from '@softistx/janus-oauth';
import { releasedClaims, type ScopeClaimsOf } from '../claims/scopes';
import type { OidcClaims, OidcClaimsContext, OidcSubject } from '../types';
import { methodNotAllowed, privateJson } from './respond';

export interface UserinfoContext {
	readonly scopeClaims: ScopeClaimsOf;
	readonly claims: (
		user: OidcSubject,
		scopes: readonly string[],
		context: OidcClaimsContext,
	) => OidcClaims | Promise<OidcClaims>;
}

const challenge = (
	params = '',
	scheme: 'Bearer' | 'DPoP' = 'Bearer',
): Record<string, string> => ({
	'www-authenticate': `${scheme} realm="userinfo"${params}`,
});

/** RFC 7230 quoted-string: a backslash before `\\` and `"`. */
const quoted = (text: string): string => text.replace(/[\\"]/g, '\\$&');

/** The `error_description` of a refused proof: the failed check, never the proof. */
const descriptionOf = (refused: OAuthRefusal): string =>
	refused.description === undefined
		? ''
		: `, error_description="${quoted(refused.description)}"`;

/** The `algs` challenge parameter of a DPoP challenge. */
const algsOf = (oauth: OAuthServer): string =>
	oauth.dpop === false ? '' : `, algs="${oauth.dpop.algorithms.join(' ')}"`;

/**
 * RFC 6750 §3: no credentials gets a bare challenge, a refused token its
 * error. A DPoP refusal (RFC 9449 §7.1) answers the `DPoP` scheme with the
 * algorithms the server accepts, and the nonce to retry with.
 */
function unauthorized(oauth: OAuthServer, refused: OAuthRefusal): Response {
	if (refused.error === 'invalid_request') {
		return privateJson({ error: 'invalid_request' }, 401, challenge());
	}
	const algs = refused.scheme === 'DPoP' ? algsOf(oauth) : '';
	const body =
		refused.description === undefined
			? { error: refused.error }
			: { error: refused.error, error_description: refused.description };
	return privateJson(body, 401, {
		...challenge(
			`, error="${refused.error}"${descriptionOf(refused)}${algs}`,
			refused.scheme,
		),
		...(refused.nonce === undefined ? {} : { 'dpop-nonce': refused.nonce }),
	});
}

/**
 * `sub` and the claims the token's scopes release. A token for another
 * resource, a lapsed or revoked one, or a deactivated user is a 401; a client-only
 * token (`client_credentials`) is a 401 `invalid_token`, since `userinfo` does
 * not opt in; a token without `openid` is a 403 `insufficient_scope`. A store, `claims` or `scopeClaims` failure
 * rejects: answer 503, never 401.
 */
export async function userinfo(
	ctx: UserinfoContext,
	oauth: OAuthServer,
	resource: string,
	request: Request,
): Promise<Response> {
	if (request.method !== 'GET' && request.method !== 'POST') {
		return methodNotAllowed('GET, POST');
	}
	// No `clientCredentials` opt-in: a client-only token is refused `invalid_token`, it describes no end user.
	const result = await oauth.authenticateRequest(request, { resource });
	if ('refused' in result) return unauthorized(oauth, result.refused);
	const principal = result.ok;
	if (!principal.scopes.includes('openid')) {
		return privateJson(
			{ error: 'insufficient_scope' },
			403,
			principal.jkt === null
				? challenge(', error="insufficient_scope", scope="openid"')
				: challenge(
						`, error="insufficient_scope"${algsOf(oauth)}, scope="openid"`,
						'DPoP',
					),
		);
	}
	const claims = await ctx.claims({ id: principal.userId }, principal.scopes, {
		issuer: oauth.issuer,
	});
	return privateJson({
		...releasedClaims(
			claims,
			principal.scopes,
			await ctx.scopeClaims(oauth.issuer),
		),
		sub: principal.userId,
	});
}
