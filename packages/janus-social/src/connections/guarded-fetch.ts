/**
 * The `fetch` every request to a tenant-configured identity provider goes
 * through. Hand it to oauth4webapi as `[oauth.customFetch]`.
 *
 * Before each request the URL is checked (`urlRefusal`), its host resolved
 * and every address checked (`addressesRefusal`). The request goes out with
 * `redirect: 'manual'` and any 3xx (or opaque redirect) is refused, so a redirect never leads to
 * a host the policy did not see. The answer must be JSON and within the cap.
 * Every refusal is a `GuardError`, which the failure mapping reports as
 * `PROVIDER_ERROR` with reason `refused`, except a DNS failure (`dns`) and a
 * 5xx answer that is not JSON (`server-error`), which are `unreachable` like a
 * network error or a timeout.
 *
 * **Known limit, DNS rebinding.** We check what the host resolves to, then
 * `fetch` resolves it again to connect. A DNS server that answers a public
 * address to the check and a private one to the connection (TOCTOU) is not
 * stopped by this layer. Pinning the connection to the checked address needs
 * a runtime hook `fetch` does not offer; an egress firewall or proxy that
 * denies private ranges is the complete answer, and the application's own.
 */

import { lookup } from 'node:dns/promises';
import { GuardError } from '../guard-error';
import type { SocialFetch } from '../options';
import { untilAborted } from './abort';
import { capped, DEFAULT_MAX_BYTES, isJson } from './body-limit';
import {
	type AllowUrl,
	addressesRefusal,
	literalOf,
	urlRefusal,
} from './url-policy';

/** Resolves a host to every address it has. Injected in specs; `node:dns` `lookup` by default. */
export type ResolveHost = (host: string) => Promise<readonly string[]>;

/** Milliseconds a request may take, answer body included, when `timeout` is absent. */
export const GUARD_TIMEOUT = 10_000;

export interface GuardedFetchOptions {
	/** The `fetch` to call once a request passes; the global one when absent. */
	readonly fetch?: SocialFetch;
	/** Milliseconds per request, body included. Default 10 000. */
	readonly timeout?: number;
	/** Narrows the built-in URL policy; it can never widen it. */
	readonly allowUrl?: AllowUrl;
	/** Resolves a host to all its addresses. Default: `node:dns/promises` `lookup(host, { all: true })`. */
	readonly resolveHost?: ResolveHost;
	/**
	 * The answer cap in bytes, or a function of the request URL so a caller
	 * can give the key set and userinfo `LARGE_MAX_BYTES`. Default 64 KiB.
	 */
	readonly maxBytes?: number | ((url: URL) => number);
}

const dnsLookup: ResolveHost = async (host) =>
	(await lookup(host, { all: true })).map((entry) => entry.address);

/**
 * A `fetch` that refuses what the policy refuses (see the module comment).
 * The `fetch` it wraps must honour `init.redirect` (the guard sends `'manual'`
 * and refuses any 3xx; a `fetch` that follows redirects anyway defeats the
 * check) and `init.signal` (the guard's timeout and the caller's abort).
 */
export function guardedFetch(options: GuardedFetchOptions = {}): SocialFetch {
	const send: SocialFetch =
		options.fetch ?? ((input, init) => fetch(input, init));
	const resolveHost = options.resolveHost ?? dnsLookup;
	return async (input, init) => {
		const url = urlOf(input);
		if (urlRefusal(url, options.allowUrl) !== undefined)
			throw new GuardError('url');
		// The timeout starts before the DNS step: a resolver that never answers ends it too.
		const timeout = AbortSignal.timeout(options.timeout ?? GUARD_TIMEOUT);
		const signals = [timeout];
		if (init?.signal) signals.push(init.signal);
		if (input instanceof Request) signals.push(input.signal);
		const signal = AbortSignal.any(signals);
		signal.throwIfAborted();
		await checkAddresses(url, resolveHost, signal);
		// Raced: an injected fetch that ignores `signal` still ends at the timeout.
		const response = await untilAborted(
			send(input, { ...init, redirect: 'manual', signal }),
			signal,
			(late) => void late.body?.cancel().catch(() => undefined),
		);
		if (
			response.type === 'opaqueredirect' ||
			(response.status >= 300 && response.status < 400)
		) {
			await response.body?.cancel().catch(() => undefined);
			throw new GuardError('redirect');
		}
		if (!isJson(response.headers.get('content-type'))) {
			await response.body?.cancel().catch(() => undefined);
			// A server error page is the provider being down, not it answering something unusable.
			throw new GuardError(
				response.status >= 500 ? 'server-error' : 'content-type',
			);
		}
		const { maxBytes = DEFAULT_MAX_BYTES } = options;
		const max = typeof maxBytes === 'number' ? maxBytes : maxBytes(url);
		return capped(response, max, signal);
	};
}

function urlOf(input: string | URL | Request): URL {
	try {
		return new URL(
			typeof input === 'string' || input instanceof URL ? input : input.url,
		);
	} catch {
		throw new GuardError('url');
	}
}

async function checkAddresses(
	url: URL,
	resolveHost: ResolveHost,
	signal: AbortSignal,
): Promise<void> {
	// An IP literal was checked as part of the URL; a name is resolved.
	if (literalOf(url.hostname) !== undefined) return;
	let addresses: readonly string[];
	try {
		addresses = await untilAborted(
			resolveHost(url.hostname.replace(/\.$/, '')),
			signal,
		);
	} catch {
		// A timeout or an abort is not a DNS answer: it ends as itself.
		signal.throwIfAborted();
		throw new GuardError('dns');
	}
	if (addressesRefusal(addresses) !== undefined)
		throw new GuardError('address');
}
