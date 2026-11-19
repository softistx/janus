/** Parsing and ranges of IP literals, no I/O. */

type V4 = readonly [number, number, number, number];

/** A canonical dotted-decimal IPv4 address, or `undefined`. */
export function parseV4(text: string): V4 | undefined {
	const parts = text.split('.');
	if (parts.length !== 4) return undefined;
	const bytes: number[] = [];
	for (const part of parts) {
		if (!/^(?:0|[1-9]\d{0,2})$/.test(part)) return undefined;
		const value = Number(part);
		if (value > 255) return undefined;
		bytes.push(value);
	}
	return bytes as unknown as V4;
}

/** An IPv6 address (brackets and a dotted IPv4 tail allowed) as eight 16-bit groups, or `undefined`. */
export function parseV6(text: string): readonly number[] | undefined {
	let source = text.replace(/^\[|\]$/g, '');
	if (!source.includes(':') || source.includes('%')) return undefined;
	const tail = source.slice(source.lastIndexOf(':') + 1);
	if (tail.includes('.')) {
		const v4 = parseV4(tail);
		if (v4 === undefined) return undefined;
		const hex = (a: number, b: number) => ((a << 8) | b).toString(16);
		source = `${source.slice(0, source.length - tail.length)}${hex(v4[0], v4[1])}:${hex(v4[2], v4[3])}`;
	}
	const halves = source.split('::');
	if (halves.length > 2) return undefined;
	const groups = (side: string) => (side === '' ? [] : side.split(':'));
	const head = groups(halves[0] ?? '');
	const rest = halves.length === 2 ? groups(halves[1] ?? '') : [];
	const missing = 8 - head.length - rest.length;
	if (halves.length === 2 ? missing < 1 : missing !== 0) return undefined;
	const all = [
		...head,
		...Array(halves.length === 2 ? missing : 0).fill('0'),
		...rest,
	];
	if (
		all.length !== 8 ||
		!all.every((group) => /^[0-9a-f]{1,4}$/i.test(group))
	) {
		return undefined;
	}
	return all.map((group) => Number.parseInt(group, 16));
}

/** Whether a public host may own this IPv4 address. */
export function publicV4([a, b, c]: V4): boolean {
	if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
	if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT 100.64/10
	if (a === 169 && b === 254) return false; // link-local, cloud metadata
	if (a === 172 && b >= 16 && b <= 31) return false;
	if (a === 192 && b === 168) return false;
	if (a === 192 && b === 88 && c === 99) return false; // 6to4 relay anycast
	if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // 192.0.0/24, TEST-NET-1
	if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
	if (a === 198 && b === 51 && c === 100) return false; // TEST-NET-2
	if (a === 203 && b === 0 && c === 113) return false; // TEST-NET-3
	return true;
}

const embedded = (high: number, low: number): V4 => [
	high >> 8,
	high & 0xff,
	low >> 8,
	low & 0xff,
];

/** Whether a public host may own this IPv6 address (eight groups). */
export function publicV6(g: readonly number[]): boolean {
	const [g0, g1, g2, g3, g4, g5, g6, g7] = g as [
		number,
		number,
		number,
		number,
		number,
		number,
		number,
		number,
	];
	// ::, ::1 and the IPv4-compatible ::a.b.c.d
	if ([g0, g1, g2, g3, g4, g5].every((group) => group === 0)) return false;
	// IPv4-mapped ::ffff:a.b.c.d
	if ([g0, g1, g2, g3, g4].every((group) => group === 0) && g5 === 0xffff) {
		return publicV4(embedded(g6, g7));
	}
	// SIIT ::ffff:0:a.b.c.d (::ffff:0:0/96)
	if (
		[g0, g1, g2, g3].every((group) => group === 0) &&
		g4 === 0xffff &&
		g5 === 0
	) {
		return publicV4(embedded(g6, g7));
	}
	if (g0 === 0x3fff && g1 < 0x1000) return false; // documentation 3fff::/20
	// NAT64 64:ff9b::/96 carries its IPv4; 64:ff9b:1::/48 is local-use
	if (g0 === 0x64 && g1 === 0xff9b) {
		if (g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
			return publicV4(embedded(g6, g7));
		}
		return g2 !== 1;
	}
	// 6to4 2002::/16 carries its IPv4 in the next 32 bits
	if (g0 === 0x2002) return publicV4(embedded(g1, g2));
	if (g0 === 0x2001 && g1 === 0) return false; // Teredo
	if (g0 === 0x2001 && g1 === 0xdb8) return false; // documentation
	if (g0 === 0x2001 && g1 === 2 && g2 === 0) return false; // benchmarking 2001:2::/48
	if (g0 === 0x2001 && (g1 & 0xfff0) === 0x10) return false; // ORCHID 2001:10::/28
	if (g0 === 0x2001 && (g1 & 0xfff0) === 0x20) return false; // ORCHIDv2 2001:20::/28
	if (g0 === 0x100 && g1 === 0 && g2 === 0 && g3 === 0) return false; // discard
	if ((g0 & 0xfe00) === 0xfc00) return false; // ULA fc00::/7
	if ((g0 & 0xffc0) === 0xfe80) return false; // link-local fe80::/10
	if ((g0 & 0xffc0) === 0xfec0) return false; // site-local fec0::/10
	if (g0 >> 8 === 0xff) return false; // multicast
	return true;
}

/** Whether an address given as text (either family) may belong to a public host. An unreadable one may not. */
export function publicAddress(text: string): boolean {
	const v4 = parseV4(text);
	if (v4 !== undefined) return publicV4(v4);
	const v6 = parseV6(text);
	return v6 !== undefined && publicV6(v6);
}
