/** A time-based one-time code, as an authenticator app computes it (RFC 6238: SHA-1, six digits, 30 s). */

import { createHmac } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function fromBase32(text: string): Buffer {
	let bits = 0;
	let value = 0;
	const out: number[] = [];
	for (const char of text) {
		value = (value << 5) | BASE32.indexOf(char);
		bits += 5;
		if (bits >= 8) {
			out.push((value >>> (bits - 8)) & 255);
			bits -= 8;
		}
	}
	return Buffer.from(out);
}

/** The code the authenticator shows for `secret` (base32) at `now` (epoch ms). */
export function totpAt(secret: string, now: number): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
	const digest = createHmac('sha1', fromBase32(secret))
		.update(counter)
		.digest();
	const offset = (digest[19] ?? 0) & 15;
	const binary =
		(((digest[offset] ?? 0) & 127) << 24) |
		(((digest[offset + 1] ?? 0) & 255) << 16) |
		(((digest[offset + 2] ?? 0) & 255) << 8) |
		((digest[offset + 3] ?? 0) & 255);
	return String(binary % 1_000_000).padStart(6, '0');
}
