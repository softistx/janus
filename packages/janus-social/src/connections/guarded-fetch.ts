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
 * **DNS rebinding.** The host is resolved once. The addresses that passed
 * the check are the only ones the request may connect to (`pinned-fetch.ts`),
 * so a DNS server that answers a public address to the check and a private
 * one afterwards has nothing left to answer. Two cases keep the platform's
 * `fetch`, which resolves the name itself, and the old limit with it: an
 * injected `fetch`, and an HTTPS proxy named by the environment
 * (`HTTPS_PROXY`), where the proxy is what resolves and connects. For both,
 * an egress firewall or proxy that denies private ranges is the answer.
 */

import { lookup } from 'node:dns/promises';
import { GuardError } from '../guard-error';
import type { SocialFetch } from '../options';
import { untilAborted } from './abort';
import { capped, DEFAULT_MAX_BYTES, isJson } from './body-limit';
import { pinnedFetch, proxied } from './pinned-fetch';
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

/** The transport for one request, given the addresses its host passed the check with (`undefined` for an IP literal). */
export type Connect = (addresses: readonly string[] | undefined) => SocialFetch;

export interface GuardedFetchOptions {
	/**
	 * The `fetch` to call once a request passes. When absent, the request
	 * connects to the addresses that were checked (`connect`); a `fetch` given
	 * here resolves the host itself, so the connection is not pinned.
	 */
	readonly fetch?: SocialFetch;
	/**
	 * Internal, for specs: the transport pinned to the checked addresses.
	 * Default `pinnedFetch`, or the global `fetch` behind an HTTPS proxy.
	 */
	readonly connect?: Connect;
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
	const injected = options.fetch;
	const connect: Connect =
		injected !== undefined
			? () => injected
			: (options.connect ??
				((addresses) =>
					proxied()
						? (input, init) => fetch(input, init)
						: pinnedFetch(addresses)));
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
		// Resolved once: what passed the check is where the request connects.
		const send = connect(await checkedAddresses(url, resolveHost, signal));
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

/** The addresses the host resolved to, all public; `undefined` for an IP literal. */
async function checkedAddresses(
	url: URL,
	resolveHost: ResolveHost,
	signal: AbortSignal,
): Promise<readonly string[] | undefined> {
	// An IP literal was checked as part of the URL; a name is resolved.
	if (literalOf(url.hostname) !== undefined) return undefined;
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
	return addresses;
}
