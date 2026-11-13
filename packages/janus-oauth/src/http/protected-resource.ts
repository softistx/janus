/**
 * The resource server's side: RFC 9728 metadata and the `WWW-Authenticate`
 * challenges an MCP server (or any API that accepts the tokens) answers.
 */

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
}

export interface ChallengeOptions {
	/** `invalid_token` when a token was sent and is no good; omit when none was sent (RFC 6750 §3.1). */
	readonly error?: 'invalid_token';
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
	/** The metadata document, GET only, at the path the resource implies. */
	readonly metadata: OAuthHandler;
	/** The `WWW-Authenticate` header value of a 401. */
	challengeHeader(options?: ChallengeOptions): string;
	/** A 401 with `WWW-Authenticate: Bearer resource_metadata="…", scope="…"`: the start of the flow for an MCP client. */
	challenge(options?: ChallengeOptions): Response;
	/** A 403 `insufficient_scope` naming the scopes needed (RFC 6750 §3.1), so the client can ask for more. */
	insufficientScope(scopes: readonly string[]): Response;
}

/** A quoted-string value (RFC 7230 §3.2.6). */
function quoted(value: string): string {
	return `"${value.replace(/[^\x20-\x7e]/g, ' ').replace(/[\\"]/g, '\\$&')}"`;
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
	const document = {
		resource: options.resource,
		authorization_servers: [options.issuer],
		...(scopes.length === 0 ? {} : { scopes_supported: scopes }),
		bearer_methods_supported: ['header'],
	};

	function header(
		parts: readonly (readonly [string, string | undefined])[],
	): string {
		const fields = parts
			.filter(([, value]) => value !== undefined && value !== '')
			.map(([name, value]) => `${name}=${quoted(value as string)}`);
		return `Bearer ${fields.join(', ')}`;
	}

	const challengeHeader = (challengeOptions: ChallengeOptions = {}) => {
		const asked = challengeOptions.scopes ?? scopes;
		return header([
			['error', challengeOptions.error],
			['error_description', challengeOptions.description],
			['resource_metadata', metadataUrl],
			['scope', asked.join(' ')],
		]);
	};

	return {
		metadataUrl,
		resourceUrl: options.resource,
		scopes,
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
		insufficientScope(needed) {
			return new Response(null, {
				status: 403,
				headers: {
					'www-authenticate': header([
						['error', 'insufficient_scope'],
						['scope', [...new Set(needed)].join(' ')],
						['resource_metadata', metadataUrl],
					]),
					'cache-control': 'no-store',
				},
			});
		},
	};
}
