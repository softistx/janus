/**
 * A `fetch`-shaped transport for the calls a server makes to a URL a client
 * registered (a back-channel logout URI): `https:` only, a host that is
 * neither a local name nor resolves to a non-public address, and a connection
 * pinned to the addresses that passed, never to what the name resolves to a
 * second time.
 */

import { ClientMetadataError } from '../errors';
import {
	assertHosts,
	assertPorts,
	checkHost,
	type Resolver,
	refuseNotAllowed,
	systemResolve,
} from './host';
import { type MetadataTransport, pinnedTransport } from './pinned';

/** The settings of `createGuardedFetch`; both exist for specs. */
export interface GuardedFetchOptions {
	/** How a host name is resolved. Default: the system's. */
	readonly resolve?: Exclude<Resolver, false>;
	/** Host names (or `*.example.com`) that are the only ones allowed. Default: any public host. */
	readonly allowHosts?: readonly string[];
	/** Ports that are the only ones allowed (1 to 65535). Default: any. */
	readonly allowPorts?: readonly number[];
	/** The transport, given the addresses that passed. Default: pinned to them over TLS. */
	readonly transport?: MetadataTransport;
}

/** `promise`, or a rejection with the signal's reason as soon as it aborts. */
function untilAborted<T>(
	promise: Promise<T>,
	signal: AbortSignal | null | undefined,
): Promise<T> {
	if (!signal) return promise;
	return new Promise<T>((resolve, reject) => {
		const abort = () => reject(signal.reason);
		if (signal.aborted) return abort();
		signal.addEventListener('abort', abort, { once: true });
		promise.then(resolve, reject).finally(() => {
			signal.removeEventListener('abort', abort);
		});
	});
}

/**
 * A `(url, init) => Promise<Response>` that refuses anything but an `https:`
 * URL on a public address and connects to the address it checked. A refusal
 * rejects with a `ClientMetadataError` (`blocked_address`, `unresolvable` or
 * `invalid_document` for a URL that is not `https:`).
 */
export function createGuardedFetch(
	options: GuardedFetchOptions = {},
): (input: string, init: RequestInit) => Promise<Response> {
	assertPorts('guarded fetch', options.allowPorts);
	assertHosts('guarded fetch', options.allowHosts);
	const resolve = options.resolve ?? systemResolve;
	const transport = options.transport ?? pinnedTransport();
	return async (input, init) => {
		const url = new URL(input);
		if (url.protocol !== 'https:') {
			throw new ClientMetadataError(
				'invalid_document',
				input,
				'the URL is not https:',
			);
		}
		refuseNotAllowed(input, url, options);
		const addresses = await untilAborted(
			checkHost(input, url.hostname, resolve),
			init.signal,
		);
		return transport(input, init, { addresses });
	};
}
