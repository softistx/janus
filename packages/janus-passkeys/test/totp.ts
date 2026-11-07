/** RFC 6238 as an authenticator app computes it: what the core's TOTP expects. */

import { createHmac } from 'node:crypto';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function fromBase32(text: string): Buffer {
	let bits = 0;
	let value = 0;
	const out: number[] = [];
	for (const char of text) {
		value = (value << 5) | ALPHABET.indexOf(char);
		bits += 5;
		if (bits >= 8) {
			out.push((value >>> (bits - 8)) & 255);
			bits -= 8;
		}
	}
	return Buffer.from(out);
}

/** The six-digit code the app shows for `secret` at `now` (HMAC-SHA-1, 30 s). */
export function totpCode(secret: string, now: Date): string {
	const counter = Buffer.alloc(8);
	counter.writeBigUInt64BE(BigInt(Math.floor(now.getTime() / 30_000)));
	const digest = createHmac('sha1', fromBase32(secret))
		.update(counter)
		.digest();
	const offset = (digest[19] ?? 0) & 15;
	const binary = digest.readUInt32BE(offset) & 0x7fffffff;
	return String(binary % 1_000_000).padStart(6, '0');
}
