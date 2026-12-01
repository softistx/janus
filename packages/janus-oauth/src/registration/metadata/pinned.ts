/**
 * The default transport: an HTTPS request to an address that passed the
 * check, never to whatever the name resolves to at connection time. The
 * host name is kept for SNI, certificate validation and `Host`.
 */

import type { IncomingMessage } from 'node:http';
import { request } from 'node:https';
import { isIP } from 'node:net';
import type { SecureContextOptions } from 'node:tls';

/** What the host check found, handed to the transport with each request. */
export interface CheckedAddresses {
	/**
	 * The addresses that passed the check, in the resolver's order: every
	 * address the host name resolved to, or the address written in the URL.
	 * Empty when `resolve` is `false` and the URL names a host.
	 */
	readonly addresses: readonly string[];
}

/** The transport of a metadata fetch. */
export type MetadataTransport = (
	input: string,
	init: RequestInit,
	checked: CheckedAddresses,
) => Promise<Response>;

// A status that carries no body: `Response` refuses one with it.
const BODILESS = new Set([204, 205, 304]);

function toResponse(message: IncomingMessage): Response {
	const headers = new Headers();
	const raw = message.rawHeaders;
	for (let index = 0; index + 1 < raw.length; index += 2) {
		headers.append(raw[index] ?? '', raw[index + 1] ?? '');
	}
	const status = message.statusCode ?? 0;
	if (BODILESS.has(status)) {
		message.resume();
		return new Response(null, { status, headers });
	}
	const chunks = message[Symbol.asyncIterator]();
	const body = new ReadableStream<Uint8Array>({
		async pull(controller) {
			const { done, value } = await chunks.next();
			if (done) controller.close();
			else controller.enqueue(value);
		},
		cancel() {
			message.destroy();
		},
	});
	return new Response(body, { status, headers });
}

/** The request body as bytes: a string, bytes or form parameters; a Blob, a stream or form data is refused. */
function bodyBytes(
	body: RequestInit['body'],
	headers: Record<string, string>,
): Uint8Array | undefined {
	if (body === undefined || body === null) return undefined;
	if (typeof body === 'string') return new TextEncoder().encode(body);
	if (body instanceof URLSearchParams) {
		headers['content-type'] ??=
			'application/x-www-form-urlencoded;charset=UTF-8';
		return new TextEncoder().encode(body.toString());
	}
	if (ArrayBuffer.isView(body)) {
		return new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
	}
	if (body instanceof ArrayBuffer) return new Uint8Array(body);
	throw new TypeError(
		'the pinned transport sends a string, bytes or URLSearchParams body, not a Blob, a stream or FormData',
	);
}

function requestAt(
	url: URL,
	address: string,
	init: RequestInit,
	tls: SecureContextOptions,
): Promise<Response> {
	const hostname = url.hostname.replace(/^\[|\]$/g, '');
	const headers: Record<string, string> = {};
	new Headers(init.headers ?? undefined).forEach((value, name) => {
		headers[name] = value;
	});
	const body = bodyBytes(init.body, headers);
	if (body !== undefined) headers['content-length'] = String(body.byteLength);
	return new Promise((resolve, reject) => {
		const outgoing = request(
			{
				...tls,
				host: address,
				port: url.port === '' ? 443 : Number(url.port),
				path: `${url.pathname}${url.search}`,
				method: init.method ?? 'GET',
				// The body is read as sent: no encoding to undo.
				headers: { ...headers, 'accept-encoding': 'identity', host: url.host },
				// The name the certificate must hold; an address in the URL is checked as an address.
				...(isIP(hostname) === 0 ? { servername: hostname } : {}),
				agent: false,
				...(init.signal ? { signal: init.signal } : {}),
			},
			(message) => {
				try {
					resolve(toResponse(message));
				} catch (error) {
					message.destroy();
					reject(error);
				}
			},
		);
		outgoing.on('error', reject);
		outgoing.end(body);
	});
}

/**
 * A transport that connects only to `checked.addresses`, each in turn until
 * one answers. `tls` adds trust settings (a private CA), for specs.
 */
export function pinnedTransport(
	tls: SecureContextOptions = {},
): MetadataTransport {
	return async (input, init, checked) => {
		const url = new URL(input);
		let failure: unknown = new Error('no checked address to connect to');
		for (const address of checked.addresses) {
			try {
				return await requestAt(url, address, init, tls);
			} catch (error) {
				if (init.signal?.aborted) throw error;
				failure = error;
			}
		}
		throw failure;
	};
}

/**
 * The transport used when none is injected: pinned to the checked
 * addresses, and the global `fetch` only when the check was switched off
 * for a host name (`resolve: false`), since there is then nothing to pin.
 */
export function defaultTransport(): MetadataTransport {
	const pinned = pinnedTransport();
	return (input, init, checked) =>
		checked.addresses.length > 0
			? pinned(input, init, checked)
			: fetch(input, init);
}
