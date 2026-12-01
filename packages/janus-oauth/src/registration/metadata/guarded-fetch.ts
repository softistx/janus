/**
 * A `fetch`-shaped transport for the calls a server makes to a URL a client
 * registered (a back-channel logout URI): `https:` only, a host that is
 * neither a local name nor resolves to a non-public address, and a connection
 * pinned to the addresses that passed, never to what the name resolves to a
 * second time.
 */

import { ClientMetadataError } from '../errors';
import { checkHost, type Resolver, systemResolve } from './host';
import { type MetadataTransport, pinnedTransport } from './pinned';

/** The settings of `createGuardedFetch`; both exist for specs. */
export interface GuardedFetchOptions {
	/** How a host name is resolved. Default: the system's. */
	readonly resolve?: Exclude<Resolver, false>;
	/** The transport, given the addresses that passed. Default: pinned to them over TLS. */
	readonly transport?: MetadataTransport;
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
		const addresses = await checkHost(input, url.hostname, resolve);
		return transport(input, init, { addresses });
	};
}
