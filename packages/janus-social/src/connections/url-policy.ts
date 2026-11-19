/**
 * What a URL the server calls on behalf of a tenant may be. Pure checks, no
 * I/O; the transport (`guarded-fetch.ts`) applies them before every request.
 *
 * The policy is the built-in one (https only, no credentials, no IP literal
 * of a loopback, private, link-local, metadata, CGNAT, ULA, unspecified,
 * multicast or reserved range, including those wrapped in IPv4-mapped,
 * NAT64 or 6to4 IPv6, no `localhost`, `*.localhost` or single-label host).
 * An application's `allowUrl` hook can only **narrow** it: it runs after the
 * built-in checks pass, and `true` never lifts a refusal.
 */

import { parseV4, parseV6, publicAddress, publicV4, publicV6 } from './ip';

/** The application's extra check; `false` refuses. It cannot allow what the policy refused. */
export type AllowUrl = (url: URL) => boolean;

/**
 * Why a URL is refused, or `undefined` when it passes. The reason is a fixed
 * word, never a part of the URL. The check reads `url.hostname`, which the
 * WHATWG parser has already canonicalised (`http://2130706433` is
 * `127.0.0.1`, `0x7f.1` too), so decimal, octal and hex forms are seen as
 * the dotted address they mean.
 */
export function urlRefusal(url: URL, allowUrl?: AllowUrl): string | undefined {
	if (url.protocol !== 'https:') return 'scheme';
	if (url.username !== '' || url.password !== '') return 'credentials';
	const refused = hostRefusal(url.hostname);
	if (refused !== undefined) return refused;
	return allowUrl !== undefined && allowUrl(url) !== true
		? 'allowUrl'
		: undefined;
}

/** The IP literal a hostname spells, as text, or `undefined` for a name. */
export function literalOf(hostname: string): string | undefined {
	const host = hostname.toLowerCase();
	if (host.startsWith('[')) return host;
	return parseV4(host) === undefined ? undefined : host;
}

function hostRefusal(hostname: string): string | undefined {
	const host = hostname.toLowerCase().replace(/\.$/, '');
	if (host === '' || host.endsWith('.')) return 'host';
	if (host.startsWith('[')) {
		const groups = parseV6(host);
		return groups !== undefined && publicV6(groups) ? undefined : 'address';
	}
	const v4 = parseV4(host);
	if (v4 !== undefined) return publicV4(v4) ? undefined : 'address';
	if (/^[0-9.]+$/.test(host) || /(?:^|\.)(?:0x[0-9a-f]*|\d+)$/.test(host)) {
		return 'host'; // a numeric form the parser did not canonicalise
	}
	if (host === 'localhost' || host.endsWith('.localhost')) return 'localhost';
	return host.includes('.') ? undefined : 'single-label';
}

/**
 * Why a DNS answer is refused, or `undefined`. **Every** address must be
 * public: one private address among public ones refuses the answer, since
 * the connection may land on any of them. An empty answer is refused.
 */
export function addressesRefusal(
	addresses: readonly string[],
): string | undefined {
	if (addresses.length === 0) return 'empty';
	return addresses.every(publicAddress) ? undefined : 'address';
}
