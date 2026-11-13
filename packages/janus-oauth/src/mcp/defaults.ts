/**
 * The server options an MCP endpoint usually wants: the redirect URIs and
 * metadata-document hosts of the common MCP clients, and the default
 * lifetimes, written out.
 */

import type { OAuthServerOptions } from '../server/options';

const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'] as const;
const LOOPBACK_PATHS = ['/callback', '/oauth/callback'] as const;

/**
 * The redirect URIs dynamic registration accepts from MCP clients: the hosted
 * Claude callbacks, and the loopback callbacks a desktop or command-line
 * client listens on (any port: RFC 8252 loopback redirects ignore it).
 */
export const MCP_CLIENT_REDIRECT_URIS: readonly string[] = Object.freeze([
	'https://claude.ai/api/mcp/auth_callback',
	'https://claude.com/api/mcp/auth_callback',
	...LOOPBACK_HOSTS.flatMap((host) =>
		LOOPBACK_PATHS.map((path) => `http://${host}${path}`),
	),
]);

/** The hosts whose Client ID Metadata Documents are fetched. */
export const MCP_METADATA_DOCUMENT_HOSTS: readonly string[] = Object.freeze([
	'claude.ai',
	'claude.com',
]);

/**
 * `lifetimes` and `registration` for an authorization server in front of an
 * MCP endpoint, to spread into `createOAuthServer()`'s options:
 *
 * ```ts
 * createOAuthServer({ ...mcpClientDefaults, auth, store, issuer, resources });
 * ```
 *
 * Dynamic registration accepts only `MCP_CLIENT_REDIRECT_URIS`; metadata
 * documents are fetched from `MCP_METADATA_DOCUMENT_HOSTS` only. A
 * `registration` or `lifetimes` spread after it replaces the whole object, so
 * to change one part keep the other:
 * `registration: { ...mcpClientDefaults.registration, dynamic: 'open' }`.
 */
export const mcpClientDefaults = Object.freeze({
	lifetimes: Object.freeze({
		code: '60s',
		request: '10m',
		accessToken: '1h',
		refreshToken: '30d',
		refreshTokenMax: '90d',
	}),
	registration: Object.freeze({
		metadataDocuments: Object.freeze({
			allowHosts: MCP_METADATA_DOCUMENT_HOSTS,
		}),
		dynamic: Object.freeze({ redirectUris: MCP_CLIENT_REDIRECT_URIS }),
	}),
}) satisfies Pick<OAuthServerOptions, 'lifetimes' | 'registration'>;
