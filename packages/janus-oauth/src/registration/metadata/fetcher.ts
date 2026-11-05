import { type Duration, parseDuration } from '@softistx/janus';
import type { OAuthClientRecord } from '../../store/types';
import { type CacheRules, freshnessMs } from '../cache-control';
import { ClientMetadataError } from '../errors';
import { systemResolve } from './host';
import { type LoadContext, loadDocument } from './load';
import { metadataUrl } from './url';

export interface OAuthMetadataDocumentOptions {
	/**
	 * The transport. Default: the global `fetch`. It is called with
	 * `redirect: 'manual'` and an abort signal; a 3xx answer is refused
	 * whatever it does with them. Inject one to test, or one that pins the
	 * connection to the address that was checked.
	 */
	readonly fetch?: (input: string, init: RequestInit) => Promise<Response>;
	/**
	 * The addresses a host name resolves to, all of which must be public.
	 * Default: the system resolver (`dns.lookup`, every address). `false`
	 * skips the check, for a `fetch` that refuses private addresses itself
	 * (a pinned connection); an address written in the URL is always checked.
	 */
	readonly resolve?: ((hostname: string) => Promise<readonly string[]>) | false;
	/**
	 * Only these hosts may host a document: exact names, or `*.example.com`
	 * for any subdomain. Default: any public host. The address check applies
	 * to an allowed host too.
	 */
	readonly allowHosts?: readonly string[];
	/** Default `3000`: the whole fetch, resolution and body included. */
	readonly timeoutMs?: number;
	/** Default `5120` (5 KB): the body is cut off, and refused, past this. */
	readonly maxBytes?: number;
	/** How long a document is kept when the response gives no cache headers. Default `'1h'`. */
	readonly defaultTtl?: Duration;
	/** The longest a document is kept, whatever the headers say. Default `'24h'`. */
	readonly maxTtl?: Duration;
}

/** The client a metadata document describes; throws `ClientMetadataError`. */
export type ClientMetadataFetcher = (
	clientId: string,
	now: Date,
) => Promise<OAuthClientRecord>;

/**
 * The fetcher of Client ID Metadata Documents.
 *
 * What it refuses, each with a `ClientMetadataError` reason: a `client_id`
 * that is not a canonical `https:` URL with a path; a host outside
 * `allowHosts`; a host written as, or resolving to, a loopback, private,
 * link-local or otherwise non-public address, or a name kept for local use;
 * a redirect; a non-2xx answer; a body that is not JSON, or longer than
 * `maxBytes`; more time than `timeoutMs`; a document whose `client_id` is not
 * its URL, whose redirect URIs break the redirect URI rules, or that wants a
 * client secret.
 *
 * **Name resolution and the connection are two steps**: with the default
 * transport a host that answers differently the second time (DNS
 * rebinding) is not caught. Close it with an injected `fetch` that connects
 * to the checked address and `resolve: false`, or restrict `allowHosts`.
 */
export function createClientMetadataFetcher(
	options: OAuthMetadataDocumentOptions = {},
): ClientMetadataFetcher {
	const timeoutMs = options.timeoutMs ?? 3000;
	const maxBytes = options.maxBytes ?? 5120;
	const rules: CacheRules = {
		defaultMs: parseDuration(options.defaultTtl ?? '1h', 'defaultTtl'),
		maxMs: parseDuration(options.maxTtl ?? '24h', 'maxTtl'),
	};
	if (!(timeoutMs > 0) || !(maxBytes > 0)) {
		throw new TypeError(
			'metadata documents: timeoutMs and maxBytes must be positive',
		);
	}
	const context: LoadContext = {
		send: options.fetch ?? ((input, init) => fetch(input, init)),
		resolve:
			options.resolve === false ? false : (options.resolve ?? systemResolve),
		allowHosts: options.allowHosts,
		maxBytes,
	};

	return async (clientId, now) => {
		const url = metadataUrl(clientId);
		if (url === null) {
			throw new ClientMetadataError(
				'invalid_client_id',
				clientId,
				'not a canonical https: URL with a path',
			);
		}
		const controller = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const timeout = new Promise<never>((_, reject) => {
			timer = setTimeout(() => {
				controller.abort();
				reject(
					new ClientMetadataError(
						'timeout',
						clientId,
						`no complete answer within ${timeoutMs} ms`,
					),
				);
			}, timeoutMs);
		});
		const work = loadDocument(context, clientId, url, controller.signal);
		// Whichever ends first; the other is silenced so it cannot become an unhandled rejection.
		work.catch(() => undefined);
		timeout.catch(() => undefined);
		try {
			const { response, described } = await Promise.race([work, timeout]);
			const ttl = freshnessMs(response.headers, now, rules);
			return {
				id: clientId,
				name: described.name,
				redirectUris: described.redirectUris,
				source: 'metadata',
				createdAt: now,
				expiresAt: new Date(now.getTime() + ttl),
			};
		} finally {
			clearTimeout(timer);
		}
	};
}
