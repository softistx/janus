import { type Duration, parseDuration } from '@softistx/janus';
import type { OAuthClientRecord } from '../../store/types';
import { type CacheRules, freshnessMs } from '../cache-control';
import { ClientMetadataError } from '../errors';
import { systemResolve } from './host';
import { type LoadContext, loadDocument } from './load';
import { type CheckedAddresses, defaultTransport } from './pinned';
import { metadataUrl } from './url';

export interface OAuthMetadataDocumentOptions {
	/**
	 * The transport. Default: an HTTPS request to one of the addresses that
	 * passed the check (the host name is kept for SNI, the certificate and
	 * `Host`), so the name is not resolved a second time. An injected one is
	 * called with `redirect: 'manual'` and an abort signal (a 3xx answer is
	 * refused whatever it does with them), and with the checked addresses as
	 * `checked.addresses`: connect to one of them, since a `fetch` by URL
	 * resolves the name again. Inject one to test, or to go through a proxy.
	 */
	readonly fetch?: (
		input: string,
		init: RequestInit,
		checked: CheckedAddresses,
	) => Promise<Response>;
	/**
	 * The addresses a host name resolves to, all of which must be public.
	 * Default: the system resolver (`dns.lookup`, every address). `false`
	 * skips the check, for a `fetch` that refuses private addresses itself;
	 * the transport then gets no address, and the default one falls back to
	 * the global `fetch`. An address written in the URL is always checked.
	 */
	readonly resolve?: ((hostname: string) => Promise<readonly string[]>) | false;
	/**
	 * Only these hosts may host a document: exact names, or `*.example.com`
	 * for any subdomain. Default: any public host. The address check applies
	 * to an allowed host too.
	 */
	readonly allowHosts?: readonly string[];
	/**
	 * Only these ports may serve a document; a URL without a port is on 443.
	 * Default: any port. `[443]` keeps the fetch to the standard HTTPS port.
	 */
	readonly allowPorts?: readonly number[];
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
 * `allowHosts`; a port outside `allowPorts`; a host written as, or resolving to, a loopback, private,
 * link-local or otherwise non-public address, or a name kept for local use;
 * a redirect; a non-2xx answer; a body that is not JSON, or longer than
 * `maxBytes`; more time than `timeoutMs`; a document whose `client_id` is not
 * its URL, whose redirect URIs break the redirect URI rules, or that wants a
 * client secret.
 *
 * **The connection goes to a checked address**: the default transport
 * connects to one of the addresses the check accepted, so a host that
 * answers differently a second time (DNS rebinding) is not reached. An
 * injected `fetch` gets those addresses and must do the same; with
 * `resolve: false` nothing is checked for a host name and nothing is pinned.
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
	const badPort = (options.allowPorts ?? []).find(
		(port) => !Number.isInteger(port) || port < 1 || port > 65535,
	);
	if (badPort !== undefined) {
		throw new TypeError(
			`metadata documents: allowPorts holds ${badPort}, not a port (1 to 65535)`,
		);
	}
	if (!(timeoutMs > 0) || !(maxBytes > 0)) {
		throw new TypeError(
			'metadata documents: timeoutMs and maxBytes must be positive',
		);
	}
	const context: LoadContext = {
		send: options.fetch ?? defaultTransport(),
		resolve:
			options.resolve === false ? false : (options.resolve ?? systemResolve),
		allowHosts: options.allowHosts,
		allowPorts: options.allowPorts,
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
				...(described.postLogoutRedirectUris === undefined
					? {}
					: { postLogoutRedirectUris: described.postLogoutRedirectUris }),
				source: 'metadata',
				createdAt: now,
				expiresAt: new Date(now.getTime() + ttl),
			};
		} finally {
			clearTimeout(timer);
		}
	};
}
