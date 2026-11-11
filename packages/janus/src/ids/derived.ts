/**
 * An id that is decided by what it names, not drawn: a UUIDv7 whose timestamp
 * is given and whose other bits come from a seed. The same timestamp and seed
 * always give the same id, so writing a record twice writes it once.
 *
 * Not exported from the package: only the import of invitation history uses it.
 */

import { createHash } from 'node:crypto';
import type { Id } from './id';

/**
 * `sha256` of the parts, hex. Each part is prefixed by its length, so
 * `('ab', 'c')` and `('a', 'bc')` give two seeds.
 */
export function seedOf(...parts: readonly string[]): string {
	const hash = createHash('sha256');
	for (const part of parts) {
		hash.update(`${part.length}:`);
		hash.update(part);
	}
	return hash.digest('hex');
}

/**
 * A UUIDv7 leading with `at` (milliseconds) and carrying the first 74 bits
 * of `seed`, a hex string of at least 19 digits (as {@link seedOf} gives), in
 * the place of the sequence and the random tail.
 *
 * Two records of one millisecond order by their seed: a total order, stable
 * from one run to the next, not the order they were created in.
 */
export function derivedId(at: number, seed: string): Id {
	const time = Math.trunc(at).toString(16).padStart(12, '0').slice(-12);
	// 12 bits for the sequence's place, then 62 for the tail, the variant on top.
	const sequence = seed.slice(0, 3);
	const variant = (0x8 | (Number.parseInt(seed.charAt(3), 16) & 0x3)).toString(
		16,
	);
	const tail = seed.slice(4, 19);
	return `${time.slice(0, 8)}-${time.slice(8)}-7${sequence}-${variant}${tail.slice(0, 3)}-${tail.slice(3)}`;
}
