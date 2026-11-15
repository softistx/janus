/**
 * The resource server's side: RFC 9728 metadata and the `WWW-Authenticate`
 * challenges an MCP server (or any API that accepts the tokens) answers.
 */

import { DPOP_ALGORITHMS, type DPoPAlgorithm } from '../dpop/types';
import {
	methodNotAllowed,
	notFound,
	type OAuthHandler,
	publicJson,
} from './respond';
import { checkedIssuer, checkedUrl, wellKnownPath, wellKnownUrl } from './urls';

export interface ProtectedResourceOptions {
	/** The resource's URL, as in `resources` of the authorization server and in the token's `resource`. */
	readonly resource: string;
	/** The authorization server's issuer. */
	readonly issuer: string;
	/** Scopes the resource understands (`scopes_supported`), and the ones a first challenge asks for. */
	readonly scopes?: readonly string[];
	/**
	 * This resource accepts DPoP-bound tokens (RFC 9449 §7, RFC 9728 §2): its
	 * challenges name the `algorithms` its proofs may use, and its metadata
	 * says so. `required` only shapes them: `protectedResource` refuses nothing.
	 * `bearerCaller` refuses an unbound bearer token when it is set (API keys
	 * still pass); a caller of `authenticate` / `authenticateRequest` checks
	 * `principal.jkt !== null` itself. Tokens issued earlier stay valid.
	 */
	readonly dpop?: {
		/** Advisory: what the challenge and the metadata announce. Enforcement uses the authorization server's `dpop.algorithms`: keep the two equal. */
		readonly algorithms: readonly DPoPAlgorithm[];
		readonly required?: boolean;
	};
}

export interface ChallengeOptions {
	/** `invalid_token` when a token was sent and is no good; omit when none was sent (RFC 6750 §3.1). `invalid_dpop_proof` and `use_dpop_nonce` are for the `DPoP` scheme (RFC 9449 §7.1). */
	readonly error?: 'invalid_token' | 'invalid_dpop_proof' | 'use_dpop_nonce';
	/** The scheme of the challenge. Default `Bearer`; on a resource that requires DPoP, `DPoP`. */
	readonly scheme?: 'Bearer' | 'DPoP';
	readonly description?: string;
	/** Scopes to ask for; default: the resource's `scopes`. */
	readonly scopes?: readonly string[];
}

export interface ProtectedResource {
	/** `/.well-known/oauth-protected-resource` + the resource's path (RFC 9728 §3.1), as an absolute URL. */
	readonly metadataUrl: string;
	/** The resource's URL, as given. */
	readonly resourceUrl: string;
	/** The scopes the resource understands, as given, without repeats; `[]` when none were given. */
	readonly scopes: readonly string[];
	/** The DPoP settings as given (`required` resolved); `null` when the resource does not take DPoP. */
	readonly dpop: {
		readonly algorithms: readonly DPoPAlgorithm[];
		readonly required: boolean;
	} | null;
	/** The metadata document, GET only, at the path the resource implies. */
	readonly metadata: OAuthHandler;
	/** The `WWW-Authenticate` header value of a 401. */
	challengeHeader(options?: ChallengeOptions): string;
	/** A 401 with `WWW-Authenticate: Bearer resource_metadata="…", scope="…"`: the start of the flow for an MCP client. */
	challenge(options?: ChallengeOptions): Response;
	/** A 403 `insufficient_scope` naming the scopes needed (RFC 6750 §3.1), so the client can ask for more. Pass the scheme the token was sent with (`principal.jkt === null ? 'Bearer' : 'DPoP'`, RFC 9449 §7.1); a DPoP challenge carries `algs`. */
	insufficientScope(
		scopes: readonly string[],
		scheme?: 'Bearer' | 'DPoP',
	): Response;
}

/** A quoted-string value (RFC 7230 §3.2.6). */
function quoted(value: string): string {
	return `"${value.replace(/[^\x20-\x7e]/g, ' ').replace(/[\\"]/g, '\\$&')}"`;
}

/** The DPoP settings, checked once; a `TypeError` for a bad one. */
function resolveDPoP(
	dpop: ProtectedResourceOptions['dpop'],
): ProtectedResource['dpop'] {
	if (dpop === undefined) return null;
	if (dpop.algorithms.length === 0) {
		throw new TypeError('protectedResource: dpop.algorithms must not be empty');
	}
	for (const alg of dpop.algorithms) {
		if (!DPOP_ALGORITHMS.includes(alg)) {
			throw new TypeError(
				`protectedResource: dpop.algorithms has an unknown algorithm "${String(alg)}"`,
			);
		}
	}
	return {
		algorithms: [...new Set(dpop.algorithms)],
		required: dpop.required === true,
	};
}

/**
 * The resource server's metadata and challenges.
 *
 * ```ts
 * const mcp = protectedResource({
 *   resource: 'https://api.example.com/mcp',
 *   issuer: 'https://id.example.com',
 *   scopes: ['read', 'write'],
 * });
 * // app.get('/.well-known/oauth-protected-resource/mcp', (c) => mcp.metadata(c.req.raw));
 * // no valid token: return mcp.challenge();
 * ```
 */
export function protectedResource(
	options: ProtectedResourceOptions,
): ProtectedResource {
	const resource = checkedUrl(options.resource, 'protectedResource: resource');
	checkedIssuer(options.issuer, 'protectedResource: issuer');
	const scopes = [...new Set(options.scopes ?? [])];
	const path = wellKnownPath('oauth-protected-resource', resource);
	const metadataUrl = wellKnownUrl('oauth-protected-resource', resource);
	const dpop = resolveDPoP(options.dpop);
	const document = {
		resource: options.resource,
		authorization_servers: [options.issuer],
		...(scopes.length === 0 ? {} : { scopes_supported: scopes }),
		bearer_methods_supported: ['header'],
		...(dpop === null
			? {}
			: {
					dpop_signing_alg_values_supported: dpop.algorithms,
					dpop_bound_access_tokens_required: dpop.required,
				}),
	};

	function header(
		parts: readonly (readonly [string, string | undefined])[],
		scheme: 'Bearer' | 'DPoP' = 'Bearer',
	): string {
		const fields = parts
			.filter(([, value]) => value !== undefined && value !== '')
			.map(([name, value]) => `${name}=${quoted(value as string)}`);
		return `${scheme} ${fields.join(', ')}`;
	}

	const challengeHeader = (challengeOptions: ChallengeOptions = {}) => {
		const asked = challengeOptions.scopes ?? scopes;
		const scheme =
			challengeOptions.scheme ?? (dpop?.required === true ? 'DPoP' : 'Bearer');
		const dpopChallenge = () =>
			header(
				[
					['error', challengeOptions.error],
					['error_description', challengeOptions.description],
					['algs', dpop?.algorithms.join(' ')],
					['resource_metadata', metadataUrl],
					['scope', asked.join(' ')],
				],
				'DPoP',
			);
		if (scheme === 'DPoP') return dpopChallenge();
		const bearer = header([
			['error', challengeOptions.error],
			['error_description', challengeOptions.description],
			['resource_metadata', metadataUrl],
			['scope', asked.join(' ')],
		]);
		// RFC 9449 §7.1: a resource that takes DPoP offers both schemes.
		return dpop === null || challengeOptions.error !== undefined
			? bearer
			: `${bearer}, ${header([['algs', dpop.algorithms.join(' ')]], 'DPoP')}`;
	};

	return {
		metadataUrl,
		resourceUrl: options.resource,
		scopes,
		dpop,
		metadata: async (request) => {
			if (request.method !== 'GET') return methodNotAllowed('GET');
			if (new URL(request.url).pathname !== path) return notFound();
			return publicJson(document);
		},
		challengeHeader,
		challenge(challengeOptions = {}) {
			return new Response(null, {
				status: 401,
				headers: {
					'www-authenticate': challengeHeader(challengeOptions),
					'cache-control': 'no-store',
				},
			});
		},
		insufficientScope(needed, scheme = 'Bearer') {
			return new Response(null, {
				status: 403,
				headers: {
					'www-authenticate': header(
						[
							['error', 'insufficient_scope'],
							...(scheme === 'DPoP'
								? ([['algs', dpop?.algorithms.join(' ')]] as const)
								: []),
							['scope', [...new Set(needed)].join(' ')],
							['resource_metadata', metadataUrl],
						],
						scheme,
					),
					'cache-control': 'no-store',
				},
			});
		},
	};
}
