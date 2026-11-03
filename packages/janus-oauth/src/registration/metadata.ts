/**
 * Client ID Metadata Documents: a client whose `client_id` is the https URL
 * of a JSON document it hosts. The fetch is the dangerous part (the server
 * calls a URL an anonymous caller chose), so it is narrow: https only, no
 * redirect, a small body, a short deadline, public addresses only.
 */

import { lookup } from 'node:dns/promises';
import { type Duration, parseDuration } from '@nxgt/janus';
import type { OAuthClientRecord } from '../store/types';
import { isPublicAddress } from './address';
import { type CacheRules, freshnessMs } from './cache-control';
import { clientName } from './client-name';
import { redirectUriProblem } from './redirect-uri';

/** Why a document was not used. A reason for your logs: callers of the protocol see a generic refusal. */
export type MetadataFailure =
	| 'invalid_client_id'
	| 'host_not_allowed'
	| 'blocked_address'
	| 'unresolvable'
	| 'redirect'
	| 'status'
	| 'content_type'
	| 'too_large'
	| 'timeout'
	| 'network'
	| 'invalid_json'
	| 'client_id_mismatch'
	| 'invalid_document';

/** A metadata document could not be fetched or is not acceptable. */
export class ClientMetadataError extends Error {
	override readonly name = 'ClientMetadataError';
	readonly reason: MetadataFailure;
	readonly clientId: string;

	constructor(reason: MetadataFailure, clientId: string, message: string) {
		super(`${clientId}: ${message}`);
		this.reason = reason;
		this.clientId = clientId;
	}
}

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

/** Whether `clientId` is the URL of a metadata document: `https:`, a path, no fragment, credentials or dot segments. */
export function isMetadataClientId(clientId: string): boolean {
	return metadataUrl(clientId) !== null;
}

function metadataUrl(clientId: string): URL | null {
	if (clientId.length > 2048 || !clientId.startsWith('https://')) return null;
	let url: URL;
	try {
		url = new URL(clientId);
	} catch {
		return null;
	}
	if (
		url.protocol !== 'https:' ||
		url.pathname === '/' ||
		url.hash !== '' ||
		clientId.includes('#') ||
		url.username !== '' ||
		url.password !== '' ||
		// the path as written is the path as the URL parser reads it: no dot segments, no odd escapes
		clientId.slice(clientId.indexOf('/', 8)) !==
			`${url.pathname}${url.search}` ||
		url.pathname.split('/').some((part) => part === '.' || part === '..')
	) {
		return null;
	}
	return url;
}

function hostAllowed(hostname: string, allowed: readonly string[]): boolean {
	return allowed.some((rule) => {
		const entry = rule.toLowerCase();
		return entry.startsWith('*.')
			? hostname.endsWith(entry.slice(1)) && hostname.length > entry.length - 1
			: hostname === entry;
	});
}

const INTERNAL_SUFFIXES = ['.localhost', '.local', '.internal', '.localdomain'];

/** A name that cannot be a public host: one label, or a suffix kept for local use. */
function internalName(hostname: string): boolean {
	return (
		hostname === 'localhost' ||
		!hostname.includes('.') ||
		INTERNAL_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
	);
}

async function systemResolve(hostname: string): Promise<readonly string[]> {
	return (await lookup(hostname, { all: true, verbatim: true })).map(
		(entry) => entry.address,
	);
}

/** Reads at most `max` bytes; `null` when the body is longer. */
async function readCapped(
	response: Response,
	max: number,
): Promise<string | null> {
	const length = Number(response.headers.get('content-length'));
	if (Number.isFinite(length) && length > max) {
		await response.body?.cancel();
		return null;
	}
	if (response.body === null) return '';
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > max) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	return new TextDecoder('utf-8', { fatal: true }).decode(
		Buffer.concat(chunks),
	);
}

function describe(clientId: string, document: unknown, hostname: string) {
	const fail = (message: string) =>
		new ClientMetadataError('invalid_document', clientId, message);
	if (
		typeof document !== 'object' ||
		document === null ||
		Array.isArray(document)
	) {
		throw fail('the document is not a JSON object');
	}
	const body = document as {
		readonly client_id?: unknown;
		readonly redirect_uris?: unknown;
		readonly token_endpoint_auth_method?: unknown;
		readonly client_name?: unknown;
	};
	if (body.client_id !== clientId) {
		throw new ClientMetadataError(
			'client_id_mismatch',
			clientId,
			'client_id in the document is not the URL it was fetched from',
		);
	}
	const uris = body.redirect_uris;
	if (!Array.isArray(uris) || uris.length === 0 || uris.length > 20) {
		throw fail('redirect_uris must be a list of 1 to 20 URIs');
	}
	for (const uri of uris) {
		const problem =
			typeof uri === 'string' ? redirectUriProblem(uri) : 'is not a string';
		if (problem !== null)
			throw fail(`redirect_uris: ${String(uri)} ${problem}`);
	}
	const method = body.token_endpoint_auth_method;
	if (method !== undefined && method !== 'none') {
		throw fail('token_endpoint_auth_method must be "none": a public client');
	}
	const name = clientName(body.client_name);
	if ('problem' in name) throw fail(name.problem);
	return {
		name: name.name ?? hostname,
		redirectUris: [...new Set(uris as string[])],
	};
}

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
	const send = options.fetch ?? ((input, init) => fetch(input, init));
	const timeoutMs = options.timeoutMs ?? 3000;
	const maxBytes = options.maxBytes ?? 5120;
	const rules: CacheRules = {
		defaultMs: parseDuration(options.defaultTtl ?? '1h', 'defaultTtl'),
		maxMs: parseDuration(options.maxTtl ?? '24h', 'maxTtl'),
	};
	const resolve =
		options.resolve === false ? false : (options.resolve ?? systemResolve);
	if (!(timeoutMs > 0) || !(maxBytes > 0)) {
		throw new TypeError(
			'metadata documents: timeoutMs and maxBytes must be positive',
		);
	}

	async function checkHost(clientId: string, hostname: string): Promise<void> {
		const literal = hostname.startsWith('[') || /^[\d.]+$/.test(hostname);
		if (literal) {
			if (!isPublicAddress(hostname)) {
				throw new ClientMetadataError(
					'blocked_address',
					clientId,
					`${hostname} is not a public address`,
				);
			}
			return;
		}
		if (internalName(hostname)) {
			throw new ClientMetadataError(
				'blocked_address',
				clientId,
				`${hostname} is a local name`,
			);
		}
		if (resolve === false) return;
		let addresses: readonly string[];
		try {
			addresses = await resolve(hostname);
		} catch {
			throw new ClientMetadataError(
				'unresolvable',
				clientId,
				`${hostname} does not resolve`,
			);
		}
		if (addresses.length === 0) {
			throw new ClientMetadataError(
				'unresolvable',
				clientId,
				`${hostname} does not resolve`,
			);
		}
		const bad = addresses.find((address) => !isPublicAddress(address));
		if (bad !== undefined) {
			throw new ClientMetadataError(
				'blocked_address',
				clientId,
				`${hostname} resolves to ${bad}, which is not a public address`,
			);
		}
	}

	async function load(clientId: string, url: URL, signal: AbortSignal) {
		const hostname = url.hostname.toLowerCase();
		if (
			options.allowHosts !== undefined &&
			!hostAllowed(hostname, options.allowHosts)
		) {
			throw new ClientMetadataError(
				'host_not_allowed',
				clientId,
				`${hostname} is not an allowed host`,
			);
		}
		await checkHost(clientId, hostname);
		let response: Response;
		try {
			response = await send(clientId, {
				method: 'GET',
				headers: { accept: 'application/json' },
				redirect: 'manual',
				credentials: 'omit',
				signal,
			});
		} catch (error) {
			if (signal.aborted) throw error;
			throw new ClientMetadataError('network', clientId, 'the request failed');
		}
		if (
			response.type === 'opaqueredirect' ||
			(response.status >= 300 && response.status < 400)
		) {
			await response.body?.cancel();
			throw new ClientMetadataError(
				'redirect',
				clientId,
				'a redirect is not followed',
			);
		}
		if (response.status !== 200) {
			await response.body?.cancel();
			throw new ClientMetadataError(
				'status',
				clientId,
				`answered ${response.status}`,
			);
		}
		const type = (response.headers.get('content-type') ?? '')
			.split(';')[0]
			?.trim()
			.toLowerCase();
		if (type !== 'application/json') {
			await response.body?.cancel();
			throw new ClientMetadataError(
				'content_type',
				clientId,
				'the content type is not application/json',
			);
		}
		let text: string | null;
		try {
			text = await readCapped(response, maxBytes);
		} catch (error) {
			if (signal.aborted) throw error;
			throw new ClientMetadataError(
				'invalid_json',
				clientId,
				'the body could not be read as text',
			);
		}
		if (text === null) {
			throw new ClientMetadataError(
				'too_large',
				clientId,
				`the document is longer than ${maxBytes} bytes`,
			);
		}
		let document: unknown;
		try {
			document = JSON.parse(text);
		} catch {
			throw new ClientMetadataError(
				'invalid_json',
				clientId,
				'the document is not JSON',
			);
		}
		const described = describe(clientId, document, hostname);
		return {
			response,
			described,
		};
	}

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
		const work = load(clientId, url, controller.signal);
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
