import { resolveSealer, type SealingKey } from './sealing';

/** What {@link parseSealingKeys} can be told. */
export interface ParseSealingKeysOptions {
	/**
	 * Key ids to refuse, such as a development key committed to the repository:
	 * `{ refuse: ['dev'] }` in production. Secrets sealed under a key anyone can
	 * read are not sealed. An id is matched exactly, case-sensitive, on any
	 * entry — the one that seals or one that only opens.
	 */
	readonly refuse?: readonly string[];
	/** Names the setting in every refusal, e.g. `'TOTP_KEYS'`. */
	readonly where?: string;
}

/**
 * Reads `"id:key,id:key"` — the form a key list takes in one environment
 * variable — into the `keys` of `janus({ secondFactor: { keys } })`: the first
 * seals, every one opens.
 *
 * Refuses, with a `TypeError` that never echoes a key, an empty list, an entry
 * that is not `id:key`, an id outside letters, digits, `_` and `-` (at most 42 here, 64 for
 * `janus()`; a longer one looks like key material, `key:id` swapped, and is refused
 * without being echoed), a duplicate id, a key that is not 32 bytes in base64 or base64url, and
 * any id named in `options.refuse`.
 */
export function parseSealingKeys(
	list: string,
	options: ParseSealingKeysOptions = {},
): [SealingKey, ...SealingKey[]] {
	const where = options.where ?? 'parseSealingKeys';
	if (typeof list !== 'string') {
		throw new TypeError(`${where}: expected a string — "id:key,id:key"`);
	}
	const refused = new Set(options.refuse);
	const keys = list
		.split(',')
		.map((entry) => entry.trim())
		.filter((entry) => entry !== '')
		.map((entry, index): SealingKey => {
			const at = entry.indexOf(':');
			if (at < 1) {
				throw new TypeError(
					`${where}: entry ${index + 1} is not id:key — "id:key,id:key", the first seals`,
				);
			}
			const id = entry.slice(0, at);
			// janus() accepts ids up to 64; this parser, new, keeps to 42 so a
			// swapped key:id is caught here and never echoed.
			if (id.length >= 43) {
				throw new TypeError(
					`${where}: entry ${index + 1} has an id that looks like key material — write id:key, the id first`,
				);
			}
			if (refused.has(id)) {
				throw new TypeError(
					`${where}: the key "${id}" is refused here — make a real one with openssl rand -base64 32`,
				);
			}
			return { id, key: entry.slice(at + 1) };
		});
	// Id, length and duplicates are resolveSealer's, so a list parsed here is
	// one janus() accepts.
	resolveSealer(keys, where);
	return keys as [SealingKey, ...SealingKey[]];
}
