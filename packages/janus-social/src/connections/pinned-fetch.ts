/**
 * The transport of the guarded fetch: a request that connects to the
 * addresses the guard checked, and to no other.
 *
 * The platform's `fetch` resolves the host itself, a second time, and offers
 * no hook to say where to connect. `node:https` does: its `lookup` option
 * replaces the resolver of the connection. Here it answers the checked
 * addresses, so the name is never resolved again, while the URL keeps the
 * name: the TLS server name, the certificate check and the `Host` header are
 * those of the name. Once the answer starts, the socket's remote address is
 * compared with the checked ones, so a runtime that ignored `lookup` is
 * refused rather than trusted.
 *
 * A redirect is never followed (`node:https` does not), the body is asked
 * uncompressed, and each request opens its own connection: a pooled socket
 * could belong to an earlier answer of the resolver.
 */

import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { Readable } from 'node:stream';
import { GuardError } from '../guard-error';
import type { SocialFetch } from '../options';

/** What a spec adds to the connection: the authority that signed its server's certificate. */
export interface PinnedTls {
	readonly ca?: string | readonly string[];
}

type LookupCallback = (
	failure: Error | null,
	address: string | ReadonlyArray<{ address: string; family: number }>,
	family?: number,
) => void;

/** Statuses whose answer has no body; `Response` refuses one for them. */
const BODILESS = new Set([101, 204, 205, 304]);

/**
 * A `fetch` that connects only to `addresses`, the ones the guard checked
 * for the URL's host. `undefined` is an IP literal: the URL names the
 * address, there is nothing to resolve and nothing to pin.
 */
export function pinnedFetch(
	addresses: readonly string[] | undefined,
	tls: PinnedTls = {},
): SocialFetch {
	const pinned = addresses?.map((address) => ({
		address,
		family: isIP(address),
	}));
	const expected = new BlockList();
	for (const { address, family } of pinned ?? []) {
		expected.addAddress(address, family === 6 ? 'ipv6' : 'ipv4');
	}
	const lookup = (_host: string, options: unknown, done?: LookupCallback) => {
		const callback = (typeof options === 'function' ? options : done) as
			| LookupCallback
			| undefined;
		const [first] = pinned ?? [];
		if (callback === undefined || pinned === undefined || first === undefined)
			return;
		if ((options as { all?: boolean } | null)?.all === true)
			callback(null, pinned);
		else callback(null, first.address, first.family);
	};
	return async (input, init) => {
		const outgoing = new Request(input, init);
		const body =
			outgoing.body === null
				? undefined
				: new Uint8Array(await outgoing.arrayBuffer());
		const headers: Record<string, string> = {};
		outgoing.headers.forEach((value, name) => {
			headers[name] = value;
		});
		headers['accept-encoding'] = 'identity';
		if (body !== undefined) headers['content-length'] = String(body.byteLength);
		const { signal } = outgoing;
		return new Promise<Response>((resolve, reject) => {
			const sent = request(
				outgoing.url,
				{
					method: outgoing.method,
					headers,
					agent: false,
					signal,
					...(pinned === undefined ? {} : { lookup }),
					...(tls.ca === undefined ? {} : { ca: tls.ca as string | string[] }),
				},
				(answer) => {
					const remote = answer.socket.remoteAddress;
					if (
						pinned !== undefined &&
						(remote === undefined ||
							!expected.check(remote, isIP(remote) === 6 ? 'ipv6' : 'ipv4'))
					) {
						sent.destroy();
						return reject(new GuardError('address'));
					}
					const answered = new Headers();
					for (let at = 0; at + 1 < answer.rawHeaders.length; at += 2) {
						answered.append(
							answer.rawHeaders[at] as string,
							answer.rawHeaders[at + 1] as string,
						);
					}
					const status = answer.statusCode ?? 0;
					if (BODILESS.has(status)) answer.resume();
					resolve(
						new Response(
							BODILESS.has(status)
								? null
								: (Readable.toWeb(answer) as unknown as ReadableStream),
							{
								status,
								statusText: answer.statusMessage ?? '',
								headers: answered,
							},
						),
					);
				},
			);
			sent.on('error', (failure: { code?: unknown }) => {
				// As `fetch` fails: a stopped signal as its reason, the network as a `TypeError`. Never the address.
				if (signal.aborted) return reject(signal.reason);
				reject(
					new TypeError('fetch failed', {
						cause: typeof failure.code === 'string' ? failure.code : undefined,
					}),
				);
			});
			sent.end(body);
		});
	};
}

/**
 * Whether the environment names an HTTPS proxy. Behind one, the proxy
 * resolves the name and connects, so there is no address of ours to pin:
 * the guard then keeps the platform's `fetch`, which may honour the proxy,
 * and the proxy's own egress rules are what stops a private address.
 */
export function proxied(
	variable: (name: string) => string | undefined = (name) => process.env[name],
): boolean {
	return ['HTTPS_PROXY', 'https_proxy'].some((name) => {
		const value = variable(name);
		return value !== undefined && value !== '';
	});
}
