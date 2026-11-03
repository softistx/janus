/**
 * Which network addresses the metadata fetcher may connect to: public
 * unicast ones only. Used on an IP literal in the URL, and on every address
 * a host name resolves to.
 */

import { isIP } from 'node:net';

type Cidr4 = readonly [base: number, bits: number];

const ip4 = (a: number, b: number, c: number, d: number): number =>
	((a << 24) | (b << 16) | (c << 8) | d) >>> 0;

// IANA special-purpose IPv4 registry, the ranges that are not globally reachable.
const BLOCKED_V4: readonly Cidr4[] = [
	[ip4(0, 0, 0, 0), 8], // "this network"
	[ip4(10, 0, 0, 0), 8],
	[ip4(100, 64, 0, 0), 10], // carrier-grade NAT
	[ip4(127, 0, 0, 0), 8], // loopback
	[ip4(169, 254, 0, 0), 16], // link-local, cloud metadata
	[ip4(172, 16, 0, 0), 12],
	[ip4(192, 0, 0, 0), 24], // IETF protocol assignments
	[ip4(192, 0, 2, 0), 24], // documentation
	[ip4(192, 88, 99, 0), 24], // 6to4 relay anycast
	[ip4(192, 168, 0, 0), 16],
	[ip4(198, 18, 0, 0), 15], // benchmarking
	[ip4(198, 51, 100, 0), 24], // documentation
	[ip4(203, 0, 113, 0), 24], // documentation
	[ip4(224, 0, 0, 0), 4], // multicast
	[ip4(240, 0, 0, 0), 4], // reserved and broadcast
];

function parseV4(address: string): number | null {
	const parts = address.split('.');
	if (parts.length !== 4) return null;
	const octets = parts.map((part) => (/^\d{1,3}$/.test(part) ? +part : -1));
	if (octets.some((octet) => octet < 0 || octet > 255)) return null;
	return ip4(octets[0] ?? 0, octets[1] ?? 0, octets[2] ?? 0, octets[3] ?? 0);
}

function publicV4(value: number): boolean {
	return !BLOCKED_V4.some(([base, bits]) => {
		const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
		return (value & mask) >>> 0 === (base & mask) >>> 0;
	});
}

/** Eight 16-bit groups of an IPv6 address, or `null`. An IPv4 tail counts for two groups. */
function parseV6(address: string): number[] | null {
	let text = address.split('%')[0] ?? '';
	const tail = text.lastIndexOf(':');
	if (text.slice(tail + 1).includes('.')) {
		const v4 = parseV4(text.slice(tail + 1));
		if (v4 === null) return null;
		text = `${text.slice(0, tail + 1)}${(v4 >>> 16).toString(16)}:${(v4 & 0xffff).toString(16)}`;
	}
	const halves = text.split('::');
	if (halves.length > 2) return null;
	const side = (part: string) => (part === '' ? [] : part.split(':'));
	const head = side(halves[0] ?? '');
	const rest = side(halves[1] ?? '');
	const missing = 8 - head.length - rest.length;
	if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
	const groups = [
		...head,
		...(halves.length === 2 ? Array<string>(missing).fill('0') : []),
		...rest,
	].map((group) =>
		/^[0-9a-f]{1,4}$/i.test(group) ? Number.parseInt(group, 16) : -1,
	);
	return groups.length === 8 && groups.every((group) => group >= 0)
		? groups
		: null;
}

function publicV6(groups: readonly number[]): boolean {
	const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] =
		groups;
	const embedded = ((g6 << 16) | g7) >>> 0;
	if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0) {
		// ::ffff:a.b.c.d is IPv4-mapped: judged as that IPv4 address. :: , ::1 and
		// the deprecated IPv4-compatible ::a.b.c.d are never public.
		return g5 === 0xffff && publicV4(embedded);
	}
	if (g0 === 0x64 && g1 === 0xff9b) {
		// 64:ff9b::/96 is NAT64: judged as the IPv4 address it carries;
		// 64:ff9b:1::/48 is local-use.
		return g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0 && publicV4(embedded);
	}
	if (g0 === 0x2002) return publicV4(((g1 << 16) | g2) >>> 0); // 6to4
	if ((g0 & 0xe000) !== 0x2000) return false; // outside 2000::/3: not global unicast
	if (g0 === 0x2001 && g1 === 0) return false; // Teredo
	if (g0 === 0x2001 && g1 === 0xdb8) return false; // documentation
	if (g0 === 0x2001 && (g1 & 0xfff0) === 0x10) return false; // ORCHID
	if (g0 === 0x2001 && (g1 & 0xfff0) === 0x20) return false; // ORCHIDv2
	if (g0 === 0x2001 && g1 === 2 && g2 === 0) return false; // benchmarking
	if (g0 === 0x3fff && (g1 & 0xf000) === 0) return false; // documentation
	return true;
}

/**
 * Whether `address` (IPv4 or IPv6 text) is a public unicast address.
 * Anything that does not parse is not public.
 */
export function isPublicAddress(address: string): boolean {
	const bare = address.startsWith('[') ? address.slice(1, -1) : address;
	const kind = isIP(bare.split('%')[0] ?? '');
	if (kind === 4) {
		const value = parseV4(bare);
		return value !== null && publicV4(value);
	}
	if (kind === 6) {
		const groups = parseV6(bare);
		return groups !== null && publicV6(groups);
	}
	return false;
}
