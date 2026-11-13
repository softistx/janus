import { isStorable } from '../stores/storable';
import { derivedKey } from './derived-keys';
import { resolveSealer, type SealingKey, seal, unseal } from './sealing';

/**
 * Seals and opens an application's own secrets at rest, under keys derived
 * for one purpose.
 */
export interface PurposeSealer {
	/**
	 * Seals `plaintext` under the first key, bound to `id` (the record it
	 * belongs to): `v1.<key id>.<iv>.<ciphertext and tag>`.
	 */
	seal(id: string, plaintext: string): string;
	/**
	 * Opens `sealed` for `id`, or answers `null` when it does not open: another
	 * id, a sealed value altered or copied from another purpose, a key no longer
	 * held, or text that is not a sealed value. Never throws.
	 */
	unseal(id: string, sealed: string): string | null;
	/** The id of the key that seals new values: the first of `keys`. */
	readonly sealWith: string;
	/**
	 * Whether `sealed` was sealed under a key other than the first, so the
	 * caller can seal it again after a rotation. `false` for text that is not a
	 * sealed value.
	 */
	needsReseal(sealed: string): boolean;
}

/** The longest purpose: HKDF's info is limited, and a name never needs more. */
const MAX_PURPOSE = 256;
/** An id this long may be a key written first: never echoed (as in sealing.ts). */
const KEY_LENGTH = 43;
/** Unknown key ids warned about at most this many times per sealer. */
const MAX_WARNED = 32;

/**
 * Warns once per key id that `sealed` names and the sealer does not hold: a
 * key dropped before its values were sealed again, or a value from elsewhere.
 * The warning names the id only, never a value.
 */
function warnUnknownKey(
	sealed: string,
	keys: ReadonlyMap<string, Buffer>,
	warned: Set<string>,
): void {
	const parts = sealed.split('.');
	const keyId = parts[1];
	if (
		parts.length !== 4 ||
		parts[0] !== 'v1' ||
		keyId === undefined ||
		!/^[A-Za-z0-9_-]{1,64}$/.test(keyId) ||
		keys.has(keyId) ||
		warned.has(keyId) ||
		warned.size >= MAX_WARNED
	) {
		return;
	}
	warned.add(keyId);
	// An id this long may be key material written in its place (key:id): it is
	// named by its length, as sealing.ts does, and never echoed.
	const named =
		keyId.length >= KEY_LENGTH
			? `a key id of ${keyId.length} characters`
			: `the key "${keyId}"`;
	process.emitWarning(
		`janus: a value sealed with ${named} was given to sealerFor, which no longer holds that key — keep a key until no value is sealed with it`,
		{ code: 'JANUS_SEALER_UNKNOWN_KEY' },
	);
}

/**
 * A sealer for `purpose`, from the same `keys` as `janus({ secondFactor: {
 * keys } })` or `parseSealingKeys`: AES-256-GCM, the first key seals, every
 * key opens, and the id is the additional data.
 *
 * The key of each entry is derived for `purpose` (HKDF-SHA-256), never used as
 * it is, so a value sealed here does not open under another purpose or under
 * the keys of the second factor. Keep a purpose stable: renamed, what was
 * sealed no longer opens. Rotation is by key id: put the new key first and keep
 * the old one until no value is sealed with it.
 *
 * Refuses, with a `TypeError`, an empty, longer than 256 characters or
 * badly formed `purpose` (a NUL or a lone surrogate), and any list
 * `parseSealingKeys` refuses. `seal` refuses non-strings, an empty plaintext
 * and a badly formed id or plaintext the same way.
 */
export function sealerFor(
	keys: readonly SealingKey[],
	purpose: string,
): PurposeSealer {
	if (
		typeof purpose !== 'string' ||
		purpose === '' ||
		purpose.length > MAX_PURPOSE ||
		!isStorable(purpose)
	) {
		throw new TypeError(
			`sealerFor: purpose must be a well-formed string of 1 to ${MAX_PURPOSE} characters`,
		);
	}
	const base = resolveSealer(keys, 'sealerFor');
	// Prefixed, so no purpose of an application can equal one the library keeps.
	const named = `janus/sealer/v1/${purpose}`;
	const unknown = new Set<string>();
	const derived = new Map(
		[...base.keys.keys()].map((keyId) => [
			keyId,
			derivedKey(base, named, keyId) as Buffer,
		]),
	);
	const sealer = { sealWith: base.sealWith, keys: derived };
	return {
		sealWith: sealer.sealWith,
		seal(id, plaintext) {
			if (typeof id !== 'string' || typeof plaintext !== 'string') {
				throw new TypeError('sealerFor: seal(id, plaintext) takes two strings');
			}
			if (plaintext === '' || !isStorable(id) || !isStorable(plaintext)) {
				throw new TypeError(
					'sealerFor: seal(id, plaintext) takes a well-formed id and a non-empty, well-formed plaintext',
				);
			}
			return seal(sealer, plaintext, id);
		},
		unseal(id, sealed) {
			if (typeof id !== 'string' || typeof sealed !== 'string') return null;
			if (!isStorable(id)) return null;
			warnUnknownKey(sealed, sealer.keys, unknown);
			// The one catch here wraps a decipher, never a store: a value that does
			// not open is an answer (`null`), not a failure.
			try {
				return unseal(sealer, sealed, id, 'sealerFor').plain;
			} catch {
				return null;
			}
		},
		needsReseal(sealed) {
			if (typeof sealed !== 'string') return false;
			const [version, keyId] = sealed.split('.');
			return (
				sealed.split('.').length === 4 &&
				version === 'v1' &&
				keyId !== sealer.sealWith
			);
		},
	};
}
