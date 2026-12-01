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

/** Throws a TypeError for a port that is not a whole number from 1 to 65535. */
export function assertPorts(
	label: string,
	ports: readonly number[] | undefined,
): void {
	const bad = (ports ?? []).find(
		(port) => !Number.isInteger(port) || port < 1 || port > 65535,
	);
	if (bad !== undefined) {
		throw new TypeError(
			`${label}: allowPorts holds ${bad}, not a port (1 to 65535)`,
		);
	}
}

/** The canonical form of a bracketed IPv6 literal, as `url.hostname` writes it, or `null` when `name` is not one. */
function ipv6Canonical(name: string): string | null {
	if (!name.endsWith(']')) return null;
	try {
		const { hostname } = new URL(`https://${name}`);
		return hostname.startsWith('[') ? hostname : null;
	} catch {
		return null;
	}
}

/** Throws a TypeError for an `allowHosts` entry that is not a host name: empty, with a scheme, a path or a port, or a bare `*.`. */
export function assertHosts(
	label: string,
	hosts: readonly string[] | undefined,
): void {
	for (const entry of hosts ?? []) {
		const name = typeof entry === 'string' ? entry.trim() : '';
		// a bracketed IPv6 literal is how `url.hostname` writes one
		if (name.startsWith('[')) {
			const canonical = name === entry ? ipv6Canonical(name) : null;
			if (canonical === name.toLowerCase()) continue;
			throw new TypeError(
				`${label}: allowHosts holds ${JSON.stringify(entry)}, not an IPv6 literal${
					canonical === null ? '' : `, write it as ${canonical}`
				} (for example [2606:4700::1])`,
			);
		}
		const suffix = name.startsWith('*.') ? name.slice(2) : name;
		if (name !== entry || suffix === '' || /[/:\\@?#\s*]/.test(suffix)) {
			throw new TypeError(
				`${label}: allowHosts holds ${JSON.stringify(entry)}, not a host name (an exact name or *.example.com, no scheme, path or port)`,
			);
		}
	}
}

/** Refuses a URL whose host is outside `allowHosts` or whose port is outside `allowPorts`. */
export function refuseNotAllowed(
	clientId: string,
	url: URL,
	allowed: {
		readonly allowHosts?: readonly string[] | undefined;
		readonly allowPorts?: readonly number[] | undefined;
	},
): void {
	if (
		allowed.allowHosts !== undefined &&
		!hostAllowed(url.hostname.toLowerCase(), allowed.allowHosts)
	) {
		throw new ClientMetadataError(
			'host_not_allowed',
			clientId,
			'the host is not an allowed host',
		);
	}
	if (
		allowed.allowPorts !== undefined &&
		!portAllowed(url, allowed.allowPorts)
	) {
		throw new ClientMetadataError(
			'port_not_allowed',
			clientId,
			'the port is not an allowed port',
		);
	}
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
