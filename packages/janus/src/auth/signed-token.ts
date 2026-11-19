import { createHmac, timingSafeEqual } from 'node:crypto';
import { isStorable } from '../stores/storable';
import { type Clock, systemClock } from '../time/clock';
import { type Duration, parseDuration } from '../time/duration';
import { derivedKey } from './derived-keys';
import { resolveSealer, type SealingKey } from './sealing';

/**
 * Signed, expiring tokens: a payload and an expiry under an HMAC, for a link
 * the application hands out and later checks without a store — a download
 * URL, an unsubscribe link. Nothing is stored and nothing is hidden: the
 * payload is readable by whoever holds the token, only unforgeable.
 *
 * The form is `v1.<key id>.<base64url({ e, d })>.<base64url HMAC-SHA-256>`,
 * where `e` is the expiry in epoch milliseconds and `d` the payload. The keys
 * are the `{ id, key }` list `sealerFor` takes; each is derived for the
 * `purpose` (HKDF-SHA-256), so a token of one purpose never verifies under
 * another, nor under the second factor's keys. The first key signs, every key
 * verifies, so keys rotate by id.
 */

/** The longest purpose, as in `sealerFor`. */
const MAX_PURPOSE = 256;
const MAX_TOKEN = 8192;

/** What `signToken` takes beside the payload. */
export interface SignTokenOptions {
	/** How long the token lives: `'15m'`, `'7d'`, or milliseconds. */
	readonly expiresIn: Duration;
	/** Where now comes from; the system clock by default. */
	readonly clock?: Clock;
}

/** What `verifyToken` takes beside the token. */
export interface VerifyTokenOptions {
	/** Where now comes from; the system clock by default. */
	readonly clock?: Clock;
}

/** A token that verified. */
export interface VerifiedToken<T = unknown> {
	/** The payload, as it was signed (a JSON round trip). */
	readonly payload: T;
	/** The instant the token stops verifying. */
	readonly expiresAt: Date;
	/** The id of the key that signed it. */
	readonly keyId: string;
	/** `true` when it was signed under another key than the first: sign it again. */
	readonly needsResign: boolean;
}

function checkPurpose(purpose: unknown, where: string): string {
	if (
		typeof purpose !== 'string' ||
		purpose === '' ||
		purpose.length > MAX_PURPOSE ||
		!isStorable(purpose)
	) {
		throw new TypeError(
			`${where}: purpose must be a well-formed string of 1 to ${MAX_PURPOSE} characters`,
		);
	}
	// Prefixed, so no purpose of an application can equal one the library keeps.
	return `janus/signed-token/v1/${purpose}`;
}

function mac(key: Buffer, signed: string): Buffer {
	return createHmac('sha256', key).update(signed).digest();
}

/**
 * Signs `payload` (any JSON value) under the first key, for `purpose`, valid
 * for `expiresIn`. Throws a `TypeError` for a wiring mistake: no key, a badly
 * formed key or purpose, a duration that is not above zero, a payload JSON
 * cannot carry.
 */
export function signToken(
	keys: readonly SealingKey[],
	purpose: string,
	payload: unknown,
	options: SignTokenOptions,
): string {
	const named = checkPurpose(purpose, 'signToken');
	const sealer = resolveSealer(keys, 'signToken');
	const ttl = parseDuration(options.expiresIn, 'signToken: expiresIn');
	const json =
		payload === undefined ? undefined : JSON.stringify({ d: payload });
	if (json === undefined) {
		throw new TypeError('signToken: the payload must be a JSON value');
	}
	const e = (options.clock ?? systemClock).now().getTime() + ttl;
	const body = Buffer.from(JSON.stringify({ e, d: payload })).toString(
		'base64url',
	);
	const head = `v1.${sealer.sealWith}.${body}`;
	const key = derivedKey(sealer, named) as Buffer;
	const token = `${head}.${mac(key, head).toString('base64url')}`;
	if (token.length > MAX_TOKEN) {
		throw new TypeError(
			'signToken: the token is over 8 KiB; keep the payload small',
		);
	}
	return token;
}

/**
 * Verifies `token` for `purpose`: its payload and expiry, or `null` for any
 * failure — another purpose, a changed token, an expired one, a key no longer
 * held, text that is not a token. Never throws for a token; a badly formed
 * key list or purpose is a `TypeError`.
 */
export function verifyToken<T = unknown>(
	keys: readonly SealingKey[],
	purpose: string,
	token: string,
	options: VerifyTokenOptions = {},
): VerifiedToken<T> | null {
	const named = checkPurpose(purpose, 'verifyToken');
	const sealer = resolveSealer(keys, 'verifyToken');
	if (typeof token !== 'string' || token.length > MAX_TOKEN) return null;
	const parts = token.split('.');
	const [version, keyId, body, sig] = parts;
	if (
		parts.length !== 4 ||
		version !== 'v1' ||
		keyId === undefined ||
		body === undefined ||
		sig === undefined
	) {
		return null;
	}
	const key = derivedKey(sealer, named, keyId);
	if (key === undefined) return null;
	const expected = mac(key, `v1.${keyId}.${body}`);
	const given = Buffer.from(sig, 'base64url');
	// Buffer decoding is lenient: only the canonical form of a signature counts.
	if (given.toString('base64url') !== sig) return null;
	if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
		return null;
	}
	let parsed: { e?: unknown; d?: unknown };
	try {
		parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
	} catch {
		return null;
	}
	if (typeof parsed.e !== 'number' || !Number.isFinite(parsed.e)) return null;
	const now = (options.clock ?? systemClock).now().getTime();
	if (now >= parsed.e) return null;
	return {
		payload: parsed.d as T,
		expiresAt: new Date(parsed.e),
		keyId,
		needsResign: keyId !== sealer.sealWith,
	};
}
