import { lookup } from 'node:dns/promises';
import { isPublicAddress } from '../address';
import { ClientMetadataError } from '../errors';

/** How the addresses of a host name are found, or `false` to skip the lookup. */
export type Resolver =
	| ((hostname: string) => Promise<readonly string[]>)
	| false;

/** Whether `hostname` is one of the `allowHosts` rules: an exact name, or `*.example.com` for any subdomain. */
export function hostAllowed(
	hostname: string,
	allowed: readonly string[],
): boolean {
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

/** The default resolver: the system's, every address. */
export async function systemResolve(
	hostname: string,
): Promise<readonly string[]> {
	return (await lookup(hostname, { all: true, verbatim: true })).map(
		(entry) => entry.address,
	);
}

/** Whether the URL's port is one of `allowed`; a URL without a port is on 443. */
export function portAllowed(url: URL, allowed: readonly number[]): boolean {
	return allowed.includes(url.port === '' ? 443 : Number(url.port));
}

/**
 * Refuses a host that is, or resolves to, a non-public address, or a local
 * name. Answers the addresses that passed, for the transport to connect to:
 * none when `resolve` is `false` and the host is a name.
 */
export async function checkHost(
	clientId: string,
	hostname: string,
	resolve: Resolver,
): Promise<readonly string[]> {
	const literal = hostname.startsWith('[') || /^[\d.]+$/.test(hostname);
	if (literal) {
		if (!isPublicAddress(hostname)) {
			throw new ClientMetadataError(
				'blocked_address',
				clientId,
				'the host is a non-public address',
			);
		}
		return [hostname.replace(/^\[|\]$/g, '')];
	}
	if (internalName(hostname)) {
		throw new ClientMetadataError(
			'blocked_address',
			clientId,
			'the host is a local name',
		);
	}
	if (resolve === false) return [];
	let addresses: readonly string[];
	try {
		addresses = await resolve(hostname);
	} catch {
		throw new ClientMetadataError(
			'unresolvable',
			clientId,
			'the host does not resolve',
		);
	}
	if (addresses.length === 0) {
		throw new ClientMetadataError(
			'unresolvable',
			clientId,
			'the host does not resolve',
		);
	}
	if (addresses.some((address) => !isPublicAddress(address))) {
		throw new ClientMetadataError(
			'blocked_address',
			clientId,
			'the host resolves to a non-public address',
		);
	}
	return addresses;
}
